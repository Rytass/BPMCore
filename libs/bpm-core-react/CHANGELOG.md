## 0.35.1 (2027-01-02)

### 🚀 Features

- **database:** warn at startup about migrations that were not run ([abe677d9](https://github.com/Rytass/BPMCore/commit/abe677d9))
- **workflow-engine:** read many approval cases in one call ([5d42e0c7](https://github.com/Rytass/BPMCore/commit/5d42e0c7))
- **workflow:** let a signer move an open stage to a peer stage ([efb375b4](https://github.com/Rytass/BPMCore/commit/efb375b4))
- **form:** let a data source option link to the page it stands for ([f60f5350](https://github.com/Rytass/BPMCore/commit/f60f5350))
- **form:** add a static text field that shows text and links but holds no value ([08b5f5f5](https://github.com/Rytass/BPMCore/commit/08b5f5f5))

### 🩹 Fixes

- **delegation:** refuse impossible dates and harden the picker read ([d749f48f](https://github.com/Rytass/BPMCore/commit/d749f48f))
- **delegation:** refuse half-filled dates and confirm before revoking ([d4fb0834](https://github.com/Rytass/BPMCore/commit/d4fb0834))
- **template:** never start a webhook expression from a static text field ([c08c544c](https://github.com/Rytass/BPMCore/commit/c08c544c))
- **workflow-engine:** skip a moved-off stage when reading earlier signers ([13475b98](https://github.com/Rytass/BPMCore/commit/13475b98))
- **workflow:** refuse static text fields in a stage move ([821b33f9](https://github.com/Rytass/BPMCore/commit/821b33f9))
- **workflow:** judge publish checks over the routes moves can take ([d086a75d](https://github.com/Rytass/BPMCore/commit/d086a75d))
- **workflow:** keep a moved case consistent after the stage it moved to ([0312036a](https://github.com/Rytass/BPMCore/commit/0312036a))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang
- Luca

## 0.35.0 (2026-12-28)

### 🚀 Features

- **workflow:** tell the customFields resolver when a submission is only previewed ([eca9fcd1](https://github.com/Rytass/BPMCore/commit/eca9fcd1))
- **workflow:** make reusable comments opt-in ([a58447f0](https://github.com/Rytass/BPMCore/commit/a58447f0))
- **workflow-engine:** let an approver keep the seat when the delegate is excluded ([6b978d73](https://github.com/Rytass/BPMCore/commit/6b978d73))
- **workflow:** make launch form drafts opt-in ([3be03e20](https://github.com/Rytass/BPMCore/commit/3be03e20))
- **workflow-engine:** let the host turn off the delegate grade check ([91fe911d](https://github.com/Rytass/BPMCore/commit/91fe911d))
- **workflow:** keep a draft of the launch form ([845618bc](https://github.com/Rytass/BPMCore/commit/845618bc))
- **workflow:** let applicants preview the approvers before submitting ([cb09d6bd](https://github.com/Rytass/BPMCore/commit/cb09d6bd))
- **comment-phrase:** let members keep their own reusable approval comments ([ca7d15b5](https://github.com/Rytass/BPMCore/commit/ca7d15b5))
- **form:** build the case title from chosen fields ([7ff9db80](https://github.com/Rytass/BPMCore/commit/7ff9db80))
- **form:** allow long-text columns in table fields ([0ad201c3](https://github.com/Rytass/BPMCore/commit/0ad201c3))
- **react:** choose who signs first in the pre-approval window ([06a892e4](https://github.com/Rytass/BPMCore/commit/06a892e4))
- **client:** request a pre-approval that goes first ([113acdb4](https://github.com/Rytass/BPMCore/commit/113acdb4))
- **designer:** shorten long value lists on condition lines ([b4bc3dbf](https://github.com/Rytass/BPMCore/commit/b4bc3dbf))
- **workflow:** compare an org unit field with org units in conditions ([a70dc101](https://github.com/Rytass/BPMCore/commit/a70dc101))

### 🩹 Fixes

- **workflow-engine:** find org units in a field filter under either spelling ([27c5c2a9](https://github.com/Rytass/BPMCore/commit/27c5c2a9))
- **workflow-engine:** skip for an earlier signer who delegated to the applicant ([28704dfa](https://github.com/Rytass/BPMCore/commit/28704dfa))
- **react:** confirm before deleting a reusable comment ([e784c726](https://github.com/Rytass/BPMCore/commit/e784c726))
- **workflow-engine:** do not keep a reassigned seat for someone now kept out ([e0e7ee7f](https://github.com/Rytass/BPMCore/commit/e0e7ee7f))
- **instances:** show no member ids in the approver preview and shorten its wording ([abd8a0e3](https://github.com/Rytass/BPMCore/commit/abd8a0e3))
- **workflow:** preview approvers with the title the submission will carry ([19b8e97b](https://github.com/Rytass/BPMCore/commit/19b8e97b))
- **workflow-engine:** return the seat of a submitter who delegated to the applicant ([7cf15cb7](https://github.com/Rytass/BPMCore/commit/7cf15cb7))
- **form:** drop the rule explanation under the case title setting ([0d4b5c51](https://github.com/Rytass/BPMCore/commit/0d4b5c51))
- **assistant:** tell the assistant about the case title setting ([b05cc936](https://github.com/Rytass/BPMCore/commit/b05cc936))
- **form:** name data-source options in composed case titles ([bdb8c060](https://github.com/Rytass/BPMCore/commit/bdb8c060))
- **form:** show the lines of a read-only long-text cell ([ca4217a6](https://github.com/Rytass/BPMCore/commit/ca4217a6))
- **adhoc:** read the held member on its own so an older server keeps answering ([37f44a47](https://github.com/Rytass/BPMCore/commit/37f44a47))
- **react:** shorten the launch form draft notices to their state ([f8cf88ed](https://github.com/Rytass/BPMCore/commit/f8cf88ed))
- **notification:** name the recipient as the holder in SLA notices ([3cbb79e6](https://github.com/Rytass/BPMCore/commit/3cbb79e6))
- **react:** show the launch form when the draft lookup stalls ([cb3409ab](https://github.com/Rytass/BPMCore/commit/cb3409ab))
- **workflow:** call a preview stage unknown when expression time runs out ([6d761f5a](https://github.com/Rytass/BPMCore/commit/6d761f5a))
- **workflow:** keep a draft saved elsewhere when one is submitted ([d79e2709](https://github.com/Rytass/BPMCore/commit/d79e2709))
- **form:** only allow unfilled or hidden fields to be missing from a composed title ([1e119755](https://github.com/Rytass/BPMCore/commit/1e119755))
- **workflow:** tell a route the engine refuses from one still to be decided ([18855fe8](https://github.com/Rytass/BPMCore/commit/18855fe8))
- **react:** confirm before discarding a launch form draft ([3801cd1b](https://github.com/Rytass/BPMCore/commit/3801cd1b))
- **notification:** auto-approve a task that several members sign only once ([6129910a](https://github.com/Rytass/BPMCore/commit/6129910a))
- **workflow-engine:** store org unit form values the way the directory spells them ([c60e47c1](https://github.com/Rytass/BPMCore/commit/c60e47c1))
- **react:** keep a late draft answer off the next launch form ([acbd0a29](https://github.com/Rytass/BPMCore/commit/acbd0a29))
- **workflow:** do not name approvers the preview cannot be sure of ([769fd4e6](https://github.com/Rytass/BPMCore/commit/769fd4e6))
- **react:** shorten long reusable comments in the picker ([304638bc](https://github.com/Rytass/BPMCore/commit/304638bc))
- **form:** keep composed case titles after later fills and assistant undo ([7375b737](https://github.com/Rytass/BPMCore/commit/7375b737))
- **workflow:** check the org units a condition keeps, not only new ones ([165662c6](https://github.com/Rytass/BPMCore/commit/165662c6))
- **designer:** never show an org unit id in a condition ([22211ced](https://github.com/Rytass/BPMCore/commit/22211ced))
- **notification:** skip an escalation to any manager who has a seat ([80802088](https://github.com/Rytass/BPMCore/commit/80802088))
- **notification:** escalate a task that several members sign only once ([ce7c4422](https://github.com/Rytass/BPMCore/commit/ce7c4422))
- **workflow-engine:** keep a reopened pre-approval a pre-approval ([3c49a6e9](https://github.com/Rytass/BPMCore/commit/3c49a6e9))
- **workflow-engine:** record that a pre-approval handed the stage back ([c25462a8](https://github.com/Rytass/BPMCore/commit/c25462a8))
- **react:** refuse a pre-approval that waits for nobody else ([1f56c26f](https://github.com/Rytass/BPMCore/commit/1f56c26f))
- **workflow-engine:** pause the SLA while a pre-approval holds its requester ([d6d19308](https://github.com/Rytass/BPMCore/commit/d6d19308))
- **workflow:** drop a leftover value when its condition field is gone ([caedad33](https://github.com/Rytass/BPMCore/commit/caedad33))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.34.0 (2026-12-26)

### 🚀 Features

- **workflow:** add a contains-any condition for multiple-selection fields ([0af44e23](https://github.com/Rytass/BPMCore/commit/0af44e23))
- **workflow:** let an optional member field name an approver ([7db15c39](https://github.com/Rytass/BPMCore/commit/7db15c39))
- **workflow:** let the applicant be an approver or notify recipient ([d09c142a](https://github.com/Rytass/BPMCore/commit/d09c142a))

### 🩹 Fixes

- **designer:** drop the hint under the applicant source ([fe99ed69](https://github.com/Rytass/BPMCore/commit/fe99ed69))
- **workflow:** refuse a contains-any list that would become another condition ([4d910f37](https://github.com/Rytass/BPMCore/commit/4d910f37))
- **workflow:** refuse a filled-in condition that cannot guard its field ([3c0dfecf](https://github.com/Rytass/BPMCore/commit/3c0dfecf))
- **designer:** name the stage when the applicant is approver and excluded ([dd5ccdb5](https://github.com/Rytass/BPMCore/commit/dd5ccdb5))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.33.0 (2026-12-25)

### 🚀 Features

- **workflow-engine:** export the template viewer grant reader ([9e081073](https://github.com/Rytass/BPMCore/commit/9e081073))
- **react:** set who may view a template's cases in the designer ([38bc9885](https://github.com/Rytass/BPMCore/commit/38bc9885))
- **client:** add the template viewer grant API ([18b7e237](https://github.com/Rytass/BPMCore/commit/18b7e237))
- **workflow-engine:** administer template viewer grants ([004ccbbd](https://github.com/Rytass/BPMCore/commit/004ccbbd))
- **workflow-engine:** switch viewer grants on in the case queries ([6ff33e25](https://github.com/Rytass/BPMCore/commit/6ff33e25))
- **attachment:** let template viewer grants open case attachments ([00e8b89a](https://github.com/Rytass/BPMCore/commit/00e8b89a))
- **workflow-engine:** let template viewer grants open cases to read ([aa510898](https://github.com/Rytass/BPMCore/commit/aa510898))
- **template:** add the table of template viewer grants ([fcb40464](https://github.com/Rytass/BPMCore/commit/fcb40464))

### 🩹 Fixes

- **react:** keep only the safety warnings in the viewer grant section ([a377d064](https://github.com/Rytass/BPMCore/commit/a377d064))
- **attachment:** fail the list when a permission read fails ([3b9b4e22](https://github.com/Rytass/BPMCore/commit/3b9b4e22))
- **designer:** accept a condition stored as structured fields only ([13c23dba](https://github.com/Rytass/BPMCore/commit/13c23dba))
- ⚠️  **bpm-core:** require typeorm 0.3.25 or later ([4b5596b2](https://github.com/Rytass/BPMCore/commit/4b5596b2))
- keep hosts of 0.32 working with template viewer grants ([81367702](https://github.com/Rytass/BPMCore/commit/81367702))
- **react:** tell the designer assistant about the viewer grant section ([ce40c036](https://github.com/Rytass/BPMCore/commit/ce40c036))
- **react:** ignore a late answer of an older viewer grant list read ([e7dad7f1](https://github.com/Rytass/BPMCore/commit/e7dad7f1))
- **react:** retry a failed viewer grant count and show the list loading ([9570e2fa](https://github.com/Rytass/BPMCore/commit/9570e2fa))
- **react:** retry failed viewer grant reads and keep entries removable ([ae15072b](https://github.com/Rytass/BPMCore/commit/ae15072b))

### ⚠️  Breaking Changes

- **bpm-core:** require typeorm 0.3.25 or later  ([4b5596b2](https://github.com/Rytass/BPMCore/commit/4b5596b2))
  @rytass/bpm-core-nestjs-module requires typeorm >=0.3.25
  (previously >=0.3.0). A host on an earlier 0.3 release must upgrade TypeORM
  first.

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.32.0 (2026-12-24)

### 🚀 Features

- **notification:** ask the API whether it sends email ([1e4f830d](https://github.com/Rytass/BPMCore/commit/1e4f830d))
- **designer:** offer only the SLA timeout actions the host runs ([51efe278](https://github.com/Rytass/BPMCore/commit/51efe278))
- **workflow:** let the host refuse a signer recall ([178821aa](https://github.com/Rytass/BPMCore/commit/178821aa))
- **notification:** edit quiet hours and hide email settings when off ([98e8cb88](https://github.com/Rytass/BPMCore/commit/98e8cb88))
- **bpm-core-react:** join tasks and history into one foldable section ([6a84d424](https://github.com/Rytass/BPMCore/commit/6a84d424))
- **notification:** tell applicants when their case is rejected ([ad7fa76b](https://github.com/Rytass/BPMCore/commit/ad7fa76b))
- **designer:** add extra end nodes on gateway branches ([f1bd1fb9](https://github.com/Rytass/BPMCore/commit/f1bd1fb9))
- **form:** show field descriptions to people filling in the form ([b2e85bf1](https://github.com/Rytass/BPMCore/commit/b2e85bf1))
- **designer:** expose flow settings that had no control ([562d2dba](https://github.com/Rytass/BPMCore/commit/562d2dba))
- **form:** set table list display and file types in the form builder ([38a52427](https://github.com/Rytass/BPMCore/commit/38a52427))

### 🩹 Fixes

- **designer:** mark timeout actions the API has off instead of hiding them ([ed29587f](https://github.com/Rytass/BPMCore/commit/ed29587f))
- **notification:** keep the settings page working on every host ([3028fcfe](https://github.com/Rytass/BPMCore/commit/3028fcfe))
- **instances:** say a case was not found in words and draw the PDF toolbar icons ([#160](https://github.com/Rytass/BPMCore/issues/160), [#159](https://github.com/Rytass/BPMCore/issues/159))
- **react:** stop search fields from dropping the last keystrokes ([62b44f90](https://github.com/Rytass/BPMCore/commit/62b44f90))
- **designer:** name connections by their nodes instead of ids ([724aa8f8](https://github.com/Rytass/BPMCore/commit/724aa8f8))
- **bpm-core-react:** name signers and let each instance read fail on its own ([49efaf09](https://github.com/Rytass/BPMCore/commit/49efaf09))
- **bpm-core:** say in Chinese that a task was already dealt with and reload ([46cc39ad](https://github.com/Rytass/BPMCore/commit/46cc39ad))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.31.0 (2026-12-23)

### 🚀 Features

- **inbox:** search the pending list by case number ([9658ec9c](https://github.com/Rytass/BPMCore/commit/9658ec9c))
- **react:** offer the case number as a pending list column ([ef6386bf](https://github.com/Rytass/BPMCore/commit/ef6386bf))
- **organization:** run every organization write in a transaction and let the host hook in ([e987c664](https://github.com/Rytass/BPMCore/commit/e987c664))
- **workflow-engine:** let a notify node read an optional member field ([026c1cbe](https://github.com/Rytass/BPMCore/commit/026c1cbe))
- **react:** show the case number on the case lists ([2280cb5a](https://github.com/Rytass/BPMCore/commit/2280cb5a))
- **react:** show stages skipped for the people picked in the form ([667c6e57](https://github.com/Rytass/BPMCore/commit/667c6e57))
- **react:** edit excludeFormMembers in the designer ([ba4d387a](https://github.com/Rytass/BPMCore/commit/ba4d387a))
- **react:** label the exclude-form-members assistant tool ([ee525050](https://github.com/Rytass/BPMCore/commit/ee525050))
- **react:** let the applicant copy a case and launch it again ([b70d69c5](https://github.com/Rytass/BPMCore/commit/b70d69c5))
- **react:** pre-fill the launch page from an earlier case ([ff1f3f7a](https://github.com/Rytass/BPMCore/commit/ff1f3f7a))
- **react:** work out what a new case takes over from an earlier one ([a063cd13](https://github.com/Rytass/BPMCore/commit/a063cd13))
- **organization:** add a member search box to the membership list ([74416a10](https://github.com/Rytass/BPMCore/commit/74416a10))
- **react:** let the inbox table scroll instead of folding columns ([32a257fe](https://github.com/Rytass/BPMCore/commit/32a257fe))
- **react:** let the inbox choose its columns, search and sort ([30b27b52](https://github.com/Rytass/BPMCore/commit/30b27b52))
- **client:** add the inbox page query ([295cc1ea](https://github.com/Rytass/BPMCore/commit/295cc1ea))
- **workflow-engine:** add the inbox page query with host columns ([ef4cddc3](https://github.com/Rytass/BPMCore/commit/ef4cddc3))
- **workflow-engine:** add the rules of the inbox page ([2477022e](https://github.com/Rytass/BPMCore/commit/2477022e))

### 🩹 Fixes

- **webhook:** tell the full case id from the short one and hint the version field ([3a19c464](https://github.com/Rytass/BPMCore/commit/3a19c464))
- **search:** name what the case search really matches ([07713043](https://github.com/Rytass/BPMCore/commit/07713043))
- **inbox:** clear a list's error when that list is read again ([c6af3fdb](https://github.com/Rytass/BPMCore/commit/c6af3fdb))
- **organization:** refuse a tree draft that closes a cycle and re-check rules under the lock ([1f5c5007](https://github.com/Rytass/BPMCore/commit/1f5c5007))
- **organization:** run org unit writes in turn and re-read rows under the lock ([0c953299](https://github.com/Rytass/BPMCore/commit/0c953299))
- **organization:** lock an org unit while it is deleted or assigned ([50872c3c](https://github.com/Rytass/BPMCore/commit/50872c3c))
- **organization:** lock a position while it is deleted or assigned ([bb752fe9](https://github.com/Rytass/BPMCore/commit/bb752fe9))
- **react:** wrap long messages above the template designer tabs ([93b1f685](https://github.com/Rytass/BPMCore/commit/93b1f685))
- **dev:** keep the supervisor socket reachable from deep worktrees ([3d096dfd](https://github.com/Rytass/BPMCore/commit/3d096dfd))
- **react:** keep dialogs and case tables inside narrow screens ([346ef4fe](https://github.com/Rytass/BPMCore/commit/346ef4fe))
- **sla:** escalate past managers a stage keeps out, and record waived chain seats ([ccc3e797](https://github.com/Rytass/BPMCore/commit/ccc3e797))
- **organization:** keep the write hook on the caller's transaction ([67c36b8e](https://github.com/Rytass/BPMCore/commit/67c36b8e))
- **template:** align the form exclusion default and warn where its manager is looked up ([b2031bcf](https://github.com/Rytass/BPMCore/commit/b2031bcf))
- **workflow-engine:** apply whenEmpty when a form pick empties a manager chain's top seat ([4af72080](https://github.com/Rytass/BPMCore/commit/4af72080))
- **inbox:** do not show the server's English errors in the pending list ([21289138](https://github.com/Rytass/BPMCore/commit/21289138))
- **template:** refuse a notify node that reads a member field before it is filled ([c824fd6a](https://github.com/Rytass/BPMCore/commit/c824fd6a))
- **react:** keep the exclude-form-members labels on one line ([ac292868](https://github.com/Rytass/BPMCore/commit/ac292868))
- **react:** name the stage in the excluded approver source issue ([d32a82df](https://github.com/Rytass/BPMCore/commit/d32a82df))
- **react:** show the excluded approver source hint in the designer ([3d73fc40](https://github.com/Rytass/BPMCore/commit/3d73fc40))
- **react:** word the refill notice of a copied case for every cause ([5ab460eb](https://github.com/Rytass/BPMCore/commit/5ab460eb))
- **react:** copy only what the applicant entered into a new case ([682bd35d](https://github.com/Rytass/BPMCore/commit/682bd35d))
- **react:** build the copy link when caseCopy is called detached ([447af2f7](https://github.com/Rytass/BPMCore/commit/447af2f7))
- **organization:** keep the four membership filters readable on narrow pages ([60a2a586](https://github.com/Rytass/BPMCore/commit/60a2a586))
- **react:** empty the date range when the inbox search is cleared ([815e1418](https://github.com/Rytass/BPMCore/commit/815e1418))
- **workflow-engine:** limit what one inbox page request may send ([c85295f1](https://github.com/Rytass/BPMCore/commit/c85295f1))
- **workflow-engine:** give up on applicant names after the inbox timeout ([bcf7e4b7](https://github.com/Rytass/BPMCore/commit/bcf7e4b7))
- **workflow-engine:** keep foreign error text out of the inbox logs ([4d0dd86e](https://github.com/Rytass/BPMCore/commit/4d0dd86e))
- **react:** offer the inbox sort dropdown for folded columns ([7ba78829](https://github.com/Rytass/BPMCore/commit/7ba78829))
- **react:** wait for the input method before searching the inbox ([1a0df73a](https://github.com/Rytass/BPMCore/commit/1a0df73a))

### 🔥 Performance

- read the rows of a list in one request instead of one per row ([e2ba175a](https://github.com/Rytass/BPMCore/commit/e2ba175a))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.30.1 (2026-12-22)

### 🚀 Features

- **workflow-engine:** let a POSITION stage keep to the submission scope ([aa5246b0](https://github.com/Rytass/BPMCore/commit/aa5246b0))

### 🩹 Fixes

- **designer:** keep the submission scope limit in step with the host and the assistant ([b3036ecc](https://github.com/Rytass/BPMCore/commit/b3036ecc))
- **designer:** line the basics tab up with the other tabs ([e6a3013e](https://github.com/Rytass/BPMCore/commit/e6a3013e))
- **designer:** line the tab content up with the page header ([93dcf908](https://github.com/Rytass/BPMCore/commit/93dcf908))
- **designer:** show the save-blocking issue only on the tab that can fix it ([07186308](https://github.com/Rytass/BPMCore/commit/07186308))
- **designer:** shorten the stage exception setting names ([bcd7823c](https://github.com/Rytass/BPMCore/commit/bcd7823c))
- **designer:** keep the approver source segment at its own width ([d661301d](https://github.com/Rytass/BPMCore/commit/d661301d))
- **form:** align toggles with their labels and keep labels on one line ([bf8df785](https://github.com/Rytass/BPMCore/commit/bf8df785))
- **workflow-engine:** refuse a scope-limited POSITION stage on a case without a scope ([1a333197](https://github.com/Rytass/BPMCore/commit/1a333197))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Luca

## 0.30.0 (2026-12-18)

### 🚀 Features

- **bpm-core-react:** read the supplement upload size limit from the client configuration ([8e22ccfd](https://github.com/Rytass/BPMCore/commit/8e22ccfd))

### 🩹 Fixes

- **react:** show a dash in empty read-only fields ([e96bfaa9](https://github.com/Rytass/BPMCore/commit/e96bfaa9))
- **react:** cap a read-only multi-line text value at 8 rows ([80002c44](https://github.com/Rytass/BPMCore/commit/80002c44))
- **react:** let the membership filters search and scroll their options ([449d1937](https://github.com/Rytass/BPMCore/commit/449d1937))
- **react:** leave empty read-only fields blank instead of showing a placeholder ([0a3a9621](https://github.com/Rytass/BPMCore/commit/0a3a9621))
- **react:** keep line breaks in a read-only text field ([2acb0d82](https://github.com/Rytass/BPMCore/commit/2acb0d82))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.29.0 (2026-12-17)

### 🚀 Features

- **designer:** show the AI assistant panel as a full-screen sheet on phones ([e702bb8f](https://github.com/Rytass/BPMCore/commit/e702bb8f))
- **designer:** make the flow canvas and form field order usable by touch ([fe7c5757](https://github.com/Rytass/BPMCore/commit/fe7c5757))
- **designer:** fit the template designer to narrow widths ([471cce15](https://github.com/Rytass/BPMCore/commit/471cce15))
- **dialogs:** show edit dialogs full screen on phones ([4b569cba](https://github.com/Rytass/BPMCore/commit/4b569cba))
- **responsive:** add compact viewport and coarse pointer hooks and a fit-drawer class ([c0e014a9](https://github.com/Rytass/BPMCore/commit/c0e014a9))
- **instances:** show the launchable template list as responsive cards on phones ([ee2eec68](https://github.com/Rytass/BPMCore/commit/ee2eec68))
- **responsive:** stack filter bars into one column in compact containers ([c99c3f26](https://github.com/Rytass/BPMCore/commit/c99c3f26))
- **instances:** sticky bottom action bar for approvers on narrow pages ([4a4664b4](https://github.com/Rytass/BPMCore/commit/4a4664b4))
- **instances:** use responsive tables in case detail sections ([8df0952e](https://github.com/Rytass/BPMCore/commit/8df0952e))
- **responsive:** let BPMResponsiveTable measure its own wrapper ([d9131764](https://github.com/Rytass/BPMCore/commit/d9131764))
- **dashboard:** wrap metric cards to two then one column in narrow containers ([97c2df67](https://github.com/Rytass/BPMCore/commit/97c2df67))
- **responsive:** render lists with BPMResponsiveTable on every list page ([9673553d](https://github.com/Rytass/BPMCore/commit/9673553d))
- **responsive:** add BPMResponsiveTable with a card list below 680px ([5d37ccdb](https://github.com/Rytass/BPMCore/commit/5d37ccdb))
- **responsive:** fit table columns to the measured container width ([e776845b](https://github.com/Rytass/BPMCore/commit/e776845b))
- **admin:** responsive columns for org, user and stuck-instance tables ([2481d514](https://github.com/Rytass/BPMCore/commit/2481d514))
- **templates:** responsive columns for template and category lists ([08593822](https://github.com/Rytass/BPMCore/commit/08593822))
- **delegations:** responsive columns for personal, admin and webhook lists ([525c7981](https://github.com/Rytass/BPMCore/commit/525c7981))
- **inbox:** responsive columns and page actions for approval lists ([e3d32f52](https://github.com/Rytass/BPMCore/commit/e3d32f52))
- **responsive:** add BPMPageActions and row action overflow ([c1c54e9c](https://github.com/Rytass/BPMCore/commit/c1c54e9c))
- **responsive:** add useResponsiveColumns with column priorities ([331039cd](https://github.com/Rytass/BPMCore/commit/331039cd))
- **react:** mount BPMPageContainer on dashboard and instance list pages ([f38eb0ab](https://github.com/Rytass/BPMCore/commit/f38eb0ab))
- **react:** responsive breakpoints, useContainerTier and page container ([93cb3421](https://github.com/Rytass/BPMCore/commit/93cb3421))
- **designer:** let the assistant set recall, supplement attachments and manager org scope ([5aa7a699](https://github.com/Rytass/BPMCore/commit/5aa7a699))
- **designer:** let the assistant set a node's entry condition ([62ea557b](https://github.com/Rytass/BPMCore/commit/62ea557b))
- **designer:** let the assistant set a stage's return rules ([b404b1fb](https://github.com/Rytass/BPMCore/commit/b404b1fb))
- **designer:** let the assistant save the draft with a save_draft tool ([ba9867aa](https://github.com/Rytass/BPMCore/commit/ba9867aa))
- **react:** one-line designer labels with tooltips instead of grey hints ([0a552b13](https://github.com/Rytass/BPMCore/commit/0a552b13))
- **react:** choose the manager search scope in the designer and on the launch page ([962c1383](https://github.com/Rytass/BPMCore/commit/962c1383))
- **react:** add info tooltip to BPMFormField labels ([858cdc3c](https://github.com/Rytass/BPMCore/commit/858cdc3c))

### 🩹 Fixes

- **instances:** fix the case action bar to the viewport ([5e62ab47](https://github.com/Rytass/BPMCore/commit/5e62ab47))
- **designer:** keep the properties panel on laptops and refit the flow ([f625eef6](https://github.com/Rytass/BPMCore/commit/f625eef6))
- **forms:** spread the field library over the row when it wraps ([07a440d3](https://github.com/Rytass/BPMCore/commit/07a440d3))
- **responsive:** measure elements that mount after the component ([75070922](https://github.com/Rytass/BPMCore/commit/75070922))
- **settings:** lay the notification filters out as a wrapping grid on narrow containers ([713df91d](https://github.com/Rytass/BPMCore/commit/713df91d))
- **instances:** use the bottom action bar on tablet widths too ([d5194a6d](https://github.com/Rytass/BPMCore/commit/d5194a6d))
- **responsive:** even out card values and drop empty card lines ([d4e24a0d](https://github.com/Rytass/BPMCore/commit/d4e24a0d))
- **settings:** wrap the notification filters in narrow containers ([4675a2c2](https://github.com/Rytass/BPMCore/commit/4675a2c2))
- **responsive:** render BPMPageActions as the PageHeader ([83955ea2](https://github.com/Rytass/BPMCore/commit/83955ea2))
- **admin-orgs:** wrap the membership filters in narrow containers ([e2437b06](https://github.com/Rytass/BPMCore/commit/e2437b06))
- **react:** show an empty case list once, in the table ([916ed897](https://github.com/Rytass/BPMCore/commit/916ed897))
- **react:** measure the container tier in one box model ([28e55355](https://github.com/Rytass/BPMCore/commit/28e55355))
- **designer:** keep the publish warning inside its column at 1280px ([9a4530b0](https://github.com/Rytass/BPMCore/commit/9a4530b0))
- **settings:** stop the notification filters overlapping at 1280px ([d2b2c47e](https://github.com/Rytass/BPMCore/commit/d2b2c47e))
- **admin:** fit the org tables inside a 1280px screen ([4b5b6570](https://github.com/Rytass/BPMCore/commit/4b5b6570))
- **delegations:** fit the delegation table inside a 1280px screen ([3234bf1a](https://github.com/Rytass/BPMCore/commit/3234bf1a))
- **react:** let the case title column absorb the width of instance lists ([32d800c4](https://github.com/Rytass/BPMCore/commit/32d800c4))
- **template:** clear description on null and skip no-op template updates ([c16e0847](https://github.com/Rytass/BPMCore/commit/c16e0847))
- **designer:** show tool refusals to the author without tool names ([434925ba](https://github.com/Rytass/BPMCore/commit/434925ba))
- **designer:** give the embedded drawer the flow-only prompt and tools ([5270b09a](https://github.com/Rytass/BPMCore/commit/5270b09a))
- **designer:** let list_positions report the position level ([80d4652d](https://github.com/Rytass/BPMCore/commit/80d4652d))
- **designer:** align the assistant's rules and tool descriptions with the workspace ([917f2fd4](https://github.com/Rytass/BPMCore/commit/917f2fd4))
- **designer:** drop the dry run's caption ([264f204b](https://github.com/Rytass/BPMCore/commit/264f204b))
- **form-builder:** keep a field card's placeholder on one line ([01db6cdc](https://github.com/Rytass/BPMCore/commit/01db6cdc))
- **designer:** keep inspector labels on one line ([d04d6769](https://github.com/Rytass/BPMCore/commit/d04d6769))
- **react:** let the template description span the info section ([fc637f6d](https://github.com/Rytass/BPMCore/commit/fc637f6d))
- **react:** keep the field toolbar off the label and show plain hints as tooltips ([ff7381ad](https://github.com/Rytass/BPMCore/commit/ff7381ad))
- **react:** stack the create-template modal fields and equalise its cards ([2da043ed](https://github.com/Rytass/BPMCore/commit/2da043ed))
- **react:** trim case detail modal explanations ([08f7160c](https://github.com/Rytass/BPMCore/commit/08f7160c))
- **react:** trim hints in templates, delegations and notifications ([76118781](https://github.com/Rytass/BPMCore/commit/76118781))
- **react:** trim admin page hints and move rules to tooltips ([88d36720](https://github.com/Rytass/BPMCore/commit/88d36720))
- **react:** drop page descriptions on list and dashboard pages ([20cf6222](https://github.com/Rytass/BPMCore/commit/20cf6222))
- **react:** stop the dashboard metric cards overlapping at 1440px ([cd03cfa5](https://github.com/Rytass/BPMCore/commit/cd03cfa5))
- **react:** lay out the new-instance form by the template's widths ([97021990](https://github.com/Rytass/BPMCore/commit/97021990))
- **react:** line up form labels when a form mixes field widths ([c027fd0f](https://github.com/Rytass/BPMCore/commit/c027fd0f))
- **react:** size the delegation filter to its container ([f1c96f0b](https://github.com/Rytass/BPMCore/commit/f1c96f0b))
- **react:** drop the category filter's Search and Reset buttons ([9c2447cf](https://github.com/Rytass/BPMCore/commit/9c2447cf))
- **react:** keep the five dashboard metrics on one row at 1440px ([2532ccf2](https://github.com/Rytass/BPMCore/commit/2532ccf2))
- **react:** move webhook endpoint row actions into a menu ([5b43ae17](https://github.com/Rytass/BPMCore/commit/5b43ae17))
- **react:** show a position's update time in the shared datetime format ([1b74bd36](https://github.com/Rytass/BPMCore/commit/1b74bd36))
- **react:** fit list tables inside a 1440px workspace ([d0229d84](https://github.com/Rytass/BPMCore/commit/d0229d84))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.28.6 (2026-12-15)

### 🚀 Features

- **workflow-engine:** let the host decide whether a submission may carry a scope ([112eb0e2](https://github.com/Rytass/BPMCore/commit/112eb0e2))
- **workflow-engine:** let a submission limit which memberships find the managers ([c46b235b](https://github.com/Rytass/BPMCore/commit/c46b235b))

### 🩹 Fixes

- **client:** send an empty submission scope for the server to refuse ([04474e61](https://github.com/Rytass/BPMCore/commit/04474e61))
- **workflow-engine:** let a scoped manager walk climb above a narrow scope ([882250a0](https://github.com/Rytass/BPMCore/commit/882250a0))
- **workflow-engine:** count a membership in a retired unit inside a submission scope ([0c1df8db](https://github.com/Rytass/BPMCore/commit/0c1df8db))
- **react:** clear the submission scope when the instance page fails to load ([a0317e97](https://github.com/Rytass/BPMCore/commit/a0317e97))
- **client:** read a case's submission scope in a query of its own ([04cc92cc](https://github.com/Rytass/BPMCore/commit/04cc92cc))
- **workflow-engine:** keep a scoped case limited when its scope units are gone ([961bba1b](https://github.com/Rytass/BPMCore/commit/961bba1b))
- **workflow-engine:** match a submission scope sent in uppercase ([148c87ff](https://github.com/Rytass/BPMCore/commit/148c87ff))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Luca

## 0.28.5 (2026-12-14)

### 🚀 Features

- **react:** word the cannot-resubmit refusal and note the host switch in the designer ([96b7b096](https://github.com/Rytass/BPMCore/commit/96b7b096))
- **react:** offer the initiator a recall button and a designer switch for it ([cffaa655](https://github.com/Rytass/BPMCore/commit/cffaa655))

### 🩹 Fixes

- **react:** hide the recall buttons when the case cannot be reloaded ([475a8cdf](https://github.com/Rytass/BPMCore/commit/475a8cdf))
- **react:** keep the recall button usable after an error that is not a recall refusal ([92a0be05](https://github.com/Rytass/BPMCore/commit/92a0be05))
- **workflow-engine:** refuse an initiator recall on a deactivated template ([2fc32968](https://github.com/Rytass/BPMCore/commit/2fc32968))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.28.4 (2026-12-14)

### 🚀 Features

- **organization:** export the member selectable scope read for host searches ([ff3026ce](https://github.com/Rytass/BPMCore/commit/ff3026ce))
- **shared:** let the form assistant limit who a member field may pick ([abc2efa5](https://github.com/Rytass/BPMCore/commit/abc2efa5))
- **react:** limit who a member field may pick in the form designer ([d3fc322c](https://github.com/Rytass/BPMCore/commit/d3fc322c))
- **form:** lint selectableMembers in form schemas ([93769f20](https://github.com/Rytass/BPMCore/commit/93769f20))
- **react:** search only the allowed people in a limited member field ([94d6ed29](https://github.com/Rytass/BPMCore/commit/94d6ed29))
- **client:** pass a member field's selectable members to the member search ([42a8a9e7](https://github.com/Rytass/BPMCore/commit/42a8a9e7))
- **identity:** search only the members a member field allows ([4cfd2dd5](https://github.com/Rytass/BPMCore/commit/4cfd2dd5))
- **bpm-core:** refuse a member value outside its field's selectable members ([c6bf558f](https://github.com/Rytass/BPMCore/commit/c6bf558f))
- **shared:** let a member field limit who may be picked ([91960c65](https://github.com/Rytass/BPMCore/commit/91960c65))
- **react:** choose always read-only in the form designer ([20723035](https://github.com/Rytass/BPMCore/commit/20723035))
- **client:** lock a readonly field in the form renderer ([d75dd609](https://github.com/Rytass/BPMCore/commit/d75dd609))
- **form:** lint the readonly flag in form schemas ([067a611a](https://github.com/Rytass/BPMCore/commit/067a611a))
- **shared:** refuse readonly on a field an approver fills in ([8e1492f5](https://github.com/Rytass/BPMCore/commit/8e1492f5))
- **shared:** add an always read-only flag to form fields ([42974512](https://github.com/Rytass/BPMCore/commit/42974512))
- **react:** set date order, earliest date and row overlap in the form designer ([f0555328](https://github.com/Rytass/BPMCore/commit/f0555328))
- **shared:** keep date rules in step with renamed and removed fields and columns ([6384a8d5](https://github.com/Rytass/BPMCore/commit/6384a8d5))
- **react:** pass the organization's today to the form checks on submit, resubmit and fill ([02fd3e98](https://github.com/Rytass/BPMCore/commit/02fd3e98))
- **client:** check noOverlap, after and earliest before a form is submitted ([025efa77](https://github.com/Rytass/BPMCore/commit/025efa77))
- **bpm-core:** enforce form date rules on submit, resubmit and approver fill ([8f95f5b9](https://github.com/Rytass/BPMCore/commit/8f95f5b9))
- **shared:** let the form assistant set date rules and noOverlap ([f8d904b9](https://github.com/Rytass/BPMCore/commit/f8d904b9))
- **shared:** add noOverlap, after and earliest date rules for form fields ([ea86c322](https://github.com/Rytass/BPMCore/commit/ea86c322))

### 🩹 Fixes

- **react:** warn about an empty default on a required read-only field ([357cb9b0](https://github.com/Rytass/BPMCore/commit/357cb9b0))
- **react:** correct the date rule hints and a misplaced comment in the form builder ([a68c9f94](https://github.com/Rytass/BPMCore/commit/a68c9f94))
- **react:** put the earliest month cap on the right designer input ([5922789d](https://github.com/Rytass/BPMCore/commit/5922789d))
- **client:** check an approver's fill against the whole form's dates ([255717e1](https://github.com/Rytass/BPMCore/commit/255717e1))
- **form:** treat an empty default as no default on a required readonly field ([fa381238](https://github.com/Rytass/BPMCore/commit/fa381238))
- **bpm-core:** judge a host-prefilled member in a field an approver fills later ([55dfd0f5](https://github.com/Rytass/BPMCore/commit/55dfd0f5))
- **bpm-core:** judge earliest only on the values an action writes ([4332c83c](https://github.com/Rytass/BPMCore/commit/4332c83c))
- **form:** cap the earliest date span and never fail a submit on it ([3c0589c7](https://github.com/Rytass/BPMCore/commit/3c0589c7))
- **form:** refuse a non-standard date value where a date rule reads it ([9c4c7bce](https://github.com/Rytass/BPMCore/commit/9c4c7bce))
- **react:** carry date rules through a confirmed column retype ([74c9ea1f](https://github.com/Rytass/BPMCore/commit/74c9ea1f))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.28.3 (2026-12-13)

### 🚀 Features

- **react:** name who acted for the actor in the instance history ([f69d4c23](https://github.com/Rytass/BPMCore/commit/f69d4c23))

### 🩹 Fixes

- **react:** name no impersonator for a blank id or the actor's own ([61092c2c](https://github.com/Rytass/BPMCore/commit/61092c2c))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.28.2 (2026-12-13)

### 🚀 Features

- **react:** sync master-detail summary columns when the designer edits columns ([32d97f45](https://github.com/Rytass/BPMCore/commit/32d97f45))
- **shared:** keep master-detail summary columns in step with table columns ([f495b2ed](https://github.com/Rytass/BPMCore/commit/f495b2ed))
- **react:** render a master-detail table field as a row list and an editor ([6691d73b](https://github.com/Rytass/BPMCore/commit/6691d73b))
- **shared:** let a table field opt into master-detail display ([e9301bb2](https://github.com/Rytass/BPMCore/commit/e9301bb2))

### 🩹 Fixes

- **shared:** follow each summary entry by its column, not its key ([2216609d](https://github.com/Rytass/BPMCore/commit/2216609d))
- **react:** keep every stored decimal in a summary number ([a9449c51](https://github.com/Rytass/BPMCore/commit/a9449c51))
- **react:** group summary digits and keep option names with moved rows ([b9d5fd60](https://github.com/Rytass/BPMCore/commit/b9d5fd60))
- **react:** hide the editors of rows that are not picked ([533a00f1](https://github.com/Rytass/BPMCore/commit/533a00f1))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.28.1 (2026-12-10)

### 🚀 Features

- **client:** show the submitter's case title in lists before the first field ([638bd640](https://github.com/Rytass/BPMCore/commit/638bd640))

### 🩹 Fixes

- **client:** rebuild a form-built case title from the field it came from ([f834c5ae](https://github.com/Rytass/BPMCore/commit/f834c5ae))
- **client:** tell form-built case titles apart by their exact value ([c8f0d993](https://github.com/Rytass/BPMCore/commit/c8f0d993))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.28.0 (2026-12-08)

### 🚀 Features

- **bpm-core-react:** show the last approved stage in the return dialog ([3748a6bf](https://github.com/Rytass/BPMCore/commit/3748a6bf))
- **workflow-engine:** return to the last stage a person approved ([6b602179](https://github.com/Rytass/BPMCore/commit/6b602179))
- **template:** lint returnToLastApprovedStage as a boolean ([39cb2b83](https://github.com/Rytass/BPMCore/commit/39cb2b83))
- **shared:** add returnToLastApprovedStage and its target function ([5652ea6e](https://github.com/Rytass/BPMCore/commit/5652ea6e))
- **workflow-engine:** bind the read policy through a token and provider twin ([d1c05a7c](https://github.com/Rytass/BPMCore/commit/d1c05a7c))
- **workflow-engine:** apply the read policy to the administrator cancel ([c6e9ecb4](https://github.com/Rytass/BPMCore/commit/c6e9ecb4))
- **workflow-engine:** let the host narrow read-all per template ([eaa64b14](https://github.com/Rytass/BPMCore/commit/eaa64b14))

### 🩹 Fixes

- **workflow-engine:** refuse a workflowReadPolicyTimeoutMs setTimeout cannot honour ([9a9b5a54](https://github.com/Rytass/BPMCore/commit/9a9b5a54))
- **shared:** keep a same-round approval when an SLA timeout approves the stage ([f8b00246](https://github.com/Rytass/BPMCore/commit/f8b00246))
- **designer:** summarise a return to the last approved stage in its own words ([f231351f](https://github.com/Rytass/BPMCore/commit/f231351f))
- **bpm-core-react:** send no return target when the engine decides it ([9cc57797](https://github.com/Rytass/BPMCore/commit/9cc57797))
- **shared:** count only approvals that still stand when returning to the last approved stage ([44fc72de](https://github.com/Rytass/BPMCore/commit/44fc72de))
- **workflow-engine:** let a participant open a case when the read policy fails ([90b953eb](https://github.com/Rytass/BPMCore/commit/90b953eb))
- **workflow-engine:** refuse the administrator cancel only on templates the read policy names ([8851178a](https://github.com/Rytass/BPMCore/commit/8851178a))
- ⚠️  **signature:** require read access to the case for signatures and verifySignatureChain ([17f2f9eb](https://github.com/Rytass/BPMCore/commit/17f2f9eb))
- **workflow-engine:** fail the read closed when the read policy cannot answer ([4594222c](https://github.com/Rytass/BPMCore/commit/4594222c))

### ⚠️  Breaking Changes

- **signature:** require read access to the case for signatures and verifySignatureChain  ([17f2f9eb](https://github.com/Rytass/BPMCore/commit/17f2f9eb))
  signatures and verifySignatureChain now answer 404 to a
  member who cannot read the case (previously any signed-in member got the
  signature list), and to a case that does not exist (previously an empty
  list).

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.27.1 (2026-12-07)

### 🩹 Fixes

- **template:** publish the bound draft form version with the template ([d66ae852](https://github.com/Rytass/BPMCore/commit/d66ae852))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.27.0 (2026-12-06)

### 🚀 Features

- **template:** configure supplement attachments in designer ([5547bfff](https://github.com/Rytass/BPMCore/commit/5547bfff))
- **instance:** group supplement attachments ([f13c3d68](https://github.com/Rytass/BPMCore/commit/f13c3d68))
- **instance:** upload approver-filled attachments ([509657bb](https://github.com/Rytass/BPMCore/commit/509657bb))
- **template:** allow file_upload in the field access matrix ([29a7f2f9](https://github.com/Rytass/BPMCore/commit/29a7f2f9))
- **attachment:** supplement attachments after close ([cbde364e](https://github.com/Rytass/BPMCore/commit/cbde364e))

### 🩹 Fixes

- **instance:** upload approver-filled attachments unbound ([45e21881](https://github.com/Rytass/BPMCore/commit/45e21881))
- **template:** drop the stale fill limits from the field access footnote ([7c7a47e9](https://github.com/Rytass/BPMCore/commit/7c7a47e9))
- **instance:** keep the supplement attachment actions in view ([88af6785](https://github.com/Rytass/BPMCore/commit/88af6785))
- **template:** drop unused binding in supplement policy helper ([1b0656f7](https://github.com/Rytass/BPMCore/commit/1b0656f7))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.26.1 (2026-12-04)

### 🩹 Fixes

- **deps:** override terser onto its patched 5.51.4 ([63973189](https://github.com/Rytass/BPMCore/commit/63973189))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.26.0 (2026-12-04)

### 🚀 Features

- **template:** AI assistant UX pass from the redesign boards ([#204](https://github.com/Rytass/BPMCore/pull/204))
- **template:** attribute AI changes, plan progress and AI marks ([#202](https://github.com/Rytass/BPMCore/pull/202))
- **template:** vertical (top-to-bottom) flow canvas ([#198](https://github.com/Rytass/BPMCore/pull/198))
- **template:** workspace assistant tab context, tools and wiring ([#196](https://github.com/Rytass/BPMCore/pull/196))
- **template:** redesign the publish tab as checks, inline dry run and release ([#195](https://github.com/Rytass/BPMCore/pull/195))
- **template:** redesign the flow canvas and node inspector ([#194](https://github.com/Rytass/BPMCore/pull/194))
- **template:** redesign the template list ([#190](https://github.com/Rytass/BPMCore/pull/190))
- **template:** workspace header, autosave and 基本設定 redesign ([#193](https://github.com/Rytass/BPMCore/pull/193))
- **form-builder:** three-pane form designer with multi-rule conditions ([#192](https://github.com/Rytass/BPMCore/pull/192))
- **template:** version history drawer redesign and release note ([#189](https://github.com/Rytass/BPMCore/pull/189))
- **template:** redesign the workspace assistant panel ([#191](https://github.com/Rytass/BPMCore/pull/191))
- **template:** redesign the field access matrix for the workspace ([#188](https://github.com/Rytass/BPMCore/pull/188))
- **template:** have the workspace assistant suggest one next step ([9455394e](https://github.com/Rytass/BPMCore/commit/9455394e))
- **template:** bring the workspace assistant panel closer to the design ([66eea645](https://github.com/Rytass/BPMCore/commit/66eea645))
- **template:** build the workspace assistant panel from Mezzanine components ([2ff4a172](https://github.com/Rytass/BPMCore/commit/2ff4a172))
- **template:** show unfinished workspace items neutrally until publish ([5bc7a7dc](https://github.com/Rytass/BPMCore/commit/5bc7a7dc))
- **template:** open a new template on 基本設定 with 所有人 as initiator ([f207d6e5](https://github.com/Rytass/BPMCore/commit/f207d6e5))
- **template:** add the workspace AI assistant panel ([f2a8c772](https://github.com/Rytass/BPMCore/commit/f2a8c772))
- ⚠️  **template:** lay the template designer out as a tabbed workspace ([0ddcfa3d](https://github.com/Rytass/BPMCore/commit/0ddcfa3d))
- **template:** add updateApprovalTemplate and the full form version index ([1b91611e](https://github.com/Rytass/BPMCore/commit/1b91611e))
- **ai-conversation:** store template assistant conversations per member ([ba91713e](https://github.com/Rytass/BPMCore/commit/ba91713e))
- **shared:** add form command layer, field references and form toolset ([3e9e48c2](https://github.com/Rytass/BPMCore/commit/3e9e48c2))
- **template:** flag templates with unpublished changes on the list ([f20cfbc1](https://github.com/Rytass/BPMCore/commit/f20cfbc1))
- ⚠️  **template:** replace the compose wizard with a create modal on the template list ([962fb5af](https://github.com/Rytass/BPMCore/commit/962fb5af))

### 🩹 Fixes

- **template:** leave the designer header one publish action and float the assistant ([7acd6556](https://github.com/Rytass/BPMCore/commit/7acd6556))
- **template:** keep the basics tab selection cards inside their grid cells ([c9af81e3](https://github.com/Rytass/BPMCore/commit/c9af81e3))
- **template:** narrow the publish checks column and drop the pass label ([e2fc0027](https://github.com/Rytass/BPMCore/commit/e2fc0027))
- **template:** align the field access tab with its heading ([86dd67f8](https://github.com/Rytass/BPMCore/commit/86dd67f8))
- **form-builder:** widen the canvas to the toolbar and left-align library buttons ([62cb57b8](https://github.com/Rytass/BPMCore/commit/62cb57b8))
- **form:** put the label above a third- or half-width field ([80707508](https://github.com/Rytass/BPMCore/commit/80707508))
- **form-builder:** show where a dragged field lands on the grid canvas ([8dc3cb10](https://github.com/Rytass/BPMCore/commit/8dc3cb10))
- **form:** stack a form narrower than 600px into one labelled column ([e753973b](https://github.com/Rytass/BPMCore/commit/e753973b))
- **react:** replace design tokens Mezzanine does not define ([a274572e](https://github.com/Rytass/BPMCore/commit/a274572e))
- **template:** show assistant option cards without markdown markers ([#205](https://github.com/Rytass/BPMCore/pull/205))
- **template:** offer the stage-settings start option only for approval stages ([#203](https://github.com/Rytass/BPMCore/pull/203))
- **template:** version diff and dry-run names found on staging ([#199](https://github.com/Rytass/BPMCore/pull/199))
- **template:** have the assistant ask for a saved draft before using a new field in a condition ([accf255c](https://github.com/Rytass/BPMCore/commit/accf255c))
- **template:** offer each assistant option once and drop empty change cards ([351e1aa2](https://github.com/Rytass/BPMCore/commit/351e1aa2))
- **template:** keep the condition editor closed during assistant turns ([41806c1b](https://github.com/Rytass/BPMCore/commit/41806c1b))
- **template:** keep the client screen context out of the system prompt ([cd3297a4](https://github.com/Rytass/BPMCore/commit/cd3297a4))
- **shared:** keep form field deletion confirmation out of model input ([10344f9e](https://github.com/Rytass/BPMCore/commit/10344f9e))

### ⚠️  Breaking Changes

- **template:** lay the template designer out as a tabbed workspace  ([0ddcfa3d](https://github.com/Rytass/BPMCore/commit/0ddcfa3d))
  the non-embedded TemplateDesignerView no longer shows the
  綁定表單版本 picker or the 編輯表單 drawer; the form is edited in the
  申請表單 tab and saved with the draft.
- **template:** replace the compose wizard with a create modal on the template list  ([962fb5af](https://github.com/Rytass/BPMCore/commit/962fb5af))
  @rytass/bpm-core-react/views/templates/compose is removed
  (TemplateComposeWizardView, useTemplateComposeWizard, TemplateComposeWizard,
  ComposeWizardStep, ComposePublishPhase, EMPTY_COMPOSE_FORM_SCHEMA,
  EMPTY_COMPOSE_FORM_UI_SCHEMA). pages/templates/compose is now a redirect to
  /templates?create=1, and BPMRoutes.templateCompose is deprecated and
  defaults to that URL. A host that rendered TemplateComposeWizardView itself
  must link to its template list with ?create=1 instead.

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.25.6 (2026-12-03)

### 🚀 Features

- add members by position in the add-signer dialog ([7b2699e6](https://github.com/Rytass/BPMCore/commit/7b2699e6))
- **bpm-core-react:** add members from an org unit in the add-signer dialog ([c991d088](https://github.com/Rytass/BPMCore/commit/c991d088))
- **workflow-engine:** list ad-hoc target candidates by org unit or position ([de849f16](https://github.com/Rytass/BPMCore/commit/de849f16))

### 🩹 Fixes

- **instance-detail:** count a bulk add against the list it merges into ([bdd02819](https://github.com/Rytass/BPMCore/commit/bdd02819))
- **instance-detail:** say everyone is listed when a bulk add adds nobody ([fe485579](https://github.com/Rytass/BPMCore/commit/fe485579))
- keep the LIKE escape helper internal and tidy the add-signer lookup ([e08ee3d8](https://github.com/Rytass/BPMCore/commit/e08ee3d8))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.25.5 (2026-12-02)

### 🩹 Fixes

- **deps:** raise dev-server transitive deps past new high advisories ([d82e9d2e](https://github.com/Rytass/BPMCore/commit/d82e9d2e))
- **instance:** count only required fields in the fill badge and notice ([#177](https://github.com/Rytass/BPMCore/issues/177))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.25.4 (2026-11-24)

### 🩹 Fixes

- **notification:** hold the SLA task claim while the task is processed ([418fbdbf](https://github.com/Rytass/BPMCore/commit/418fbdbf))
- **notification:** skip SLA timeout work on a task that closed after the scan listed it ([#175](https://github.com/Rytass/BPMCore/issues/175))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.25.3 (2026-11-24)

### 🚀 Features

- **bpm-core-react:** offer the signer a way to recall their approval ([c262e231](https://github.com/Rytass/BPMCore/commit/c262e231))
- **workflow-engine:** expose signer recall over GraphQL and the client ([80646b19](https://github.com/Rytass/BPMCore/commit/80646b19))
- **workflow-engine:** let a signer recall an approval the next stage has not acted on ([9503da37](https://github.com/Rytass/BPMCore/commit/9503da37))
- **workflow-engine:** decide whether a signer may still recall an approval ([068a5b6f](https://github.com/Rytass/BPMCore/commit/068a5b6f))

### 🩹 Fixes

- **bpm-core-react:** cap the signer-recall reason at the server's 2000 characters ([568ae77a](https://github.com/Rytass/BPMCore/commit/568ae77a))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.25.2 (2026-11-24)

### 🩹 Fixes

- **bpm-core-react:** keep the skippable-stage permission and the fix in the short hint ([77a032eb](https://github.com/Rytass/BPMCore/commit/77a032eb))
- **bpm-core-react:** shorten the same-signer stage hint when skippable stages are allowed ([3430f666](https://github.com/Rytass/BPMCore/commit/3430f666))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.25.1 (2026-11-24)

### 🩹 Fixes

- **react:** label the attachment upload button in Chinese ([4e5261a6](https://github.com/Rytass/BPMCore/commit/4e5261a6))

### ❤️ Thank You

- Kai-Chieh Yang

## 0.25.0 (2026-11-24)

### 🚀 Features

- **workflow:** make skippable excludeNodeActors stages opt-in per host ([9bc4e81e](https://github.com/Rytass/BPMCore/commit/9bc4e81e))
- **designer:** follow the host's excludeNodeActors signed-stage rule ([53431b76](https://github.com/Rytass/BPMCore/commit/53431b76))
- **workflow:** let a host keep excludeNodeActors stages signer-only ([5d5e3f47](https://github.com/Rytass/BPMCore/commit/5d5e3f47))
- **workflow:** let excludeNodeActors list a stage that may be skipped ([dad715e9](https://github.com/Rytass/BPMCore/commit/dad715e9))
- **workflow:** let notify nodes use form-field and earlier-signer recipient sources ([6199dd9d](https://github.com/Rytass/BPMCore/commit/6199dd9d))

### 🩹 Fixes

- **designer:** stop flagging a pass-through exclusive gateway as an unfinished condition split ([95bf2b75](https://github.com/Rytass/BPMCore/commit/95bf2b75))
- **shared:** let a pass-through exclusive gateway skip the condition and default checks ([c00b0ad2](https://github.com/Rytass/BPMCore/commit/c00b0ad2))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.24.1 (2026-11-18)

### 🩹 Fixes

- **instance-detail:** type the fill marker entries so the return type is checked ([3e2e0181](https://github.com/Rytass/BPMCore/commit/3e2e0181))
- **instance-detail:** name the fill marker after the branch node the case reached ([160afff1](https://github.com/Rytass/BPMCore/commit/160afff1))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.24.0 (2026-11-14)

### 🚀 Features

- **bpm-core-react:** page the stuck instances table ([d79a7d10](https://github.com/Rytass/BPMCore/commit/d79a7d10))
- **bpm-core:** page the stuck approval instance list ([6cd50975](https://github.com/Rytass/BPMCore/commit/6cd50975))
- **bpm-core-react:** mount the stuck approval instances page like the other admin pages ([fc19c298](https://github.com/Rytass/BPMCore/commit/fc19c298))
- **bpm-core-react:** show administrators the stuck approval instances and let them cancel one ([0e76e1b6](https://github.com/Rytass/BPMCore/commit/0e76e1b6))
- **bpm-core-react:** let an administrator pick which tasks of a member to reassign ([a25132fa](https://github.com/Rytass/BPMCore/commit/a25132fa))
- let reassignMemberTasks take an optional list of task ids ([4b3c22a1](https://github.com/Rytass/BPMCore/commit/4b3c22a1))
- **bpm-core-react:** let the designer continue a manager chain or skip it when its start already qualifies ([3ca960f1](https://github.com/Rytass/BPMCore/commit/3ca960f1))

### 🩹 Fixes

- **admin-stuck-instances:** clear the rows when a page fails to load ([552754a6](https://github.com/Rytass/BPMCore/commit/552754a6))
- **admin-stuck-instances:** send one cancellation for a double press ([8c0fddce](https://github.com/Rytass/BPMCore/commit/8c0fddce))
- **admin-users:** drop a reassignment answer once another member is shown ([acbc8a66](https://github.com/Rytass/BPMCore/commit/acbc8a66))
- **bpm-core:** tell the initiator of an administrator cancel only after it commits ([2fca97e7](https://github.com/Rytass/BPMCore/commit/2fca97e7))
- **bpm-core-react:** keep the administrator's selection when the reassign list reloads ([0bb6f9cd](https://github.com/Rytass/BPMCore/commit/0bb6f9cd))
- **bpm-core-react:** type the stuck instances page against the member profile resolveMembers returns ([e613adad](https://github.com/Rytass/BPMCore/commit/e613adad))
- **bpm-core:** export the administrator cancel input like the other workflow inputs ([988981ae](https://github.com/Rytass/BPMCore/commit/988981ae))
- **bpm-core-react:** name the not-a-continuation condition in the no continuable chain hint ([971579ff](https://github.com/Rytass/BPMCore/commit/971579ff))
- **bpm-core-react:** keep the skip toggle usable when a continuation stores a non-boolean flag ([c6882875](https://github.com/Rytass/BPMCore/commit/c6882875))

### 🔥 Performance

- **workflow-engine:** index the ADVANCE_FAILED rows the stuck list reads ([2cf16d8d](https://github.com/Rytass/BPMCore/commit/2cf16d8d))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.23.0 (2026-11-14)

### 🚀 Features

- **form-data-source:** locate approver-fill VALUE_NOT_RESOLVED on its field or cell ([1a17907a](https://github.com/Rytass/BPMCore/commit/1a17907a))
- **bpm-core-react:** edit per-column fill under table rows in field access drawer ([948dca5f](https://github.com/Rytass/BPMCore/commit/948dca5f))
- **bpm-core-react:** add per-column fill labels for field access matrix ([9c9b23e6](https://github.com/Rytass/BPMCore/commit/9c9b23e6))
- **bpm-core-react:** show column-mode labels and per-column fill counts ([8564d50a](https://github.com/Rytass/BPMCore/commit/8564d50a))
- **bpm-core-react:** lock table rows and surface fill error codes ([bf0cbc0a](https://github.com/Rytass/BPMCore/commit/bf0cbc0a))
- **bpm-core-client:** expose host error code on BPMGraphQLRequestError ([3a388721](https://github.com/Rytass/BPMCore/commit/3a388721))
- **bpm-core-react:** pass column-mode table access to approver fill ([c4fcb87d](https://github.com/Rytass/BPMCore/commit/c4fcb87d))
- **bpm-core-react:** add per-table access to form renderer ([98cd5208](https://github.com/Rytass/BPMCore/commit/98cd5208))
- **bpm-core-react:** support column-mode approver fill helpers ([b1229c6a](https://github.com/Rytass/BPMCore/commit/b1229c6a))
- **field-access:** reject publish when a table dependent column is not opened ([a4f64372](https://github.com/Rytass/BPMCore/commit/a4f64372))
- **field-access:** export dependency break helper for column fills ([d25212c6](https://github.com/Rytass/BPMCore/commit/d25212c6))
- **field-access:** lint per-column fill conflicts and approver data sources ([2d081bb2](https://github.com/Rytass/BPMCore/commit/2d081bb2))
- **field-access:** read per-column fill units for table fields ([996bffcc](https://github.com/Rytass/BPMCore/commit/996bffcc))
- **workflow-engine:** expose recordTaskAutoDecisionFailed on the engine token ([40d69180](https://github.com/Rytass/BPMCore/commit/40d69180))
- **instance-event:** expose admin list and retry resolvers ([4cbb84ac](https://github.com/Rytass/BPMCore/commit/4cbb84ac))
- **instance-event:** purge delivered rows past retention ([69d19f9a](https://github.com/Rytass/BPMCore/commit/69d19f9a))
- **instance-event:** schedule periodic delivery scans ([ac9b7dc3](https://github.com/Rytass/BPMCore/commit/ac9b7dc3))
- **instance-event:** deliver on commit via subscriber ([53641feb](https://github.com/Rytass/BPMCore/commit/53641feb))
- **instance-event:** add outbox delivery service ([b7ddcd3f](https://github.com/Rytass/BPMCore/commit/b7ddcd3f))
- **instance-event:** add outbox event writer ([fd891be4](https://github.com/Rytass/BPMCore/commit/fd891be4))
- **instance-event:** add lifecycle event outbox and observer wiring ([74dcdffd](https://github.com/Rytass/BPMCore/commit/74dcdffd))
- **workflow-engine:** add pre-decision host guard for submit, resubmit and decide ([8d450dd3](https://github.com/Rytass/BPMCore/commit/8d450dd3))
- **form:** add HOST_RULE issue reason with optional host code ([3d58779d](https://github.com/Rytass/BPMCore/commit/3d58779d))
- **designer:** carry launch mode through the compose wizard ([e9a246e1](https://github.com/Rytass/BPMCore/commit/e9a246e1))
- **designer:** add 發起方式 control and send launch mode ([6dfd6982](https://github.com/Rytass/BPMCore/commit/6dfd6982))
- **designer:** add launch mode options and helpers ([e8e91ec5](https://github.com/Rytass/BPMCore/commit/e8e91ec5))
- **form:** warn when a publish leaves a dynamic default unresolved ([27c42583](https://github.com/Rytass/BPMCore/commit/27c42583))
- **form:** let dynamic source fields keep a fixed default ([d931ec64](https://github.com/Rytass/BPMCore/commit/d931ec64))
- **form:** resolve untouched dynamic defaults on render ([61f1aa07](https://github.com/Rytass/BPMCore/commit/61f1aa07))
- **bpm-core-react:** drop the boolean REQUIRED note from the matrix drawer ([39e0c4d6](https://github.com/Rytass/BPMCore/commit/39e0c4d6))
- **instances:** filter approval instances by template key ([18d496c7](https://github.com/Rytass/BPMCore/commit/18d496c7))
- **conditions:** optionally read unfilled form fields as null ([958d3be6](https://github.com/Rytass/BPMCore/commit/958d3be6))
- **template:** add a HOST_ONLY launch mode to template versions ([d83db05e](https://github.com/Rytass/BPMCore/commit/d83db05e))
- **initiator:** let a host add customFields to the built snapshot ([609bc5ab](https://github.com/Rytass/BPMCore/commit/609bc5ab))
- **inbox:** filter inbox and approval history by template ([6870883a](https://github.com/Rytass/BPMCore/commit/6870883a))
- **migrations:** add the host integration round schema ([34eef9b2](https://github.com/Rytass/BPMCore/commit/34eef9b2))

### 🩹 Fixes

- **workflow-engine:** report only changed keys to the resubmit guard ([53d7bdb2](https://github.com/Rytass/BPMCore/commit/53d7bdb2))
- **bpm-core-react:** use grant units for fill labels and visibility ([0ff2e6ab](https://github.com/Rytass/BPMCore/commit/0ff2e6ab))
- **bpm-core-react:** send untouched required boolean fill values ([4713526e](https://github.com/Rytass/BPMCore/commit/4713526e))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.22.0 (2026-11-13)

### 🚀 Features

- **form-data-source:** judge form options per template with a FORM_OPTIONS purpose ([290fc320](https://github.com/Rytass/BPMCore/commit/290fc320))
- **inbox:** page every inbox tab on the server ([79d8c222](https://github.com/Rytass/BPMCore/commit/79d8c222))
- **client:** add paged inbox and approval history lists ([6a4e2735](https://github.com/Rytass/BPMCore/commit/6a4e2735))
- ⚠️  **workflow:** page the inbox and approval history queries ([796fdb04](https://github.com/Rytass/BPMCore/commit/796fdb04))

### 🩹 Fixes

- **inbox:** read history on demand and leave a page that has emptied ([8fd65278](https://github.com/Rytass/BPMCore/commit/8fd65278))

### 🔥 Performance

- **workflow:** share one open-task read between inboxTasks and its count ([1663f503](https://github.com/Rytass/BPMCore/commit/1663f503))

### ⚠️  Breaking Changes

- **workflow:** page the inbox and approval history queries  ([796fdb04](https://github.com/Rytass/BPMCore/commit/796fdb04))
  the cachedMembers GraphQL query and the
  MemberMetadataCache GraphQL type are removed.
  IdentityService.listCachedMembers stays.

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.21.4 (2026-11-12)

### 🩹 Fixes

- **form:** let a table field use the full row width ([01fa028a](https://github.com/Rytass/BPMCore/commit/01fa028a))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.21.3 (2026-11-12)

### 🚀 Features

- **form:** cap every option menu at 320px ([3aa658d2](https://github.com/Rytass/BPMCore/commit/3aa658d2))

### 🩹 Fixes

- **form:** keep loaded options while an autocomplete pages ([e0072ef0](https://github.com/Rytass/BPMCore/commit/e0072ef0))
- **form:** load and page data-source autocompletes from the menu ([353a36fb](https://github.com/Rytass/BPMCore/commit/353a36fb))
- **form:** pin table row actions inside the table's own scroller ([d3fa0ed5](https://github.com/Rytass/BPMCore/commit/d3fa0ed5))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.21.2 (2026-11-12)

### 🩹 Fixes

- **designer:** show the initiator-manager hint only where it applies ([24463a9c](https://github.com/Rytass/BPMCore/commit/24463a9c))
- **designer:** warn when a manager chain away from the initiator may reach them ([801f63c6](https://github.com/Rytass/BPMCore/commit/801f63c6))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.21.1 (2026-11-11)

### 🚀 Features

- **workflow-engine:** judge the launchable list with the initiator customFields resolver ([92faedec](https://github.com/Rytass/BPMCore/commit/92faedec))
- **react:** read the designer's today in the host organization time zone ([9a31ff90](https://github.com/Rytass/BPMCore/commit/9a31ff90))
- **shared:** add the default organization time zone constant ([3dac42de](https://github.com/Rytass/BPMCore/commit/3dac42de))
- **react:** show who a reassigned task belonged to in the instance timeline ([4611a05a](https://github.com/Rytass/BPMCore/commit/4611a05a))
- **react:** set a manager chain start and start level in the designer ([d220ee6f](https://github.com/Rytass/BPMCore/commit/d220ee6f))
- **react:** say a manager chain start in the dry-run assignee label ([b7a0a5a2](https://github.com/Rytass/BPMCore/commit/b7a0a5a2))
- **react:** offer only single-signer stages as a manager chain start ([5581999c](https://github.com/Rytass/BPMCore/commit/5581999c))
- **react:** model a manager chain start and start level in the designer ([746dfe4e](https://github.com/Rytass/BPMCore/commit/746dfe4e))
- **react:** offer only the stages that pass the exclusion check on their own ([46298be7](https://github.com/Rytass/BPMCore/commit/46298be7))
- **react:** edit excludeNodeActors in the designer ([e6e575d8](https://github.com/Rytass/BPMCore/commit/e6e575d8))
- **react:** open the case from the notification drawer when approval needs a comment ([1b5ece8f](https://github.com/Rytass/BPMCore/commit/1b5ece8f))
- **react:** let the designer pick position, organization and form-field notify recipients ([4ff6fc95](https://github.com/Rytass/BPMCore/commit/4ff6fc95))
- **react:** ask for the approval comment in the designer and on the approve dialog ([f80aaf04](https://github.com/Rytass/BPMCore/commit/f80aaf04))

### 🩹 Fixes

- **shared:** count excludeNodeActors handing over to the initiator's managers as multiple approvers ([6c5e7de6](https://github.com/Rytass/BPMCore/commit/6c5e7de6))
- **react:** load reassigned seat holders' names for the timeline ([90e9dd47](https://github.com/Rytass/BPMCore/commit/90e9dd47))
- **bpm-core:** build one workflow engine so every caller sees the host resolver ([3e172843](https://github.com/Rytass/BPMCore/commit/3e172843))
- **workflow-engine:** time out the initiator customFields resolver and keep its errors server-side ([45ff109d](https://github.com/Rytass/BPMCore/commit/45ff109d))
- **react:** say ad-hoc approvers are not excluded in the excludeNodeActors hint ([815a89c4](https://github.com/Rytass/BPMCore/commit/815a89c4))
- **react:** fall back to the id for a blank member name in every label ([770ef163](https://github.com/Rytass/BPMCore/commit/770ef163))
- **shared:** refuse a manager chain notify recipient without a whole-number level ([cdca8b1e](https://github.com/Rytass/BPMCore/commit/cdca8b1e))
- **react:** warn on an inactive stored position in org-unit position pickers ([f1a711e1](https://github.com/Rytass/BPMCore/commit/f1a711e1))
- **react:** read designer today in the organization time zone ([80772666](https://github.com/Rytass/BPMCore/commit/80772666))
- **react:** parse notification payload once and guard blank approval comments ([844839de](https://github.com/Rytass/BPMCore/commit/844839de))
- **bpm-core-react:** show the maxFiles message for a refused file count ([f3b32243](https://github.com/Rytass/BPMCore/commit/f3b32243))
- **workflow-engine:** count a repeated file_upload id once, as the binding does ([d75adb5c](https://github.com/Rytass/BPMCore/commit/d75adb5c))
- **react:** word a group seat move correctly and keep blank names visible ([1844f077](https://github.com/Rytass/BPMCore/commit/1844f077))
- **react:** offer only a stored start level in the manager chain menu ([bd06d68c](https://github.com/Rytass/BPMCore/commit/bd06d68c))
- **shared:** keep manager chain level and stage ids as written ([1c741259](https://github.com/Rytass/BPMCore/commit/1c741259))
- **react:** show only effective position holders in the notify pickers ([0c7e43ac](https://github.com/Rytass/BPMCore/commit/0c7e43ac))
- **workflow-engine:** hold a set-form-field write to member and unit value shapes ([c9d0523c](https://github.com/Rytass/BPMCore/commit/c9d0523c))
- **react:** tighten manager chain start hints in the designer ([20161034](https://github.com/Rytass/BPMCore/commit/20161034))
- **shared:** say parallel-branch stages are unsupported in excludeNodeActors hints ([ea6f5efa](https://github.com/Rytass/BPMCore/commit/ea6f5efa))
- **react:** harden the notify recipient panel after review ([17fab8db](https://github.com/Rytass/BPMCore/commit/17fab8db))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.21.0 (2026-11-11)

### 🚀 Features

- **bpm-core-react:** place refused fill values on their fields by path ([0f26687](https://github.com/Rytass/BPMCore/commit/0f26687))
- **bpm-core-client:** expose refused form values on request errors ([3a5d406](https://github.com/Rytass/BPMCore/commit/3a5d406))
- **shared:** add structured form data issue contract ([827e26d](https://github.com/Rytass/BPMCore/commit/827e26d))
- **client:** add a filterable expense example list built on field filters ([3d624fb](https://github.com/Rytass/BPMCore/commit/3d624fb))
- **react:** filterable toggle in the form builder and list field filters ([e8d58bf](https://github.com/Rytass/BPMCore/commit/e8d58bf))
- **client:** pass field filters and sort to the approval-instance list ([bbfd789](https://github.com/Rytass/BPMCore/commit/bbfd789))
- **workflow-engine:** filter and sort approval instances by form fields ([6e4a98f](https://github.com/Rytass/BPMCore/commit/6e4a98f))
- **template:** refuse to enable a filterable field over conflicting history ([42628b4](https://github.com/Rytass/BPMCore/commit/42628b4))
- **shared:** declare filterable form fields and the field filter contract ([166389e](https://github.com/Rytass/BPMCore/commit/166389e))
- **designer:** explain an empty webhook catalog instead of hiding it ([61cb7bf](https://github.com/Rytass/BPMCore/commit/61cb7bf))
- **api:** add a staging notify webhook showcase pushed over SSE ([0cb3ea5](https://github.com/Rytass/BPMCore/commit/0cb3ea5))

### 🩹 Fixes

- **client:** read form data issues all or nothing ([c0e4281](https://github.com/Rytass/BPMCore/commit/c0e4281))
- **react:** map Chinese fill errors back onto the fields they name ([23e1db8](https://github.com/Rytass/BPMCore/commit/23e1db8))
- **shared:** name the table, not a column, for a malformed filterable table ([c4b0420](https://github.com/Rytass/BPMCore/commit/c4b0420))
- **shared:** describe filterable value mismatches in Chinese ([afd27a7](https://github.com/Rytass/BPMCore/commit/afd27a7))
- **client:** name data-source values in case titles from the option snapshot ([14ade77](https://github.com/Rytass/BPMCore/commit/14ade77))
- **react:** name org units, not members, in an org-unit field filter ([0909d1b](https://github.com/Rytass/BPMCore/commit/0909d1b))
- **react:** skip the filterable-field check for a form without filterable fields ([1afd9a3](https://github.com/Rytass/BPMCore/commit/1afd9a3))

### 🔥 Performance

- **template:** scan instances only for fields a publish newly makes filterable ([b18dda2](https://github.com/Rytass/BPMCore/commit/b18dda2))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.20.1 (2026-11-10)

### 🩹 Fixes

- **workflow-graph:** guard designer conditions against absent form keys ([a3d2cb6](https://github.com/Rytass/BPMCore/commit/a3d2cb6))

### ❤️ Thank You

- Kai-Chieh Yang

## 0.20.0 (2026-11-08)

### 🚀 Features

- **workflow-chat:** require a BPM API session for /api/chat ([9906851](https://github.com/Rytass/BPMCore/commit/9906851))
- ⚠️  **form-data-source:** pass a binding's position explicitly and lint NOTIFY expressions ([9987b12](https://github.com/Rytass/BPMCore/commit/9987b12))
- **form-data-source:** bind DataSource and webhook parameters to expressions ([c2b18d3](https://github.com/Rytass/BPMCore/commit/c2b18d3))
- **designer:** write, preview and upgrade expressions in the designer ([ec36bb7](https://github.com/Rytass/BPMCore/commit/ec36bb7))
- **template:** lint expressions against their AST at publish ([61d07f5](https://github.com/Rytass/BPMCore/commit/61d07f5))
- **expression-function:** register host and built-in functions ([f8763b4](https://github.com/Rytass/BPMCore/commit/f8763b4))
- **expression-function:** define the function registry contract ([31e7e16](https://github.com/Rytass/BPMCore/commit/31e7e16))
- **condition:** evaluate expressions under a budget with sanitized errors ([38ef1f8](https://github.com/Rytass/BPMCore/commit/38ef1f8))

### 🩹 Fixes

- **designer:** show the expression dialect, function help and type hints ([387d580](https://github.com/Rytass/BPMCore/commit/387d580))
- **form-data-source:** take a new pick over an expired EXPRESSION value ([3499115](https://github.com/Rytass/BPMCore/commit/3499115))
- **condition:** check cel-v2 function argument types and log engine warm-up ([0834758](https://github.com/Rytass/BPMCore/commit/0834758))
- **workflow-engine:** send webhooks after the transaction commits ([d74aba6](https://github.com/Rytass/BPMCore/commit/d74aba6))

### ⚠️  Breaking Changes

- **form-data-source:** pass a binding's position explicitly and lint NOTIFY expressions  ([9987b12](https://github.com/Rytass/BPMCore/commit/9987b12))
  FormDataSourceService.searchFormFieldOptions takes a
  required position instead of optional rowValues, and the
  NotifyWebhookBindingSource union gains an EXPRESSION member, so an
  exhaustive switch over from.kind needs a new case.

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.19.0 (2026-11-04)

### 🩹 Fixes

- **bpm-core:** read form attachments from file_upload fields only ([e9cd71a](https://github.com/Rytass/BPMCore/commit/e9cd71a))
- **bpm-core-react:** list file_upload files as the host holds them, in pick order ([20bf634](https://github.com/Rytass/BPMCore/commit/20bf634))
- **bpm-core-react:** explain a refused attachment instead of the raw server message ([c90fe0a](https://github.com/Rytass/BPMCore/commit/c90fe0a))
- **bpm-core:** refuse a form attachment the case may not take ([4710a23](https://github.com/Rytass/BPMCore/commit/4710a23))
- **bpm-core:** bind a free attachment only for the members who file the case ([ecd9d76](https://github.com/Rytass/BPMCore/commit/ecd9d76))
- **bpm-core-react:** refuse to submit a case while an upload is unsettled ([7eadb94](https://github.com/Rytass/BPMCore/commit/7eadb94))
- **bpm-core-react:** list every attachment a file_upload value holds ([da7ee9b](https://github.com/Rytass/BPMCore/commit/da7ee9b))
- **bpm-core:** release form attachments a resubmit no longer refers to ([2580381](https://github.com/Rytass/BPMCore/commit/2580381))
- **bpm-core-react:** read the latest value when an upload finishes ([cdd8867](https://github.com/Rytass/BPMCore/commit/cdd8867))
- **bpm-core-react:** keep uploaded files in the file_upload field ([1108ae4](https://github.com/Rytass/BPMCore/commit/1108ae4))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.18.1 (2026-11-01)

### 🚀 Features

- add form-field and prior-node approver sources ([#132](https://github.com/Rytass/BPMCore/pull/132))

### 🩹 Fixes

- **bpm-core-react:** keep the decision comparator defined for bad times ([58b01d6](https://github.com/Rytass/BPMCore/commit/58b01d6))
- **bpm-core-react:** fill timeline rows only from their own decision ([f336c1d](https://github.com/Rytass/BPMCore/commit/f336c1d))
- **bpm-core-react:** leave the sign time blank without an own decision ([85b5281](https://github.com/Rytass/BPMCore/commit/85b5281))
- **bpm-core-react:** render the timeline metadata line as a div ([fa228bb](https://github.com/Rytass/BPMCore/commit/fa228bb))
- **bpm-core-react:** raise the timeline metadata line to body text ([b62ae00](https://github.com/Rytass/BPMCore/commit/b62ae00))
- **bpm-core-react:** show the signer's own decision in inbox history ([4b07a1f](https://github.com/Rytass/BPMCore/commit/4b07a1f))
- **bpm-core-react:** stop repeating the last comment on silent signers ([45c74b2](https://github.com/Rytass/BPMCore/commit/45c74b2))

### 🔥 Performance

- **bpm-core-react:** search each timeline row only within its own task ([0ddbe46](https://github.com/Rytass/BPMCore/commit/0ddbe46))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang @coollugi

## 0.18.0 (2026-10-28)

### 🚀 Features

- **bpm-core-client:** check text field formats in a Web Worker ([a3c3d65](https://github.com/Rytass/BPMCore/commit/a3c3d65))
- **bpm-core-react:** name text length and format errors on the case pages ([074d4b9](https://github.com/Rytass/BPMCore/commit/074d4b9))
- **bpm-core-react:** set a text format in the form builder ([ce74cd1](https://github.com/Rytass/BPMCore/commit/ce74cd1))
- **bpm-core-react:** set where a return goes on the user task panel ([b3b9fe0](https://github.com/Rytass/BPMCore/commit/b3b9fe0))
- **bpm-core-react:** offer only reachable nodes in the return dialog ([690042a](https://github.com/Rytass/BPMCore/commit/690042a))

### 🩹 Fixes

- **bpm-core:** ask the directory only about delegation rules in scope ([022304e](https://github.com/Rytass/BPMCore/commit/022304e))
- **bpm-core-react:** drop patternErrorMessage when the designer clears it ([74a007b](https://github.com/Rytass/BPMCore/commit/74a007b))
- **bpm-core-react:** release the busy state when form validation throws ([a300d2b](https://github.com/Rytass/BPMCore/commit/a300d2b))
- **bpm-core:** hold service-task text writes to the field's rules ([fcde1df](https://github.com/Rytass/BPMCore/commit/fcde1df))
- **bpm-core-react:** check formats off the main thread on the case pages ([58a1a9d](https://github.com/Rytass/BPMCore/commit/58a1a9d))
- **bpm-core:** keep the directory's error out of the delegation refusal ([14ccd0e](https://github.com/Rytass/BPMCore/commit/14ccd0e))
- **bpm-core:** refuse to dispatch when the delegation directory lookup fails ([8ef8a88](https://github.com/Rytass/BPMCore/commit/8ef8a88))
- **bpm-core:** check the type of a text field whose visibleWhen is false ([b256040](https://github.com/Rytass/BPMCore/commit/b256040))
- **bpm-core-react:** word a timed-out format check on the approver page ([3a223a3](https://github.com/Rytass/BPMCore/commit/3a223a3))
- **shared:** refuse every repeated group in a text field pattern ([d0daa77](https://github.com/Rytass/BPMCore/commit/d0daa77))
- **bpm-core-react:** flag an over-long pattern or error message in the builder ([68baf21](https://github.com/Rytass/BPMCore/commit/68baf21))
- **shared:** refuse repeated alternations whose branches can start alike ([5e6e12e](https://github.com/Rytass/BPMCore/commit/5e6e12e))
- **bpm-core-react:** show the designer's message for a fill format error ([a69399d](https://github.com/Rytass/BPMCore/commit/a69399d))
- **bpm-core-react:** warn about every format the linter refuses ([d637d58](https://github.com/Rytass/BPMCore/commit/d637d58))

### 🔥 Performance

- **bpm-core:** ask the host directory once per node when resolving delegation ([cb62b00](https://github.com/Rytass/BPMCore/commit/cb62b00))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.9 (2026-10-27)

### 🚀 Features

- **bpm-core-react:** list deactivated members with open tasks on the member screen ([78a2006](https://github.com/Rytass/BPMCore/commit/78a2006))
- **bpm-core-react:** list the member's returned cases on the inbox ([617f507](https://github.com/Rytass/BPMCore/commit/617f507))
- **bpm-core-react:** let the applicant comment when resubmitting ([374c462](https://github.com/Rytass/BPMCore/commit/374c462))

### 🩹 Fixes

- **bpm-core-react:** cap the resubmission comment box and match its width ([05a1ff7](https://github.com/Rytass/BPMCore/commit/05a1ff7))
- **bpm-core-react:** keep each resubmission comment draft with its own case ([4623cb1](https://github.com/Rytass/BPMCore/commit/4623cb1))
- **bpm-core-react:** keep the inbox tasks when the returned cases fail to load ([49fa4e3](https://github.com/Rytass/BPMCore/commit/49fa4e3))
- **bpm-core-react:** keep the latest inactive-members reload ([e552a07](https://github.com/Rytass/BPMCore/commit/e552a07))
- **bpm-core-react:** allow saving an edited membership whose member is unresolved ([75df04a](https://github.com/Rytass/BPMCore/commit/75df04a))
- **bpm-core-react:** lock the member picker when editing a membership ([4bf22a6](https://github.com/Rytass/BPMCore/commit/4bf22a6))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.8 (2026-10-22)

### 🩹 Fixes

- **bpm-core-react:** re-enable the instance header actions after a decision ([70e1a92](https://github.com/Rytass/BPMCore/commit/70e1a92))
- **bpm-core-react:** open the field overview on every field when nothing is set ([f90188d](https://github.com/Rytass/BPMCore/commit/f90188d))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.17.7 (2026-10-22)

### 🚀 Features

- **bpm-core-react:** add the field access overview to the template designer ([1de7665](https://github.com/Rytass/BPMCore/commit/1de7665))
- **shared:** add the field access matrix and its commands ([b0a9aa3](https://github.com/Rytass/BPMCore/commit/b0a9aa3))
- **bpm-core-react:** send fill tasks to the case page from inbox and notifications ([235c3c0](https://github.com/Rytass/BPMCore/commit/235c3c0))
- **bpm-core-react:** let the fill node's approver fill in fields on the case page ([9cd9eb2](https://github.com/Rytass/BPMCore/commit/9cd9eb2))
- **bpm-core:** flag tasks whose node lets the approver fill in fields ([57f1d61](https://github.com/Rytass/BPMCore/commit/57f1d61))
- **bpm-core-react:** resolve per-field access for the instance viewer ([7cd040c](https://github.com/Rytass/BPMCore/commit/7cd040c))
- **bpm-core:** adopt fieldAccess node model per ADR 20 ([b25cf71](https://github.com/Rytass/BPMCore/commit/b25cf71))
- **bpm-core-client:** send approver-filled data and keep it off launch and resubmit forms ([a33d7f9](https://github.com/Rytass/BPMCore/commit/a33d7f9))
- **bpm-core:** refuse conditions that read approver-filled fields too early ([5ad995f](https://github.com/Rytass/BPMCore/commit/5ad995f))
- **bpm-core:** refuse form rules that clash with approver-filled fields ([a55253e](https://github.com/Rytass/BPMCore/commit/a55253e))
- **bpm-core:** refuse to publish field permissions the engine cannot honour ([7361a9e](https://github.com/Rytass/BPMCore/commit/7361a9e))
- **bpm-core:** flag task notifications that need the form opened ([77fd492](https://github.com/Rytass/BPMCore/commit/77fd492))
- **bpm-core:** let the filling node write approver-filled fields on approval ([502500c](https://github.com/Rytass/BPMCore/commit/502500c))
- **shared:** add field permission helpers for approver-filled fields ([6386b1c](https://github.com/Rytass/BPMCore/commit/6386b1c))

### 🩹 Fixes

- **shared:** read a SET_FORM_FIELD path the way the engine writes it ([3ba2962](https://github.com/Rytass/BPMCore/commit/3ba2962))
- **bpm-core-react:** clear, name and guard the approver's fill ([dc2af08](https://github.com/Rytass/BPMCore/commit/dc2af08))
- **bpm-core-react:** keep the fill payload in step with what the page shows ([80f1de1](https://github.com/Rytass/BPMCore/commit/80f1de1))
- **bpm-core-react:** send only the fill fields the approver changed ([1250eac](https://github.com/Rytass/BPMCore/commit/1250eac))
- **template:** stop rethrowing designer save and publish errors ([af93e67](https://github.com/Rytass/BPMCore/commit/af93e67))
- **bpm-core-client:** update launch mocks for the template version definition ([452d600](https://github.com/Rytass/BPMCore/commit/452d600))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.6 (2026-10-20)

This was a version bump only for bpm-core-react to align it with other projects, there were no code changes.

## 0.17.5 (2026-10-20)

### 🚀 Features

- **workflow-engine:** record the write order of activity logs ([d3a946a](https://github.com/Rytass/BPMCore/commit/d3a946a))

### 🩹 Fixes

- **organization:** open only the designer's three organization reads ([28b5146](https://github.com/Rytass/BPMCore/commit/28b5146))
- **workflow-engine:** read activity logs in write order ([4b9865f](https://github.com/Rytass/BPMCore/commit/4b9865f))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.4 (2026-10-19)

### 🚀 Features

- **form:** translate DataSource error copy per language ([787e7a3](https://github.com/Rytass/BPMCore/commit/787e7a3))

### 🩹 Fixes

- **react:** name condition operators after the field in the template designer ([54d530a](https://github.com/Rytass/BPMCore/commit/54d530a))
- **react:** sample multiple-selection fields as arrays in the dry run ([295c23a](https://github.com/Rytass/BPMCore/commit/295c23a))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.3 (2026-10-19)

### 🚀 Features

- **react:** add a BPM message language provider ([355b15c](https://github.com/Rytass/BPMCore/commit/355b15c))
- **template:** translate publish lint lines per language ([60fa7bc](https://github.com/Rytass/BPMCore/commit/60fa7bc))
- **react:** enlarge approval comments in the instance history ([b3bb37c](https://github.com/Rytass/BPMCore/commit/b3bb37c))
- **react:** show structural publish failures in Chinese with node names ([ba90fbd](https://github.com/Rytass/BPMCore/commit/ba90fbd))
- **client:** translate structural publish-lint lines into designer copy ([490339c](https://github.com/Rytass/BPMCore/commit/490339c))

### 🩹 Fixes

- **template:** address review of the lint translation ([26d7a54](https://github.com/Rytass/BPMCore/commit/26d7a54))
- **react:** sample money fields as numbers in the designer dry run ([35dbd9a](https://github.com/Rytass/BPMCore/commit/35dbd9a))
- **client:** cover blank node labels and never throw while translating lint ([0a8b3af](https://github.com/Rytass/BPMCore/commit/0a8b3af))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.2 (2026-10-18)

### 🚀 Features

- **client:** add notification sync wrappers ([c89d759](https://github.com/Rytass/BPMCore/commit/c89d759))
- **notification:** page and sync notifications without rescanning ([f03f981](https://github.com/Rytass/BPMCore/commit/f03f981))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.17.1 (2026-10-16)

### 🩹 Fixes

- **react:** give the require condition CommonJS declarations ([ab0121b](https://github.com/Rytass/BPMCore/commit/ab0121b))
- **template:** say a category in use cannot be deleted ([ab4236b](https://github.com/Rytass/BPMCore/commit/ab4236b))
- **react:** keep org unit and position picker menus on screen ([bb5cbaa](https://github.com/Rytass/BPMCore/commit/bb5cbaa))
- **react:** fully specify relative imports in emitted declarations ([022b3e2](https://github.com/Rytass/BPMCore/commit/022b3e2))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.17.0 (2026-10-15)

### 🚀 Features

- ⚠️  **workflow-engine:** end SLA-terminated instances as EXPIRED ([7dcca4e](https://github.com/Rytass/BPMCore/commit/7dcca4e))
- **template:** allow lastDecision in edge conditions ([e8b4788](https://github.com/Rytass/BPMCore/commit/e8b4788))
- **react:** add member task reassignment modal to admin users ([f12e9f8](https://github.com/Rytass/BPMCore/commit/f12e9f8))
- **workflow-engine:** add administrator in-place task reassignment ([02ce920](https://github.com/Rytass/BPMCore/commit/02ce920))
- **template-designer:** let the fallback mode pick a position ([257a361](https://github.com/Rytass/BPMCore/commit/257a361))
- **views:** ask for a successor unit before retiring an org unit ([b79cd5c](https://github.com/Rytass/BPMCore/commit/b79cd5c))
- ⚠️  **organization:** retire org units into a successor unit ([514e0b2](https://github.com/Rytass/BPMCore/commit/514e0b2))

### 🩹 Fixes

- **migrations:** check pg_trgm with the other required extensions ([30a1e58](https://github.com/Rytass/BPMCore/commit/30a1e58))
- **template:** check CEL roots per call site on publish ([868d236](https://github.com/Rytass/BPMCore/commit/868d236))
- **instance-detail:** show how a closed instance ended ([a110e08](https://github.com/Rytass/BPMCore/commit/a110e08))
- ⚠️  **delegation:** order rules by priority, higher first ([96cca55](https://github.com/Rytass/BPMCore/commit/96cca55))
- **react:** drop a late member task listing in the reassignment modal ([1a7724e](https://github.com/Rytass/BPMCore/commit/1a7724e))
- **react:** keep reassigned task titles and fit the result table ([3b90530](https://github.com/Rytass/BPMCore/commit/3b90530))
- **template-designer:** keep unknown approver fallbacks read-only ([5ea88fe](https://github.com/Rytass/BPMCore/commit/5ea88fe))

### ⚠️  Breaking Changes

- **workflow-engine:** end SLA-terminated instances as EXPIRED  ([7dcca4e](https://github.com/Rytass/BPMCore/commit/7dcca4e))
  an instance ended by SLA `TERMINATE_INSTANCE` is now
  `EXPIRED` instead of `CANCELLED`, and its activity log is
  `INSTANCE_EXPIRED` with a null actor instead of `INSTANCE_CANCELLED` in
  the initiator's name. Instances terminated before this change stay
  CANCELLED. A host implementing `BPMWorkflowEngineService` itself must add
  `expireApprovalInstance`.
- **delegation:** order rules by priority, higher first  ([96cca55](https://github.com/Rytass/BPMCore/commit/96cca55))
  when several active delegation rules of one principal
  match a task, the rule with the highest priority now applies instead of
  the oldest. No data migration is needed: priority had no effect before,
  but principals with overlapping rules may now be delegated differently,
  so review their priorities.
- **organization:** retire org units into a successor unit  ([514e0b2](https://github.com/Rytass/BPMCore/commit/514e0b2))
  deleteOrgUnit now also refuses a unit that has no open
  memberships but still has an open ORG_UNIT-scoped manager rule; it used to
  retire it and leave the rule silently dormant. Pass transferToOrgUnitId (or
  end the rule first) to retire such a unit. The refusal message keeps its
  leading "Org unit with memberships cannot be deleted" sentence.

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.16.2 (2026-10-14)

### 🚀 Features

- **react:** support react-pdf 11 and pdfjs-dist 6 in the PDF preview ([ab7f3ca](https://github.com/Rytass/BPMCore/commit/ab7f3ca))

### 🩹 Fixes

- **views:** treat a blank member e-mail as missing ([d8504ed](https://github.com/Rytass/BPMCore/commit/d8504ed))
- **views:** drop empty parentheses when a member has no e-mail ([2b02a60](https://github.com/Rytass/BPMCore/commit/2b02a60))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.16.0 (2026-10-13)

### 🚀 Features

- ⚠️  **attachment:** boot without attachment settings ([808bc65](https://github.com/Rytass/BPMCore/commit/808bc65))

### ⚠️  Breaking Changes

- **attachment:** boot without attachment settings  ([808bc65](https://github.com/Rytass/BPMCore/commit/808bc65))
  BPMResolvedAttachmentOptions.publicBaseUrl is
  string | null, DEFAULT_BPM_ATTACHMENT_OPTIONS no longer carries a
  signedUrlSecret, and attachmentAllowInsecureSignedUrlSecret is
  deprecated and ignored. A host running more than one API replica must
  set a shared attachmentSignedUrlSecret, since a generated one only
  verifies on the process that signed the URL.
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5.5

## 0.15.0 (2026-10-13)

### ⚠️  Breaking Changes

- **workflow-engine / organization:** the engine now reads "today" in the organization time zone (`organizationTimeZone`, default `Asia/Taipei`) instead of UTC. For a membership or manager rule whose `effectiveFrom` / `effectiveTo` is today, approver resolution applies or retires it from local midnight — up to eight hours earlier than before in UTC+8. A host whose organization dates are kept in UTC sets `organizationTimeZone: 'UTC'` before upgrading. Running instances keep their tasks. ([d6e43f3](https://github.com/Rytass/BPMCore/commit/d6e43f3); this note was missing from the generated changelog because the footer sits on a `docs:` commit)
- **template:** publishing now refuses a `DYNAMIC_FORM` resolver whose member field can be left empty — the field must be `required`, not `hidden`, and have no `visibleWhen`. Drafts still save; versions already published are not re-validated. ([b3a3950](https://github.com/Rytass/BPMCore/commit/b3a3950))

### 🗄️ Upgrade

- New migrations add nullable columns and indexes only; no data is dropped. Hosts run with `migrationsRun: false`, so **run the migrations before deploying 0.15.0**.

### 🚀 Features

- **forms:** add store-only hidden fields and link display for text fields ([ae38a92](https://github.com/Rytass/BPMCore/commit/ae38a92))
- **inbox:** show node names instead of node ids in task lists ([e9e8f46](https://github.com/Rytass/BPMCore/commit/e9e8f46))
- **designer:** show who submitted on the applicant's behalf in the instance detail ([4bcb291](https://github.com/Rytass/BPMCore/commit/4bcb291))
- **designer:** pick approvers from a member field and show readable dry-run assignees ([bc9592e](https://github.com/Rytass/BPMCore/commit/bc9592e))
- **forms:** add a member field type ([0fca8d4](https://github.com/Rytass/BPMCore/commit/0fca8d4))

### 🩹 Fixes

- **template-designer:** name a member-field dry-run assignee by its field label ([465fcc3](https://github.com/Rytass/BPMCore/commit/465fcc3))
- **template-designer:** sample a dry-run member field with a placeholder, not the initiator ([b567e41](https://github.com/Rytass/BPMCore/commit/b567e41))
- **template:** refuse a DYNAMIC_FORM resolver on a member field that can be left empty ([b3a3950](https://github.com/Rytass/BPMCore/commit/b3a3950))
- **organization:** default organizationTimeZone to Asia/Taipei ([cc6b908](https://github.com/Rytass/BPMCore/commit/cc6b908))
- **forms:** keep the new-tab cue out of copied link text ([4fcd8e8](https://github.com/Rytass/BPMCore/commit/4fcd8e8))
- **forms:** harden hidden fields and link display after review ([9ce1f82](https://github.com/Rytass/BPMCore/commit/9ce1f82))
- **designer:** say the sent list includes cases submitted on someone's behalf ([bfd928f](https://github.com/Rytass/BPMCore/commit/bfd928f))
- **workflow-engine:** index the submitter column that the sent list now matches ([557f458](https://github.com/Rytass/BPMCore/commit/557f458))
- **workflow-engine:** leave out the refusals of seats the initiator exclusion removes ([959912e](https://github.com/Rytass/BPMCore/commit/959912e))
- **workflow-engine:** harden business key lookup and count its length in characters ([844ce82](https://github.com/Rytass/BPMCore/commit/844ce82))
- **designer:** keep capped-out member ids eligible in the form renderer ([b8b4d4b](https://github.com/Rytass/BPMCore/commit/b8b4d4b))
- **designer:** stop re-requesting unresolvable members and warn on optional member fields ([8d6afa5](https://github.com/Rytass/BPMCore/commit/8d6afa5))
- **forms:** keep member ids out of case titles and check member references on publish ([2b3c9c0](https://github.com/Rytass/BPMCore/commit/2b3c9c0))

### 🔥 Performance

- **notification:** name the submitter at submit instead of inside the approval transaction ([da64763](https://github.com/Rytass/BPMCore/commit/da64763))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5.5
- Kai-Chieh Yang

## 0.14.0 (2026-10-12)

### 🚀 Features

- **workflow-engine:** sign manager chains in order and keep the initiator out of re-delegation ([6eaf1e6](https://github.com/Rytass/BPMCore/commit/6eaf1e6))
- **designer:** offer SEQUENTIAL again and show signing order in task views ([ed38d04](https://github.com/Rytass/BPMCore/commit/ed38d04))
- ⚠️  **workflow-engine:** make SEQUENTIAL sign one candidate at a time ([70e9cde](https://github.com/Rytass/BPMCore/commit/70e9cde))
- **designer:** configure initiator exclusion on user task nodes ([b7b51cd](https://github.com/Rytass/BPMCore/commit/b7b51cd))
- **workflow-engine:** let a user task exclude the initiator from its approvers ([a4c6e51](https://github.com/Rytass/BPMCore/commit/a4c6e51))
- **designer:** configure the ORG_MANAGER_CHAIN resolver in the template designer ([ab64fe4](https://github.com/Rytass/BPMCore/commit/ab64fe4))
- **workflow-engine:** add ORG_MANAGER_CHAIN resolver that walks up to a position level ([001af84](https://github.com/Rytass/BPMCore/commit/001af84))

### 🩹 Fixes

- **workflow-engine:** reopen a rejected pre-approval for its requester on sequential tasks ([2cf8004](https://github.com/Rytass/BPMCore/commit/2cf8004))
- **designer:** show the signing order and turn hand-offs in the instance timeline ([7ade44a](https://github.com/Rytass/BPMCore/commit/7ade44a))
- **workflow-engine:** re-delegate on activation, anchor the SLA warning and give consumers a turn signal ([f50c781](https://github.com/Rytass/BPMCore/commit/f50c781))
- **workflow-engine:** filter the initiator before dedupe and keep exclusion nodes completable ([5a6570a](https://github.com/Rytass/BPMCore/commit/5a6570a))
- **designer:** explain the chain policy switch and keep the chain fallback in the toolset ([743df14](https://github.com/Rytass/BPMCore/commit/743df14))
- **workflow-engine:** let ORG_MANAGER_CHAIN climb past unit heads under org-unit rules ([5baa2e6](https://github.com/Rytass/BPMCore/commit/5baa2e6))
- **workflow-engine:** scope the transfer re-point to pre-approvals on the origin node ([70d99d7](https://github.com/Rytass/BPMCore/commit/70d99d7))

### ⚠️  Breaking Changes

- **workflow-engine:** make SEQUENTIAL sign one candidate at a time  ([70e9cde](https://github.com/Rytass/BPMCore/commit/70e9cde))
  the SEQUENTIAL decision policy used to behave exactly like
  PARALLEL_ALL (every candidate got the task at once). It now means what its
  name says: candidates sign one after another, in the order the approver
  resolver returned them.
  - task_candidates gains a nullable `sequence` column (migration
    0000000025000-task-candidate-sequence) and a WAITING status for candidates
    whose turn has not come. Only the first candidate is PENDING, assigned and
    notified; an approval activates the next one (fresh SLA window, a
    TASK_CANDIDATE_ACTIVATED activity log, a new assignment notification).
  - A WAITING candidate who tries to decide gets a ConflictException.
  - Reject, return and instance cancellation close the WAITING candidates too.
  - Transferring (including SLA escalation) keeps the SEQUENTIAL policy and
    carries the remaining WAITING candidates to the replacement task.
  - TASK_CREATED lists only the active candidate in candidateMemberIds and adds
    sequentialCandidateMemberIds with the full order.
  - Candidates are read ordered by sequence, unordered ones last.
  SEQUENTIAL tasks created before this change keep their old behaviour: their
  candidates are all PENDING with a NULL sequence and nothing is backfilled.
  PARALLEL_*, QUORUM, ad-hoc tasks and dry run are unchanged.
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01C3u1QC5Uo4tZvyTaJE6Gap

### ❤️ Thank You

- Claude Opus 5.5
- Kai-Chieh Yang

## 0.13.5 (2026-10-12)

### 🩹 Fixes

- **deps:** patch critical advisories in next, handlebars, proxy-addr and shell-quote ([c58a51a](https://github.com/Rytass/BPMCore/commit/c58a51a))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5

## 0.13.4 (2026-09-17)

### 🚀 Features

- **admin:** add the webhook endpoints page ([ac03c59](https://github.com/Rytass/BPMCore/commit/ac03c59))
- **client:** add webhook endpoint administration API ([0fa9c2a](https://github.com/Rytass/BPMCore/commit/0fa9c2a))
- **workflow-webhook:** manage notify webhook endpoints in the database ([63e2f95](https://github.com/Rytass/BPMCore/commit/63e2f95))
- **template-designer:** configure notify node webhooks ([813a03e](https://github.com/Rytass/BPMCore/commit/813a03e))
- **client:** add the webhook endpoint catalog query ([9e2c927](https://github.com/Rytass/BPMCore/commit/9e2c927))
- **instance-detail:** show webhook deliveries to administrators ([4e1e3c1](https://github.com/Rytass/BPMCore/commit/4e1e3c1))
- **client:** add webhook delivery listing and retry ([89387ae](https://github.com/Rytass/BPMCore/commit/89387ae))
- **workflow-webhook:** let administrators inspect and retry deliveries ([4a6128b](https://github.com/Rytass/BPMCore/commit/4a6128b))
- **workflow-webhook:** deliver notify webhooks through a transactional outbox ([cbb277f](https://github.com/Rytass/BPMCore/commit/cbb277f))
- **workflow-webhook:** add the endpoint registry, catalog and allowlist ([82afe97](https://github.com/Rytass/BPMCore/commit/82afe97))
- **workflow:** add the notify webhook contract to the shared lib ([e240632](https://github.com/Rytass/BPMCore/commit/e240632))
- **bpm:** make every BPMRootModule option optional and async-loadable ([0966edb](https://github.com/Rytass/BPMCore/commit/0966edb))
- **bpm-core-react:** let an approver add several people at once ([4543bee](https://github.com/Rytass/BPMCore/commit/4543bee))
- **bpm-core-react:** give an approval comment its own line in the timeline ([2b03494](https://github.com/Rytass/BPMCore/commit/2b03494))

### 🩹 Fixes

- **template-designer:** start number webhook constants empty ([c64bf20](https://github.com/Rytass/BPMCore/commit/c64bf20))
- **workflow-webhook:** harden the P1 catalog after independent review ([0ea9790](https://github.com/Rytass/BPMCore/commit/0ea9790))
- **designer:** judge notify nodes with the shared rule ([30f1077](https://github.com/Rytass/BPMCore/commit/30f1077))
- **delegation:** let the member tooltip reach assistive technology ([c6c355f](https://github.com/Rytass/BPMCore/commit/c6c355f))
- **workflow:** let the engine pick its service task dispatcher ([21bcde4](https://github.com/Rytass/BPMCore/commit/21bcde4))
- **bpm-core-react:** import ActivityLogRecord from the subpath that exports it ([31455c7](https://github.com/Rytass/BPMCore/commit/31455c7))
- **bpm-core-react:** restore the separator and colour of a timeline comment ([9f58b49](https://github.com/Rytass/BPMCore/commit/9f58b49))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5
- Claude Opus 5 (1M context)
- Kai-Chieh Yang

## 0.13.3 (2026-09-04)

This was a version bump only for bpm-core-react to align it with other projects, there were no code changes.

## 0.13.2 (2026-09-04)

### 🩹 Fixes

- **organization:** stop a deleted org unit from burning its code forever ([0f6897f](https://github.com/Rytass/BPMCore/commit/0f6897f))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5

## 0.13.1 (2026-09-04)

### 🩹 Fixes

- **release:** build before publishing, and follow the 0.x bump convention ([a41932a](https://github.com/Rytass/BPMCore/commit/a41932a))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5

## 0.13.0 (2026-09-03)

### 🚀 Features

- **orgs:** let an admin delete a position, and show why a delete was refused ([a9b3408](https://github.com/Rytass/BPMCore/commit/a9b3408))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5

## 0.12.0 (2026-08-27)

### 🚀 Features

- **form:** wire cell-level DataSources through the client and renderer ([c7561ad](https://github.com/Rytass/BPMCore/commit/c7561ad))
- **form:** resolve table column DataSources per cell ([ca40a4c](https://github.com/Rytass/BPMCore/commit/ca40a4c))
- **form:** design table fields in the builder ([f70ac0c](https://github.com/Rytass/BPMCore/commit/f70ac0c))
- **form:** add table column factories and row-scoped binding rename ([0c8c07d](https://github.com/Rytass/BPMCore/commit/0c8c07d))
- **form:** render table fields with per-row editing ([5a04d7d](https://github.com/Rytass/BPMCore/commit/5a04d7d))
- **form:** validate and seed table values in the renderer helpers ([5c7edab](https://github.com/Rytass/BPMCore/commit/5c7edab))
- **form:** add table field definitions to the shared contract ([5f97165](https://github.com/Rytass/BPMCore/commit/5f97165))

### 🩹 Fixes

- **form:** fit the condition table to what it has to show ([c89b4d1](https://github.com/Rytass/BPMCore/commit/c89b4d1))
- **form:** drop the confirmation for changing the option source ([14ce722](https://github.com/Rytass/BPMCore/commit/14ce722))
- **form:** put each DataSource condition on one row ([051bb43](https://github.com/Rytass/BPMCore/commit/051bb43))
- **form:** stop promising a search threshold the source does not have ([8c8b311](https://github.com/Rytass/BPMCore/commit/8c8b311))
- **form:** name the DataSource check for what it actually checks ([1138ef1](https://github.com/Rytass/BPMCore/commit/1138ef1))
- **form:** make the DataSource block readable by a process designer ([fec8518](https://github.com/Rytass/BPMCore/commit/fec8518))
- **form:** stop the DataSource parameter label breaking mid-word ([fe4c609](https://github.com/Rytass/BPMCore/commit/fe4c609))
- **form:** only confirm a column retype when it discards something ([baf7c9b](https://github.com/Rytass/BPMCore/commit/baf7c9b))
- **form:** line up the field settings inputs across every field type ([2d8c128](https://github.com/Rytass/BPMCore/commit/2d8c128))
- **form:** track the open table column by index, not by key ([1928f61](https://github.com/Rytass/BPMCore/commit/1928f61))
- **form:** size a table cell's control to the table it sits in ([db79e5e](https://github.com/Rytass/BPMCore/commit/db79e5e))
- **form:** stop the field settings sprawling across a wide screen ([a697705](https://github.com/Rytass/BPMCore/commit/a697705))
- **form:** select a table column after its type changes ([2a511e2](https://github.com/Rytass/BPMCore/commit/2a511e2))
- **form:** name fields, columns and parameters in builder DataSource copy ([b9d703a](https://github.com/Rytass/BPMCore/commit/b9d703a))
- **form:** make every table column type reachable in the builder ([b596640](https://github.com/Rytass/BPMCore/commit/b596640))
- **form:** keep the table field out of the single-column width cap ([0ca798f](https://github.com/Rytass/BPMCore/commit/0ca798f))
- **form:** warn about table columns bound to a field being removed ([80c7471](https://github.com/Rytass/BPMCore/commit/80c7471))
- **form:** keep the DataSource picker out of table column settings ([cd264d0](https://github.com/Rytass/BPMCore/commit/cd264d0))
- **form:** keep the column key input mounted while it is being typed ([5d15da8](https://github.com/Rytass/BPMCore/commit/5d15da8))
- **form:** validate and submit the values the renderer actually shows ([0dda76a](https://github.com/Rytass/BPMCore/commit/0dda76a))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5 (1M context)

## 0.11.0 (2026-08-18)

### 🚀 Features

- **notification:** bound delivery dispatch with a timeout ([d8115f0](https://github.com/Rytass/BPMCore/commit/d8115f0))

### 🩹 Fixes

- **notification:** move nodemailer to ^9.0.1 ([e094738](https://github.com/Rytass/BPMCore/commit/e094738))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5

## 0.10.0 (2026-08-18)

### 🚀 Features

- **form-data-source:** add read-only resolve queries and dependency-wait signals ([e8d9b78](https://github.com/Rytass/BPMCore/commit/e8d9b78))
- **template:** let hosts observe changes and refuse deactivated publishes ([3882dc2](https://github.com/Rytass/BPMCore/commit/3882dc2))
- **notification:** honour recipient preferences instead of dropping rows ([576b8c4](https://github.com/Rytass/BPMCore/commit/576b8c4))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.9.1 (2026-08-18)

### 🩹 Fixes

- **bpm-core-react:** keep moment a required dependency ([41dd5fa](https://github.com/Rytass/BPMCore/commit/41dd5fa))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5

## 0.9.0 (2026-08-17)

### 🚀 Features

- **notification:** lift routing fields onto the created event ([e02270b](https://github.com/Rytass/BPMCore/commit/e02270b))
- **notification:** let a host observe notifications as they are created ([#21](https://github.com/Rytass/BPMCore/pull/21))
- **shared:** detect a quorum no approver set can ever satisfy ([5671497](https://github.com/Rytass/BPMCore/commit/5671497))
- **shared:** expose the decision policy to the workflow toolset ([f6152b0](https://github.com/Rytass/BPMCore/commit/f6152b0))
- **bpm-core-react:** let the designer configure the decision policy ([6a4caf1](https://github.com/Rytass/BPMCore/commit/6a4caf1))

### 🩹 Fixes

- ⚠️  **template:** reject deleting a referenced category ([#16](https://github.com/Rytass/BPMCore/pull/16))
- **template:** let a template actually change category ([#17](https://github.com/Rytass/BPMCore/pull/17))
- **shared:** keep an approver change from discarding a workable policy ([ea6afbe](https://github.com/Rytass/BPMCore/commit/ea6afbe))
- **bpm-core-react:** stop the member resolve effect looping on failure ([a0bfa66](https://github.com/Rytass/BPMCore/commit/a0bfa66))
- **bpm-core-react:** stop the dropped-policy notice outliving its subject ([7fddefe](https://github.com/Rytass/BPMCore/commit/7fddefe))
- **bpm-core-react:** re-request members left as unresolved placeholders ([567c776](https://github.com/Rytass/BPMCore/commit/567c776))
- **bpm-core-react:** finish the member picker's stale-response handling ([dda3692](https://github.com/Rytass/BPMCore/commit/dda3692))
- **bpm-core-react:** keep the dropped-policy notice on screen ([7557dc8](https://github.com/Rytass/BPMCore/commit/7557dc8))
- **bpm-core-react:** stop re-applying an unsatisfiable policy ([e548f14](https://github.com/Rytass/BPMCore/commit/e548f14))
- **bpm-core-react:** tolerate malformed stored quorum policies ([f4fcb41](https://github.com/Rytass/BPMCore/commit/f4fcb41))
- **bpm-core-react:** cap PERCENTAGE quorum threshold and sanitise every write ([d70528a](https://github.com/Rytass/BPMCore/commit/d70528a))
- **bpm-core-react:** stop member pickers offering stale or phantom rows ([f4f82c9](https://github.com/Rytass/BPMCore/commit/f4f82c9))
- **e2e:** poll on the expected value in the quorum threshold sanitiser spec ([099529f](https://github.com/Rytass/BPMCore/commit/099529f))
- **bpm-core-react:** correct decision-policy panel review findings ([ebf0337](https://github.com/Rytass/BPMCore/commit/ebf0337))
- **bpm-core-react:** show only the latest member search results ([9804d37](https://github.com/Rytass/BPMCore/commit/9804d37))

### ⚠️  Breaking Changes

- **template:** reject deleting a referenced category  ([#16](https://github.com/Rytass/BPMCore/pull/16))
  `deleteApprovalTemplateCategory` now throws
  `BadRequestException` when templates still reference the category, instead
  of deactivating it and reporting success.
  The old behaviour substituted a different operation for the one requested
  and returned the same entity type either way, so a caller could not tell
  that the delete had not happened — nor that `isActive` had been flipped as
  a side effect it never asked for. Downstream, the category vanished from
  groupings because it was now inactive, with nothing to explain why.
  Deactivation is not lost: `deactivateApprovalTemplateCategory(id)` has
  always existed and is unchanged, so the fallback was never the only way to
  reach that state.
  The designer's category screen already wraps the call in try/catch and
  surfaces the message, and it only closes the confirmation dialog on
  success, so the new error reaches the author without a UI change.
  Reported by a consumer on 0.7.0, who had to re-implement the reference
  check ahead of the call to avoid telling users something had been deleted
  when it had not.
  Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5
- Claude Opus 5 (1M context)
- Kai-Chieh Yang

# Changelog

All notable changes to `@rytass/bpm-core-react` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

### Added

- Form builder and renderer schemas now recognize the `autocomplete` option
  field while retaining Mezzanine controls and primitive form values.
- FormRenderer now supports host-bounded preview/runtime DataSource contexts,
  snapshot hydration, async Mezzanine Select/AutoComplete controls, complete
  list Radio/Checkbox controls, paging/search state, retry feedback, and
  submission blocking for unresolved dynamic values.
- FormBuilderView now loads the host DataSource Catalog, filters sources by
  control capability, edits field/constant bindings, preserves bindings when a
  field key changes, and confirms source/mode changes or dependent-field
  removal before updating the schema. DataSource schema lint is available from
  the editor.

### Fixed

- The template designer now restores missing legacy edge data before rendering,
  so older workflow JSON without an edge `data` object remains editable.
- Dynamic option failures no longer surface raw `FORM_DATA_SOURCE_*` codes.
  Launch, resubmit, field-level, form builder lint, and template
  designer/compose publish messages now show mapped copy, so a value that
  expired reads as "已選取的選項已失效，請重新選擇。" instead of an error code.
- A stale dynamic field now asks the host to resolve its selected values instead
  of trusting the merged option list, which still carries the instance snapshot
  and would vouch for a value the source has already dropped. A value the host
  cannot resolve turns the field `INVALID`, is marked individually, and blocks
  resubmit.
- A control bound to an optional DataSource parameter is no longer disabled
  forever when that dependency field is empty. `WAITING_FOR_DEPENDENCIES` now
  follows the server's `waitingForFieldKeys`; the browser's optimistic guess
  survives only until the first response, and AutoComplete makes no guess at all
  because nothing could correct it while the control is disabled.
- A read-only dynamic field with no value is quiet instead of reporting
  "選項來源暫時無法使用。" next to a retry button that could not do anything.
  `FormDataSourceFieldState` gained `canRetry`, and the renderer only offers
  retry when a query can actually be re-issued.
- A recoverable search failure such as `FORM_DATA_SOURCE_SEARCH_TOO_SHORT` now
  shows an inline hint and leaves the field as usable as it was, instead of
  marking the source unavailable and blocking a submission that was valid.
- `InstanceFormSection` now passes only `instanceId` when a returned instance is
  reopened for editing. It previously sent `templateId` as well, which the
  runtime context rejects (exactly one is required), so every dynamic option
  query during return-edit failed with "沒有權限查詢此欄位的選項。". The existing
  e2e coverage missed it because it only asserted snapshot labels, which need no
  query.

Releases are managed by [`nx release`](https://nx.dev/recipes/nx-release) with
Conventional Commits — see `nx.json` for the release config.

## 0.8.0 — 2026-08-10

### Added

- **SLA and return-comment controls in the template designer.** The node panel
  had no SLA fields at all, so a working-day deadline could only be set through
  the API. It now exposes the timer the way the approver resolver already
  works — a master toggle that progressively reveals the duration, its unit,
  the calendar mode, the timeout action, the escalation level and the warning
  threshold — plus a `returnBehavior.requireComment` toggle.

  The deadline is entered as a number and a unit rather than a raw ISO
  duration, so the form cannot produce a mixed `P1DT4H`; the calendar selector
  only appears for day-based durations, since a business calendar advances
  whole days only.

- **Required return comments in the instance view.** The return dialog marks
  the comment required and keeps the submit button disabled until it is filled,
  so approvers see the node's rule before the server rejects the decision.

### Fixed

- **Designer toggles were not label-clickable.** `FormField` renders
  `<label htmlFor={name}>`, but the toggles carried no matching `id`, so those
  labels pointed at nothing. All node-panel toggles now set `id` and `name`.

### Changed

- Widened peer dependency ranges to `^0.4.0 || ^0.5.0 || ^0.6.0 || ^0.7.0` for
  `@rytass/bpm-core-client` and `@rytass/bpm-core-shared`. The new designer
  controls read `SlaConfig.calendar` and `ReturnBehavior.requireComment`, which
  only exist from 0.7.0 — on older core packages the extra fields are simply
  absent and the panel falls back to its previous behaviour.

### Why a minor

New optional UI controls over additive contract fields; no component API or
existing behaviour changed.

## 0.7.7 — 2026-08-04

### Changed

- Widened peer dependency ranges to `^0.4.0 || ^0.5.0 || ^0.6.0` for
  `@rytass/bpm-core-client` and `@rytass/bpm-core-shared` so downstream apps can
  install the 0.6.x core packages (date picker timezone fix, manager resolution
  priority + depth filtering) without a peer conflict. No component or source
  changes.

## 0.7.6 — 2026-07-06

### Changed

- Widened peer dependency ranges to `^0.4.0 || ^0.5.0` for
  `@rytass/bpm-core-client` and `@rytass/bpm-core-shared` so downstream apps can
  install the 0.5.x core packages (member directory paged search) without a peer
  conflict. No component or source changes.

## 0.7.5 — 2026-07-03

### Changed

- The organization tree now opens fully expanded — collapsing is a per-user
  action, never a default. The depth / layer-width initial-collapse heuristics
  from 0.7.3 are removed, and a 全部展開 / 全部收合 shortcut panel (top-right
  of the canvas) folds the tree down to the root plus top-level org units or
  restores it in one click.

### Fixed

- Tree node cards no longer sit on the next rank's connection lines. The card
  scss is `min-height` and the action buttons wrap to a second row, so real
  card heights exceed the size declared to dagre; the layout now re-runs with
  the rendered dimensions ReactFlow reports (and no longer pins the node
  wrapper to an inline height, which had clamped those measurements), plus the
  rank separation is raised from dagre's default 50 to 96 so a readable edge
  corridor survives even before the measured relayout lands.

## 0.7.4 — 2026-07-03

### Fixed

- The `@xyflow/react` base stylesheet is now bundled into the package css.
  xyflow v12 does no runtime style injection, so any host that did not import
  `@xyflow/react/dist/style.css` itself rendered every ReactFlow surface
  (organization tree, workflow designer, instance detail) as an unpositioned
  document-flow stack — nodes piled up and clipped, Controls flattened into a
  horizontal strip. The stylesheet now ships as `dist/style.css`, imported
  automatically by the orgs / designer / instance-detail chunks, so consumers
  need zero configuration. Hosts that already import the xyflow stylesheet are
  unaffected (the rules are identical and loading them twice is harmless).

## 0.7.3 — 2026-07-02

### Fixed

- The organization tree editor's readable opening viewport now actually shows
  the tree: dagre can place the synthetic root at the far edge of an asymmetric
  layout, so anchoring on the root's own coordinates opened onto empty margin
  with every other node off-screen. The root is now re-centered over the layout
  width and the opening viewport anchors on the layout's horizontal center and
  top ranks.
- The 收合 / 展開 (and 編輯 / 新增) buttons on tree node cards now respond to
  real mouse clicks. The node action row was only marked `nodrag`, so a click
  with ≥1px of pointer jitter was captured by the canvas pan gesture and the
  click was suppressed before reaching the button; the row is now also `nopan`.
- The initial expansion of a large organization tree now also stops before any
  level that would render more than 12 sibling nodes side by side — depth alone
  still let a wide level open thousands of pixels across.
- Collapsing or expanding a subtree re-centers the viewport on the toggled node
  (at the user's current zoom), so the layout shift from the re-run dagre
  layout no longer leaves the change off-screen.

## 0.7.2 — 2026-07-02

### Fixed

- The organization tree editor now stays readable and interactive for large,
  very wide trees. Instead of `fitView` shrinking a ~19:1 tree to an unreadable
  line (which also made manual Zoom In feel stuck), large trees open at a
  readable zoom anchored on the root node while small trees still fit to view.

### Added

- Collapsible subtrees in the organization tree editor: every node with
  children shows a 收合 / 展開 toggle, and large trees start expanded to only
  the first few levels so they open readable and the user drills down. The
  MiniMap stays hidden for large trees.

## 0.7.1 — 2026-07-02

### Fixed

- Large organization trees now fit inside the tree editor: `minZoom` is derived
  from the dagre layout bounds instead of a fixed `0.25`, so `fitView` can
  shrink very wide/deep trees enough to reveal the whole graph rather than
  clipping it off-screen. The MiniMap is hidden above 80 nodes, where it
  degrades into an unreadable black block.

### Changed

- Peer dependencies now require `@rytass/bpm-core-client` ^0.4.0 and
  `@rytass/bpm-core-shared` ^0.4.0.

## 0.7.0 — 2026-06-10

### Added

- Workflow AI assistant surfaced in the template compose wizard.

## 0.6.0 — 2026-06-06

### Added

- Ad-hoc directive UI on the instance detail page: 會簽 / 加簽 buttons
  (shown when the node sets `allowAddSigner`), a 通知設定 button for
  stage-end and completion notifications (member or webhook targets), task
  rows tagged 「（臨時會簽）」/「（臨時加簽）」, and a 「待生效的臨時設定」
  table where the creator can withdraw pending directives.

### Changed

- **`InstanceTasksSection` requires the new `adhocDirectives` prop.** Hosts
  rendering the section standalone must fetch it with
  `listAdhocDirectives` from `@rytass/bpm-core-client/workflow`;
  `InstanceDetailView` wires it automatically.
- Peer dependencies now require `@rytass/bpm-core-client` ^0.3.0 and
  `@rytass/bpm-core-shared` ^0.3.0.

### Fixed

- Header action buttons keep stable identities across re-renders, so
  approve / reject clicks are no longer lost while instance data loads.

## 0.5.0 — 2026-06-04

Covers all changes since 0.4.1, including the undocumented internal
0.4.2–0.4.4 version bumps.

### Breaking

- **The standalone forms area is removed.** Forms are now designed only
  inside the template compose wizard and the designer's form drawer.
  Removed surfaces:
  - `FormsView` and the `./views/forms` subpath (the
    `./views/forms/builder` and `./views/forms/renderer` subpaths
    remain).
  - The `./pages/forms` and `./pages/forms/builder` Next.js page shims
    (`/forms`, `/forms/[id]/builder`). Hosts must delete the
    corresponding `app/forms/**` re-export files.
  - `BPMRoutes.forms()` and `BPMRoutes.formBuilder(formId)` — hosts
    providing a custom `BPMRoutes` map must drop these members.
- **`FormBuilderView` is now a pure controlled panel.** The `formId`
  and `embedded` props are removed; the component no longer loads from
  or saves to the server. Use `value` / `onChange` only — server
  persistence happens through the compose wizard or
  `composeApprovalTemplateWithForm`.
- **`TemplateNameModal` is removed.** Template creation goes through
  the compose wizard; the name-and-category modal flow no longer
  exists. `TemplateCategoryOption` now lives in `TemplatesView`.

### Added

- **Template compose wizard** (`./views/templates/compose`,
  `./pages/templates/compose`, route `/templates/compose`):
  `TemplateComposeWizardView` designs a form and an approval flow
  together — the form step embeds the builder, the review step can
  dry-run the flow — and publishes both atomically.
- **Designer upgrades** (`TemplateDesignerView`): embedded mode for
  wizard reuse, an in-page form edit drawer, a dry-run button
  (`showDryRun` prop / `BPM_TEMPLATE_DRY_RUN_ENABLED` env on the page
  shim), and one-click save-and-publish — the publish button forks and
  saves the draft as needed instead of requiring a separate save-draft
  step first.
- **Instance detail sections.** `InstanceDetailView` is split into
  individually exported `InstanceFormSection` /
  `InstanceAttachmentsSection` / `InstanceTasksSection` /
  `InstanceSignaturesSection` / `InstanceHistorySection`, toggleable
  via `showForm` / `showAttachments` / `showTasks` / `showSignatures` /
  `showHistory` props.
- **Notification drawer resolution states.** Resolved task
  notifications render their outcome instead of offering stale
  approve / reject actions.

### Changed

- `TemplatesView`: the create entry routes to the compose wizard (one
  primary 建立模板 button); the modal-based create flow is removed.

### Why a minor

Removes the standalone forms surfaces and `FormBuilderView`'s
server-backed mode — breaking under 0.x SemVer conventions
(0.4.x → 0.5.0).

## 0.4.1 — 2026-05-28

### Fixed

- **`<BPMNextProviders>` no longer breaks BPM views under Next.js 16 App
  Router prerender.** Previous versions wrapped the provider body in
  `<Suspense fallback={null}>` so that `useSearchParams()` could survive
  the static prerender phase. In Next 16, `useSearchParams()` triggers a
  client-side bailout at prerender time, the `<Suspense>` boundary then
  rendered `null`, and `<RouterAdapterProvider>` — which lived **inside**
  that boundary — vanished from the SSR/hydration tree. Every BPM view
  that called `useRouterAdapter()` on mount then threw
  `must be used inside <RouterAdapterProvider>` and Next.js surfaced the
  global error overlay.

  Fix: removed `useSearchParams()` from `BPMNextProviders` entirely. The
  `searchParams()` method on the wired-up `RouterAdapter` now returns a
  lazy snapshot from `defaultBrowserSearchParams()` (i.e.
  `window.location.search` on the client, empty `URLSearchParams` on
  the server). The `<Suspense>` wrapper is gone, so
  `<RouterAdapterProvider>` always mounts immediately and is present in
  every BPM view's ancestor chain throughout SSR and hydration.

- **Error thrown by `useRouterAdapter()` outside a provider pointed at a
  dead subpath.** The hint string referenced
  `<NextRouterAdapterProvider>` from
  `@rytass/bpm-core-react/pages/router-adapter` — neither the component
  nor the subpath has ever existed in the published package. Replaced
  with an accurate hint that names `<BPMNextProviders>` from
  `@rytass/bpm-core-react/next` (Next.js hosts) and
  `<RouterAdapterProvider>` (other hosts).

### Trade-off

- `RouterAdapter.searchParams()` is no longer reactive. Components that
  read it inside a render body will see the URL at first mount but will
  not re-render when the query string changes (without an accompanying
  pathname change). None of the shipped BPM views consume this method,
  so the change is API-compatible for the in-repo consumer. Hosts that
  want reactive query-string state should call Next's
  `useSearchParams()` directly in their page (wrapped in their own
  `<Suspense>` per Next 16 conventions), not via the BPM
  `RouterAdapter`.

### Why a patch

Bug fix only. Public API surface unchanged — same exports, same component
shape, same prop types.

## 0.4.0 — 2026-05-28

### Breaking

- **`<AppLayout>` removed from the public surface.** The 4-group
  Mezzanine `<Layout>` + `<Navigation>` shell BPM used to ship is no
  longer part of `@rytass/bpm-core-react`. Hosts are expected to own
  their navigation chrome and mount BPM views inside their existing
  sidebar / top bar. Together with `AppLayout`, the following exports
  are gone: `AppLayout`, `AppLayoutProps`, `AppNavigationGroup`.
- **Views no longer self-wrap.** Every view (`InboxView`, `FormsView`,
  `TemplatesView`, `AdminOrgsView`, … 13 in total) used to render
  `<AppLayout activeHref=…>…</AppLayout>` internally. They now return
  the page content fragment (a `<PageHeader>` + `<SectionGroup>`
  composition) so a host layout can wrap them. The `activeHref?` prop
  on `TemplatesView` / `DelegationsView` / `TemplateDesignerView` /
  `TemplateVersionsView` / `TemplateCategoriesView` / `AdminOrgsView` /
  `AdminUsersView` / `AdminDelegationsView` /
  `SettingsNotificationsView` is removed because it had no consumer
  after the layout was lifted out.
- **`DashboardPage` props simplified to `{}`** — `activeHref` removed
  for the same reason. The component still renders the five-metric
  workflow dashboard fragment unchanged.
- **`ApprovalInstanceListPage` no longer accepts `activeHref`.** The
  thin delegators (`SentView`, `CcView`, `SearchView`) drop the
  hard-coded `activeHref` argument accordingly.

### Added

- **`<BPMNotificationBellButton />`** — drop-in notification bell for
  host navigations. Opens the BPM `<NotificationDrawer />` (mounted by
  `<Providers>`) on click and renders an unread-count badge from
  `<NotificationUnreadProvider>`. Visual chrome uses Mezzanine
  `NavigationIconButton`, but the button is decoupled from the
  Mezzanine `<Navigation>` container — drop it anywhere in your nav.
  Hosts that want a fully custom trigger can skip this widget and
  consume `useNotificationDrawer().open` + `useNotificationUnread().unreadCount`
  directly.
- **`useBPMMember()` hook** — host-facing alias of `useAuth().member`.
  Returns the currently authenticated `ApiMember | null` without
  exposing the broader `useAuth()` surface.
- **`useBPMLogout()` hook** — host-facing alias of `useAuth().logout`.
  Returns `() => Promise<void>` that calls `logoutApi()` and redirects
  to the configured `loginPath`. Mount on host logout buttons / menu
  items so the host nav does not need to import `useAuth()` directly.

### Removed

- `AppLayout`, `AppLayoutProps`, `AppNavigationGroup` (see Breaking).
- `components/app-navigation.tsx` and `components/app-navigation.module.scss`
  are deleted from the lib source tree.

### Why a minor (0.x semver)

The library is still in `0.x` so breaking changes ride a minor bump per
the project's release convention. The change targets a single consumer
in the monorepo (`apps/client`) plus any external consumer wiring
`@rytass/bpm-core-react` into their own host — both are expected to
follow the migration recipe below.

### Migration

If your host re-exported page shims (`pages/<feature>`), you only need
to add a layout wrapper:

```diff
  // app/layout.tsx
  import { BPMNextProviders } from '@rytass/bpm-core-react/next';
+ import { MyHostLayout } from './_components/host-layout';

  export default function RootLayout({ children }) {
    return (
      <html lang="zh-TW"><body>
-       <BPMNextProviders>{children}</BPMNextProviders>
+       <BPMNextProviders>
+         <MyHostLayout>{children}</MyHostLayout>
+       </BPMNextProviders>
      </body></html>
    );
  }
```

For a reference `MyHostLayout` that reproduces the legacy 4-group BPM
nav using `useBPMRoutes` + `useBPMMember` + `useBPMLogout` +
`<BPMNotificationBellButton />`, copy
`apps/client/src/app/_components/host-layout.tsx` from the BPMCore
repo. Adjust groups, branding, and which routes you expose to match
your host.

If your host imported `AppLayout` directly, swap to the same host
layout pattern — `AppLayout` is no longer exported.

### Documentation

- README's `Usage` section rewritten around the new integration shape
  (host owns the layout; BPM provides widgets).
- New `docs/integration-guide.md` with a step-by-step host integration
  walkthrough, the recommended 4-group nav structure (`我的工作` /
  `查詢與代理` / `簽核設計` / `系統管理`), and notes on consuming the
  widgets / hooks.
- `docs/api-reference.md` updated to reflect the new root-barrel
  surface (`useBPMMember`, `useBPMLogout`, `BPMNotificationBellButton`)
  and the removal of `AppLayout` / `AppLayoutProps` /
  `AppNavigationGroup`.

## 0.3.8 — 2026-05-28

### Fixed

- **`React.ReactElement` return-type annotation** in
  `BPMRoutesProvider` and `RouterAdapterProvider` referenced the
  unimported `React` namespace. Compiled fine under typical `jsx:
  'react-jsx'` configs (which globalize the namespace) but broke
  under stricter consumer setups. Now uses the directly-imported
  `ReactElement` type to match the rest of the file.

### Changed

- **Dashboard "未讀通知" metric tile** now navigates to `routes.inbox()`
  instead of `routes.notifications()`. The previous target had no
  matching `pages/notifications` shim, so the click 404'd on hosts
  that hadn't built their own page at that path. Inbox is the
  most-actionable next step for an unread-notification click; the
  notification drawer bell stays available globally for in-place
  review.

### Documentation

- **`BPMRoutes.notifications()` JSDoc clarified** as a host-extension
  point: BPM's built-in views do not navigate to it by default. The
  default factory still returns `'/notifications'` so consumers can
  mount their own page at that path if desired; no BPM-shipped
  `pages/notifications` shim exists.

### Why a patch

Bug fix + behavior preservation. No public API change.

## 0.3.7 — 2026-05-28

### Documentation

- **`transpilePackages` list expanded** to include `@rytass/bpm-core-client`
  and `@rytass/bpm-core-shared` alongside `@rytass/bpm-core-react`. With
  pnpm strict mode + Turbopack, transitive peer-dep resolution into
  `node_modules/.pnpm/...` requires every package in the chain to be
  listed explicitly — previous versions only mentioned `@rytass/bpm-core-react`.
- **README "Status" banner refreshed** to `0.3.7` with a note pointing
  at the per-release CHANGELOG history.

### Why a patch

Documentation only.

## 0.3.6 — 2026-05-28

No source change. Lockstep peerDependency bump to `^0.1.9`.

## 0.3.5 — 2026-05-28

No source change. Lockstep peerDependency bump to `^0.1.8`.

## 0.3.4 — 2026-05-28

### Documentation

- **README "Mounting BPM under a non-root URL prefix"** added. Shows
  the exhaustive `createPrefixedRoutes(prefix)` factory covering all
  **19** `BPMRoutes` entries (previously the README only sketched
  2-3). Spreading `createDefaultBPMRoutes()` first means new BPMCore
  versions that add routes never silently regress consumer hosts.

### Why a patch

Documentation-only. No source change.

## 0.3.3 — 2026-05-28

### Fixed

- **Dist `.d.ts` files leaked workspace-source paths.** The 0.3.0–0.3.2
  release shipped declaration files that contained relative imports back
  into the vendor's monorepo (e.g. `import { ApiMember } from
  '../../libs/bpm-core-client/src/index.ts'`), which broke `tsc` for any
  consumer that didn't have BPMCore's source on disk at that exact
  relative path. The build now passes `compilerOptions.paths: {}` to
  `vite-plugin-dts` so the published types reference packages by their
  npm names (`@rytass/bpm-core-client`) rather than by resolved aliases.

### Added

- **`BPMNextProviders` props are now typed and forwarded.** The
  `loginPath`, `publicPaths`, and `locale` props were always accepted by
  the inner `<Providers>` but the `next` subpath wrapper hid them. They
  are now part of the exported `BPMNextProvidersProps` interface and
  forwarded through. Default `loginPath` remains `'/login'`, so hosts
  with a different auth route must pass their override explicitly.

### Documentation

- `BPMRoutes.caseDetail` and `BPMRoutes.caseNew(templateId?)` JSDoc
  carries `@example` annotations showing the default factory's literal
  paths so consumers can see what they're overriding without reading
  the source.

### Why a patch

The d.ts fix only affected consumers' type-check experience — runtime
behavior didn't change. The `BPMNextProviders` props forwarding is
additive (props were silently dropped before, now they work).

## 0.3.2 — 2026-05-28

### Added

- **`BPMRoutesContext` + `BPMRoutesProvider` + `useBPMRoutes()`** — opt-in
  path-mapping for hosts that embed BPM views under their own URL prefix.
  All BPM internal cross-navigation (instance detail, instance new,
  template designer, template versions, template categories, form
  builder, etc.) now resolves through `routes.caseDetail(id)` instead of
  inline `\`/instances/${id}\``. When no provider is mounted,
  `createDefaultBPMRoutes()` reproduces the previous string literals so
  upgrades from 0.3.1 require zero changes.

  Re-exported from the root barrel and from `@rytass/bpm-core-react/next`.

  Example (Next.js host mounting BPM under `/workspace`):

  ```tsx
  import { BPMRoutesProvider } from '@rytass/bpm-core-react/next';

  <BPMRoutesProvider value={{
    caseDetail: (id) => `/workspace/cases/${id}`,
    caseNew: (templateId) =>
      `/workspace/cases/new${templateId ? `?t=${templateId}` : ''}`,
    templates: () => '/workspace/templates',
    templateDesigner: (id) => `/workspace/templates/${id}/designer`,
    // ...rest follows the BPMRoutes interface
  }}>
    {children}
  </BPMRoutesProvider>
  ```

### Why a patch (additive only)

The provider is optional and the default factory preserves the exact
0.3.1 routes. No public symbol removed, no existing type signature
changed.

## 0.3.1 — 2026-05-27

### Fixed

- **`AppLayout` slot detection — the "left sidebar disappeared" bug.**
  Mezzanine `<Layout>` discovers its sidebar slot by component-identity
  match (`child.type === Navigation`). The previous `<AppNavigation>`
  wrapper rendered `<Navigation>` internally, so `<Layout><AppNavigation
  />...</Layout>` would silently drop the sidebar because `AppNavigation`
  ≠ `Navigation`. This shipped in 0.3.0 and broke every embedded view.

### ⚠️ Breaking

- **`AppNavigation` → `AppLayout`.** The standalone navigation component
  is replaced by `AppLayout`, which composes Mezzanine's
  `<Layout> + <Navigation> + <Layout.Main>{children}</Layout.Main>`
  internally. All 12 internal views were migrated.

  Migration for consumers who imported `AppNavigation` directly (very
  rare — most consume the `pages/*` shims which already use `AppLayout`):

  ```diff
  - import { AppNavigation } from '@rytass/bpm-core-react';
  + import { AppLayout } from '@rytass/bpm-core-react';

  - <Layout>
  -   <AppNavigation activeHref="/inbox" />
  -   <Layout.Main>
  -     <PageHeader title="待簽" />
  -     <SectionGroup>...</SectionGroup>
  -   </Layout.Main>
  - </Layout>
  + <AppLayout activeHref="/inbox">
  +   <PageHeader title="待簽" />
  +   <SectionGroup>...</SectionGroup>
  + </AppLayout>
  ```

  The exported types are now `AppLayoutProps` and `AppNavigationGroup`
  (the latter is the typed shape for overriding the 4-group nav tree via
  the `groups` prop).

## 0.3.0 — 2026-05-27

### Added

- **Full admin surface.** Up from the 0.2.0 login-only POC to 12 view
  subpaths, 19 Next.js page shims (`pages/<feature>`), and 4 view group
  barrels (`views/workflow`, `views/instances`, `views/settings`,
  `views/admin`).
- **`@rytass/bpm-core-react/next` subpath** — `<BPMNextProviders>`
  composes RouterAdapter + AuthProvider + NotificationDrawerProvider +
  NotificationUnreadProvider + CalendarConfigProviderMoment in one wrap.
- **Root barrel foundation** — Providers, hooks (`useAuth`,
  `useRouterAdapter`, `useNotificationUnread`,
  `useNotificationDrawer`), `AppNavigation`, `NotificationDrawer`,
  `ApprovalInstanceListPage`, `DashboardPage`, `BPMFormField`,
  `MemberPicker`, `OrgUnitPicker`, `PositionPicker`.

### Changed

- **Server Components everywhere by default.** `pages/<feature>` modules
  are now Server Components that export `default` + `metadata`. The
  `'use client'` boundary lives inside the underlying `<F>View`. The
  prior intermediate `<F>ClientView` shim layer (19 files) is removed.
- **`InstanceNewView` lifts `searchParams` to a prop.** Pages read
  `searchParams.templateId` server-side and pass it down instead of the
  view reading the browser URL.
- **Root page `/` performs a server-side redirect to `/dashboard`** for
  authenticated users (previously a client-side bounce).

## 0.2.0 — 2026-05-26

### Added

- Initial POC release. Login chain only (`/views/login`, `/pages/login`,
  providers, RouterAdapter). The remaining views planned for 0.3.0.
- Vite library-mode build pipeline emitting per-format chunks
  (`.js` for ESM, `.cjs` for CJS), SCSS CSS Modules with `bpm_` scope
  prefix, `'use client'` directive preserved via
  `rollup-preserve-directives`, type definitions via `vite-plugin-dts`.
- Decoupled from `next/navigation` via the `RouterAdapter` context —
  framework-agnostic consumers can plug in their own router.
