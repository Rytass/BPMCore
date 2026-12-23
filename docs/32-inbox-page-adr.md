# 32 — ADR：待簽清單的搜尋、排序與宿主欄位

- **狀態**：Accepted（2026-12-22）
- **基準版本**：四套件 0.30.0
- **需求來源**：待簽一多，簽核人常只處理到最新的幾件，舊的一直留著。要能看出每件等了多久、依欄位排序與搜尋，也要能看到 BPM 沒有的宿主資料（例如單據號碼、交易對象）。
- **交付方式**：後端、共用層、client 與 React；無 migration、無 breaking change

---

## 0. 總覽

| #   | 主題         | 一句話                                  | 對外新增                                              |
| --- | ------------ | --------------------------------------- | ----------------------------------------------------- |
| 1   | 新查詢       | 對登入者的全部待簽做搜尋與排序後再切頁  | GraphQL `inboxTaskPage`                               |
| 2   | 宿主欄位掛點 | 查詢時由宿主整批補值                    | `BPMInboxColumnProvider`、`BPM_INBOX_COLUMN_PROVIDER` |
| 3   | 到關時間     | 轉簽不重新起算                          | `BPMInboxTaskPageItem.arrivedAt`                      |
| 4   | 共用標題函式 | 案件標題的組法搬到 shared，前後端同一份 | `readApprovalInstanceCaseTitle` 等                    |

`inboxTasks`、`inboxTaskCount` 與對應的 service 方法行為不變。

---

## 1. 新查詢，而不是擴充 `inboxTasks`

`inboxTasks` 回傳任務陣列，host 有直接呼叫的地方；加參數或改回傳型別都會影響它們。新查詢 `inboxTaskPage` 只看登入者自己的待簽，**沒有 `assigneeMemberId` 參數**，回傳：

- `items`：任務、案件標題、範本名稱（含已刪除的範本）、申請人、送出時間、到關時間、宿主欄位值
- `totalCount`：篩選後的筆數，給分頁器
- `openCount`：未篩選的全部待簽數，給分頁徽章。搜尋時徽章不能變少，否則看起來像只剩幾件
- `hostColumnsUnavailable`、`initiatorNamesUnavailable`

宿主欄位值是 `[{ key, value }]`，不用 JSON scalar。

### 1.1 在記憶體裡排序

待簽查詢本來就把一個人的全部待簽任務讀進記憶體再切頁（指派與候選兩個來源合併、扣掉已表決的），所以對全部排序只多幾次整批查詢（案件、範本、歷程、姓名、宿主欄位），沒有逐筆查詢，也不需要新欄位。代價是待簽非常多的人會變慢。

- 流程快照一律不讀。
- 表單內容與表單快照只在需要時讀全部（用案件標題排序或搜尋；宿主欄位只讀表單內容），否則只讀當頁。
- 候選人摘要只補當頁。

### 1.2 欄位與規則

內建欄位代號：`caseNumber`、`caseTitle`、`templateName`、`initiatorName`、`submittedAt`、`arrivedAt`。

- `caseNumber`（案件編號）比對完整的案件 id，畫面只顯示前 8 碼；打前 8 碼或貼完整 id 都找得到。宿主欄位不能再用這個代號，啟動時會報錯。
- 文字欄用 `contains`（去頭尾空白、不分大小寫）；日期欄用 `from`／`to`（`YYYY-MM-DD`），時間依 `organizationTimeZone` 落在哪一天判斷，即 `from` 當天 00:00（含）到 `to` 隔天 00:00（不含）。
- 不認得的欄位、型別不符、不存在的日期、區間顛倒 → 400。
- 一次請求的大小：條件最多 20 個，欄位代號最長 200 字，`contains` 最長 500 字，`from`／`to` 最長 10 字，超過 → 400。`X | null` 型別的參數不會執行 DTO 上的 `MaxLength`，所以由解析函式檢查。
- 排序：空值不論升降冪都排最後；同值以到關時間舊到新、再以任務 id 決定，翻頁不會跳列。沒給 `sort` 時新到舊。文字用 `zh-Hant` 的 `Intl.Collator`（`numeric`）。
- 申請人姓名由宿主解析，可能失敗，或超過 `inboxColumnsTimeoutMs`（與宿主欄位同一個設定）沒有回應。用姓名排序或搜尋 → 503；否則姓名空白、清單照常回並標 `initiatorNamesUnavailable`。查無此人只是空白。逾時後仍在跑的查詢會繼續跑完。

---

## 2. 宿主欄位掛點

接線照 `workflowReadPolicy`：wiring 的 `inboxColumnProvider`（token `BPM_INBOX_COLUMN_PROVIDER`）優先於 runtime option `inboxColumns`；逾時 `inboxColumnsTimeoutMs` 預設 5000。

- `columns()`：欄位代號與型別（`TEXT`／`DATE`），啟動時讀一次。代號與內建欄位相同或重複 → 啟動失敗。
- `resolve(cases, viewer)`：一次給整批案件。`title` 是案件上存的標題。回 `Map<instanceId, { [key]: value }>`；`DATE` 是 `YYYY-MM-DD`，格式不對當空值並記 log（只記欄位代號與數量，不記值）。
- 順序：先套內建欄位的篩選，剩下的才交給宿主解析，再套宿主欄位的篩選與排序。只有用宿主欄位排序或搜尋時才解析全部剩下的案件，否則只解析當頁。
- 失敗（丟錯、逾時、回傳不是 `Map`）：用宿主欄位排序或搜尋 → 503；否則清單照常回、宿主欄位空白並標 `hostColumnsUnavailable`。**掛點壞掉不能讓人簽不了單。** 原因不回給前端；log 只記錯誤的類別名、`code`（形狀像代碼時）、案件數與 stack 的 `at` 行。錯誤的 message、`cause`、`detail` 一律不記：它們可能引用表單內容（例如資料庫把拒收的值寫進訊息）。逾時的訊息是 BPM 自己的，照記。申請人姓名讀不到時的 log 同此。

### 2.1 筆數上限

需要解析全部時，內建篩選後超過 2,000 筆回 400（`BPM_INBOX_HOST_COLUMN_LIMIT_EXCEEDED`），請使用者先用其他條件縮小範圍。**不默默截斷**：截斷會讓最舊的單消失，正好是這個功能要解決的事。只用內建欄位時沒有上限。

---

## 3. 到關時間

`arrivedAt` 是 `slaStartedAt ?? createdAt`：依序簽輪到下一位時引擎會寫 `slaStartedAt`。

**轉簽不重新起算。** 轉簽會建立一張新任務，新任務沿用被轉走那張任務的到關時間，連續轉簽一路追到最前面；等了很久的單不會因為換人就排到後面。

- 兩張任務之間沒有欄位相連，連結在新任務的 `TASK_CREATED` 歷程 `payload.transferredFromTaskId`。
- 只對 `delegationChain` 非空、且自己沒有 `slaStartedAt` 的任務追查；歷程查一次、來源任務查一次，追幾層都一樣。
- 遇到有 `slaStartedAt` 的任務就停（那一輪是從那時開始）。找不到連結或來源任務就停在最後找到的那一張（第一步就找不到時即自己的時間）。有防循環。
- 不受影響：管理員改派（原地搬動）、合議關卡的席位轉移（同一張任務）。
- 這段收在單一函式 `readTransferCarriedArrivals`；拿掉呼叫即回到「轉簽重算」。

---

## 4. 案件標題函式搬到 shared

伺服器要用案件標題排序與搜尋，必須和畫面組出同一個字串，因此 `readApprovalInstanceCaseTitle`、`isFormDataCaseTitle`、`readFormDataCaseTitle` 搬到 `@rytass/bpm-core-shared`，參數改成結構型別；`@rytass/bpm-core-client` 照舊轉出。

---

## 5. 畫面設定

`InboxView` 加選用 prop `pendingList`（`columns`、`searchFields`、`defaultSort`、`overflow`），只影響「待簽核」分頁。

- **沒給就完全照舊**：同樣的 `listInboxTasksPage` 加逐筆讀案件、同樣的畫面。新行為要 host 明確開啟，也不要求舊版伺服器有新查詢。
- 有給時改用 client 的 `readInboxTaskPage`，不再逐筆讀案件。排序或篩選變動回第 1 頁；文字輸入停 400ms 才送出，輸入法組字中不計時，組字結束才開始；只有最後一次請求能寫入畫面。
- 欄位分三種：`builtIn`（內建代號，有預設標題）、`host`（宿主代號，標題由使用端給）、`task`（節點、狀態、補填、期限，來自任務本身，不能排序搜尋）。設定是純資料，不收 render 函式。
- 排序點欄位標題（升冪、降冪、回預設）。有可排序的欄位沒有標題可點時（寬度小於 680px 的卡片，或該欄被收進展開列）另給下拉，與標題共用同一個排序狀態；都點得到時不顯示。卡片標題固定用案件標題，所以卡片的欄位順序把它排第一。
- `overflow` 決定 680px 以上放不下時怎麼辦。預設 `collapse`：依 `priority` 收進展開列。`scroll`：給需要在常見桌機寬度看到全部欄位的使用端，不收合、沒有展開列，表格在自己裡面橫向捲動，操作欄固定在右邊，欄位可用 `fixed: 'start'` 固定在左邊。
  - `scroll` 直接用 Mezzanine `Table`，不經 `BPMResponsiveTable`：後者會收欄，而且每欄都有寬度時會拿掉第一欄的寬度。
  - `scroll` 下每欄都有寬度（`caseTitle` 預設 240px）：固定欄的位移只算宣告的寬度，沒寬度的欄在寬度不足時也可能被壓到看不見。表格比欄寬總和寬時，多出的寬度由瀏覽器分給各欄。
- 徽章用 `openCount`，分頁器用 `totalCount`。
- 三個錯誤代碼換成看得懂的句子；`hostColumnsUnavailable`、`initiatorNamesUnavailable` 各顯示一行提示，清單照常可用。
- 沒有值的欄位顯示 `-`，和其他清單一致。

---

## 6. 已知限制

- 「沒有逐筆查詢」不含申請人姓名快取的寫入。快取過期（或還沒有）時，既有的 `IdentityService.resolveMembers` 會替每位不同的申請人各寫一次 `member_metadata_cache`；用姓名排序或搜尋時，範圍是全部待簽的申請人。
- 畫面的預設排序用宿主欄位時，宿主欄位讀不到清單就打不開（503），`defaultSort` 應使用內建欄位。
- `pendingList` 要在第一次 render 就給；之後才給的話，`defaultSort` 不會套用。

---

## 7. 不做

- 另外兩個分頁（已處理未結束、歷史簽核記錄）加同樣的欄位。
- 記住上次的搜尋條件、匯出、批次簽核。
- 把宿主欄位值存進案件（舊案件會是空白，簽核中途改表單也會過期）。
