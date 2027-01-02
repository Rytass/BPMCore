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
- **assistant:** tell the assistant about the case title setting ([b05cc936](https://github.com/Rytass/BPMCore/commit/b05cc936))
- **form:** name data-source options in composed case titles ([bdb8c060](https://github.com/Rytass/BPMCore/commit/bdb8c060))
- **adhoc:** read the held member on its own so an older server keeps answering ([37f44a47](https://github.com/Rytass/BPMCore/commit/37f44a47))
- **notification:** name the recipient as the holder in SLA notices ([3cbb79e6](https://github.com/Rytass/BPMCore/commit/3cbb79e6))
- **react:** show the launch form when the draft lookup stalls ([cb3409ab](https://github.com/Rytass/BPMCore/commit/cb3409ab))
- **workflow:** call a preview stage unknown when expression time runs out ([6d761f5a](https://github.com/Rytass/BPMCore/commit/6d761f5a))
- **workflow:** keep a draft saved elsewhere when one is submitted ([d79e2709](https://github.com/Rytass/BPMCore/commit/d79e2709))
- **form:** only allow unfilled or hidden fields to be missing from a composed title ([1e119755](https://github.com/Rytass/BPMCore/commit/1e119755))
- **workflow:** tell a route the engine refuses from one still to be decided ([18855fe8](https://github.com/Rytass/BPMCore/commit/18855fe8))
- **react:** confirm before discarding a launch form draft ([3801cd1b](https://github.com/Rytass/BPMCore/commit/3801cd1b))
- **notification:** auto-approve a task that several members sign only once ([6129910a](https://github.com/Rytass/BPMCore/commit/6129910a))
- **client:** send holdRequester only when a pre-approval asks for it ([080d8678](https://github.com/Rytass/BPMCore/commit/080d8678))
- **workflow-engine:** store org unit form values the way the directory spells them ([c60e47c1](https://github.com/Rytass/BPMCore/commit/c60e47c1))
- **react:** keep a late draft answer off the next launch form ([acbd0a29](https://github.com/Rytass/BPMCore/commit/acbd0a29))
- **workflow:** do not name approvers the preview cannot be sure of ([769fd4e6](https://github.com/Rytass/BPMCore/commit/769fd4e6))
- **form:** keep composed case titles after later fills and assistant undo ([7375b737](https://github.com/Rytass/BPMCore/commit/7375b737))
- **workflow:** check the org units a condition keeps, not only new ones ([165662c6](https://github.com/Rytass/BPMCore/commit/165662c6))
- **designer:** never show an org unit id in a condition ([22211ced](https://github.com/Rytass/BPMCore/commit/22211ced))
- **notification:** skip an escalation to any manager who has a seat ([80802088](https://github.com/Rytass/BPMCore/commit/80802088))
- **notification:** escalate a task that several members sign only once ([ce7c4422](https://github.com/Rytass/BPMCore/commit/ce7c4422))
- **workflow-engine:** keep a reopened pre-approval a pre-approval ([3c49a6e9](https://github.com/Rytass/BPMCore/commit/3c49a6e9))
- **workflow-engine:** record that a pre-approval handed the stage back ([c25462a8](https://github.com/Rytass/BPMCore/commit/c25462a8))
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

- **workflow:** refuse a contains-any list that would become another condition ([4d910f37](https://github.com/Rytass/BPMCore/commit/4d910f37))
- **workflow:** refuse a filled-in condition that cannot guard its field ([3c0dfecf](https://github.com/Rytass/BPMCore/commit/3c0dfecf))
- **designer:** name the stage when the applicant is approver and excluded ([dd5ccdb5](https://github.com/Rytass/BPMCore/commit/dd5ccdb5))

### ❤️ Thank You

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

- **attachment:** fail the list when a permission read fails ([3b9b4e22](https://github.com/Rytass/BPMCore/commit/3b9b4e22))
- **designer:** accept a condition stored as structured fields only ([13c23dba](https://github.com/Rytass/BPMCore/commit/13c23dba))
- ⚠️  **bpm-core:** require typeorm 0.3.25 or later ([4b5596b2](https://github.com/Rytass/BPMCore/commit/4b5596b2))
- keep hosts of 0.32 working with template viewer grants ([81367702](https://github.com/Rytass/BPMCore/commit/81367702))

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
- **designer:** expose flow settings that had no control ([562d2dba](https://github.com/Rytass/BPMCore/commit/562d2dba))
- **form:** set table list display and file types in the form builder ([38a52427](https://github.com/Rytass/BPMCore/commit/38a52427))

### 🩹 Fixes

- **designer:** mark timeout actions the API has off instead of hiding them ([ed29587f](https://github.com/Rytass/BPMCore/commit/ed29587f))
- **notification:** keep the settings page working on every host ([3028fcfe](https://github.com/Rytass/BPMCore/commit/3028fcfe))
- **instances:** say a case was not found in words and draw the PDF toolbar icons ([#160](https://github.com/Rytass/BPMCore/issues/160), [#159](https://github.com/Rytass/BPMCore/issues/159))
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
- **client:** translate the excluded approver source line ([aade477e](https://github.com/Rytass/BPMCore/commit/aade477e))
- **client:** translate the excludeFormMembers lint lines ([78a10f30](https://github.com/Rytass/BPMCore/commit/78a10f30))
- **client:** add the excluded form member reassignment code ([7e46e147](https://github.com/Rytass/BPMCore/commit/7e46e147))
- **client:** pass a membership search text to the organization dashboard ([79dd9bc5](https://github.com/Rytass/BPMCore/commit/79dd9bc5))
- **react:** let the inbox table scroll instead of folding columns ([32a257fe](https://github.com/Rytass/BPMCore/commit/32a257fe))
- **react:** let the inbox choose its columns, search and sort ([30b27b52](https://github.com/Rytass/BPMCore/commit/30b27b52))
- **client:** add the inbox page query ([295cc1ea](https://github.com/Rytass/BPMCore/commit/295cc1ea))
- **workflow-engine:** add the inbox page query with host columns ([ef4cddc3](https://github.com/Rytass/BPMCore/commit/ef4cddc3))
- **workflow-engine:** add the rules of the inbox page ([2477022e](https://github.com/Rytass/BPMCore/commit/2477022e))

### 🩹 Fixes

- **template:** refuse to publish a stage whose position was deleted ([6732f5a0](https://github.com/Rytass/BPMCore/commit/6732f5a0))
- **search:** name what the case search really matches ([07713043](https://github.com/Rytass/BPMCore/commit/07713043))
- **designer:** say what a notify node does when its field is filled in later ([b65a9ed6](https://github.com/Rytass/BPMCore/commit/b65a9ed6))
- **organization:** refuse a tree draft that closes a cycle and re-check rules under the lock ([1f5c5007](https://github.com/Rytass/BPMCore/commit/1f5c5007))
- **organization:** run org unit writes in turn and re-read rows under the lock ([0c953299](https://github.com/Rytass/BPMCore/commit/0c953299))
- **organization:** lock an org unit while it is deleted or assigned ([50872c3c](https://github.com/Rytass/BPMCore/commit/50872c3c))
- **organization:** lock a position while it is deleted or assigned ([bb752fe9](https://github.com/Rytass/BPMCore/commit/bb752fe9))
- **dev:** keep the supervisor socket reachable from deep worktrees ([3d096dfd](https://github.com/Rytass/BPMCore/commit/3d096dfd))
- **sla:** escalate past managers a stage keeps out, and record waived chain seats ([ccc3e797](https://github.com/Rytass/BPMCore/commit/ccc3e797))
- **organization:** keep the write hook on the caller's transaction ([67c36b8e](https://github.com/Rytass/BPMCore/commit/67c36b8e))
- **template:** align the form exclusion default and warn where its manager is looked up ([b2031bcf](https://github.com/Rytass/BPMCore/commit/b2031bcf))
- **workflow-engine:** apply whenEmpty when a form pick empties a manager chain's top seat ([4af72080](https://github.com/Rytass/BPMCore/commit/4af72080))
- **template:** refuse a notify node that reads a member field before it is filled ([c824fd6a](https://github.com/Rytass/BPMCore/commit/c824fd6a))
- **react:** keep the exclude-form-members labels on one line ([ac292868](https://github.com/Rytass/BPMCore/commit/ac292868))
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
- **designer:** shorten the stage exception setting names ([bcd7823c](https://github.com/Rytass/BPMCore/commit/bcd7823c))
- **workflow-engine:** refuse a scope-limited POSITION stage on a case without a scope ([1a333197](https://github.com/Rytass/BPMCore/commit/1a333197))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Luca

## 0.30.0 (2026-12-18)

### 🚀 Features

- **bpm-core-client:** export formatAttachmentSizeLimit for size limit labels ([ca071d98](https://github.com/Rytass/BPMCore/commit/ca071d98))
- **bpm-core-client:** upload attachments as a raw byte stream when the host sets a URL ([64bf6e76](https://github.com/Rytass/BPMCore/commit/64bf6e76))

### 🩹 Fixes

- **react:** show a dash in empty read-only fields ([e96bfaa9](https://github.com/Rytass/BPMCore/commit/e96bfaa9))
- **react:** leave empty read-only fields blank instead of showing a placeholder ([0a3a9621](https://github.com/Rytass/BPMCore/commit/0a3a9621))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.29.0 (2026-12-17)

### 🚀 Features

- **responsive:** add compact viewport and coarse pointer hooks and a fit-drawer class ([c0e014a9](https://github.com/Rytass/BPMCore/commit/c0e014a9))
- **responsive:** let BPMResponsiveTable measure its own wrapper ([d9131764](https://github.com/Rytass/BPMCore/commit/d9131764))
- **responsive:** add BPMResponsiveTable with a card list below 680px ([5d37ccdb](https://github.com/Rytass/BPMCore/commit/5d37ccdb))
- **responsive:** fit table columns to the measured container width ([e776845b](https://github.com/Rytass/BPMCore/commit/e776845b))
- **inbox:** responsive columns and page actions for approval lists ([e3d32f52](https://github.com/Rytass/BPMCore/commit/e3d32f52))
- **responsive:** add BPMPageActions and row action overflow ([c1c54e9c](https://github.com/Rytass/BPMCore/commit/c1c54e9c))
- **responsive:** add useResponsiveColumns with column priorities ([331039cd](https://github.com/Rytass/BPMCore/commit/331039cd))
- **react:** responsive breakpoints, useContainerTier and page container ([93cb3421](https://github.com/Rytass/BPMCore/commit/93cb3421))
- **designer:** let the assistant set recall, supplement attachments and manager org scope ([5aa7a699](https://github.com/Rytass/BPMCore/commit/5aa7a699))
- **designer:** let the assistant set a node's entry condition ([62ea557b](https://github.com/Rytass/BPMCore/commit/62ea557b))
- **designer:** let the assistant set a stage's return rules ([b404b1fb](https://github.com/Rytass/BPMCore/commit/b404b1fb))
- **client:** read the organisation trees a member may scope a submission to ([b6fb2829](https://github.com/Rytass/BPMCore/commit/b6fb2829))
- **react:** add info tooltip to BPMFormField labels ([858cdc3c](https://github.com/Rytass/BPMCore/commit/858cdc3c))

### 🩹 Fixes

- **settings:** wrap the notification filters in narrow containers ([4675a2c2](https://github.com/Rytass/BPMCore/commit/4675a2c2))
- **responsive:** render BPMPageActions as the PageHeader ([83955ea2](https://github.com/Rytass/BPMCore/commit/83955ea2))
- **template:** clear description on null and skip no-op template updates ([c16e0847](https://github.com/Rytass/BPMCore/commit/c16e0847))
- **designer:** give the embedded drawer the flow-only prompt and tools ([5270b09a](https://github.com/Rytass/BPMCore/commit/5270b09a))
- **designer:** align the assistant's rules and tool descriptions with the workspace ([917f2fd4](https://github.com/Rytass/BPMCore/commit/917f2fd4))
- **react:** trim case detail modal explanations ([08f7160c](https://github.com/Rytass/BPMCore/commit/08f7160c))
- **react:** move webhook endpoint row actions into a menu ([5b43ae17](https://github.com/Rytass/BPMCore/commit/5b43ae17))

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
- **client:** read a case's submission scope in a query of its own ([04cc92cc](https://github.com/Rytass/BPMCore/commit/04cc92cc))
- **workflow-engine:** keep a scoped case limited when its scope units are gone ([961bba1b](https://github.com/Rytass/BPMCore/commit/961bba1b))
- **workflow-engine:** match a submission scope sent in uppercase ([148c87ff](https://github.com/Rytass/BPMCore/commit/148c87ff))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Luca

## 0.28.5 (2026-12-14)

### 🚀 Features

- **react:** offer the initiator a recall button and a designer switch for it ([cffaa655](https://github.com/Rytass/BPMCore/commit/cffaa655))

### 🩹 Fixes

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
- **client:** check noOverlap, after and earliest before a form is submitted ([025efa77](https://github.com/Rytass/BPMCore/commit/025efa77))
- **bpm-core:** enforce form date rules on submit, resubmit and approver fill ([8f95f5b9](https://github.com/Rytass/BPMCore/commit/8f95f5b9))
- **shared:** let the form assistant set date rules and noOverlap ([f8d904b9](https://github.com/Rytass/BPMCore/commit/f8d904b9))
- **shared:** add noOverlap, after and earliest date rules for form fields ([ea86c322](https://github.com/Rytass/BPMCore/commit/ea86c322))

### 🩹 Fixes

- **client:** check an approver's fill against the whole form's dates ([255717e1](https://github.com/Rytass/BPMCore/commit/255717e1))
- **form:** treat an empty default as no default on a required readonly field ([fa381238](https://github.com/Rytass/BPMCore/commit/fa381238))
- **bpm-core:** judge a host-prefilled member in a field an approver fills later ([55dfd0f5](https://github.com/Rytass/BPMCore/commit/55dfd0f5))
- **bpm-core:** judge earliest only on the values an action writes ([4332c83c](https://github.com/Rytass/BPMCore/commit/4332c83c))
- **form:** cap the earliest date span and never fail a submit on it ([3c0589c7](https://github.com/Rytass/BPMCore/commit/3c0589c7))
- **form:** refuse a non-standard date value where a date rule reads it ([9c4c7bce](https://github.com/Rytass/BPMCore/commit/9c4c7bce))

### ❤️ Thank You

- Kai-Chieh Yang

## 0.28.3 (2026-12-13)

This was a version bump only for bpm-core-client to align it with other projects, there were no code changes.

## 0.28.2 (2026-12-13)

### 🚀 Features

- **shared:** keep master-detail summary columns in step with table columns ([f495b2ed](https://github.com/Rytass/BPMCore/commit/f495b2ed))
- **react:** render a master-detail table field as a row list and an editor ([6691d73b](https://github.com/Rytass/BPMCore/commit/6691d73b))
- **shared:** let a table field opt into master-detail display ([e9301bb2](https://github.com/Rytass/BPMCore/commit/e9301bb2))

### 🩹 Fixes

- **shared:** follow each summary entry by its column, not its key ([2216609d](https://github.com/Rytass/BPMCore/commit/2216609d))
- **react:** group summary digits and keep option names with moved rows ([b9d5fd60](https://github.com/Rytass/BPMCore/commit/b9d5fd60))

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

- **client:** add supplement attachment api ([41621baf](https://github.com/Rytass/BPMCore/commit/41621baf))
- **attachment:** supplement attachments after close ([cbde364e](https://github.com/Rytass/BPMCore/commit/cbde364e))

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
- **template:** workspace assistant tab context, tools and wiring ([#196](https://github.com/Rytass/BPMCore/pull/196))
- **template:** redesign the publish tab as checks, inline dry run and release ([#195](https://github.com/Rytass/BPMCore/pull/195))
- **template:** redesign the flow canvas and node inspector ([#194](https://github.com/Rytass/BPMCore/pull/194))
- **template:** redesign the template list ([#190](https://github.com/Rytass/BPMCore/pull/190))
- **template:** workspace header, autosave and 基本設定 redesign ([#193](https://github.com/Rytass/BPMCore/pull/193))
- **form-builder:** three-pane form designer with multi-rule conditions ([#192](https://github.com/Rytass/BPMCore/pull/192))
- **template:** version history drawer redesign and release note ([#189](https://github.com/Rytass/BPMCore/pull/189))
- **template:** redesign the field access matrix for the workspace ([#188](https://github.com/Rytass/BPMCore/pull/188))
- **template:** bring the workspace assistant panel closer to the design ([66eea645](https://github.com/Rytass/BPMCore/commit/66eea645))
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
- **template:** have the assistant ask for a saved draft before using a new field in a condition ([accf255c](https://github.com/Rytass/BPMCore/commit/accf255c))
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

- keep the LIKE escape helper internal and tidy the add-signer lookup ([e08ee3d8](https://github.com/Rytass/BPMCore/commit/e08ee3d8))

### ❤️ Thank You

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

### ❤️ Thank You

- Kai-Chieh Yang

## 0.25.2 (2026-11-24)

This was a version bump only for bpm-core-client to align it with other projects, there were no code changes.

## 0.25.1 (2026-11-24)

This was a version bump only for bpm-core-client to align it with other projects, there were no code changes.

## 0.25.0 (2026-11-24)

### 🚀 Features

- **workflow:** make skippable excludeNodeActors stages opt-in per host ([9bc4e81e](https://github.com/Rytass/BPMCore/commit/9bc4e81e))
- **designer:** follow the host's excludeNodeActors signed-stage rule ([53431b76](https://github.com/Rytass/BPMCore/commit/53431b76))
- **workflow:** let a host keep excludeNodeActors stages signer-only ([5d5e3f47](https://github.com/Rytass/BPMCore/commit/5d5e3f47))

### 🩹 Fixes

- **designer:** stop flagging a pass-through exclusive gateway as an unfinished condition split ([95bf2b75](https://github.com/Rytass/BPMCore/commit/95bf2b75))
- **shared:** let a pass-through exclusive gateway skip the condition and default checks ([c00b0ad2](https://github.com/Rytass/BPMCore/commit/c00b0ad2))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.24.1 (2026-11-18)

This was a version bump only for bpm-core-client to align it with other projects, there were no code changes.

## 0.24.0 (2026-11-14)

### 🚀 Features

- **bpm-core-client:** list stuck approval instances a page at a time ([9cdd7d49](https://github.com/Rytass/BPMCore/commit/9cdd7d49))
- **bpm-core:** page the stuck approval instance list ([6cd50975](https://github.com/Rytass/BPMCore/commit/6cd50975))
- **bpm-core-react:** mount the stuck approval instances page like the other admin pages ([fc19c298](https://github.com/Rytass/BPMCore/commit/fc19c298))
- **bpm-core:** let an administrator cancel an approval instance and tell its initiator ([03674ced](https://github.com/Rytass/BPMCore/commit/03674ced))
- let reassignMemberTasks take an optional list of task ids ([4b3c22a1](https://github.com/Rytass/BPMCore/commit/4b3c22a1))
- **bpm-core:** check a manager chain continuation at publish and translate its lint ([6662b051](https://github.com/Rytass/BPMCore/commit/6662b051))

### 🩹 Fixes

- **bpm-core:** tell the initiator of an administrator cancel only after it commits ([2fca97e7](https://github.com/Rytass/BPMCore/commit/2fca97e7))
- **bpm-core:** export the administrator cancel input like the other workflow inputs ([988981ae](https://github.com/Rytass/BPMCore/commit/988981ae))

### 🔥 Performance

- **workflow-engine:** index the ADVANCE_FAILED rows the stuck list reads ([2cf16d8d](https://github.com/Rytass/BPMCore/commit/2cf16d8d))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.23.0 (2026-11-14)

### 🚀 Features

- **form-data-source:** locate approver-fill VALUE_NOT_RESOLVED on its field or cell ([1a17907a](https://github.com/Rytass/BPMCore/commit/1a17907a))
- **bpm-core-client:** expose host error code on BPMGraphQLRequestError ([3a388721](https://github.com/Rytass/BPMCore/commit/3a388721))
- **bpm-core-react:** pass column-mode table access to approver fill ([c4fcb87d](https://github.com/Rytass/BPMCore/commit/c4fcb87d))
- **bpm-core-react:** add per-table access to form renderer ([98cd5208](https://github.com/Rytass/BPMCore/commit/98cd5208))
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
- **template:** add key, hostManaged and launchMode to client SDK ([9b8e04fd](https://github.com/Rytass/BPMCore/commit/9b8e04fd))
- **form:** expose hostManaged and opt-in host filter in client ([1894240f](https://github.com/Rytass/BPMCore/commit/1894240f))
- **bpm-core-client:** drop the boolean REQUIRED lint message ([09123423](https://github.com/Rytass/BPMCore/commit/09123423))
- **instances:** filter approval instances by template key ([18d496c7](https://github.com/Rytass/BPMCore/commit/18d496c7))
- **conditions:** optionally read unfilled form fields as null ([958d3be6](https://github.com/Rytass/BPMCore/commit/958d3be6))
- **template:** add a HOST_ONLY launch mode to template versions ([d83db05e](https://github.com/Rytass/BPMCore/commit/d83db05e))
- **initiator:** let a host add customFields to the built snapshot ([609bc5ab](https://github.com/Rytass/BPMCore/commit/609bc5ab))
- **inbox:** filter inbox and approval history by template ([6870883a](https://github.com/Rytass/BPMCore/commit/6870883a))
- **migrations:** add the host integration round schema ([34eef9b2](https://github.com/Rytass/BPMCore/commit/34eef9b2))

### 🩹 Fixes

- **workflow-engine:** report only changed keys to the resubmit guard ([53d7bdb2](https://github.com/Rytass/BPMCore/commit/53d7bdb2))
- **workflow-lint:** translate the table dependent-column publish error ([2a2b72eb](https://github.com/Rytass/BPMCore/commit/2a2b72eb))
- **workflow-engine:** read grant units for summaries and keep whole-field writes ([2fa00549](https://github.com/Rytass/BPMCore/commit/2fa00549))
- **form:** select hostManaged in updateFormDefinition and readFormBuilder ([6563194c](https://github.com/Rytass/BPMCore/commit/6563194c))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.22.0 (2026-11-13)

### 🚀 Features

- **form-data-source:** judge form options per template with a FORM_OPTIONS purpose ([290fc320](https://github.com/Rytass/BPMCore/commit/290fc320))
- **client:** add paged inbox and approval history lists ([6a4e2735](https://github.com/Rytass/BPMCore/commit/6a4e2735))
- ⚠️  **workflow:** page the inbox and approval history queries ([796fdb04](https://github.com/Rytass/BPMCore/commit/796fdb04))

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
- **workflow-engine:** keep earlier-stage approvers out of a node ([151adb0a](https://github.com/Rytass/BPMCore/commit/151adb0a))
- **react:** ask for the approval comment in the designer and on the approve dialog ([f80aaf04](https://github.com/Rytass/BPMCore/commit/f80aaf04))

### 🩹 Fixes

- **shared:** count excludeNodeActors handing over to the initiator's managers as multiple approvers ([6c5e7de6](https://github.com/Rytass/BPMCore/commit/6c5e7de6))
- **bpm-core:** build one workflow engine so every caller sees the host resolver ([3e172843](https://github.com/Rytass/BPMCore/commit/3e172843))
- **workflow-engine:** time out the initiator customFields resolver and keep its errors server-side ([45ff109d](https://github.com/Rytass/BPMCore/commit/45ff109d))
- **shared:** refuse a manager chain notify recipient without a whole-number level ([cdca8b1e](https://github.com/Rytass/BPMCore/commit/cdca8b1e))
- **workflow-engine:** count a repeated file_upload id once, as the binding does ([d75adb5c](https://github.com/Rytass/BPMCore/commit/d75adb5c))
- **shared:** keep manager chain level and stage ids as written ([1c741259](https://github.com/Rytass/BPMCore/commit/1c741259))
- **workflow-engine:** hold a set-form-field write to member and unit value shapes ([c9d0523c](https://github.com/Rytass/BPMCore/commit/c9d0523c))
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
- **api:** add a staging notify webhook showcase pushed over SSE ([0cb3ea5](https://github.com/Rytass/BPMCore/commit/0cb3ea5))

### 🩹 Fixes

- **client:** read form data issues all or nothing ([c0e4281](https://github.com/Rytass/BPMCore/commit/c0e4281))
- **shared:** name the table, not a column, for a malformed filterable table ([c4b0420](https://github.com/Rytass/BPMCore/commit/c4b0420))
- **shared:** describe filterable value mismatches in Chinese ([afd27a7](https://github.com/Rytass/BPMCore/commit/afd27a7))
- **client:** name data-source values in case titles from the option snapshot ([14ade77](https://github.com/Rytass/BPMCore/commit/14ade77))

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
- **bpm-core:** refuse a form attachment the case may not take ([4710a23](https://github.com/Rytass/BPMCore/commit/4710a23))
- **bpm-core:** bind a free attachment only for the members who file the case ([ecd9d76](https://github.com/Rytass/BPMCore/commit/ecd9d76))
- **bpm-core-react:** list every attachment a file_upload value holds ([da7ee9b](https://github.com/Rytass/BPMCore/commit/da7ee9b))
- **bpm-core:** release form attachments a resubmit no longer refers to ([2580381](https://github.com/Rytass/BPMCore/commit/2580381))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.18.1 (2026-11-01)

### 🚀 Features

- add form-field and prior-node approver sources ([#132](https://github.com/Rytass/BPMCore/pull/132))

### 🩹 Fixes

- **bpm-core-react:** fill timeline rows only from their own decision ([f336c1d](https://github.com/Rytass/BPMCore/commit/f336c1d))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang @coollugi

## 0.18.0 (2026-10-28)

### 🚀 Features

- **bpm-core-client:** check text field formats in a Web Worker ([a3c3d65](https://github.com/Rytass/BPMCore/commit/a3c3d65))
- **bpm-core-react:** name text length and format errors on the case pages ([074d4b9](https://github.com/Rytass/BPMCore/commit/074d4b9))
- **bpm-core-client:** check text length and format before sending ([b57e857](https://github.com/Rytass/BPMCore/commit/b57e857))

### 🩹 Fixes

- **bpm-core:** ask the directory only about delegation rules in scope ([022304e](https://github.com/Rytass/BPMCore/commit/022304e))
- **bpm-core:** hold service-task text writes to the field's rules ([fcde1df](https://github.com/Rytass/BPMCore/commit/fcde1df))
- **bpm-core-react:** check formats off the main thread on the case pages ([58a1a9d](https://github.com/Rytass/BPMCore/commit/58a1a9d))
- **bpm-core:** keep the directory's error out of the delegation refusal ([14ccd0e](https://github.com/Rytass/BPMCore/commit/14ccd0e))
- **bpm-core:** refuse to dispatch when the delegation directory lookup fails ([8ef8a88](https://github.com/Rytass/BPMCore/commit/8ef8a88))
- **bpm-core:** check the type of a text field whose visibleWhen is false ([b256040](https://github.com/Rytass/BPMCore/commit/b256040))
- **shared:** report a non-text value on a text field that has rules ([41eac23](https://github.com/Rytass/BPMCore/commit/41eac23))

### 🔥 Performance

- **bpm-core:** ask the host directory once per node when resolving delegation ([cb62b00](https://github.com/Rytass/BPMCore/commit/cb62b00))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.9 (2026-10-27)

### 🚀 Features

- **bpm-core-client:** add listInactiveMembersWithOpenTasks ([5f8b615](https://github.com/Rytass/BPMCore/commit/5f8b615))
- **bpm-core-client:** send the resubmission comment ([ce3883a](https://github.com/Rytass/BPMCore/commit/ce3883a))

### 🩹 Fixes

- **bpm-core-client:** send only UpdateMembershipInput fields from updateMembership ([1c01f6f](https://github.com/Rytass/BPMCore/commit/1c01f6f))

### ❤️ Thank You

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
- **bpm-core-react:** send only the fill fields the approver changed ([1250eac](https://github.com/Rytass/BPMCore/commit/1250eac))
- **template:** stop rethrowing designer save and publish errors ([af93e67](https://github.com/Rytass/BPMCore/commit/af93e67))
- **bpm-core-client:** update launch mocks for the template version definition ([452d600](https://github.com/Rytass/BPMCore/commit/452d600))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.6 (2026-10-20)

### 🩹 Fixes

- **form:** read the first field error without Array.prototype.at ([abc14a8](https://github.com/Rytass/BPMCore/commit/abc14a8))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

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

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.17.3 (2026-10-19)

### 🚀 Features

- **react:** add a BPM message language provider ([355b15c](https://github.com/Rytass/BPMCore/commit/355b15c))
- **template:** translate publish lint lines per language ([60fa7bc](https://github.com/Rytass/BPMCore/commit/60fa7bc))
- **client:** translate structural publish-lint lines into designer copy ([490339c](https://github.com/Rytass/BPMCore/commit/490339c))

### 🩹 Fixes

- **template:** address review of the lint translation ([26d7a54](https://github.com/Rytass/BPMCore/commit/26d7a54))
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

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.17.0 (2026-10-15)

### 🚀 Features

- ⚠️  **workflow-engine:** end SLA-terminated instances as EXPIRED ([7dcca4e](https://github.com/Rytass/BPMCore/commit/7dcca4e))
- **template:** allow lastDecision in edge conditions ([e8b4788](https://github.com/Rytass/BPMCore/commit/e8b4788))
- **client:** add administrator task reassignment API wrappers ([eac273c](https://github.com/Rytass/BPMCore/commit/eac273c))
- **workflow-engine:** add administrator in-place task reassignment ([02ce920](https://github.com/Rytass/BPMCore/commit/02ce920))
- **client:** pass a successor unit when retiring an org unit ([e527c3c](https://github.com/Rytass/BPMCore/commit/e527c3c))
- ⚠️  **organization:** retire org units into a successor unit ([514e0b2](https://github.com/Rytass/BPMCore/commit/514e0b2))

### 🩹 Fixes

- **migrations:** check pg_trgm with the other required extensions ([30a1e58](https://github.com/Rytass/BPMCore/commit/30a1e58))
- **template:** check CEL roots per call site on publish ([868d236](https://github.com/Rytass/BPMCore/commit/868d236))
- ⚠️  **delegation:** order rules by priority, higher first ([96cca55](https://github.com/Rytass/BPMCore/commit/96cca55))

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

### ❤️ Thank You

- Chia Yu Pai @fantasywind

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
- **workflow-client:** select nodeLabel wherever tasks are selected ([273bd4f](https://github.com/Rytass/BPMCore/commit/273bd4f))
- **workflow-engine:** select submittedByMemberId on the client instance record ([81e7f4d](https://github.com/Rytass/BPMCore/commit/81e7f4d))
- **designer:** pick approvers from a member field and show readable dry-run assignees ([bc9592e](https://github.com/Rytass/BPMCore/commit/bc9592e))
- **forms:** add a member field type ([0fca8d4](https://github.com/Rytass/BPMCore/commit/0fca8d4))

### 🩹 Fixes

- **template-designer:** name a member-field dry-run assignee by its field label ([465fcc3](https://github.com/Rytass/BPMCore/commit/465fcc3))
- **template-designer:** sample a dry-run member field with a placeholder, not the initiator ([b567e41](https://github.com/Rytass/BPMCore/commit/b567e41))
- **template:** refuse a DYNAMIC_FORM resolver on a member field that can be left empty ([b3a3950](https://github.com/Rytass/BPMCore/commit/b3a3950))
- **organization:** default organizationTimeZone to Asia/Taipei ([cc6b908](https://github.com/Rytass/BPMCore/commit/cc6b908))
- **forms:** harden hidden fields and link display after review ([9ce1f82](https://github.com/Rytass/BPMCore/commit/9ce1f82))
- **designer:** say the sent list includes cases submitted on someone's behalf ([bfd928f](https://github.com/Rytass/BPMCore/commit/bfd928f))
- **workflow-engine:** index the submitter column that the sent list now matches ([557f458](https://github.com/Rytass/BPMCore/commit/557f458))
- **workflow-engine:** leave out the refusals of seats the initiator exclusion removes ([959912e](https://github.com/Rytass/BPMCore/commit/959912e))
- **workflow-engine:** harden business key lookup and count its length in characters ([844ce82](https://github.com/Rytass/BPMCore/commit/844ce82))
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
- **workflow-engine:** add ORG_MANAGER_CHAIN resolver that walks up to a position level ([001af84](https://github.com/Rytass/BPMCore/commit/001af84))

### 🩹 Fixes

- **workflow-engine:** reopen a rejected pre-approval for its requester on sequential tasks ([2cf8004](https://github.com/Rytass/BPMCore/commit/2cf8004))
- **designer:** show the signing order and turn hand-offs in the instance timeline ([7ade44a](https://github.com/Rytass/BPMCore/commit/7ade44a))
- **workflow-engine:** re-delegate on activation, anchor the SLA warning and give consumers a turn signal ([f50c781](https://github.com/Rytass/BPMCore/commit/f50c781))
- **workflow-engine:** filter the initiator before dedupe and keep exclusion nodes completable ([5a6570a](https://github.com/Rytass/BPMCore/commit/5a6570a))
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
- **client:** add the webhook endpoint catalog query ([9e2c927](https://github.com/Rytass/BPMCore/commit/9e2c927))
- **instance-detail:** show webhook deliveries to administrators ([4e1e3c1](https://github.com/Rytass/BPMCore/commit/4e1e3c1))
- **client:** add webhook delivery listing and retry ([89387ae](https://github.com/Rytass/BPMCore/commit/89387ae))
- **workflow-webhook:** let administrators inspect and retry deliveries ([4a6128b](https://github.com/Rytass/BPMCore/commit/4a6128b))
- **workflow-webhook:** deliver notify webhooks through a transactional outbox ([cbb277f](https://github.com/Rytass/BPMCore/commit/cbb277f))
- **workflow-webhook:** add the endpoint registry, catalog and allowlist ([82afe97](https://github.com/Rytass/BPMCore/commit/82afe97))
- **workflow:** add the notify webhook contract to the shared lib ([e240632](https://github.com/Rytass/BPMCore/commit/e240632))
- **bpm:** make every BPMRootModule option optional and async-loadable ([0966edb](https://github.com/Rytass/BPMCore/commit/0966edb))

### 🩹 Fixes

- **client:** tolerate hosts that omit the webhook deliveries field ([a0c00f1](https://github.com/Rytass/BPMCore/commit/a0c00f1))
- **workflow-webhook:** harden the P1 catalog after independent review ([0ea9790](https://github.com/Rytass/BPMCore/commit/0ea9790))
- **workflow:** let the engine pick its service task dispatcher ([21bcde4](https://github.com/Rytass/BPMCore/commit/21bcde4))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5

## 0.13.3 (2026-09-04)

This was a version bump only for bpm-core-client to align it with other projects, there were no code changes.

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

- **client:** add deletePosition ([2375fb2](https://github.com/Rytass/BPMCore/commit/2375fb2))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5

## 0.12.0 (2026-08-27)

### 🚀 Features

- **form:** wire cell-level DataSources through the client and renderer ([c7561ad](https://github.com/Rytass/BPMCore/commit/c7561ad))
- **form:** resolve table column DataSources per cell ([ca40a4c](https://github.com/Rytass/BPMCore/commit/ca40a4c))
- **form:** add table column factories and row-scoped binding rename ([0c8c07d](https://github.com/Rytass/BPMCore/commit/0c8c07d))
- **form:** validate and seed table values in the renderer helpers ([5c7edab](https://github.com/Rytass/BPMCore/commit/5c7edab))
- **workflow:** keep tables out of case titles and summarise them by row count ([b5453c8](https://github.com/Rytass/BPMCore/commit/b5453c8))
- **form:** add table field definitions to the shared contract ([5f97165](https://github.com/Rytass/BPMCore/commit/5f97165))

### 🩹 Fixes

- **form:** read a required cell as an own property in the renderer validator ([f20a03f](https://github.com/Rytass/BPMCore/commit/f20a03f))
- **form:** validate and submit the values the renderer actually shows ([0dda76a](https://github.com/Rytass/BPMCore/commit/0dda76a))
- **condition:** keep table values from deciding form conditions ([894ef00](https://github.com/Rytass/BPMCore/commit/894ef00))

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

### 🩹 Fixes

- ⚠️  **template:** reject deleting a referenced category ([#16](https://github.com/Rytass/BPMCore/pull/16))
- **template:** let a template actually change category ([#17](https://github.com/Rytass/BPMCore/pull/17))
- **shared:** keep an approver change from discarding a workable policy ([ea6afbe](https://github.com/Rytass/BPMCore/commit/ea6afbe))
- **e2e:** poll on the expected value in the quorum threshold sanitiser spec ([099529f](https://github.com/Rytass/BPMCore/commit/099529f))
- **bpm-core-react:** correct decision-policy panel review findings ([ebf0337](https://github.com/Rytass/BPMCore/commit/ebf0337))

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
- Kai-Chieh Yang

## 0.7.0 (2026-08-10)

This was a version bump only for bpm-core-client to align it with other projects, there were no code changes.

# Changelog

All notable changes to `@rytass/bpm-core-client` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

### Changed

- Form helpers now recognize `autocomplete` and distinguish static option
  fields from DataSource-backed option fields without changing primitive form
  values.
- Added typed catalog, designer preview, and authenticated runtime wrappers
  for the host-registered form DataSource GraphQL boundary.
- Approval instance records now expose parsed and raw dynamic option snapshots
  returned by the server.
- Added immutable DataSource option merge, selected hydration, unresolved-value,
  dependency, and value-signature helpers plus the `FormDataSourceFieldStatus`
  union used by the React renderer.
- Added immutable builder helpers for DataSource capability filtering, parameter
  type matching, field/constant bindings, field-key rename propagation, and
  dependent-field discovery.
- Added `FORM_DATA_SOURCE_ERROR_CODES`, `readFormDataSourceErrorCode()`,
  `readFormDataSourceErrorMessage()`, and `readFormSchemaLintMessage()` so
  consumers can turn the backend's stable DataSource codes into display copy
  instead of showing the raw code. A code this client does not map yet still
  yields readable copy rather than leaking the code to the screen. Detection is
  token-bounded, and a publish failure that joins several lint lines has every
  code mapped, not just the first. Lint lines that quote a host-chosen parameter
  or descriptor name are left verbatim, so a parameter named like an error code
  is not rewritten as that error's copy.

- Added `resolveFormFieldOptions()` and `previewResolveFormFieldOptions()` plus
  `FormDataSourceResolveResultRecord`, so a caller can ask the host whether
  already-selected values are still valid. `unresolvedValues` names the ones the
  source can no longer account for; this is the authority behind the renderer's
  `INVALID` status, which a merged option snapshot would otherwise paper over.
- `FormDataSourceOptionsResultRecord` and the resolve result both expose
  `waitingForFieldKeys`, the authoritative answer to whether a control can be
  queried yet. `readMissingFormDataSourceDependencies()` stays available but is
  advisory only — it cannot tell a required parameter from an optional one, so
  runtime callers must not block a control on it.
- Added `readFormDataSourceSelectedValues()` for reading the selected option
  values carried by a field value.
- `requestGraphQl()` and every DataSource query accept an optional
  `AbortSignal`, so a newer search or resolve supersedes an in-flight one before
  it reaches the host.

### Fixed

- Explicit `NEXT_PUBLIC_API_URL` base URLs now resolve to `/graphql` before
  browser requests, matching the documented API-base configuration contract.

Releases are managed by [`nx release`](https://nx.dev/recipes/nx-release) with
Conventional Commits — see `nx.json` for the release config.

## 0.6.0 — 2026-08-04

### Fixed

- **Date picker timezone drift.** `parseDatePickerValue` now detects
  timezone-qualified ISO strings (`Z` or `±HH:MM` suffix) and delegates
  to the runtime's offset-aware `new Date()` instead of splitting on `T`
  and rebuilding from UTC calendar parts as local time. Users east of UTC
  (e.g. `Asia/Taipei`) who pick the 20th on the calendar no longer get
  the 19th stored. Zone-less inputs (`'2026-08-20'`,
  `'2026-08-20T09:30'`) are still treated as local time, preserving the
  existing manual-parsing path.

### Changed

- Peer dependency `@rytass/bpm-core-shared` now requires ^0.6.0.

## 0.5.1 — 2026-07-06

### Fixed

- **Broken 0.5.0 tarball.** 0.5.0 was published from the project source root, so
  the npm tarball shipped only TypeScript sources with no compiled `.js`/`.d.ts`
  while `main`/`exports` point at `./src/index.js`. 0.5.1 is republished from the
  finalized build output (`dist/libs/bpm-core-client`). Configured
  `nx-release-publish` with `packageRoot: dist/libs/bpm-core-client`. No source
  changes.

## 0.5.0 — 2026-07-06

No source changes. Version aligned with `@rytass/bpm-core-shared` and
`@rytass/bpm-core-nestjs-module` 0.5.0 (fixed release group).

### Changed

- Peer dependency `@rytass/bpm-core-shared` now requires ^0.5.0.

## 0.4.0 — 2026-07-02

### Fixed

- `readOrganizationDashboard` now requests the full org unit list with
  `orgUnits(all: true)` so id->name mapping, dropdowns, and the org tree keep
  working for organizations with more than 100 units, instead of depending on
  the implicit unpaginated behavior.

### Changed

- Peer dependency `@rytass/bpm-core-shared` now requires ^0.4.0.

## 0.3.0 — 2026-06-06

### Added

- Ad-hoc directive workflow API (instance-scoped, never alters the
  template): `requestAdhocCountersign`, `requestAdhocPreApproval`,
  `configureAdhocStageNotification`, `configureAdhocCompletionNotification`,
  `cancelAdhocDirective`, and `listAdhocDirectives`, plus the
  `AdhocDirectiveRecord` / `AdhocTargetOptions` types and related enums.
  See the README "Ad-hoc Directives" section.
- `TaskRecord` now carries `isAdhoc`, `adhocType`, `adhocOriginTaskId`, and
  `adhocDirectiveId` across every task query.

### Fixed

- `listAdhocDirectives` tolerates hosts (and test mocks) whose GraphQL layer
  does not answer the `adhocDirectives` query yet by returning an empty list.

## 0.2.0 — 2026-06-04

### Breaking

- **`forkFormDefinition` is removed** from
  `@rytass/bpm-core-client/form`, mirroring its removal from the
  backend schema. Replace
  `forkFormDefinition` → `updateFormDefinitionDraft` →
  `publishFormDefinitionVersion` chains with a single
  `publishFormDefinitionContent(formDefinitionId, schema, uiSchema)`
  call.

### Added

- **`publishFormDefinitionContent()`** in
  `@rytass/bpm-core-client/form`: atomic save-and-publish of form
  content. In-place draft before the first publish, brand-new published
  version afterwards, no-op for identical content.
- **`composeApprovalTemplateWithForm()`** and the workflow dry-run
  operations in `@rytass/bpm-core-client/template`: typed client
  operations for the unified form + flow compose mutation.
- **`NotificationResolution`** type and resolution fields on
  notification records in `@rytass/bpm-core-client/workflow`.

### Why a minor

Removes the `forkFormDefinition` export — breaking under 0.x SemVer
conventions (0.1.x → 0.2.0).

## 0.1.10 — 2026-05-28

### Documentation

- README "Current version" line refreshed to `0.1.10`.

### Why a patch

No source change.

## 0.1.9 — 2026-05-28

### Fixed

- **`OrgUnitType` and `ManagerResolutionScopeType` are now re-exports
  from `@rytass/bpm-core-shared`.** Previous versions shipped two
  divergent local definitions: the shared package declared
  `'COMPANY' | 'DIVISION' | 'DEPARTMENT' | 'TEAM'` (UPPERCASE only,
  matching the GraphQL wire) while this package declared the union of
  both cases. Consumers importing the type from different subpaths
  received different unions — silent at compile time, surprising at
  review time. Both subpaths now refer to the single source of truth.

### Why a patch

Type-level realignment, no runtime behavior change. Consumers using
the UPPERCASE literals (the working path) see no difference; consumers
relying on lowercase (the broken path that failed at GraphQL anyway)
were already getting runtime errors and need to migrate.

## 0.1.8 — 2026-05-28

### Documentation

- README "Organization Mirror Pattern" updated to match the
  `@rytass/bpm-core-nestjs-module@0.1.8` README's clarification that
  `metadataJson` is write-only — records returned by
  `readOrganizationDashboard` don't surface metadata; reconcile by
  `code` instead.

### Why a patch

No source change.

## 0.1.7 — 2026-05-28

### Documentation

- README "Current version" line refreshed to `0.1.7`.
- Org example continues to compile against the updated `OrgUnitType`
  (UPPERCASE) — see `@rytass/bpm-core-shared@0.1.7` CHANGELOG for the
  type-level change.

### Why a patch

No source change. Lockstep bump.

## 0.1.6 — 2026-05-28

### Added

- **`configureBPMClient({ baseUrl, authBaseUrl, fetch, headers })`**.
  Server-side Node scripts (cron workers, org seeds, integration tests)
  can now override the GraphQL endpoint, REST auth base URL, fetch
  implementation, and default request headers programmatically without
  relying on `NEXT_PUBLIC_API_URL` environment resolution. Both the
  `requestGraphQl` GraphQL transport and the REST auth client honor the
  override. Browser consumers under Next.js typically still rely on
  `NEXT_PUBLIC_API_URL` and do not need to call this.

  ```ts
  import { configureBPMClient } from '@rytass/bpm-core-client';

  configureBPMClient({
    baseUrl: 'https://api.example.com',
    headers: { 'X-Service-Token': process.env.BPM_SYNC_TOKEN ?? '' },
  });
  ```

### Documentation

- README "Organization Mirror Pattern" rewritten with the correct
  flat-input API shape (`updateOrgUnit({ id, code, name, type,
  parentId, metadataJson })`, not the `{ id, input: {...} }` form the
  0.1.5 example incorrectly showed). Adds a "Server-side base URL
  override" section pointing at `configureBPMClient`.

### Why a patch

`configureBPMClient` is purely additive. Existing callers see no
change to behavior unless they call the new API.

## 0.1.5 — 2026-05-28

### Documentation

- **README "Organization mirror pattern" section.** Condensed pointer to
  the full pattern in `@rytass/bpm-core-nestjs-module`'s README plus a
  client-side worked example using `createOrgUnit`, `updateOrgUnit`,
  `deleteOrgUnit`, `commitOrgUnitTreeDraft`, `createPosition`,
  `createMembership`, `createManagerResolution`. Clarifies that BPM owns
  the org graph and host applications mirror their existing org data in
  rather than expose a resolver (in contrast to the member-resolver
  pattern).

### Why a patch

No type or runtime change. README only.

## 0.1.4 — 2026-05-27

No source changes. Bumped in lockstep with
`@rytass/bpm-core-nestjs-module@0.1.4` (re-publish after the 0.1.3
backend tarball shipped only `.ts` source — see that package's CHANGELOG).

## 0.1.3 — 2026-05-27 (deprecated on npm)

Lockstep bump alongside the broken 0.1.3 backend release. Avoid;
upgrade directly to 0.1.4 or newer.

## 0.1.2 — 2026-05-27

No source changes. Bumped in lockstep with
`@rytass/bpm-core-nestjs-module@0.1.2` (see its CHANGELOG for the
migration class-name fix).

## 0.1.1 — 2026-05-27

No source changes. Version bumped in lockstep with
`@rytass/bpm-core-nestjs-module@0.1.1` so the fixed-versioning release
group stays aligned (see `nx.json` `release.projectsRelationship`).

## 0.1.0 — Unreleased

### Added

- Initial published surface extracted from `apps/client` of the BPMCore
  monorepo:
  - Root: `requestGraphQl`, endpoint resolvers, REST auth client (`loginApi`,
    `logoutApi`, `readApiCurrentMember`, `listApiTestMembers`), member
    directory queries (`resolveMembers`, `searchMembers`,
    `listMemberDirectoryPage`).
  - `/organization`: org unit / position / membership / manager resolution
    queries and mutations.
  - `/form`: form definition CRUD, version management, schema rendering
    helpers.
  - `/template`: approval template CRUD, category management, version
    publish / rollback.
  - `/workflow`: instance / task / notification / attachment / signature
    operations.
- Endpoint defaults: `http://localhost:17603/graphql` on local hostnames,
  same-origin `/graphql` on deployed hostnames, plus root-level
  `/auth/*` (no `/api` prefix). Overridable through `NEXT_PUBLIC_API_URL`
  and `NEXT_PUBLIC_API_AUTH_URL`.

### Notes

- `@rytass/bpm-core-shared` is a `peerDependency` (`^0.1.0`).
- The package ships without `"type"` at source level so Next.js webpack
  resolving the path alias to TypeScript source does not flag CJS / ESM
  conflicts; the publish pipeline injects `"type": "commonjs"` into the
  tarball's `package.json`.
