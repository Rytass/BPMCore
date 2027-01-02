## 0.35.1 (2027-01-02)

### 🚀 Features

- **database:** warn at startup about migrations that were not run ([abe677d9](https://github.com/Rytass/BPMCore/commit/abe677d9))
- **form:** add a static text field that shows text and links but holds no value ([08b5f5f5](https://github.com/Rytass/BPMCore/commit/08b5f5f5))
- **form:** let a data source option link to the page it stands for ([f60f5350](https://github.com/Rytass/BPMCore/commit/f60f5350))
- **shared:** add the stageMove setting, its publish checks and refusal codes ([7ed6acae](https://github.com/Rytass/BPMCore/commit/7ed6acae))
- **workflow:** let a signer move an open stage to a peer stage ([efb375b4](https://github.com/Rytass/BPMCore/commit/efb375b4))
- **workflow-engine:** read many approval cases in one call ([5d42e0c7](https://github.com/Rytass/BPMCore/commit/5d42e0c7))

### 🩹 Fixes

- **delegation:** refuse half-filled dates and confirm before revoking ([d4fb0834](https://github.com/Rytass/BPMCore/commit/d4fb0834))
- **delegation:** refuse impossible dates and harden the picker read ([d749f48f](https://github.com/Rytass/BPMCore/commit/d749f48f))
- **template:** never start a webhook expression from a static text field ([c08c544c](https://github.com/Rytass/BPMCore/commit/c08c544c))
- **workflow:** keep a moved case consistent after the stage it moved to ([0312036a](https://github.com/Rytass/BPMCore/commit/0312036a))
- **workflow:** judge publish checks over the routes moves can take ([d086a75d](https://github.com/Rytass/BPMCore/commit/d086a75d))
- **workflow:** refuse static text fields in a stage move ([821b33f9](https://github.com/Rytass/BPMCore/commit/821b33f9))
- **workflow-engine:** skip a moved-off stage when reading earlier signers ([13475b98](https://github.com/Rytass/BPMCore/commit/13475b98))

### 🔥 Performance

- **workflow-engine:** group task candidates in one pass ([d23a4cc5](https://github.com/Rytass/BPMCore/commit/d23a4cc5))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang
- Luca

## 0.35.0 (2026-12-28)

### 🚀 Features

- **client:** request a pre-approval that goes first ([113acdb4](https://github.com/Rytass/BPMCore/commit/113acdb4))
- **comment-phrase:** let members keep their own reusable approval comments ([ca7d15b5](https://github.com/Rytass/BPMCore/commit/ca7d15b5))
- **designer:** shorten long value lists on condition lines ([b4bc3dbf](https://github.com/Rytass/BPMCore/commit/b4bc3dbf))
- **form:** allow long-text columns in table fields ([0ad201c3](https://github.com/Rytass/BPMCore/commit/0ad201c3))
- **form:** build the case title from chosen fields ([7ff9db80](https://github.com/Rytass/BPMCore/commit/7ff9db80))
- **react:** choose who signs first in the pre-approval window ([06a892e4](https://github.com/Rytass/BPMCore/commit/06a892e4))
- **workflow:** compare an org unit field with org units in conditions ([a70dc101](https://github.com/Rytass/BPMCore/commit/a70dc101))
- **workflow:** let applicants preview the approvers before submitting ([cb09d6bd](https://github.com/Rytass/BPMCore/commit/cb09d6bd))
- **workflow:** keep a draft of the launch form ([845618bc](https://github.com/Rytass/BPMCore/commit/845618bc))
- **workflow:** make launch form drafts opt-in ([3be03e20](https://github.com/Rytass/BPMCore/commit/3be03e20))
- **workflow:** make reusable comments opt-in ([a58447f0](https://github.com/Rytass/BPMCore/commit/a58447f0))
- **workflow:** tell the customFields resolver when a submission is only previewed ([eca9fcd1](https://github.com/Rytass/BPMCore/commit/eca9fcd1))
- **workflow-engine:** let a pre-approval go before its requester ([d6656000](https://github.com/Rytass/BPMCore/commit/d6656000))
- **workflow-engine:** let the host turn off the delegate grade check ([91fe911d](https://github.com/Rytass/BPMCore/commit/91fe911d))
- **workflow-engine:** let an approver keep the seat when the delegate is excluded ([6b978d73](https://github.com/Rytass/BPMCore/commit/6b978d73))

### 🩹 Fixes

- **adhoc:** read the held member on its own so an older server keeps answering ([37f44a47](https://github.com/Rytass/BPMCore/commit/37f44a47))
- **assistant:** tell the assistant about the case title setting ([b05cc936](https://github.com/Rytass/BPMCore/commit/b05cc936))
- **client:** send holdRequester only when a pre-approval asks for it ([080d8678](https://github.com/Rytass/BPMCore/commit/080d8678))
- **designer:** never show an org unit id in a condition ([22211ced](https://github.com/Rytass/BPMCore/commit/22211ced))
- **form:** keep composed case titles after later fills and assistant undo ([7375b737](https://github.com/Rytass/BPMCore/commit/7375b737))
- **form:** list every supported table column type in the error ([96211f1b](https://github.com/Rytass/BPMCore/commit/96211f1b))
- **form:** only allow unfilled or hidden fields to be missing from a composed title ([1e119755](https://github.com/Rytass/BPMCore/commit/1e119755))
- **form:** show the lines of a read-only long-text cell ([ca4217a6](https://github.com/Rytass/BPMCore/commit/ca4217a6))
- **form:** name data-source options in composed case titles ([bdb8c060](https://github.com/Rytass/BPMCore/commit/bdb8c060))
- **form:** drop the rule explanation under the case title setting ([0d4b5c51](https://github.com/Rytass/BPMCore/commit/0d4b5c51))
- **instances:** show no member ids in the approver preview and shorten its wording ([abd8a0e3](https://github.com/Rytass/BPMCore/commit/abd8a0e3))
- **notification:** never auto-approve as a signer who is on hold ([fe5cd113](https://github.com/Rytass/BPMCore/commit/fe5cd113))
- **notification:** send SLA notices to the members who still have to sign ([7a3c4929](https://github.com/Rytass/BPMCore/commit/7a3c4929))
- **notification:** escalate a task that several members sign only once ([ce7c4422](https://github.com/Rytass/BPMCore/commit/ce7c4422))
- **notification:** skip an escalation to any manager who has a seat ([80802088](https://github.com/Rytass/BPMCore/commit/80802088))
- **notification:** auto-approve a task that several members sign only once ([6129910a](https://github.com/Rytass/BPMCore/commit/6129910a))
- **notification:** name the recipient as the holder in SLA notices ([3cbb79e6](https://github.com/Rytass/BPMCore/commit/3cbb79e6))
- **react:** refuse a pre-approval that waits for nobody else ([1f56c26f](https://github.com/Rytass/BPMCore/commit/1f56c26f))
- **react:** shorten long reusable comments in the picker ([304638bc](https://github.com/Rytass/BPMCore/commit/304638bc))
- **react:** keep a late draft answer off the next launch form ([acbd0a29](https://github.com/Rytass/BPMCore/commit/acbd0a29))
- **react:** confirm before discarding a launch form draft ([3801cd1b](https://github.com/Rytass/BPMCore/commit/3801cd1b))
- **react:** show the launch form when the draft lookup stalls ([cb3409ab](https://github.com/Rytass/BPMCore/commit/cb3409ab))
- **react:** shorten the launch form draft notices to their state ([f8cf88ed](https://github.com/Rytass/BPMCore/commit/f8cf88ed))
- **react:** confirm before deleting a reusable comment ([e784c726](https://github.com/Rytass/BPMCore/commit/e784c726))
- **workflow:** drop a leftover value when its condition field is gone ([caedad33](https://github.com/Rytass/BPMCore/commit/caedad33))
- **workflow:** check the org units a condition keeps, not only new ones ([165662c6](https://github.com/Rytass/BPMCore/commit/165662c6))
- **workflow:** do not name approvers the preview cannot be sure of ([769fd4e6](https://github.com/Rytass/BPMCore/commit/769fd4e6))
- **workflow:** read prefixed service task field paths in the approver preview ([9e40d5c2](https://github.com/Rytass/BPMCore/commit/9e40d5c2))
- **workflow:** tell a route the engine refuses from one still to be decided ([18855fe8](https://github.com/Rytass/BPMCore/commit/18855fe8))
- **workflow:** keep a draft saved elsewhere when one is submitted ([d79e2709](https://github.com/Rytass/BPMCore/commit/d79e2709))
- **workflow:** call a preview stage unknown when expression time runs out ([6d761f5a](https://github.com/Rytass/BPMCore/commit/6d761f5a))
- **workflow:** compare who approvers act for when previewing excluded stages ([14ae7b3b](https://github.com/Rytass/BPMCore/commit/14ae7b3b))
- **workflow:** match only configuration values against filled-in field names ([b07d3f9e](https://github.com/Rytass/BPMCore/commit/b07d3f9e))
- **workflow:** preview approvers with the title the submission will carry ([19b8e97b](https://github.com/Rytass/BPMCore/commit/19b8e97b))
- **workflow-engine:** pause the SLA while a pre-approval holds its requester ([d6d19308](https://github.com/Rytass/BPMCore/commit/d6d19308))
- **workflow-engine:** record that a pre-approval handed the stage back ([c25462a8](https://github.com/Rytass/BPMCore/commit/c25462a8))
- **workflow-engine:** keep a reopened pre-approval a pre-approval ([3c49a6e9](https://github.com/Rytass/BPMCore/commit/3c49a6e9))
- **workflow-engine:** count the whole wait and withdraw every open pre-approval ([e8c75cf8](https://github.com/Rytass/BPMCore/commit/e8c75cf8))
- **workflow-engine:** withdraw pre-approvals asked for before a transfer ([d280d097](https://github.com/Rytass/BPMCore/commit/d280d097))
- **workflow-engine:** store org unit form values the way the directory spells them ([c60e47c1](https://github.com/Rytass/BPMCore/commit/c60e47c1))
- **workflow-engine:** return the seat of a submitter who delegated to the applicant ([7cf15cb7](https://github.com/Rytass/BPMCore/commit/7cf15cb7))
- **workflow-engine:** do not keep a reassigned seat for someone now kept out ([e0e7ee7f](https://github.com/Rytass/BPMCore/commit/e0e7ee7f))
- **workflow-engine:** skip for an earlier signer who delegated to the applicant ([28704dfa](https://github.com/Rytass/BPMCore/commit/28704dfa))
- **workflow-engine:** find org units in a field filter under either spelling ([27c5c2a9](https://github.com/Rytass/BPMCore/commit/27c5c2a9))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.34.0 (2026-12-26)

### 🚀 Features

- **workflow:** let the applicant be an approver or notify recipient ([d09c142a](https://github.com/Rytass/BPMCore/commit/d09c142a))
- **workflow:** let an optional member field name an approver ([7db15c39](https://github.com/Rytass/BPMCore/commit/7db15c39))
- **workflow:** add a contains-any condition for multiple-selection fields ([0af44e23](https://github.com/Rytass/BPMCore/commit/0af44e23))

### 🩹 Fixes

- **designer:** name the stage when the applicant is approver and excluded ([dd5ccdb5](https://github.com/Rytass/BPMCore/commit/dd5ccdb5))
- **designer:** drop the hint under the applicant source ([fe99ed69](https://github.com/Rytass/BPMCore/commit/fe99ed69))
- **workflow:** refuse a filled-in condition that cannot guard its field ([3c0dfecf](https://github.com/Rytass/BPMCore/commit/3c0dfecf))
- **workflow:** refuse a contains-any list that would become another condition ([4d910f37](https://github.com/Rytass/BPMCore/commit/4d910f37))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.33.0 (2026-12-25)

### 🚀 Features

- **attachment:** let template viewer grants open case attachments ([00e8b89a](https://github.com/Rytass/BPMCore/commit/00e8b89a))
- **client:** add the template viewer grant API ([18b7e237](https://github.com/Rytass/BPMCore/commit/18b7e237))
- **organization:** refuse to delete targets named by viewer grants ([758e78b6](https://github.com/Rytass/BPMCore/commit/758e78b6))
- **react:** set who may view a template's cases in the designer ([38bc9885](https://github.com/Rytass/BPMCore/commit/38bc9885))
- **template:** add the table of template viewer grants ([fcb40464](https://github.com/Rytass/BPMCore/commit/fcb40464))
- **workflow-engine:** let template viewer grants open cases to read ([aa510898](https://github.com/Rytass/BPMCore/commit/aa510898))
- **workflow-engine:** switch viewer grants on in the case queries ([6ff33e25](https://github.com/Rytass/BPMCore/commit/6ff33e25))
- **workflow-engine:** administer template viewer grants ([004ccbbd](https://github.com/Rytass/BPMCore/commit/004ccbbd))
- **workflow-engine:** export the template viewer grant reader ([9e081073](https://github.com/Rytass/BPMCore/commit/9e081073))

### 🩹 Fixes

- keep hosts of 0.32 working with template viewer grants ([81367702](https://github.com/Rytass/BPMCore/commit/81367702))
- **attachment:** open nothing when the host engine knows no viewer grants ([3f62632c](https://github.com/Rytass/BPMCore/commit/3f62632c))
- **attachment:** fail the list when a permission read fails ([3b9b4e22](https://github.com/Rytass/BPMCore/commit/3b9b4e22))
- **attachment:** log why an attachment list could not be read ([cba30615](https://github.com/Rytass/BPMCore/commit/cba30615))
- ⚠️  **bpm-core:** require typeorm 0.3.25 or later ([4b5596b2](https://github.com/Rytass/BPMCore/commit/4b5596b2))
- **designer:** accept a condition stored as structured fields only ([13c23dba](https://github.com/Rytass/BPMCore/commit/13c23dba))
- **identity:** let overlapping requests cache the same member ([ab355d0f](https://github.com/Rytass/BPMCore/commit/ab355d0f))
- **identity:** cache the first entry of a member a search lists twice ([d7a6b538](https://github.com/Rytass/BPMCore/commit/d7a6b538))
- **identity:** keep a slow lookup from caching older member metadata ([df9abcb9](https://github.com/Rytass/BPMCore/commit/df9abcb9))
- **react:** retry failed viewer grant reads and keep entries removable ([ae15072b](https://github.com/Rytass/BPMCore/commit/ae15072b))
- **react:** retry a failed viewer grant count and show the list loading ([9570e2fa](https://github.com/Rytass/BPMCore/commit/9570e2fa))
- **react:** ignore a late answer of an older viewer grant list read ([e7dad7f1](https://github.com/Rytass/BPMCore/commit/e7dad7f1))
- **react:** tell the designer assistant about the viewer grant section ([ce40c036](https://github.com/Rytass/BPMCore/commit/ce40c036))
- **react:** keep only the safety warnings in the viewer grant section ([a377d064](https://github.com/Rytass/BPMCore/commit/a377d064))
- **workflow-engine:** refuse to count a malformed viewer grant target ([c93b7305](https://github.com/Rytass/BPMCore/commit/c93b7305))
- **workflow-engine:** accept any well-formed uuid in viewer grants ([cccae3d7](https://github.com/Rytass/BPMCore/commit/cccae3d7))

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

- **bpm-core-react:** join tasks and history into one foldable section ([6a84d424](https://github.com/Rytass/BPMCore/commit/6a84d424))
- **designer:** expose flow settings that had no control ([562d2dba](https://github.com/Rytass/BPMCore/commit/562d2dba))
- **designer:** add extra end nodes on gateway branches ([f1bd1fb9](https://github.com/Rytass/BPMCore/commit/f1bd1fb9))
- **designer:** offer only the SLA timeout actions the host runs ([51efe278](https://github.com/Rytass/BPMCore/commit/51efe278))
- **form:** set table list display and file types in the form builder ([38a52427](https://github.com/Rytass/BPMCore/commit/38a52427))
- **form:** show field descriptions to people filling in the form ([b2e85bf1](https://github.com/Rytass/BPMCore/commit/b2e85bf1))
- **notification:** tell applicants when their case is rejected ([ad7fa76b](https://github.com/Rytass/BPMCore/commit/ad7fa76b))
- **notification:** edit quiet hours and hide email settings when off ([98e8cb88](https://github.com/Rytass/BPMCore/commit/98e8cb88))
- **notification:** ask the API whether it sends email ([1e4f830d](https://github.com/Rytass/BPMCore/commit/1e4f830d))
- **workflow:** let the host refuse a signer recall ([178821aa](https://github.com/Rytass/BPMCore/commit/178821aa))

### 🩹 Fixes

- **bpm-core:** say in Chinese that a task was already dealt with and reload ([46cc39ad](https://github.com/Rytass/BPMCore/commit/46cc39ad))
- **bpm-core-react:** name signers and let each instance read fail on its own ([49efaf09](https://github.com/Rytass/BPMCore/commit/49efaf09))
- **designer:** name connections by their nodes instead of ids ([724aa8f8](https://github.com/Rytass/BPMCore/commit/724aa8f8))
- **designer:** mark timeout actions the API has off instead of hiding them ([ed29587f](https://github.com/Rytass/BPMCore/commit/ed29587f))
- **instances:** say a case was not found in words and draw the PDF toolbar icons ([#160](https://github.com/Rytass/BPMCore/issues/160), [#159](https://github.com/Rytass/BPMCore/issues/159))
- **notification:** keep the settings page working on every host ([3028fcfe](https://github.com/Rytass/BPMCore/commit/3028fcfe))
- **react:** stop search fields from dropping the last keystrokes ([62b44f90](https://github.com/Rytass/BPMCore/commit/62b44f90))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.31.0 (2026-12-23)

### 🚀 Features

- **client:** add the inbox page query ([295cc1ea](https://github.com/Rytass/BPMCore/commit/295cc1ea))
- **client:** pass a membership search text to the organization dashboard ([79dd9bc5](https://github.com/Rytass/BPMCore/commit/79dd9bc5))
- **client:** add the excluded form member reassignment code ([7e46e147](https://github.com/Rytass/BPMCore/commit/7e46e147))
- **client:** translate the excludeFormMembers lint lines ([78a10f30](https://github.com/Rytass/BPMCore/commit/78a10f30))
- **client:** translate the excluded approver source line ([aade477e](https://github.com/Rytass/BPMCore/commit/aade477e))
- **core:** validate excludeFormMembers on save and publish ([676c278c](https://github.com/Rytass/BPMCore/commit/676c278c))
- **core:** keep the people picked in the form out of a stage ([9b9e4315](https://github.com/Rytass/BPMCore/commit/9b9e4315))
- **inbox:** search the pending list by case number ([9658ec9c](https://github.com/Rytass/BPMCore/commit/9658ec9c))
- **organization:** search memberships by member name, email or employee number ([70c9b042](https://github.com/Rytass/BPMCore/commit/70c9b042))
- **organization:** add a member search box to the membership list ([74416a10](https://github.com/Rytass/BPMCore/commit/74416a10))
- **organization:** run every organization write in a transaction and let the host hook in ([e987c664](https://github.com/Rytass/BPMCore/commit/e987c664))
- **react:** let the inbox choose its columns, search and sort ([30b27b52](https://github.com/Rytass/BPMCore/commit/30b27b52))
- **react:** let the inbox table scroll instead of folding columns ([32a257fe](https://github.com/Rytass/BPMCore/commit/32a257fe))
- **react:** work out what a new case takes over from an earlier one ([a063cd13](https://github.com/Rytass/BPMCore/commit/a063cd13))
- **react:** pre-fill the launch page from an earlier case ([ff1f3f7a](https://github.com/Rytass/BPMCore/commit/ff1f3f7a))
- **react:** let the applicant copy a case and launch it again ([b70d69c5](https://github.com/Rytass/BPMCore/commit/b70d69c5))
- **react:** label the exclude-form-members assistant tool ([ee525050](https://github.com/Rytass/BPMCore/commit/ee525050))
- **react:** edit excludeFormMembers in the designer ([ba4d387a](https://github.com/Rytass/BPMCore/commit/ba4d387a))
- **react:** show stages skipped for the people picked in the form ([667c6e57](https://github.com/Rytass/BPMCore/commit/667c6e57))
- **react:** show the case number on the case lists ([2280cb5a](https://github.com/Rytass/BPMCore/commit/2280cb5a))
- **react:** offer the case number as a pending list column ([ef6386bf](https://github.com/Rytass/BPMCore/commit/ef6386bf))
- **shared:** add the excludeFormMembers setting of a user task ([dbf68605](https://github.com/Rytass/BPMCore/commit/dbf68605))
- **shared:** read every position a workflow definition names ([6666e992](https://github.com/Rytass/BPMCore/commit/6666e992))
- **workflow-engine:** add the rules of the inbox page ([2477022e](https://github.com/Rytass/BPMCore/commit/2477022e))
- **workflow-engine:** add the inbox page query with host columns ([ef4cddc3](https://github.com/Rytass/BPMCore/commit/ef4cddc3))
- **workflow-engine:** let a notify node read an optional member field ([026c1cbe](https://github.com/Rytass/BPMCore/commit/026c1cbe))

### 🩹 Fixes

- **ai:** tell the assistant which member fields can name approvers and recipients ([5c5e6f0a](https://github.com/Rytass/BPMCore/commit/5c5e6f0a))
- **api:** keep fixed ids that carry no uuid version in batch lookups ([e1d700d4](https://github.com/Rytass/BPMCore/commit/e1d700d4))
- **core:** replace a picked department head along that department only ([9f6cd365](https://github.com/Rytass/BPMCore/commit/9f6cd365))
- **core:** replace a department head only from above every unit they head ([47940051](https://github.com/Rytass/BPMCore/commit/47940051))
- **designer:** say what a notify node does when its field is filled in later ([b65a9ed6](https://github.com/Rytass/BPMCore/commit/b65a9ed6))
- **dev:** keep the supervisor socket reachable from deep worktrees ([3d096dfd](https://github.com/Rytass/BPMCore/commit/3d096dfd))
- **form:** leave deleted forms out of the batch version lookup ([73bb867a](https://github.com/Rytass/BPMCore/commit/73bb867a))
- **inbox:** do not show the server's English errors in the pending list ([21289138](https://github.com/Rytass/BPMCore/commit/21289138))
- **inbox:** clear a list's error when that list is read again ([c6af3fdb](https://github.com/Rytass/BPMCore/commit/c6af3fdb))
- **organization:** keep the four membership filters readable on narrow pages ([60a2a586](https://github.com/Rytass/BPMCore/commit/60a2a586))
- **organization:** look the members up once for overlapping searches ([be3edc8b](https://github.com/Rytass/BPMCore/commit/be3edc8b))
- **organization:** keep the write hook on the caller's transaction ([67c36b8e](https://github.com/Rytass/BPMCore/commit/67c36b8e))
- **organization:** lock a position while it is deleted or assigned ([bb752fe9](https://github.com/Rytass/BPMCore/commit/bb752fe9))
- **organization:** lock an org unit while it is deleted or assigned ([50872c3c](https://github.com/Rytass/BPMCore/commit/50872c3c))
- **organization:** run org unit writes in turn and re-read rows under the lock ([0c953299](https://github.com/Rytass/BPMCore/commit/0c953299))
- **organization:** refuse a tree draft that closes a cycle and re-check rules under the lock ([1f5c5007](https://github.com/Rytass/BPMCore/commit/1f5c5007))
- **organization:** keep one primary membership per member and answer conflicts as such ([fec6a1b6](https://github.com/Rytass/BPMCore/commit/fec6a1b6))
- **organization:** match position references whatever the case of the id ([f213f90c](https://github.com/Rytass/BPMCore/commit/f213f90c))
- **react:** wait for the input method before searching the inbox ([1a0df73a](https://github.com/Rytass/BPMCore/commit/1a0df73a))
- **react:** offer the inbox sort dropdown for folded columns ([7ba78829](https://github.com/Rytass/BPMCore/commit/7ba78829))
- **react:** empty the date range when the inbox search is cleared ([815e1418](https://github.com/Rytass/BPMCore/commit/815e1418))
- **react:** build the copy link when caseCopy is called detached ([447af2f7](https://github.com/Rytass/BPMCore/commit/447af2f7))
- **react:** copy only what the applicant entered into a new case ([682bd35d](https://github.com/Rytass/BPMCore/commit/682bd35d))
- **react:** word the refill notice of a copied case for every cause ([5ab460eb](https://github.com/Rytass/BPMCore/commit/5ab460eb))
- **react:** show the excluded approver source hint in the designer ([3d73fc40](https://github.com/Rytass/BPMCore/commit/3d73fc40))
- **react:** name the stage in the excluded approver source issue ([d32a82df](https://github.com/Rytass/BPMCore/commit/d32a82df))
- **react:** keep the exclude-form-members labels on one line ([ac292868](https://github.com/Rytass/BPMCore/commit/ac292868))
- **react:** keep dialogs and case tables inside narrow screens ([346ef4fe](https://github.com/Rytass/BPMCore/commit/346ef4fe))
- **react:** wrap long messages above the template designer tabs ([93b1f685](https://github.com/Rytass/BPMCore/commit/93b1f685))
- **search:** name what the case search really matches ([07713043](https://github.com/Rytass/BPMCore/commit/07713043))
- **shared:** refuse keeping out the field that names the approver ([f2b4c050](https://github.com/Rytass/BPMCore/commit/f2b4c050))
- **shared:** tell the assistant an optional or conditional field is fine ([d4a5695f](https://github.com/Rytass/BPMCore/commit/d4a5695f))
- **shared:** tell the assistant which rules the approver field refuses ([c43b0fbf](https://github.com/Rytass/BPMCore/commit/c43b0fbf))
- **sla:** escalate past managers a stage keeps out, and record waived chain seats ([ccc3e797](https://github.com/Rytass/BPMCore/commit/ccc3e797))
- **template:** refuse a notify node that reads a member field before it is filled ([c824fd6a](https://github.com/Rytass/BPMCore/commit/c824fd6a))
- **template:** align the form exclusion default and warn where its manager is looked up ([b2031bcf](https://github.com/Rytass/BPMCore/commit/b2031bcf))
- **template:** refuse to publish a stage whose position was deleted ([6732f5a0](https://github.com/Rytass/BPMCore/commit/6732f5a0))
- **webhook:** tell the full case id from the short one and hint the version field ([3a19c464](https://github.com/Rytass/BPMCore/commit/3a19c464))
- **workflow:** refuse an ad-hoc target position that was deleted ([dd39107a](https://github.com/Rytass/BPMCore/commit/dd39107a))
- **workflow:** ask the read policy once for a whole list of cases ([311ad4c9](https://github.com/Rytass/BPMCore/commit/311ad4c9))
- **workflow-engine:** keep foreign error text out of the inbox logs ([4d0dd86e](https://github.com/Rytass/BPMCore/commit/4d0dd86e))
- **workflow-engine:** give up on applicant names after the inbox timeout ([bcf7e4b7](https://github.com/Rytass/BPMCore/commit/bcf7e4b7))
- **workflow-engine:** limit what one inbox page request may send ([c85295f1](https://github.com/Rytass/BPMCore/commit/c85295f1))
- **workflow-engine:** apply whenEmpty when a form pick empties a manager chain's top seat ([4af72080](https://github.com/Rytass/BPMCore/commit/4af72080))

### 🔥 Performance

- read the rows of a list in one request instead of one per row ([e2ba175a](https://github.com/Rytass/BPMCore/commit/e2ba175a))
- **workflow-engine:** reuse the date formatter of the inbox filter ([b8ef0f2e](https://github.com/Rytass/BPMCore/commit/b8ef0f2e))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.30.1 (2026-12-22)

### 🚀 Features

- **workflow-engine:** let a POSITION stage keep to the submission scope ([aa5246b0](https://github.com/Rytass/BPMCore/commit/aa5246b0))

### 🩹 Fixes

- **client:** reserve the scrollbar gutter so pages do not shift ([bb59eead](https://github.com/Rytass/BPMCore/commit/bb59eead))
- **client:** keep the page still when a dialog opens over a long page ([8a00f7b7](https://github.com/Rytass/BPMCore/commit/8a00f7b7))
- **designer:** keep the approver source segment at its own width ([d661301d](https://github.com/Rytass/BPMCore/commit/d661301d))
- **designer:** shorten the stage exception setting names ([bcd7823c](https://github.com/Rytass/BPMCore/commit/bcd7823c))
- **designer:** show the save-blocking issue only on the tab that can fix it ([07186308](https://github.com/Rytass/BPMCore/commit/07186308))
- **designer:** line the tab content up with the page header ([93dcf908](https://github.com/Rytass/BPMCore/commit/93dcf908))
- **designer:** line the basics tab up with the other tabs ([e6a3013e](https://github.com/Rytass/BPMCore/commit/e6a3013e))
- **designer:** keep the submission scope limit in step with the host and the assistant ([b3036ecc](https://github.com/Rytass/BPMCore/commit/b3036ecc))
- **form:** align toggles with their labels and keep labels on one line ([bf8df785](https://github.com/Rytass/BPMCore/commit/bf8df785))
- **workflow-engine:** refuse a scope-limited POSITION stage on a case without a scope ([1a333197](https://github.com/Rytass/BPMCore/commit/1a333197))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Luca

## 0.30.0 (2026-12-18)

### 🚀 Features

- **attachment:** add attachmentUploadMaxBytes option for streaming uploads ([f0518f81](https://github.com/Rytass/BPMCore/commit/f0518f81))
- **attachment:** parse streaming upload metadata header ([fad91ace](https://github.com/Rytass/BPMCore/commit/fad91ace))
- **attachment:** stream uploads into storage from the attachment service ([45f9708f](https://github.com/Rytass/BPMCore/commit/45f9708f))
- **attachment:** add streaming upload and supplement REST handlers ([1645e22c](https://github.com/Rytass/BPMCore/commit/1645e22c))
- **attachment:** cap how much of a refused upload body is drained ([10835b89](https://github.com/Rytass/BPMCore/commit/10835b89))
- **bpm-core:** offer guarded REST handlers to resolverMetadataFactory ([744b0624](https://github.com/Rytass/BPMCore/commit/744b0624))
- **bpm-core-client:** upload attachments as a raw byte stream when the host sets a URL ([64bf6e76](https://github.com/Rytass/BPMCore/commit/64bf6e76))
- **bpm-core-client:** export formatAttachmentSizeLimit for size limit labels ([ca071d98](https://github.com/Rytass/BPMCore/commit/ca071d98))
- **bpm-core-react:** read the supplement upload size limit from the client configuration ([8e22ccfd](https://github.com/Rytass/BPMCore/commit/8e22ccfd))

### 🩹 Fixes

- **attachment:** refuse a stream upload whose client is already gone ([3b1f6e4a](https://github.com/Rytass/BPMCore/commit/3b1f6e4a))
- **bpm-core:** read and write the auth context on the request itself for http handlers ([fcae2092](https://github.com/Rytass/BPMCore/commit/fcae2092))
- **react:** keep line breaks in a read-only text field ([2acb0d82](https://github.com/Rytass/BPMCore/commit/2acb0d82))
- **react:** leave empty read-only fields blank instead of showing a placeholder ([0a3a9621](https://github.com/Rytass/BPMCore/commit/0a3a9621))
- **react:** let the membership filters search and scroll their options ([449d1937](https://github.com/Rytass/BPMCore/commit/449d1937))
- **react:** cap a read-only multi-line text value at 8 rows ([80002c44](https://github.com/Rytass/BPMCore/commit/80002c44))
- **react:** show a dash in empty read-only fields ([e96bfaa9](https://github.com/Rytass/BPMCore/commit/e96bfaa9))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.29.0 (2026-12-17)

### 🚀 Features

- **admin:** responsive columns for org, user and stuck-instance tables ([2481d514](https://github.com/Rytass/BPMCore/commit/2481d514))
- **api:** let the deployment turn on the submission scope ([7b4e5e2b](https://github.com/Rytass/BPMCore/commit/7b4e5e2b))
- **client:** read the organisation trees a member may scope a submission to ([b6fb2829](https://github.com/Rytass/BPMCore/commit/b6fb2829))
- **client:** collapse host navigation by viewport and add a mobile drawer ([c0fac504](https://github.com/Rytass/BPMCore/commit/c0fac504))
- **dashboard:** wrap metric cards to two then one column in narrow containers ([97c2df67](https://github.com/Rytass/BPMCore/commit/97c2df67))
- **delegations:** responsive columns for personal, admin and webhook lists ([525c7981](https://github.com/Rytass/BPMCore/commit/525c7981))
- **designer:** let the assistant save the draft with a save_draft tool ([ba9867aa](https://github.com/Rytass/BPMCore/commit/ba9867aa))
- **designer:** let the assistant set a stage's return rules ([b404b1fb](https://github.com/Rytass/BPMCore/commit/b404b1fb))
- **designer:** let the assistant set a node's entry condition ([62ea557b](https://github.com/Rytass/BPMCore/commit/62ea557b))
- **designer:** let the assistant set recall, supplement attachments and manager org scope ([5aa7a699](https://github.com/Rytass/BPMCore/commit/5aa7a699))
- **designer:** fit the template designer to narrow widths ([471cce15](https://github.com/Rytass/BPMCore/commit/471cce15))
- **designer:** make the flow canvas and form field order usable by touch ([fe7c5757](https://github.com/Rytass/BPMCore/commit/fe7c5757))
- **designer:** show the AI assistant panel as a full-screen sheet on phones ([e702bb8f](https://github.com/Rytass/BPMCore/commit/e702bb8f))
- **dialogs:** show edit dialogs full screen on phones ([4b569cba](https://github.com/Rytass/BPMCore/commit/4b569cba))
- **inbox:** responsive columns and page actions for approval lists ([e3d32f52](https://github.com/Rytass/BPMCore/commit/e3d32f52))
- **instances:** use responsive tables in case detail sections ([8df0952e](https://github.com/Rytass/BPMCore/commit/8df0952e))
- **instances:** sticky bottom action bar for approvers on narrow pages ([4a4664b4](https://github.com/Rytass/BPMCore/commit/4a4664b4))
- **instances:** show the launchable template list as responsive cards on phones ([ee2eec68](https://github.com/Rytass/BPMCore/commit/ee2eec68))
- **react:** add info tooltip to BPMFormField labels ([858cdc3c](https://github.com/Rytass/BPMCore/commit/858cdc3c))
- **react:** choose the manager search scope in the designer and on the launch page ([962c1383](https://github.com/Rytass/BPMCore/commit/962c1383))
- **react:** one-line designer labels with tooltips instead of grey hints ([0a552b13](https://github.com/Rytass/BPMCore/commit/0a552b13))
- **react:** responsive breakpoints, useContainerTier and page container ([93cb3421](https://github.com/Rytass/BPMCore/commit/93cb3421))
- **react:** mount BPMPageContainer on dashboard and instance list pages ([f38eb0ab](https://github.com/Rytass/BPMCore/commit/f38eb0ab))
- **responsive:** add useResponsiveColumns with column priorities ([331039cd](https://github.com/Rytass/BPMCore/commit/331039cd))
- **responsive:** add BPMPageActions and row action overflow ([c1c54e9c](https://github.com/Rytass/BPMCore/commit/c1c54e9c))
- **responsive:** fit table columns to the measured container width ([e776845b](https://github.com/Rytass/BPMCore/commit/e776845b))
- **responsive:** add BPMResponsiveTable with a card list below 680px ([5d37ccdb](https://github.com/Rytass/BPMCore/commit/5d37ccdb))
- **responsive:** render lists with BPMResponsiveTable on every list page ([9673553d](https://github.com/Rytass/BPMCore/commit/9673553d))
- **responsive:** let BPMResponsiveTable measure its own wrapper ([d9131764](https://github.com/Rytass/BPMCore/commit/d9131764))
- **responsive:** stack filter bars into one column in compact containers ([c99c3f26](https://github.com/Rytass/BPMCore/commit/c99c3f26))
- **responsive:** add compact viewport and coarse pointer hooks and a fit-drawer class ([c0e014a9](https://github.com/Rytass/BPMCore/commit/c0e014a9))
- **shared:** add scopeManagersToInitiatorPolicyOrgUnits to the workflow definition ([f68fd683](https://github.com/Rytass/BPMCore/commit/f68fd683))
- **templates:** responsive columns for template and category lists ([08593822](https://github.com/Rytass/BPMCore/commit/08593822))
- **workflow-engine:** scope a submission to the organisations its template's initiator policy lists ([4bb9a353](https://github.com/Rytass/BPMCore/commit/4bb9a353))

### 🩹 Fixes

- **admin:** fit the org tables inside a 1280px screen ([4b5b6570](https://github.com/Rytass/BPMCore/commit/4b5b6570))
- **admin-orgs:** wrap the membership filters in narrow containers ([e2437b06](https://github.com/Rytass/BPMCore/commit/e2437b06))
- **client:** let the main content shrink beside the icon rail ([f0540a0f](https://github.com/Rytass/BPMCore/commit/f0540a0f))
- **client:** keep the mobile drawer open and sized to the screen ([dc4735eb](https://github.com/Rytass/BPMCore/commit/dc4735eb))
- **client:** let the drawer navigation fill the drawer ([95c0a7e6](https://github.com/Rytass/BPMCore/commit/95c0a7e6))
- **delegations:** fit the delegation table inside a 1280px screen ([3234bf1a](https://github.com/Rytass/BPMCore/commit/3234bf1a))
- **designer:** keep inspector labels on one line ([d04d6769](https://github.com/Rytass/BPMCore/commit/d04d6769))
- **designer:** drop the dry run's caption ([264f204b](https://github.com/Rytass/BPMCore/commit/264f204b))
- **designer:** align the assistant's rules and tool descriptions with the workspace ([917f2fd4](https://github.com/Rytass/BPMCore/commit/917f2fd4))
- **designer:** tell the assistant how choice, hidden and member fields are set up ([5e681dac](https://github.com/Rytass/BPMCore/commit/5e681dac))
- **designer:** let list_positions report the position level ([80d4652d](https://github.com/Rytass/BPMCore/commit/80d4652d))
- **designer:** give the embedded drawer the flow-only prompt and tools ([5270b09a](https://github.com/Rytass/BPMCore/commit/5270b09a))
- **designer:** show tool refusals to the author without tool names ([434925ba](https://github.com/Rytass/BPMCore/commit/434925ba))
- **designer:** keep the publish warning inside its column at 1280px ([9a4530b0](https://github.com/Rytass/BPMCore/commit/9a4530b0))
- **designer:** keep the properties panel on laptops and refit the flow ([f625eef6](https://github.com/Rytass/BPMCore/commit/f625eef6))
- **form-builder:** keep a field card's placeholder on one line ([01db6cdc](https://github.com/Rytass/BPMCore/commit/01db6cdc))
- **forms:** spread the field library over the row when it wraps ([07a440d3](https://github.com/Rytass/BPMCore/commit/07a440d3))
- **instances:** use the bottom action bar on tablet widths too ([d5194a6d](https://github.com/Rytass/BPMCore/commit/d5194a6d))
- **instances:** fix the case action bar to the viewport ([5e62ab47](https://github.com/Rytass/BPMCore/commit/5e62ab47))
- **react:** fit list tables inside a 1440px workspace ([d0229d84](https://github.com/Rytass/BPMCore/commit/d0229d84))
- **react:** show a position's update time in the shared datetime format ([1b74bd36](https://github.com/Rytass/BPMCore/commit/1b74bd36))
- **react:** move webhook endpoint row actions into a menu ([5b43ae17](https://github.com/Rytass/BPMCore/commit/5b43ae17))
- **react:** keep the five dashboard metrics on one row at 1440px ([2532ccf2](https://github.com/Rytass/BPMCore/commit/2532ccf2))
- **react:** drop the category filter's Search and Reset buttons ([9c2447cf](https://github.com/Rytass/BPMCore/commit/9c2447cf))
- **react:** size the delegation filter to its container ([f1c96f0b](https://github.com/Rytass/BPMCore/commit/f1c96f0b))
- **react:** line up form labels when a form mixes field widths ([c027fd0f](https://github.com/Rytass/BPMCore/commit/c027fd0f))
- **react:** lay out the new-instance form by the template's widths ([97021990](https://github.com/Rytass/BPMCore/commit/97021990))
- **react:** stop the dashboard metric cards overlapping at 1440px ([cd03cfa5](https://github.com/Rytass/BPMCore/commit/cd03cfa5))
- **react:** drop page descriptions on list and dashboard pages ([20cf6222](https://github.com/Rytass/BPMCore/commit/20cf6222))
- **react:** trim admin page hints and move rules to tooltips ([88d36720](https://github.com/Rytass/BPMCore/commit/88d36720))
- **react:** trim hints in templates, delegations and notifications ([76118781](https://github.com/Rytass/BPMCore/commit/76118781))
- **react:** trim case detail modal explanations ([08f7160c](https://github.com/Rytass/BPMCore/commit/08f7160c))
- **react:** stack the create-template modal fields and equalise its cards ([2da043ed](https://github.com/Rytass/BPMCore/commit/2da043ed))
- **react:** keep the field toolbar off the label and show plain hints as tooltips ([ff7381ad](https://github.com/Rytass/BPMCore/commit/ff7381ad))
- **react:** let the template description span the info section ([fc637f6d](https://github.com/Rytass/BPMCore/commit/fc637f6d))
- **react:** let the case title column absorb the width of instance lists ([32d800c4](https://github.com/Rytass/BPMCore/commit/32d800c4))
- **react:** measure the container tier in one box model ([28e55355](https://github.com/Rytass/BPMCore/commit/28e55355))
- **react:** show an empty case list once, in the table ([916ed897](https://github.com/Rytass/BPMCore/commit/916ed897))
- **responsive:** render BPMPageActions as the PageHeader ([83955ea2](https://github.com/Rytass/BPMCore/commit/83955ea2))
- **responsive:** even out card values and drop empty card lines ([d4e24a0d](https://github.com/Rytass/BPMCore/commit/d4e24a0d))
- **responsive:** measure elements that mount after the component ([75070922](https://github.com/Rytass/BPMCore/commit/75070922))
- **settings:** stop the notification filters overlapping at 1280px ([d2b2c47e](https://github.com/Rytass/BPMCore/commit/d2b2c47e))
- **settings:** wrap the notification filters in narrow containers ([4675a2c2](https://github.com/Rytass/BPMCore/commit/4675a2c2))
- **settings:** lay the notification filters out as a wrapping grid on narrow containers ([713df91d](https://github.com/Rytass/BPMCore/commit/713df91d))
- **template:** clear description on null and skip no-op template updates ([c16e0847](https://github.com/Rytass/BPMCore/commit/c16e0847))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.28.6 (2026-12-15)

### 🚀 Features

- **workflow-engine:** let a submission limit which memberships find the managers ([c46b235b](https://github.com/Rytass/BPMCore/commit/c46b235b))
- **workflow-engine:** let the host decide whether a submission may carry a scope ([112eb0e2](https://github.com/Rytass/BPMCore/commit/112eb0e2))

### 🩹 Fixes

- **client:** read a case's submission scope in a query of its own ([04cc92cc](https://github.com/Rytass/BPMCore/commit/04cc92cc))
- **client:** send an empty submission scope for the server to refuse ([04474e61](https://github.com/Rytass/BPMCore/commit/04474e61))
- **react:** clear the submission scope when the instance page fails to load ([a0317e97](https://github.com/Rytass/BPMCore/commit/a0317e97))
- **workflow-engine:** match a submission scope sent in uppercase ([148c87ff](https://github.com/Rytass/BPMCore/commit/148c87ff))
- **workflow-engine:** keep a scoped case limited when its scope units are gone ([961bba1b](https://github.com/Rytass/BPMCore/commit/961bba1b))
- **workflow-engine:** count a membership in a retired unit inside a submission scope ([0c1df8db](https://github.com/Rytass/BPMCore/commit/0c1df8db))
- **workflow-engine:** skip the scope lookup for a manager walk without a start ([4ec43fbe](https://github.com/Rytass/BPMCore/commit/4ec43fbe))
- **workflow-engine:** let a scoped manager walk climb above a narrow scope ([882250a0](https://github.com/Rytass/BPMCore/commit/882250a0))
- **workflow-engine:** judge a walk's other start against the same scope line ([fb177cdb](https://github.com/Rytass/BPMCore/commit/fb177cdb))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Luca

## 0.28.5 (2026-12-14)

### 🚀 Features

- **react:** offer the initiator a recall button and a designer switch for it ([cffaa655](https://github.com/Rytass/BPMCore/commit/cffaa655))
- **react:** word the cannot-resubmit refusal and note the host switch in the designer ([96b7b096](https://github.com/Rytass/BPMCore/commit/96b7b096))
- **shared:** add the allowInitiatorRecall switch and its refusal codes ([37b3e719](https://github.com/Rytass/BPMCore/commit/37b3e719))
- **workflow-engine:** let the initiator take a case back before anyone acts on it ([0cd8aef9](https://github.com/Rytass/BPMCore/commit/0cd8aef9))
- **workflow-engine:** gate initiator recall on a host switch and refuse a recall that could not be resubmitted ([00c25039](https://github.com/Rytass/BPMCore/commit/00c25039))

### 🩹 Fixes

- **react:** keep the recall button usable after an error that is not a recall refusal ([92a0be05](https://github.com/Rytass/BPMCore/commit/92a0be05))
- **react:** hide the recall buttons when the case cannot be reloaded ([475a8cdf](https://github.com/Rytass/BPMCore/commit/475a8cdf))
- **workflow-engine:** refuse an initiator recall on a deactivated template ([2fc32968](https://github.com/Rytass/BPMCore/commit/2fc32968))
- **workflow-engine:** let a recall pass when the case's version is gone, as a resubmit does ([7d70800d](https://github.com/Rytass/BPMCore/commit/7d70800d))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.28.4 (2026-12-14)

### 🚀 Features

- **bpm-core:** enforce form date rules on submit, resubmit and approver fill ([8f95f5b9](https://github.com/Rytass/BPMCore/commit/8f95f5b9))
- **bpm-core:** refuse a member value outside its field's selectable members ([c6bf558f](https://github.com/Rytass/BPMCore/commit/c6bf558f))
- **client:** check noOverlap, after and earliest before a form is submitted ([025efa77](https://github.com/Rytass/BPMCore/commit/025efa77))
- **client:** lock a readonly field in the form renderer ([d75dd609](https://github.com/Rytass/BPMCore/commit/d75dd609))
- **client:** pass a member field's selectable members to the member search ([42a8a9e7](https://github.com/Rytass/BPMCore/commit/42a8a9e7))
- **form:** lint noOverlap, after and earliest in form schemas ([f38d00b4](https://github.com/Rytass/BPMCore/commit/f38d00b4))
- **form:** lint the readonly flag in form schemas ([067a611a](https://github.com/Rytass/BPMCore/commit/067a611a))
- **form:** lint selectableMembers in form schemas ([93769f20](https://github.com/Rytass/BPMCore/commit/93769f20))
- **identity:** search only the members a member field allows ([4cfd2dd5](https://github.com/Rytass/BPMCore/commit/4cfd2dd5))
- **organization:** read who a member field allows from the organization chart ([498073ab](https://github.com/Rytass/BPMCore/commit/498073ab))
- **organization:** export the member selectable scope read for host searches ([ff3026ce](https://github.com/Rytass/BPMCore/commit/ff3026ce))
- **react:** pass the organization's today to the form checks on submit, resubmit and fill ([02fd3e98](https://github.com/Rytass/BPMCore/commit/02fd3e98))
- **react:** set date order, earliest date and row overlap in the form designer ([f0555328](https://github.com/Rytass/BPMCore/commit/f0555328))
- **react:** choose always read-only in the form designer ([20723035](https://github.com/Rytass/BPMCore/commit/20723035))
- **react:** search only the allowed people in a limited member field ([94d6ed29](https://github.com/Rytass/BPMCore/commit/94d6ed29))
- **react:** limit who a member field may pick in the form designer ([d3fc322c](https://github.com/Rytass/BPMCore/commit/d3fc322c))
- **shared:** add noOverlap, after and earliest date rules for form fields ([ea86c322](https://github.com/Rytass/BPMCore/commit/ea86c322))
- **shared:** let the form assistant set date rules and noOverlap ([f8d904b9](https://github.com/Rytass/BPMCore/commit/f8d904b9))
- **shared:** keep date rules in step with renamed and removed fields and columns ([6384a8d5](https://github.com/Rytass/BPMCore/commit/6384a8d5))
- **shared:** add an always read-only flag to form fields ([42974512](https://github.com/Rytass/BPMCore/commit/42974512))
- **shared:** refuse readonly on a field an approver fills in ([8e1492f5](https://github.com/Rytass/BPMCore/commit/8e1492f5))
- **shared:** let a member field limit who may be picked ([91960c65](https://github.com/Rytass/BPMCore/commit/91960c65))
- **shared:** let the form assistant limit who a member field may pick ([abc2efa5](https://github.com/Rytass/BPMCore/commit/abc2efa5))

### 🩹 Fixes

- **bpm-core:** judge earliest only on the values an action writes ([4332c83c](https://github.com/Rytass/BPMCore/commit/4332c83c))
- **bpm-core:** judge a host-prefilled member in a field an approver fills later ([55dfd0f5](https://github.com/Rytass/BPMCore/commit/55dfd0f5))
- **client:** check an approver's fill against the whole form's dates ([255717e1](https://github.com/Rytass/BPMCore/commit/255717e1))
- **form:** refuse a non-standard date value where a date rule reads it ([9c4c7bce](https://github.com/Rytass/BPMCore/commit/9c4c7bce))
- **form:** cap the earliest date span and never fail a submit on it ([3c0589c7](https://github.com/Rytass/BPMCore/commit/3c0589c7))
- **form:** treat an empty default as no default on a required readonly field ([fa381238](https://github.com/Rytass/BPMCore/commit/fa381238))
- **react:** carry date rules through a confirmed column retype ([74c9ea1f](https://github.com/Rytass/BPMCore/commit/74c9ea1f))
- **react:** put the earliest month cap on the right designer input ([5922789d](https://github.com/Rytass/BPMCore/commit/5922789d))
- **react:** correct the date rule hints and a misplaced comment in the form builder ([a68c9f94](https://github.com/Rytass/BPMCore/commit/a68c9f94))
- **react:** warn about an empty default on a required read-only field ([357cb9b0](https://github.com/Rytass/BPMCore/commit/357cb9b0))
- **shared:** narrow earliest month and day spans with typeof ([8a80eb4f](https://github.com/Rytass/BPMCore/commit/8a80eb4f))
- **shared:** keep a table's after and noOverlap in step when the assistant replaces its columns ([c236af30](https://github.com/Rytass/BPMCore/commit/c236af30))
- **shared:** read no day for a time zone Intl does not know ([8ff10bdf](https://github.com/Rytass/BPMCore/commit/8ff10bdf))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.28.3 (2026-12-13)

### 🚀 Features

- **bpm-core:** record who acted as the decider on a task decision ([a6b09613](https://github.com/Rytass/BPMCore/commit/a6b09613))
- **react:** name who acted for the actor in the instance history ([f69d4c23](https://github.com/Rytass/BPMCore/commit/f69d4c23))

### 🩹 Fixes

- **bpm-auth:** keep impersonatorMemberId on the current auth context ([53a369df](https://github.com/Rytass/BPMCore/commit/53a369df))
- **react:** name no impersonator for a blank id or the actor's own ([61092c2c](https://github.com/Rytass/BPMCore/commit/61092c2c))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.28.2 (2026-12-13)

### 🚀 Features

- **react:** render a master-detail table field as a row list and an editor ([6691d73b](https://github.com/Rytass/BPMCore/commit/6691d73b))
- **react:** sync master-detail summary columns when the designer edits columns ([32d97f45](https://github.com/Rytass/BPMCore/commit/32d97f45))
- **shared:** let a table field opt into master-detail display ([e9301bb2](https://github.com/Rytass/BPMCore/commit/e9301bb2))
- **shared:** keep master-detail summary columns in step with table columns ([f495b2ed](https://github.com/Rytass/BPMCore/commit/f495b2ed))

### 🩹 Fixes

- **form:** sharpen the masterDetail lint messages ([634e3b64](https://github.com/Rytass/BPMCore/commit/634e3b64))
- **react:** hide the editors of rows that are not picked ([533a00f1](https://github.com/Rytass/BPMCore/commit/533a00f1))
- **react:** group summary digits and keep option names with moved rows ([b9d5fd60](https://github.com/Rytass/BPMCore/commit/b9d5fd60))
- **react:** keep every stored decimal in a summary number ([a9449c51](https://github.com/Rytass/BPMCore/commit/a9449c51))
- **shared:** follow a table column the assistant renames in place ([817effa8](https://github.com/Rytass/BPMCore/commit/817effa8))
- **shared:** follow each summary entry by its column, not its key ([2216609d](https://github.com/Rytass/BPMCore/commit/2216609d))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.28.1 (2026-12-10)

### 🚀 Features

- **client:** show the submitter's case title in lists before the first field ([638bd640](https://github.com/Rytass/BPMCore/commit/638bd640))

### 🩹 Fixes

- **client:** tell form-built case titles apart by their exact value ([c8f0d993](https://github.com/Rytass/BPMCore/commit/c8f0d993))
- **client:** rebuild a form-built case title from the field it came from ([f834c5ae](https://github.com/Rytass/BPMCore/commit/f834c5ae))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.28.0 (2026-12-08)

### 🚀 Features

- **bpm-core-react:** show the last approved stage in the return dialog ([3748a6bf](https://github.com/Rytass/BPMCore/commit/3748a6bf))
- **shared:** add returnToLastApprovedStage and its target function ([5652ea6e](https://github.com/Rytass/BPMCore/commit/5652ea6e))
- **template:** lint returnToLastApprovedStage as a boolean ([39cb2b83](https://github.com/Rytass/BPMCore/commit/39cb2b83))
- **workflow-engine:** let the host narrow read-all per template ([eaa64b14](https://github.com/Rytass/BPMCore/commit/eaa64b14))
- **workflow-engine:** apply the read policy to the administrator cancel ([c6e9ecb4](https://github.com/Rytass/BPMCore/commit/c6e9ecb4))
- **workflow-engine:** bind the read policy through a token and provider twin ([d1c05a7c](https://github.com/Rytass/BPMCore/commit/d1c05a7c))
- **workflow-engine:** return to the last stage a person approved ([6b602179](https://github.com/Rytass/BPMCore/commit/6b602179))

### 🩹 Fixes

- **bpm-core-react:** send no return target when the engine decides it ([9cc57797](https://github.com/Rytass/BPMCore/commit/9cc57797))
- **designer:** summarise a return to the last approved stage in its own words ([f231351f](https://github.com/Rytass/BPMCore/commit/f231351f))
- **shared:** count only approvals that still stand when returning to the last approved stage ([44fc72de](https://github.com/Rytass/BPMCore/commit/44fc72de))
- **shared:** let an SLA timeout approval void the stage's older approvals ([758768d4](https://github.com/Rytass/BPMCore/commit/758768d4))
- **shared:** keep a same-round approval when an SLA timeout approves the stage ([f8b00246](https://github.com/Rytass/BPMCore/commit/f8b00246))
- ⚠️  **signature:** require read access to the case for signatures and verifySignatureChain ([17f2f9eb](https://github.com/Rytass/BPMCore/commit/17f2f9eb))
- **workflow-engine:** fail the read closed when the read policy cannot answer ([4594222c](https://github.com/Rytass/BPMCore/commit/4594222c))
- **workflow-engine:** refuse the administrator cancel only on templates the read policy names ([8851178a](https://github.com/Rytass/BPMCore/commit/8851178a))
- **workflow-engine:** let a participant open a case when the read policy fails ([90b953eb](https://github.com/Rytass/BPMCore/commit/90b953eb))
- **workflow-engine:** refuse a workflowReadPolicyTimeoutMs setTimeout cannot honour ([9a9b5a54](https://github.com/Rytass/BPMCore/commit/9a9b5a54))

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

- **attachment:** bind approver-filled attachments on decide ([c2965370](https://github.com/Rytass/BPMCore/commit/c2965370))
- **attachment:** add source and note columns to attachments ([6ef8725b](https://github.com/Rytass/BPMCore/commit/6ef8725b))
- **attachment:** supplement attachments after close ([cbde364e](https://github.com/Rytass/BPMCore/commit/cbde364e))
- **client:** add supplement attachment api ([41621baf](https://github.com/Rytass/BPMCore/commit/41621baf))
- **instance:** upload approver-filled attachments ([509657bb](https://github.com/Rytass/BPMCore/commit/509657bb))
- **instance:** group supplement attachments ([f13c3d68](https://github.com/Rytass/BPMCore/commit/f13c3d68))
- **shared:** allow approver-filled file_upload fields ([ed077eed](https://github.com/Rytass/BPMCore/commit/ed077eed))
- **template:** add supplementAttachments policy to workflow definitions ([f0070cc6](https://github.com/Rytass/BPMCore/commit/f0070cc6))
- **template:** allow file_upload in the field access matrix ([29a7f2f9](https://github.com/Rytass/BPMCore/commit/29a7f2f9))
- **template:** configure supplement attachments in designer ([5547bfff](https://github.com/Rytass/BPMCore/commit/5547bfff))

### 🩹 Fixes

- **attachment:** read the parent instance in viewerCanSupplementAttachments ([a088d831](https://github.com/Rytass/BPMCore/commit/a088d831))
- **attachment:** inject the supplement eligibility service and event writer ([b20719dc](https://github.com/Rytass/BPMCore/commit/b20719dc))
- **attachment:** authorize the case and task an upload names ([bd706e4f](https://github.com/Rytass/BPMCore/commit/bd706e4f))
- **instance:** keep the supplement attachment actions in view ([88af6785](https://github.com/Rytass/BPMCore/commit/88af6785))
- **instance:** upload approver-filled attachments unbound ([45e21881](https://github.com/Rytass/BPMCore/commit/45e21881))
- **template:** drop unused binding in supplement policy helper ([1b0656f7](https://github.com/Rytass/BPMCore/commit/1b0656f7))
- **template:** drop the stale fill limits from the field access footnote ([7c7a47e9](https://github.com/Rytass/BPMCore/commit/7c7a47e9))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.26.1 (2026-12-04)

### 🩹 Fixes

- **deps:** override terser onto its patched 5.51.4 ([63973189](https://github.com/Rytass/BPMCore/commit/63973189))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.26.0 (2026-12-04)

### 🚀 Features

- **ai-conversation:** store template assistant conversations per member ([ba91713e](https://github.com/Rytass/BPMCore/commit/ba91713e))
- **form-builder:** three-pane form designer with multi-rule conditions ([#192](https://github.com/Rytass/BPMCore/pull/192))
- **shared:** add form command layer, field references and form toolset ([3e9e48c2](https://github.com/Rytass/BPMCore/commit/3e9e48c2))
- ⚠️  **template:** replace the compose wizard with a create modal on the template list ([962fb5af](https://github.com/Rytass/BPMCore/commit/962fb5af))
- **template:** flag templates with unpublished changes on the list ([f20cfbc1](https://github.com/Rytass/BPMCore/commit/f20cfbc1))
- **template:** add updateApprovalTemplate and the full form version index ([1b91611e](https://github.com/Rytass/BPMCore/commit/1b91611e))
- ⚠️  **template:** lay the template designer out as a tabbed workspace ([0ddcfa3d](https://github.com/Rytass/BPMCore/commit/0ddcfa3d))
- **template:** add the workspace AI assistant panel ([f2a8c772](https://github.com/Rytass/BPMCore/commit/f2a8c772))
- **template:** open a new template on 基本設定 with 所有人 as initiator ([f207d6e5](https://github.com/Rytass/BPMCore/commit/f207d6e5))
- **template:** show unfinished workspace items neutrally until publish ([5bc7a7dc](https://github.com/Rytass/BPMCore/commit/5bc7a7dc))
- **template:** build the workspace assistant panel from Mezzanine components ([2ff4a172](https://github.com/Rytass/BPMCore/commit/2ff4a172))
- **template:** bring the workspace assistant panel closer to the design ([66eea645](https://github.com/Rytass/BPMCore/commit/66eea645))
- **template:** have the workspace assistant suggest one next step ([9455394e](https://github.com/Rytass/BPMCore/commit/9455394e))
- **template:** redesign the field access matrix for the workspace ([#188](https://github.com/Rytass/BPMCore/pull/188))
- **template:** redesign the workspace assistant panel ([#191](https://github.com/Rytass/BPMCore/pull/191))
- **template:** version history drawer redesign and release note ([#189](https://github.com/Rytass/BPMCore/pull/189))
- **template:** workspace header, autosave and 基本設定 redesign ([#193](https://github.com/Rytass/BPMCore/pull/193))
- **template:** redesign the template list ([#190](https://github.com/Rytass/BPMCore/pull/190))
- **template:** redesign the flow canvas and node inspector ([#194](https://github.com/Rytass/BPMCore/pull/194))
- **template:** redesign the publish tab as checks, inline dry run and release ([#195](https://github.com/Rytass/BPMCore/pull/195))
- **template:** workspace assistant tab context, tools and wiring ([#196](https://github.com/Rytass/BPMCore/pull/196))
- **template:** vertical (top-to-bottom) flow canvas ([#198](https://github.com/Rytass/BPMCore/pull/198))
- **template:** attribute AI changes, plan progress and AI marks ([#202](https://github.com/Rytass/BPMCore/pull/202))
- **template:** AI assistant UX pass from the redesign boards ([#204](https://github.com/Rytass/BPMCore/pull/204))

### 🩹 Fixes

- **client:** turn off Turbopack scope hoisting in production builds ([6f37195b](https://github.com/Rytass/BPMCore/commit/6f37195b))
- **condition:** charge an interrupted evaluation its whole timeout ([1bd36f17](https://github.com/Rytass/BPMCore/commit/1bd36f17))
- **form:** stack a form narrower than 600px into one labelled column ([e753973b](https://github.com/Rytass/BPMCore/commit/e753973b))
- **form:** put the label above a third- or half-width field ([80707508](https://github.com/Rytass/BPMCore/commit/80707508))
- **form-builder:** show where a dragged field lands on the grid canvas ([8dc3cb10](https://github.com/Rytass/BPMCore/commit/8dc3cb10))
- **form-builder:** widen the canvas to the toolbar and left-align library buttons ([62cb57b8](https://github.com/Rytass/BPMCore/commit/62cb57b8))
- **react:** replace design tokens Mezzanine does not define ([a274572e](https://github.com/Rytass/BPMCore/commit/a274572e))
- **shared:** keep form field deletion confirmation out of model input ([10344f9e](https://github.com/Rytass/BPMCore/commit/10344f9e))
- **shared:** narrow form command outcomes without strictNullChecks ([d35bf94a](https://github.com/Rytass/BPMCore/commit/d35bf94a))
- **template:** keep the client screen context out of the system prompt ([cd3297a4](https://github.com/Rytass/BPMCore/commit/cd3297a4))
- **template:** keep the condition editor closed during assistant turns ([41806c1b](https://github.com/Rytass/BPMCore/commit/41806c1b))
- **template:** offer each assistant option once and drop empty change cards ([351e1aa2](https://github.com/Rytass/BPMCore/commit/351e1aa2))
- **template:** have the assistant ask for a saved draft before using a new field in a condition ([accf255c](https://github.com/Rytass/BPMCore/commit/accf255c))
- **template:** version diff and dry-run names found on staging ([#199](https://github.com/Rytass/BPMCore/pull/199))
- **template:** offer the stage-settings start option only for approval stages ([#203](https://github.com/Rytass/BPMCore/pull/203))
- **template:** show assistant option cards without markdown markers ([#205](https://github.com/Rytass/BPMCore/pull/205))
- **template:** align the field access tab with its heading ([86dd67f8](https://github.com/Rytass/BPMCore/commit/86dd67f8))
- **template:** narrow the publish checks column and drop the pass label ([e2fc0027](https://github.com/Rytass/BPMCore/commit/e2fc0027))
- **template:** keep the basics tab selection cards inside their grid cells ([c9af81e3](https://github.com/Rytass/BPMCore/commit/c9af81e3))
- **template:** leave the designer header one publish action and float the assistant ([7acd6556](https://github.com/Rytass/BPMCore/commit/7acd6556))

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
- **workflow-engine:** check who may look up ad-hoc target candidates ([fec79993](https://github.com/Rytass/BPMCore/commit/fec79993))
- **workflow-engine:** list ad-hoc target candidates by org unit or position ([de849f16](https://github.com/Rytass/BPMCore/commit/de849f16))

### 🩹 Fixes

- keep the LIKE escape helper internal and tidy the add-signer lookup ([e08ee3d8](https://github.com/Rytass/BPMCore/commit/e08ee3d8))
- **instance-detail:** say everyone is listed when a bulk add adds nobody ([fe485579](https://github.com/Rytass/BPMCore/commit/fe485579))
- **instance-detail:** count a bulk add against the list it merges into ([bdd02819](https://github.com/Rytass/BPMCore/commit/bdd02819))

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

- **notification:** skip SLA timeout work on a task that closed after the scan listed it ([#175](https://github.com/Rytass/BPMCore/issues/175))
- **notification:** hold the SLA task claim while the task is processed ([418fbdbf](https://github.com/Rytass/BPMCore/commit/418fbdbf))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.25.3 (2026-11-24)

### 🚀 Features

- **bpm-core-react:** offer the signer a way to recall their approval ([c262e231](https://github.com/Rytass/BPMCore/commit/c262e231))
- **workflow-engine:** decide whether a signer may still recall an approval ([068a5b6f](https://github.com/Rytass/BPMCore/commit/068a5b6f))
- **workflow-engine:** let a signer recall an approval the next stage has not acted on ([9503da37](https://github.com/Rytass/BPMCore/commit/9503da37))
- **workflow-engine:** expose signer recall over GraphQL and the client ([80646b19](https://github.com/Rytass/BPMCore/commit/80646b19))

### 🩹 Fixes

- **bpm-core-react:** cap the signer-recall reason at the server's 2000 characters ([568ae77a](https://github.com/Rytass/BPMCore/commit/568ae77a))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.25.2 (2026-11-24)

### 🩹 Fixes

- **bpm-core-react:** shorten the same-signer stage hint when skippable stages are allowed ([3430f666](https://github.com/Rytass/BPMCore/commit/3430f666))
- **bpm-core-react:** keep the skippable-stage permission and the fix in the short hint ([77a032eb](https://github.com/Rytass/BPMCore/commit/77a032eb))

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

- **designer:** follow the host's excludeNodeActors signed-stage rule ([53431b76](https://github.com/Rytass/BPMCore/commit/53431b76))
- **workflow:** let notify nodes use form-field and earlier-signer recipient sources ([6199dd9d](https://github.com/Rytass/BPMCore/commit/6199dd9d))
- **workflow:** let excludeNodeActors list a stage that may be skipped ([dad715e9](https://github.com/Rytass/BPMCore/commit/dad715e9))
- **workflow:** let a host keep excludeNodeActors stages signer-only ([5d5e3f47](https://github.com/Rytass/BPMCore/commit/5d5e3f47))
- **workflow:** make skippable excludeNodeActors stages opt-in per host ([9bc4e81e](https://github.com/Rytass/BPMCore/commit/9bc4e81e))

### 🩹 Fixes

- **designer:** stop flagging a pass-through exclusive gateway as an unfinished condition split ([95bf2b75](https://github.com/Rytass/BPMCore/commit/95bf2b75))
- **shared:** let a pass-through exclusive gateway skip the condition and default checks ([c00b0ad2](https://github.com/Rytass/BPMCore/commit/c00b0ad2))
- **workflow:** report a non-text notify recipient field instead of throwing ([8960508a](https://github.com/Rytass/BPMCore/commit/8960508a))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.24.1 (2026-11-18)

### 🩹 Fixes

- **instance-detail:** name the fill marker after the branch node the case reached ([160afff1](https://github.com/Rytass/BPMCore/commit/160afff1))
- **instance-detail:** type the fill marker entries so the return type is checked ([3e2e0181](https://github.com/Rytass/BPMCore/commit/3e2e0181))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.24.0 (2026-11-14)

### 🚀 Features

- let reassignMemberTasks take an optional list of task ids ([4b3c22a1](https://github.com/Rytass/BPMCore/commit/4b3c22a1))
- **bpm-core:** check a manager chain continuation at publish and translate its lint ([6662b051](https://github.com/Rytass/BPMCore/commit/6662b051))
- **bpm-core:** record why an approval instance could not move on ([820c7fb7](https://github.com/Rytass/BPMCore/commit/820c7fb7))
- **bpm-core:** list the approval instances that are stuck for administrators ([51118ce4](https://github.com/Rytass/BPMCore/commit/51118ce4))
- **bpm-core:** let an administrator cancel an approval instance and tell its initiator ([03674ced](https://github.com/Rytass/BPMCore/commit/03674ced))
- **bpm-core:** page the stuck approval instance list ([6cd50975](https://github.com/Rytass/BPMCore/commit/6cd50975))
- **bpm-core-client:** list stuck approval instances a page at a time ([9cdd7d49](https://github.com/Rytass/BPMCore/commit/9cdd7d49))
- **bpm-core-react:** let the designer continue a manager chain or skip it when its start already qualifies ([3ca960f1](https://github.com/Rytass/BPMCore/commit/3ca960f1))
- **bpm-core-react:** let an administrator pick which tasks of a member to reassign ([a25132fa](https://github.com/Rytass/BPMCore/commit/a25132fa))
- **bpm-core-react:** show administrators the stuck approval instances and let them cancel one ([0e76e1b6](https://github.com/Rytass/BPMCore/commit/0e76e1b6))
- **bpm-core-react:** mount the stuck approval instances page like the other admin pages ([fc19c298](https://github.com/Rytass/BPMCore/commit/fc19c298))
- **bpm-core-react:** page the stuck instances table ([d79a7d10](https://github.com/Rytass/BPMCore/commit/d79a7d10))
- **shared:** let a manager chain continue an earlier chain or skip when its start already qualifies ([fbcd813c](https://github.com/Rytass/BPMCore/commit/fbcd813c))
- **workflow-engine:** continue a manager chain where an earlier one stopped, or skip when its start already qualifies ([50397fbd](https://github.com/Rytass/BPMCore/commit/50397fbd))

### 🩹 Fixes

- **admin-stuck-instances:** send one cancellation for a double press ([8c0fddce](https://github.com/Rytass/BPMCore/commit/8c0fddce))
- **admin-stuck-instances:** clear the rows when a page fails to load ([552754a6](https://github.com/Rytass/BPMCore/commit/552754a6))
- **admin-users:** drop a reassignment answer once another member is shown ([acbc8a66](https://github.com/Rytass/BPMCore/commit/acbc8a66))
- **bpm-core:** export the administrator cancel input like the other workflow inputs ([988981ae](https://github.com/Rytass/BPMCore/commit/988981ae))
- **bpm-core:** retry a failed ADVANCE_FAILED write once and log the lost row as an error ([71ec27ac](https://github.com/Rytass/BPMCore/commit/71ec27ac))
- **bpm-core:** tell the initiator of an administrator cancel only after it commits ([2fca97e7](https://github.com/Rytass/BPMCore/commit/2fca97e7))
- **bpm-core-react:** keep the skip toggle usable when a continuation stores a non-boolean flag ([c6882875](https://github.com/Rytass/BPMCore/commit/c6882875))
- **bpm-core-react:** name the not-a-continuation condition in the no continuable chain hint ([971579ff](https://github.com/Rytass/BPMCore/commit/971579ff))
- **bpm-core-react:** type the stuck instances page against the member profile resolveMembers returns ([e613adad](https://github.com/Rytass/BPMCore/commit/e613adad))
- **bpm-core-react:** keep the administrator's selection when the reassign list reloads ([0bb6f9cd](https://github.com/Rytass/BPMCore/commit/0bb6f9cd))

### 🔥 Performance

- **bpm-core:** read the unresolved failures of every stuck candidate in one batch ([c1a2e34d](https://github.com/Rytass/BPMCore/commit/c1a2e34d))
- **workflow-engine:** read only in-flight instances for the stuck list ([a9867d18](https://github.com/Rytass/BPMCore/commit/a9867d18))
- **workflow-engine:** page and count the stuck list in the database ([67d244c4](https://github.com/Rytass/BPMCore/commit/67d244c4))
- **workflow-engine:** index the ADVANCE_FAILED rows the stuck list reads ([2cf16d8d](https://github.com/Rytass/BPMCore/commit/2cf16d8d))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.23.0 (2026-11-14)

### 🚀 Features

- **api:** wire a demo pre-decision guard outside production ([93c346ba](https://github.com/Rytass/BPMCore/commit/93c346ba))
- **bpm-core:** accept a required boolean the approver fills in ([5a0b4757](https://github.com/Rytass/BPMCore/commit/5a0b4757))
- **bpm-core-client:** drop the boolean REQUIRED lint message ([09123423](https://github.com/Rytass/BPMCore/commit/09123423))
- **bpm-core-client:** expose host error code on BPMGraphQLRequestError ([3a388721](https://github.com/Rytass/BPMCore/commit/3a388721))
- **bpm-core-react:** drop the boolean REQUIRED note from the matrix drawer ([39e0c4d6](https://github.com/Rytass/BPMCore/commit/39e0c4d6))
- **bpm-core-react:** support column-mode approver fill helpers ([b1229c6a](https://github.com/Rytass/BPMCore/commit/b1229c6a))
- **bpm-core-react:** add per-table access to form renderer ([98cd5208](https://github.com/Rytass/BPMCore/commit/98cd5208))
- **bpm-core-react:** pass column-mode table access to approver fill ([c4fcb87d](https://github.com/Rytass/BPMCore/commit/c4fcb87d))
- **bpm-core-react:** lock table rows and surface fill error codes ([bf0cbc0a](https://github.com/Rytass/BPMCore/commit/bf0cbc0a))
- **bpm-core-react:** show column-mode labels and per-column fill counts ([8564d50a](https://github.com/Rytass/BPMCore/commit/8564d50a))
- **bpm-core-react:** add per-column fill labels for field access matrix ([9c9b23e6](https://github.com/Rytass/BPMCore/commit/9c9b23e6))
- **bpm-core-react:** edit per-column fill under table rows in field access drawer ([948dca5f](https://github.com/Rytass/BPMCore/commit/948dca5f))
- **conditions:** optionally read unfilled form fields as null ([958d3be6](https://github.com/Rytass/BPMCore/commit/958d3be6))
- **designer:** add launch mode options and helpers ([e8e91ec5](https://github.com/Rytass/BPMCore/commit/e8e91ec5))
- **designer:** add 發起方式 control and send launch mode ([6dfd6982](https://github.com/Rytass/BPMCore/commit/6dfd6982))
- **designer:** carry launch mode through the compose wizard ([e9a246e1](https://github.com/Rytass/BPMCore/commit/e9a246e1))
- **field-access:** read per-column fill units for table fields ([996bffcc](https://github.com/Rytass/BPMCore/commit/996bffcc))
- **field-access:** lint per-column fill conflicts and approver data sources ([2d081bb2](https://github.com/Rytass/BPMCore/commit/2d081bb2))
- **field-access:** allow approver-filled data-source columns in column mode ([3b8cb06a](https://github.com/Rytass/BPMCore/commit/3b8cb06a))
- **field-access:** export dependency break helper for column fills ([d25212c6](https://github.com/Rytass/BPMCore/commit/d25212c6))
- **field-access:** reject publish when a table dependent column is not opened ([a4f64372](https://github.com/Rytass/BPMCore/commit/a4f64372))
- **form:** allow defaults on dynamic sources without value dependencies ([0e553c0a](https://github.com/Rytass/BPMCore/commit/0e553c0a))
- **form:** resolve untouched dynamic defaults on render ([61f1aa07](https://github.com/Rytass/BPMCore/commit/61f1aa07))
- **form:** let dynamic source fields keep a fixed default ([d931ec64](https://github.com/Rytass/BPMCore/commit/d931ec64))
- **form:** warn when a publish leaves a dynamic default unresolved ([27c42583](https://github.com/Rytass/BPMCore/commit/27c42583))
- **form:** exclude host-managed forms from lists by default ([416fa081](https://github.com/Rytass/BPMCore/commit/416fa081))
- **form:** expose hostManaged and opt-in host filter in client ([1894240f](https://github.com/Rytass/BPMCore/commit/1894240f))
- **form:** add HOST_RULE issue reason with optional host code ([3d58779d](https://github.com/Rytass/BPMCore/commit/3d58779d))
- **form-data-source:** locate approver-fill VALUE_NOT_RESOLVED on its field or cell ([1a17907a](https://github.com/Rytass/BPMCore/commit/1a17907a))
- **form-data-source:** gate approver runtime options by fill units ([f6659766](https://github.com/Rytass/BPMCore/commit/f6659766))
- **inbox:** filter inbox and approval history by template ([6870883a](https://github.com/Rytass/BPMCore/commit/6870883a))
- **initiator:** let a host add customFields to the built snapshot ([609bc5ab](https://github.com/Rytass/BPMCore/commit/609bc5ab))
- **instance-event:** add lifecycle event outbox and observer wiring ([74dcdffd](https://github.com/Rytass/BPMCore/commit/74dcdffd))
- **instance-event:** add outbox event writer ([fd891be4](https://github.com/Rytass/BPMCore/commit/fd891be4))
- **instance-event:** add outbox delivery service ([b7ddcd3f](https://github.com/Rytass/BPMCore/commit/b7ddcd3f))
- **instance-event:** deliver on commit via subscriber ([53641feb](https://github.com/Rytass/BPMCore/commit/53641feb))
- **instance-event:** schedule periodic delivery scans ([ac9b7dc3](https://github.com/Rytass/BPMCore/commit/ac9b7dc3))
- **instance-event:** purge delivered rows past retention ([69d19f9a](https://github.com/Rytass/BPMCore/commit/69d19f9a))
- **instance-event:** expose admin list and retry resolvers ([4cbb84ac](https://github.com/Rytass/BPMCore/commit/4cbb84ac))
- **instance-event:** export writer and expose enabled getter ([864e9db5](https://github.com/Rytass/BPMCore/commit/864e9db5))
- **instances:** filter approval instances by template key ([18d496c7](https://github.com/Rytass/BPMCore/commit/18d496c7))
- **migrations:** add the host integration round schema ([34eef9b2](https://github.com/Rytass/BPMCore/commit/34eef9b2))
- **notification:** keep SLA auto-approve open when the instance guard blocks it ([894a45ac](https://github.com/Rytass/BPMCore/commit/894a45ac))
- **shared:** allow REQUIRED on approver-filled boolean fields ([2b669b75](https://github.com/Rytass/BPMCore/commit/2b669b75))
- **shared:** add column mode to field access matrix ([d0658f54](https://github.com/Rytass/BPMCore/commit/d0658f54))
- **template:** add a HOST_ONLY launch mode to template versions ([d83db05e](https://github.com/Rytass/BPMCore/commit/d83db05e))
- **template:** add a host-owned key to approval templates ([2aa09ba3](https://github.com/Rytass/BPMCore/commit/2aa09ba3))
- **template:** upsert approval template by key on compose ([7c0b635e](https://github.com/Rytass/BPMCore/commit/7c0b635e))
- **template:** add service-only hostManaged flag to templates and forms ([cd292961](https://github.com/Rytass/BPMCore/commit/cd292961))
- **template:** add approvalTemplateByKey query ([c936675c](https://github.com/Rytass/BPMCore/commit/c936675c))
- **template:** exclude host-managed templates from lists by default ([54fac148](https://github.com/Rytass/BPMCore/commit/54fac148))
- **template:** add key, hostManaged and launchMode to client SDK ([9b8e04fd](https://github.com/Rytass/BPMCore/commit/9b8e04fd))
- **workflow-command:** keep column grants in field access matrix ([ce50a7b0](https://github.com/Rytass/BPMCore/commit/ce50a7b0))
- **workflow-engine:** add pre-decision host guard for submit, resubmit and decide ([8d450dd3](https://github.com/Rytass/BPMCore/commit/8d450dd3))
- **workflow-engine:** record case lifecycle instance events ([b7b5f791](https://github.com/Rytass/BPMCore/commit/b7b5f791))
- **workflow-engine:** expose recordTaskAutoDecisionFailed on the engine token ([40d69180](https://github.com/Rytass/BPMCore/commit/40d69180))
- **workflow-engine:** resolve approver-filled data-source options on decide ([bd300033](https://github.com/Rytass/BPMCore/commit/bd300033))
- **workflow-engine:** settle column-mode approver cells on submit and resubmit ([31655ee2](https://github.com/Rytass/BPMCore/commit/31655ee2))
- **workflow-engine:** enforce column-mode cell locks on decide ([16bb16ef](https://github.com/Rytass/BPMCore/commit/16bb16ef))
- **workflow-engine:** resolve approver-filled data-source cells on decide ([dd80b145](https://github.com/Rytass/BPMCore/commit/dd80b145))
- **workflow-engine:** fail closed when a dependent column's source changes ([576de175](https://github.com/Rytass/BPMCore/commit/576de175))
- **workflow-engine:** answer approver-fill VALUE_NOT_RESOLVED as 400 formDataErrors ([3bb29a51](https://github.com/Rytass/BPMCore/commit/3bb29a51))
- **workflow-engine:** list approver fill units for open tasks ([86d517b5](https://github.com/Rytass/BPMCore/commit/86d517b5))

### 🩹 Fixes

- **bpm-core-react:** send untouched required boolean fill values ([4713526e](https://github.com/Rytass/BPMCore/commit/4713526e))
- **bpm-core-react:** use grant units for fill labels and visibility ([0ff2e6ab](https://github.com/Rytass/BPMCore/commit/0ff2e6ab))
- **field-access:** keep column-mode fills out of whole-field write paths ([dca765de](https://github.com/Rytass/BPMCore/commit/dca765de))
- **field-access:** lint column-mode fills of data-source columns ([314ba31d](https://github.com/Rytass/BPMCore/commit/314ba31d))
- **form:** select hostManaged in updateFormDefinition and readFormBuilder ([6563194c](https://github.com/Rytass/BPMCore/commit/6563194c))
- **template:** declare the live template key index on the entity ([49b37f69](https://github.com/Rytass/BPMCore/commit/49b37f69))
- **workflow-engine:** record the deciding member as the actor of rejection and return events ([07ab1888](https://github.com/Rytass/BPMCore/commit/07ab1888))
- **workflow-engine:** read grant units for summaries and keep whole-field writes ([2fa00549](https://github.com/Rytass/BPMCore/commit/2fa00549))
- **workflow-engine:** restore approver cells only on unchanged rows ([0d166129](https://github.com/Rytass/BPMCore/commit/0d166129))
- **workflow-engine:** skip the open-cell schema read for nodes without column fills ([5842bfb7](https://github.com/Rytass/BPMCore/commit/5842bfb7))
- **workflow-engine:** pass the approver auth context to the decide guard ([0569d7db](https://github.com/Rytass/BPMCore/commit/0569d7db))
- **workflow-engine:** report only changed keys to the resubmit guard ([53d7bdb2](https://github.com/Rytass/BPMCore/commit/53d7bdb2))
- **workflow-engine:** trim the task filter template key ([b74446b8](https://github.com/Rytass/BPMCore/commit/b74446b8))
- **workflow-lint:** translate the table dependent-column publish error ([2a2b72eb](https://github.com/Rytass/BPMCore/commit/2a2b72eb))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.22.0 (2026-11-13)

### 🚀 Features

- **client:** add paged inbox and approval history lists ([6a4e2735](https://github.com/Rytass/BPMCore/commit/6a4e2735))
- **form-data-source:** judge form options per template with a FORM_OPTIONS purpose ([290fc320](https://github.com/Rytass/BPMCore/commit/290fc320))
- **inbox:** page every inbox tab on the server ([79d8c222](https://github.com/Rytass/BPMCore/commit/79d8c222))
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

- **form:** pin table row actions inside the table's own scroller ([d3fa0ed5](https://github.com/Rytass/BPMCore/commit/d3fa0ed5))
- **form:** load and page data-source autocompletes from the menu ([353a36fb](https://github.com/Rytass/BPMCore/commit/353a36fb))
- **form:** keep loaded options while an autocomplete pages ([e0072ef0](https://github.com/Rytass/BPMCore/commit/e0072ef0))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.21.2 (2026-11-12)

### 🩹 Fixes

- **designer:** warn when a manager chain away from the initiator may reach them ([801f63c6](https://github.com/Rytass/BPMCore/commit/801f63c6))
- **designer:** show the initiator-manager hint only where it applies ([24463a9c](https://github.com/Rytass/BPMCore/commit/24463a9c))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.21.1 (2026-11-11)

### 🚀 Features

- **notification:** flag task notifications whose node requires an approval comment ([feb04f23](https://github.com/Rytass/BPMCore/commit/feb04f23))
- **react:** ask for the approval comment in the designer and on the approve dialog ([f80aaf04](https://github.com/Rytass/BPMCore/commit/f80aaf04))
- **react:** let the designer pick position, organization and form-field notify recipients ([4ff6fc95](https://github.com/Rytass/BPMCore/commit/4ff6fc95))
- **react:** open the case from the notification drawer when approval needs a comment ([1b5ece8f](https://github.com/Rytass/BPMCore/commit/1b5ece8f))
- **react:** edit excludeNodeActors in the designer ([e6e575d8](https://github.com/Rytass/BPMCore/commit/e6e575d8))
- **react:** offer only the stages that pass the exclusion check on their own ([46298be7](https://github.com/Rytass/BPMCore/commit/46298be7))
- **react:** model a manager chain start and start level in the designer ([746dfe4e](https://github.com/Rytass/BPMCore/commit/746dfe4e))
- **react:** offer only single-signer stages as a manager chain start ([5581999c](https://github.com/Rytass/BPMCore/commit/5581999c))
- **react:** say a manager chain start in the dry-run assignee label ([b7a0a5a2](https://github.com/Rytass/BPMCore/commit/b7a0a5a2))
- **react:** set a manager chain start and start level in the designer ([d220ee6f](https://github.com/Rytass/BPMCore/commit/d220ee6f))
- **react:** show who a reassigned task belonged to in the instance timeline ([4611a05a](https://github.com/Rytass/BPMCore/commit/4611a05a))
- **react:** read the designer's today in the host organization time zone ([9a31ff90](https://github.com/Rytass/BPMCore/commit/9a31ff90))
- **shared:** add setUserTaskRequireApprovalComment command and AI tool ([efe41c94](https://github.com/Rytass/BPMCore/commit/efe41c94))
- **shared:** add excludeNodeActors to user task nodes ([0d6c5c42](https://github.com/Rytass/BPMCore/commit/0d6c5c42))
- **shared:** let a manager chain start from a form pick or an earlier stage ([d181c1e8](https://github.com/Rytass/BPMCore/commit/d181c1e8))
- **shared:** tell which stages can start a manager chain with exactly one person ([6afc0c2d](https://github.com/Rytass/BPMCore/commit/6afc0c2d))
- **shared:** add the default organization time zone constant ([3dac42de](https://github.com/Rytass/BPMCore/commit/3dac42de))
- **template:** lint excludeNodeActors at save and publish ([1c5964cf](https://github.com/Rytass/BPMCore/commit/1c5964cf))
- **template:** lint the start settings of a manager chain at publish ([e2eb1f84](https://github.com/Rytass/BPMCore/commit/e2eb1f84))
- **template:** refuse at publish a chain start from a stage several people sign ([c5af7069](https://github.com/Rytass/BPMCore/commit/c5af7069))
- **workflow-engine:** require a comment when a person approves at a node ([84474780](https://github.com/Rytass/BPMCore/commit/84474780))
- **workflow-engine:** keep earlier-stage approvers out of a node ([151adb0a](https://github.com/Rytass/BPMCore/commit/151adb0a))
- **workflow-engine:** start a manager chain from a form pick or an earlier stage ([2218246b](https://github.com/Rytass/BPMCore/commit/2218246b))
- **workflow-engine:** let the host fill customFields of the initiator snapshot ([83894387](https://github.com/Rytass/BPMCore/commit/83894387))
- **workflow-engine:** refuse a submit or resubmit holding more files than maxFiles ([abf75d2f](https://github.com/Rytass/BPMCore/commit/abf75d2f))
- **workflow-engine:** judge the launchable list with the initiator customFields resolver ([92faedec](https://github.com/Rytass/BPMCore/commit/92faedec))

### 🩹 Fixes

- **bpm-core:** lint a notify ORG_UNIT_MANAGER recipient without an organization ([35852288](https://github.com/Rytass/BPMCore/commit/35852288))
- **bpm-core:** localize comment-required errors and read the approval flag from the node ([06b21915](https://github.com/Rytass/BPMCore/commit/06b21915))
- **bpm-core:** build one workflow engine so every caller sees the host resolver ([3e172843](https://github.com/Rytass/BPMCore/commit/3e172843))
- **bpm-core-react:** show the maxFiles message for a refused file count ([f3b32243](https://github.com/Rytass/BPMCore/commit/f3b32243))
- **react:** harden the notify recipient panel after review ([17fab8db](https://github.com/Rytass/BPMCore/commit/17fab8db))
- **react:** tighten manager chain start hints in the designer ([20161034](https://github.com/Rytass/BPMCore/commit/20161034))
- **react:** show only effective position holders in the notify pickers ([0c7e43ac](https://github.com/Rytass/BPMCore/commit/0c7e43ac))
- **react:** offer only a stored start level in the manager chain menu ([bd06d68c](https://github.com/Rytass/BPMCore/commit/bd06d68c))
- **react:** word a group seat move correctly and keep blank names visible ([1844f077](https://github.com/Rytass/BPMCore/commit/1844f077))
- **react:** parse notification payload once and guard blank approval comments ([844839de](https://github.com/Rytass/BPMCore/commit/844839de))
- **react:** read designer today in the organization time zone ([80772666](https://github.com/Rytass/BPMCore/commit/80772666))
- **react:** warn on an inactive stored position in org-unit position pickers ([f1a711e1](https://github.com/Rytass/BPMCore/commit/f1a711e1))
- **react:** fall back to the id for a blank member name in every label ([770ef163](https://github.com/Rytass/BPMCore/commit/770ef163))
- **react:** say ad-hoc approvers are not excluded in the excludeNodeActors hint ([815a89c4](https://github.com/Rytass/BPMCore/commit/815a89c4))
- **react:** load reassigned seat holders' names for the timeline ([90e9dd47](https://github.com/Rytass/BPMCore/commit/90e9dd47))
- **shared:** hold every excludeNodeActors stage to the NODE_ACTOR source rules ([d16f216a](https://github.com/Rytass/BPMCore/commit/d16f216a))
- **shared:** describe the stage rule in the excludeNodeActors tool and read a broken nodeIds safely ([c7a67f79](https://github.com/Rytass/BPMCore/commit/c7a67f79))
- **shared:** describe what a skipped exclusion stage reads ([6c62b03f](https://github.com/Rytass/BPMCore/commit/6c62b03f))
- **shared:** say parallel-branch stages are unsupported in excludeNodeActors hints ([ea6f5efa](https://github.com/Rytass/BPMCore/commit/ea6f5efa))
- **shared:** name a start without a type in words and read a fractional start level back ([02b86146](https://github.com/Rytass/BPMCore/commit/02b86146))
- **shared:** keep the chain start when the toolset rewrites an approver ([71e3e1e7](https://github.com/Rytass/BPMCore/commit/71e3e1e7))
- **shared:** keep a chain start and start level the toolset cannot read so validation reports them ([2ed228a9](https://github.com/Rytass/BPMCore/commit/2ed228a9))
- **shared:** let the policy decide when a lone listed member may hand over to the initiator manager ([418b192b](https://github.com/Rytass/BPMCore/commit/418b192b))
- **shared:** keep any start level the toolset is handed so validation reports it ([ca7e762f](https://github.com/Rytass/BPMCore/commit/ca7e762f))
- **shared:** quote the start-level schema line so the INITIATOR example compiles ([f0e64cf9](https://github.com/Rytass/BPMCore/commit/f0e64cf9))
- **shared:** require an organization for a notify ORG_UNIT_MANAGER recipient ([1d348b84](https://github.com/Rytass/BPMCore/commit/1d348b84))
- **shared:** keep manager chain level and stage ids as written ([1c741259](https://github.com/Rytass/BPMCore/commit/1c741259))
- **shared:** refuse a manager chain notify recipient without a whole-number level ([cdca8b1e](https://github.com/Rytass/BPMCore/commit/cdca8b1e))
- **shared:** count excludeNodeActors handing over to the initiator's managers as multiple approvers ([6c5e7de6](https://github.com/Rytass/BPMCore/commit/6c5e7de6))
- **workflow-engine:** make the customFields routing test reach the gateway and reject toJSON non-objects ([79cb5197](https://github.com/Rytass/BPMCore/commit/79cb5197))
- **workflow-engine:** hold a set-form-field write to member and unit value shapes ([c9d0523c](https://github.com/Rytass/BPMCore/commit/c9d0523c))
- **workflow-engine:** leave out one launchable template whose policy throws ([c2d62427](https://github.com/Rytass/BPMCore/commit/c2d62427))
- **workflow-engine:** cover delegation for excludeNodeActors targets and delegators ([cd14ad00](https://github.com/Rytass/BPMCore/commit/cd14ad00))
- **workflow-engine:** count a repeated file_upload id once, as the binding does ([d75adb5c](https://github.com/Rytass/BPMCore/commit/d75adb5c))
- **workflow-engine:** time out the initiator customFields resolver and keep its errors server-side ([45ff109d](https://github.com/Rytass/BPMCore/commit/45ff109d))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.21.0 (2026-11-11)

### 🚀 Features

- **api:** add a staging notify webhook showcase pushed over SSE ([0cb3ea5](https://github.com/Rytass/BPMCore/commit/0cb3ea5))
- **api:** add an unscoped vendor data source for demos ([729dbcc](https://github.com/Rytass/BPMCore/commit/729dbcc))
- **api:** seed a filterable expense template with 24 demo cases ([27b5746](https://github.com/Rytass/BPMCore/commit/27b5746))
- **api:** let the demo reset tool override the database host ([fc4a686](https://github.com/Rytass/BPMCore/commit/fc4a686))
- **bpm-core:** return structured form data errors ([27963b9](https://github.com/Rytass/BPMCore/commit/27963b9))
- **bpm-core-client:** expose refused form values on request errors ([3a5d406](https://github.com/Rytass/BPMCore/commit/3a5d406))
- **bpm-core-react:** place refused fill values on their fields by path ([0f26687](https://github.com/Rytass/BPMCore/commit/0f26687))
- **client:** pass field filters and sort to the approval-instance list ([bbfd789](https://github.com/Rytass/BPMCore/commit/bbfd789))
- **client:** add a filterable expense example list built on field filters ([3d624fb](https://github.com/Rytass/BPMCore/commit/3d624fb))
- **designer:** explain an empty webhook catalog instead of hiding it ([61cb7bf](https://github.com/Rytass/BPMCore/commit/61cb7bf))
- **react:** filterable toggle in the form builder and list field filters ([e8d58bf](https://github.com/Rytass/BPMCore/commit/e8d58bf))
- **shared:** declare filterable form fields and the field filter contract ([166389e](https://github.com/Rytass/BPMCore/commit/166389e))
- **shared:** add structured form data issue contract ([827e26d](https://github.com/Rytass/BPMCore/commit/827e26d))
- **template:** refuse to enable a filterable field over conflicting history ([42628b4](https://github.com/Rytass/BPMCore/commit/42628b4))
- **workflow-engine:** filter and sort approval instances by form fields ([6e4a98f](https://github.com/Rytass/BPMCore/commit/6e4a98f))

### 🩹 Fixes

- **bpm-core:** describe form data rejections by field label in Chinese ([34b0ebc](https://github.com/Rytass/BPMCore/commit/34b0ebc))
- **bpm-core:** word the submit-publish race refusal in Chinese ([ef4001a](https://github.com/Rytass/BPMCore/commit/ef4001a))
- **bpm-core:** re-check the template under the submit lock and type-check earlier ([5eb4d56](https://github.com/Rytass/BPMCore/commit/5eb4d56))
- **bpm-core:** keep filterable issue paths in the documented address form ([8502ef6](https://github.com/Rytass/BPMCore/commit/8502ef6))
- **client:** name data-source values in case titles from the option snapshot ([14ade77](https://github.com/Rytass/BPMCore/commit/14ade77))
- **client:** read form data issues all or nothing ([c0e4281](https://github.com/Rytass/BPMCore/commit/c0e4281))
- **instance-filter:** lock template row around filterable field checks ([05a7bfb](https://github.com/Rytass/BPMCore/commit/05a7bfb))
- **react:** skip the filterable-field check for a form without filterable fields ([1afd9a3](https://github.com/Rytass/BPMCore/commit/1afd9a3))
- **react:** name org units, not members, in an org-unit field filter ([0909d1b](https://github.com/Rytass/BPMCore/commit/0909d1b))
- **react:** map Chinese fill errors back onto the fields they name ([23e1db8](https://github.com/Rytass/BPMCore/commit/23e1db8))
- **shared:** narrow the self-approval flag with typeof in the resolver fallback parser ([19497cf](https://github.com/Rytass/BPMCore/commit/19497cf))
- **shared:** describe filterable value mismatches in Chinese ([afd27a7](https://github.com/Rytass/BPMCore/commit/afd27a7))
- **shared:** name the table, not a column, for a malformed filterable table ([c4b0420](https://github.com/Rytass/BPMCore/commit/c4b0420))
- **template:** lock the template row before activation toggles and edits ([d4e0010](https://github.com/Rytass/BPMCore/commit/d4e0010))
- **template:** lock the template row before draft writes, forks and composes ([38b41a7](https://github.com/Rytass/BPMCore/commit/38b41a7))
- **template:** check a draft update's status before parsing its workflow ([1b683d7](https://github.com/Rytass/BPMCore/commit/1b683d7))
- **workflow-engine:** keep the row index on a filterable issue whose row is not an object ([04bb60d](https://github.com/Rytass/BPMCore/commit/04bb60d))

### 🔥 Performance

- **template:** scan instances only for fields a publish newly makes filterable ([b18dda2](https://github.com/Rytass/BPMCore/commit/b18dda2))
- **template:** read the in-force schema only when a publish has filterable fields ([20fdcfb](https://github.com/Rytass/BPMCore/commit/20fdcfb))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.20.1 (2026-11-10)

### 🩹 Fixes

- **condition:** keep form and initiator values out of CEL error messages ([36757f4](https://github.com/Rytass/BPMCore/commit/36757f4))
- **condition:** echo only names written in the expression in CEL error messages ([098f7d9](https://github.com/Rytass/BPMCore/commit/098f7d9))
- **condition:** do not treat list literals and number suffixes as authored names ([b3e68af](https://github.com/Rytass/BPMCore/commit/b3e68af))
- **condition:** drop missing-key names after a computed index ([74d8081](https://github.com/Rytass/BPMCore/commit/74d8081))
- **workflow-engine:** route designer edges with unfilled fields through the structured evaluator ([a57f10f](https://github.com/Rytass/BPMCore/commit/a57f10f))
- **workflow-engine:** cover empty strings and own keys in the structured fallback ([6371342](https://github.com/Rytass/BPMCore/commit/6371342))
- **workflow-engine:** fall back to structured fields only for an unfilled field ([1f626e0](https://github.com/Rytass/BPMCore/commit/1f626e0))
- **workflow-engine:** fall back on a missing key only when it is the edge's field ([d2c5589](https://github.com/Rytass/BPMCore/commit/d2c5589))
- **workflow-graph:** guard designer conditions against absent form keys ([a3d2cb6](https://github.com/Rytass/BPMCore/commit/a3d2cb6))
- **workflow-graph:** read a multiple-selection "" as unfilled ([298753a](https://github.com/Rytass/BPMCore/commit/298753a))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.20.0 (2026-11-08)

### 🚀 Features

- **condition:** evaluate expressions under a budget with sanitized errors ([38ef1f8](https://github.com/Rytass/BPMCore/commit/38ef1f8))
- **condition:** call registered functions from every evaluation and lint ([0c2a18f](https://github.com/Rytass/BPMCore/commit/0c2a18f))
- **delegation:** store the dialect of a rule's scope condition ([acea3d0](https://github.com/Rytass/BPMCore/commit/acea3d0))
- **designer:** write, preview and upgrade expressions in the designer ([ec36bb7](https://github.com/Rytass/BPMCore/commit/ec36bb7))
- **expression-function:** define the function registry contract ([31e7e16](https://github.com/Rytass/BPMCore/commit/31e7e16))
- **expression-function:** register host and built-in functions ([f8763b4](https://github.com/Rytass/BPMCore/commit/f8763b4))
- **form-data-source:** bind DataSource and webhook parameters to expressions ([c2b18d3](https://github.com/Rytass/BPMCore/commit/c2b18d3))
- ⚠️  **form-data-source:** pass a binding's position explicitly and lint NOTIFY expressions ([9987b12](https://github.com/Rytass/BPMCore/commit/9987b12))
- **template:** lint expressions against their AST at publish ([61d07f5](https://github.com/Rytass/BPMCore/commit/61d07f5))
- **workflow-chat:** require a BPM API session for /api/chat ([9906851](https://github.com/Rytass/BPMCore/commit/9906851))
- **workflow-engine:** evaluate each definition in its expression dialect ([45b15c3](https://github.com/Rytass/BPMCore/commit/45b15c3))

### 🩹 Fixes

- **condition:** check cel-v2 function argument types and log engine warm-up ([0834758](https://github.com/Rytass/BPMCore/commit/0834758))
- **designer:** show the expression dialect, function help and type hints ([387d580](https://github.com/Rytass/BPMCore/commit/387d580))
- **form-data-source:** take a new pick over an expired EXPRESSION value ([3499115](https://github.com/Rytass/BPMCore/commit/3499115))
- **workflow-engine:** keep transaction reads on one connection ([9bd9ee7](https://github.com/Rytass/BPMCore/commit/9bd9ee7))
- **workflow-engine:** bound the work of one dry run ([7afacec](https://github.com/Rytass/BPMCore/commit/7afacec))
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

- **bpm-core:** release form attachments a resubmit no longer refers to ([2580381](https://github.com/Rytass/BPMCore/commit/2580381))
- **bpm-core:** bind a free attachment only for the members who file the case ([ecd9d76](https://github.com/Rytass/BPMCore/commit/ecd9d76))
- **bpm-core:** refuse a form attachment the case may not take ([4710a23](https://github.com/Rytass/BPMCore/commit/4710a23))
- **bpm-core:** read form attachments from file_upload fields only ([e9cd71a](https://github.com/Rytass/BPMCore/commit/e9cd71a))
- **bpm-core:** record the field that holds a form attachment now ([f6920de](https://github.com/Rytass/BPMCore/commit/f6920de))
- **bpm-core-react:** keep uploaded files in the file_upload field ([1108ae4](https://github.com/Rytass/BPMCore/commit/1108ae4))
- **bpm-core-react:** read the latest value when an upload finishes ([cdd8867](https://github.com/Rytass/BPMCore/commit/cdd8867))
- **bpm-core-react:** list every attachment a file_upload value holds ([da7ee9b](https://github.com/Rytass/BPMCore/commit/da7ee9b))
- **bpm-core-react:** refuse to submit a case while an upload is unsettled ([7eadb94](https://github.com/Rytass/BPMCore/commit/7eadb94))
- **bpm-core-react:** explain a refused attachment instead of the raw server message ([c90fe0a](https://github.com/Rytass/BPMCore/commit/c90fe0a))
- **bpm-core-react:** list file_upload files as the host holds them, in pick order ([20bf634](https://github.com/Rytass/BPMCore/commit/20bf634))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.18.1 (2026-11-01)

### 🚀 Features

- add form-field and prior-node approver sources ([#132](https://github.com/Rytass/BPMCore/pull/132))

### 🩹 Fixes

- **bpm-core-react:** stop repeating the last comment on silent signers ([45c74b2](https://github.com/Rytass/BPMCore/commit/45c74b2))
- **bpm-core-react:** show the signer's own decision in inbox history ([4b07a1f](https://github.com/Rytass/BPMCore/commit/4b07a1f))
- **bpm-core-react:** raise the timeline metadata line to body text ([b62ae00](https://github.com/Rytass/BPMCore/commit/b62ae00))
- **bpm-core-react:** render the timeline metadata line as a div ([fa228bb](https://github.com/Rytass/BPMCore/commit/fa228bb))
- **bpm-core-react:** leave the sign time blank without an own decision ([85b5281](https://github.com/Rytass/BPMCore/commit/85b5281))
- **bpm-core-react:** fill timeline rows only from their own decision ([f336c1d](https://github.com/Rytass/BPMCore/commit/f336c1d))
- **bpm-core-react:** keep the decision comparator defined for bad times ([58b01d6](https://github.com/Rytass/BPMCore/commit/58b01d6))

### 🔥 Performance

- **bpm-core-react:** search each timeline row only within its own task ([0ddbe46](https://github.com/Rytass/BPMCore/commit/0ddbe46))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang @coollugi

## 0.18.0 (2026-10-28)

### 🚀 Features

- ⚠️  **bpm-core:** refuse ANY returns outside the applicant and earlier user tasks ([e6d5af0](https://github.com/Rytass/BPMCore/commit/e6d5af0))
- **bpm-core:** refuse text formats that cannot be checked ([88635de](https://github.com/Rytass/BPMCore/commit/88635de))
- ⚠️  **bpm-core:** enforce text length and format on submit and fill ([c8ec5b3](https://github.com/Rytass/BPMCore/commit/c8ec5b3))
- **bpm-core-client:** check text length and format before sending ([b57e857](https://github.com/Rytass/BPMCore/commit/b57e857))
- **bpm-core-client:** check text field formats in a Web Worker ([a3c3d65](https://github.com/Rytass/BPMCore/commit/a3c3d65))
- **bpm-core-react:** offer only reachable nodes in the return dialog ([690042a](https://github.com/Rytass/BPMCore/commit/690042a))
- **bpm-core-react:** set where a return goes on the user task panel ([b3b9fe0](https://github.com/Rytass/BPMCore/commit/b3b9fe0))
- **bpm-core-react:** set a text format in the form builder ([ce74cd1](https://github.com/Rytass/BPMCore/commit/ce74cd1))
- **bpm-core-react:** name text length and format errors on the case pages ([074d4b9](https://github.com/Rytass/BPMCore/commit/074d4b9))
- **shared:** list the nodes a return to a chosen node may go to ([306ac32](https://github.com/Rytass/BPMCore/commit/306ac32))
- **shared:** add the setUserTaskReturnAllowedTargets command ([ded2690](https://github.com/Rytass/BPMCore/commit/ded2690))
- **shared:** check text length and format with one shared rule ([a38127d](https://github.com/Rytass/BPMCore/commit/a38127d))
- **shared:** detect text formats that repeat a repeating group ([5a18fc7](https://github.com/Rytass/BPMCore/commit/5a18fc7))

### 🩹 Fixes

- **bpm-core:** skip delegation rules whose agent has been deactivated ([3434b25](https://github.com/Rytass/BPMCore/commit/3434b25))
- **bpm-core:** refuse non-text values and leave approver-filled text to its fill step ([bad4656](https://github.com/Rytass/BPMCore/commit/bad4656))
- **bpm-core:** refuse nested text formats and formats on non-text fields ([471222c](https://github.com/Rytass/BPMCore/commit/471222c))
- **bpm-core:** refuse a format on a table column that is not text ([8308db8](https://github.com/Rytass/BPMCore/commit/8308db8))
- **bpm-core:** check the type of a hidden text field with rules ([1282eea](https://github.com/Rytass/BPMCore/commit/1282eea))
- **bpm-core:** run text field patterns under a time limit ([327d0a6](https://github.com/Rytass/BPMCore/commit/327d0a6))
- **bpm-core:** share one pattern time budget per validation pass ([8f81919](https://github.com/Rytass/BPMCore/commit/8f81919))
- **bpm-core:** charge only matching time to the pattern budget ([eddfb07](https://github.com/Rytass/BPMCore/commit/eddfb07))
- **bpm-core:** refuse a table over its row limit before checking its rows ([d22afa7](https://github.com/Rytass/BPMCore/commit/d22afa7))
- **bpm-core:** keep the task with the principal when the directory lookup fails ([aacccbe](https://github.com/Rytass/BPMCore/commit/aacccbe))
- **bpm-core:** check the type of a text field whose visibleWhen is false ([b256040](https://github.com/Rytass/BPMCore/commit/b256040))
- **bpm-core:** stop waiting for a delegation directory lookup after 5 seconds ([c1473c6](https://github.com/Rytass/BPMCore/commit/c1473c6))
- **bpm-core:** refuse to dispatch when the delegation directory lookup fails ([8ef8a88](https://github.com/Rytass/BPMCore/commit/8ef8a88))
- **bpm-core:** keep the directory's error out of the delegation refusal ([14ccd0e](https://github.com/Rytass/BPMCore/commit/14ccd0e))
- **bpm-core:** hold service-task text writes to the field's rules ([fcde1df](https://github.com/Rytass/BPMCore/commit/fcde1df))
- **bpm-core:** ask the directory only about delegation rules in scope ([022304e](https://github.com/Rytass/BPMCore/commit/022304e))
- **bpm-core-react:** warn about every format the linter refuses ([d637d58](https://github.com/Rytass/BPMCore/commit/d637d58))
- **bpm-core-react:** show the designer's message for a fill format error ([a69399d](https://github.com/Rytass/BPMCore/commit/a69399d))
- **bpm-core-react:** flag an over-long pattern or error message in the builder ([68baf21](https://github.com/Rytass/BPMCore/commit/68baf21))
- **bpm-core-react:** word a timed-out format check on the approver page ([3a223a3](https://github.com/Rytass/BPMCore/commit/3a223a3))
- **bpm-core-react:** check formats off the main thread on the case pages ([58a1a9d](https://github.com/Rytass/BPMCore/commit/58a1a9d))
- **bpm-core-react:** release the busy state when form validation throws ([a300d2b](https://github.com/Rytass/BPMCore/commit/a300d2b))
- **bpm-core-react:** drop patternErrorMessage when the designer clears it ([74a007b](https://github.com/Rytass/BPMCore/commit/74a007b))
- **shared:** keep a later stage that loops back out of the return targets ([86c2fd0](https://github.com/Rytass/BPMCore/commit/86c2fd0))
- **shared:** report a non-text value on a text field that has rules ([41eac23](https://github.com/Rytass/BPMCore/commit/41eac23))
- **shared:** refuse repeated alternations whose branches can start alike ([5e6e12e](https://github.com/Rytass/BPMCore/commit/5e6e12e))
- **shared:** refuse every repeated group in a text field pattern ([d0daa77](https://github.com/Rytass/BPMCore/commit/d0daa77))
- **shared:** refuse a text pattern whose parentheses close the anchoring early ([330ef06](https://github.com/Rytass/BPMCore/commit/330ef06))

### 🔥 Performance

- **bpm-core:** ask the host directory once per node when resolving delegation ([cb62b00](https://github.com/Rytass/BPMCore/commit/cb62b00))
- **bpm-core:** create the pattern test's vm context on its first run ([cbc8633](https://github.com/Rytass/BPMCore/commit/cbc8633))
- **shared:** compile each text field pattern once and reuse it ([7410ba6](https://github.com/Rytass/BPMCore/commit/7410ba6))
- **shared:** walk return targets over adjacency maps ([a56de04](https://github.com/Rytass/BPMCore/commit/a56de04))

### ⚠️  Breaking Changes

- **bpm-core:** enforce text length and format on submit and fill  ([c8ec5b3](https://github.com/Rytass/BPMCore/commit/c8ec5b3))
  a text value outside minLength / maxLength, or one that does
  not match pattern, is refused with 400.
- **bpm-core:** refuse ANY returns outside the applicant and earlier user tasks  ([e6d5af0](https://github.com/Rytass/BPMCore/commit/e6d5af0))
  decideTask RETURN with allowedTargets ANY refuses a target
  that is not the start event or a user task upstream of the returning node.

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.9 (2026-10-27)

### 🚀 Features

- **bpm-core:** record the applicant's comment on a resubmission ([9961470](https://github.com/Rytass/BPMCore/commit/9961470))
- **bpm-core:** list deactivated members who still hold open tasks ([0ecf8f5](https://github.com/Rytass/BPMCore/commit/0ecf8f5))
- **bpm-core-client:** send the resubmission comment ([ce3883a](https://github.com/Rytass/BPMCore/commit/ce3883a))
- **bpm-core-client:** add listInactiveMembersWithOpenTasks ([5f8b615](https://github.com/Rytass/BPMCore/commit/5f8b615))
- **bpm-core-react:** let the applicant comment when resubmitting ([374c462](https://github.com/Rytass/BPMCore/commit/374c462))
- **bpm-core-react:** list the member's returned cases on the inbox ([617f507](https://github.com/Rytass/BPMCore/commit/617f507))
- **bpm-core-react:** list deactivated members with open tasks on the member screen ([78a2006](https://github.com/Rytass/BPMCore/commit/78a2006))

### 🩹 Fixes

- **bpm-core:** count only asked-about inactive members, sorted by stroke count ([384dbbe](https://github.com/Rytass/BPMCore/commit/384dbbe))
- **bpm-core:** cap the resubmission comment at 2000 characters ([7616e4e](https://github.com/Rytass/BPMCore/commit/7616e4e))
- **bpm-core:** read deactivated-member holders in one bounded query ([ac107c1](https://github.com/Rytass/BPMCore/commit/ac107c1))
- **bpm-core:** answer empty only when no identity service is registered ([5ba1dd2](https://github.com/Rytass/BPMCore/commit/5ba1dd2))
- **bpm-core:** keep member directory methods bound to their directory ([b5d3c51](https://github.com/Rytass/BPMCore/commit/b5d3c51))
- **bpm-core-client:** send only UpdateMembershipInput fields from updateMembership ([1c01f6f](https://github.com/Rytass/BPMCore/commit/1c01f6f))
- **bpm-core-react:** lock the member picker when editing a membership ([4bf22a6](https://github.com/Rytass/BPMCore/commit/4bf22a6))
- **bpm-core-react:** allow saving an edited membership whose member is unresolved ([75df04a](https://github.com/Rytass/BPMCore/commit/75df04a))
- **bpm-core-react:** keep the latest inactive-members reload ([e552a07](https://github.com/Rytass/BPMCore/commit/e552a07))
- **bpm-core-react:** keep the inbox tasks when the returned cases fail to load ([49fa4e3](https://github.com/Rytass/BPMCore/commit/49fa4e3))
- **bpm-core-react:** keep each resubmission comment draft with its own case ([4623cb1](https://github.com/Rytass/BPMCore/commit/4623cb1))
- **bpm-core-react:** cap the resubmission comment box and match its width ([05a1ff7](https://github.com/Rytass/BPMCore/commit/05a1ff7))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.8 (2026-10-22)

### 🚀 Features

- **api:** read webhook allowlist and encryption key from Vault ([d2a12c6](https://github.com/Rytass/BPMCore/commit/d2a12c6))

### 🩹 Fixes

- **bpm-core-react:** open the field overview on every field when nothing is set ([f90188d](https://github.com/Rytass/BPMCore/commit/f90188d))
- **bpm-core-react:** re-enable the instance header actions after a decision ([70e1a92](https://github.com/Rytass/BPMCore/commit/70e1a92))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.17.7 (2026-10-22)

### 🚀 Features

- **bpm-core:** keep approver-filled fields out of end-user submissions ([51fe897](https://github.com/Rytass/BPMCore/commit/51fe897))
- **bpm-core:** let the filling node write approver-filled fields on approval ([502500c](https://github.com/Rytass/BPMCore/commit/502500c))
- **bpm-core:** validate approver-filled fields whenever the filling node approves ([3d5ae3d](https://github.com/Rytass/BPMCore/commit/3d5ae3d))
- **bpm-core:** flag task notifications that need the form opened ([77fd492](https://github.com/Rytass/BPMCore/commit/77fd492))
- **bpm-core:** refuse to publish field permissions the engine cannot honour ([7361a9e](https://github.com/Rytass/BPMCore/commit/7361a9e))
- **bpm-core:** refuse form rules that clash with approver-filled fields ([a55253e](https://github.com/Rytass/BPMCore/commit/a55253e))
- **bpm-core:** refuse conditions that read approver-filled fields too early ([5ad995f](https://github.com/Rytass/BPMCore/commit/5ad995f))
- **bpm-core:** adopt fieldAccess node model per ADR 20 ([b25cf71](https://github.com/Rytass/BPMCore/commit/b25cf71))
- **bpm-core:** flag tasks whose node lets the approver fill in fields ([57f1d61](https://github.com/Rytass/BPMCore/commit/57f1d61))
- **bpm-core-client:** send approver-filled data and keep it off launch and resubmit forms ([a33d7f9](https://github.com/Rytass/BPMCore/commit/a33d7f9))
- **bpm-core-react:** resolve per-field access for the instance viewer ([7cd040c](https://github.com/Rytass/BPMCore/commit/7cd040c))
- **bpm-core-react:** let the fill node's approver fill in fields on the case page ([9cd9eb2](https://github.com/Rytass/BPMCore/commit/9cd9eb2))
- **bpm-core-react:** send fill tasks to the case page from inbox and notifications ([235c3c0](https://github.com/Rytass/BPMCore/commit/235c3c0))
- **bpm-core-react:** add the field access overview to the template designer ([1de7665](https://github.com/Rytass/BPMCore/commit/1de7665))
- **shared:** add field permission helpers for approver-filled fields ([6386b1c](https://github.com/Rytass/BPMCore/commit/6386b1c))
- **shared:** add the field access matrix and its commands ([b0a9aa3](https://github.com/Rytass/BPMCore/commit/b0a9aa3))

### 🩹 Fixes

- **bpm-core:** keep the read-early lint from crashing on malformed drafts ([2fb2c26](https://github.com/Rytass/BPMCore/commit/2fb2c26))
- **bpm-core:** let the first snapshot node win in task node summaries ([9637f4c](https://github.com/Rytass/BPMCore/commit/9637f4c))
- **bpm-core:** order task node summary rows by snapshot position ([091d808](https://github.com/Rytass/BPMCore/commit/091d808))
- **bpm-core-client:** update launch mocks for the template version definition ([452d600](https://github.com/Rytass/BPMCore/commit/452d600))
- **bpm-core-react:** send only the fill fields the approver changed ([1250eac](https://github.com/Rytass/BPMCore/commit/1250eac))
- **bpm-core-react:** keep the fill payload in step with what the page shows ([80f1de1](https://github.com/Rytass/BPMCore/commit/80f1de1))
- **bpm-core-react:** clear, name and guard the approver's fill ([dc2af08](https://github.com/Rytass/BPMCore/commit/dc2af08))
- **shared:** read a SET_FORM_FIELD path the way the engine writes it ([3ba2962](https://github.com/Rytass/BPMCore/commit/3ba2962))
- **template:** stop rethrowing designer save and publish errors ([af93e67](https://github.com/Rytass/BPMCore/commit/af93e67))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.6 (2026-10-20)

### 🩹 Fixes

- **form:** read the first field error without Array.prototype.at ([abc14a8](https://github.com/Rytass/BPMCore/commit/abc14a8))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.17.5 (2026-10-20)

### ⚠️ Upgrade notes

- **Migration `ActivityLogSeq0000000029000` locks `activity_logs` for its whole run.** It adds `activity_logs.seq` and backfills every existing row in one transaction, holding an ACCESS EXCLUSIVE lock from the `ADD COLUMN` through the backfill, `SET NOT NULL` and the unique index build. Nothing can read or write `activity_logs` meanwhile, and every submit, decision and history read touches it, so on a large table plan the run as downtime in a maintenance window. `lock_timeout` bounds only the wait to take the lock, not how long it is held.
- Run it inside a transaction (the default) and before serving 0.17.5.
- The backfill rewrites every row: leave free disk for roughly another copy of the table plus its WAL, and run `VACUUM (ANALYZE) activity_logs` afterwards.

### 🚀 Features

- **workflow-engine:** record the write order of activity logs ([d3a946a](https://github.com/Rytass/BPMCore/commit/d3a946a))

### 🩹 Fixes

- **organization:** let template designers read the organization ([4f76202](https://github.com/Rytass/BPMCore/commit/4f76202))
- **organization:** open only the designer's three organization reads ([28b5146](https://github.com/Rytass/BPMCore/commit/28b5146))
- **workflow-engine:** read activity logs in write order ([4b9865f](https://github.com/Rytass/BPMCore/commit/4b9865f))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.4 (2026-10-19)

### 🚀 Features

- **form:** translate DataSource error copy per language ([787e7a3](https://github.com/Rytass/BPMCore/commit/787e7a3))

### 🩹 Fixes

- **client:** scope the language menu to messages and require its provider ([94f072b](https://github.com/Rytass/BPMCore/commit/94f072b))
- **react:** sample multiple-selection fields as arrays in the dry run ([295c23a](https://github.com/Rytass/BPMCore/commit/295c23a))
- **react:** name condition operators after the field in the template designer ([54d530a](https://github.com/Rytass/BPMCore/commit/54d530a))
- **shared:** compile multiple-selection conditions with list semantics ([c9c7782](https://github.com/Rytass/BPMCore/commit/c9c7782))
- **workflow-engine:** route list-valued conditions by their structured fields ([ab2f848](https://github.com/Rytass/BPMCore/commit/ab2f848))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.3 (2026-10-19)

### 🚀 Features

- **client:** translate structural publish-lint lines into designer copy ([490339c](https://github.com/Rytass/BPMCore/commit/490339c))
- **client:** let users switch the message language ([c18cb91](https://github.com/Rytass/BPMCore/commit/c18cb91))
- **react:** show structural publish failures in Chinese with node names ([ba90fbd](https://github.com/Rytass/BPMCore/commit/ba90fbd))
- **react:** enlarge approval comments in the instance history ([b3bb37c](https://github.com/Rytass/BPMCore/commit/b3bb37c))
- **react:** add a BPM message language provider ([355b15c](https://github.com/Rytass/BPMCore/commit/355b15c))
- **template:** translate publish lint lines per language ([60fa7bc](https://github.com/Rytass/BPMCore/commit/60fa7bc))

### 🩹 Fixes

- **client:** cover blank node labels and never throw while translating lint ([0a8b3af](https://github.com/Rytass/BPMCore/commit/0a8b3af))
- **react:** sample money fields as numbers in the designer dry run ([35dbd9a](https://github.com/Rytass/BPMCore/commit/35dbd9a))
- **template:** address review of the lint translation ([26d7a54](https://github.com/Rytass/BPMCore/commit/26d7a54))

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

- **react:** fully specify relative imports in emitted declarations ([022b3e2](https://github.com/Rytass/BPMCore/commit/022b3e2))
- **react:** keep org unit and position picker menus on screen ([bb5cbaa](https://github.com/Rytass/BPMCore/commit/bb5cbaa))
- **react:** give the require condition CommonJS declarations ([ab0121b](https://github.com/Rytass/BPMCore/commit/ab0121b))
- **template:** return the id of a deleted category ([784f69e](https://github.com/Rytass/BPMCore/commit/784f69e))
- **template:** say a category in use cannot be deleted ([ab4236b](https://github.com/Rytass/BPMCore/commit/ab4236b))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.17.0 (2026-10-15)

### 🚀 Features

- **client:** pass a successor unit when retiring an org unit ([e527c3c](https://github.com/Rytass/BPMCore/commit/e527c3c))
- **client:** add administrator task reassignment API wrappers ([eac273c](https://github.com/Rytass/BPMCore/commit/eac273c))
- ⚠️  **organization:** retire org units into a successor unit ([514e0b2](https://github.com/Rytass/BPMCore/commit/514e0b2))
- **react:** add member task reassignment modal to admin users ([f12e9f8](https://github.com/Rytass/BPMCore/commit/f12e9f8))
- **shared:** add POSITION approver fallback type ([2744b99](https://github.com/Rytass/BPMCore/commit/2744b99))
- **template:** lint blank POSITION fallback position ids ([2a29ece](https://github.com/Rytass/BPMCore/commit/2a29ece))
- **template:** allow lastDecision in edge conditions ([e8b4788](https://github.com/Rytass/BPMCore/commit/e8b4788))
- **template-designer:** let the fallback mode pick a position ([257a361](https://github.com/Rytass/BPMCore/commit/257a361))
- **toolset:** accept POSITION fallbacks in the assistant toolset ([7d0ddff](https://github.com/Rytass/BPMCore/commit/7d0ddff))
- **views:** ask for a successor unit before retiring an org unit ([b79cd5c](https://github.com/Rytass/BPMCore/commit/b79cd5c))
- **workflow-engine:** resolve POSITION fallbacks to every current holder ([a42bf54](https://github.com/Rytass/BPMCore/commit/a42bf54))
- **workflow-engine:** add administrator in-place task reassignment ([02ce920](https://github.com/Rytass/BPMCore/commit/02ce920))
- ⚠️  **workflow-engine:** end SLA-terminated instances as EXPIRED ([7dcca4e](https://github.com/Rytass/BPMCore/commit/7dcca4e))

### 🩹 Fixes

- ⚠️  **delegation:** order rules by priority, higher first ([96cca55](https://github.com/Rytass/BPMCore/commit/96cca55))
- **delegation:** check scope condition roots when a rule is saved ([bc8af75](https://github.com/Rytass/BPMCore/commit/bc8af75))
- **instance-detail:** show how a closed instance ended ([a110e08](https://github.com/Rytass/BPMCore/commit/a110e08))
- **migrations:** check pg_trgm with the other required extensions ([30a1e58](https://github.com/Rytass/BPMCore/commit/30a1e58))
- **organization:** keep a continued membership's original end date ([ce1f84f](https://github.com/Rytass/BPMCore/commit/ce1f84f))
- **react:** keep reassigned task titles and fit the result table ([3b90530](https://github.com/Rytass/BPMCore/commit/3b90530))
- **react:** drop a late member task listing in the reassignment modal ([1a7724e](https://github.com/Rytass/BPMCore/commit/1a7724e))
- **template:** check CEL roots per call site on publish ([868d236](https://github.com/Rytass/BPMCore/commit/868d236))
- **template-designer:** keep unknown approver fallbacks read-only ([5ea88fe](https://github.com/Rytass/BPMCore/commit/5ea88fe))
- **toolset:** read manager fallbacks and keep them across rewrites ([099b72f](https://github.com/Rytass/BPMCore/commit/099b72f))
- **workflow-engine:** refuse unknown approver fallback types by name ([15b8d1c](https://github.com/Rytass/BPMCore/commit/15b8d1c))
- **workflow-engine:** keep a group stage open when a holder transfers ([2cb0a96](https://github.com/Rytass/BPMCore/commit/2cb0a96))
- **workflow-engine:** keep the task holder and reject decided targets on group transfer ([515b3c2](https://github.com/Rytass/BPMCore/commit/515b3c2))

### 🔥 Performance

- **workflow-engine:** read member open task templates in one query ([49ae231](https://github.com/Rytass/BPMCore/commit/49ae231))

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

- **views:** drop empty parentheses when a member has no e-mail ([2b02a60](https://github.com/Rytass/BPMCore/commit/2b02a60))
- **views:** treat a blank member e-mail as missing ([d8504ed](https://github.com/Rytass/BPMCore/commit/d8504ed))
- **workflow-engine:** count only the member's own tasks on the dashboard ([8f12de3](https://github.com/Rytass/BPMCore/commit/8f12de3))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.16.0 (2026-10-13)

### 🚀 Features

- ⚠️  **attachment:** boot without attachment settings ([808bc65](https://github.com/Rytass/BPMCore/commit/808bc65))

### 🩹 Fixes

- **api:** sign production sessions with a generated key when none is set ([ddf1e16](https://github.com/Rytass/BPMCore/commit/ddf1e16))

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

- **designer:** pick approvers from a member field and show readable dry-run assignees ([bc9592e](https://github.com/Rytass/BPMCore/commit/bc9592e))
- **designer:** show who submitted on the applicant's behalf in the instance detail ([4bcb291](https://github.com/Rytass/BPMCore/commit/4bcb291))
- **forms:** add a member field type ([0fca8d4](https://github.com/Rytass/BPMCore/commit/0fca8d4))
- **forms:** add store-only hidden fields and link display for text fields ([ae38a92](https://github.com/Rytass/BPMCore/commit/ae38a92))
- **inbox:** show node names instead of node ids in task lists ([e9e8f46](https://github.com/Rytass/BPMCore/commit/e9e8f46))
- **organization:** read effective dates in a configurable organizationTimeZone ([905982c](https://github.com/Rytass/BPMCore/commit/905982c))
- **workflow-client:** select nodeLabel wherever tasks are selected ([273bd4f](https://github.com/Rytass/BPMCore/commit/273bd4f))
- **workflow-engine:** add business_key column with per-template unique index ([cb1b9bf](https://github.com/Rytass/BPMCore/commit/cb1b9bf))
- **workflow-engine:** let hosts submit and look up instances by business key ([daa7d9d](https://github.com/Rytass/BPMCore/commit/daa7d9d))
- **workflow-engine:** require delegates and transfer targets on manager chains to match the grade they replace ([2cc0432](https://github.com/Rytass/BPMCore/commit/2cc0432))
- **workflow-engine:** add a nullable submitted-by column to approval instances ([06e7c97](https://github.com/Rytass/BPMCore/commit/06e7c97))
- **workflow-engine:** keep the member who submitted on someone's behalf out of excluding nodes ([0e02334](https://github.com/Rytass/BPMCore/commit/0e02334))
- **workflow-engine:** let the member who submitted for the applicant read the instance ([7416df8](https://github.com/Rytass/BPMCore/commit/7416df8))
- **workflow-engine:** tell the applicant who submitted the document on their behalf ([3a20985](https://github.com/Rytass/BPMCore/commit/3a20985))
- **workflow-engine:** select submittedByMemberId on the client instance record ([81e7f4d](https://github.com/Rytass/BPMCore/commit/81e7f4d))
- **workflow-engine:** expose the node name on tasks as nodeLabel ([25b0705](https://github.com/Rytass/BPMCore/commit/25b0705))

### 🩹 Fixes

- **designer:** stop re-requesting unresolvable members and warn on optional member fields ([8d6afa5](https://github.com/Rytass/BPMCore/commit/8d6afa5))
- **designer:** keep capped-out member ids eligible in the form renderer ([b8b4d4b](https://github.com/Rytass/BPMCore/commit/b8b4d4b))
- **designer:** say the sent list includes cases submitted on someone's behalf ([bfd928f](https://github.com/Rytass/BPMCore/commit/bfd928f))
- **forms:** keep member ids out of case titles and check member references on publish ([2b3c9c0](https://github.com/Rytass/BPMCore/commit/2b3c9c0))
- **forms:** harden hidden fields and link display after review ([9ce1f82](https://github.com/Rytass/BPMCore/commit/9ce1f82))
- **forms:** keep the new-tab cue out of copied link text ([4fcd8e8](https://github.com/Rytass/BPMCore/commit/4fcd8e8))
- **organization:** default organizationTimeZone to Asia/Taipei ([cc6b908](https://github.com/Rytass/BPMCore/commit/cc6b908))
- **shared:** default new nodes to the initiator's manager instead of a placeholder member id ([e2aed61](https://github.com/Rytass/BPMCore/commit/e2aed61))
- **shared:** freeze the default manager resolver every new node shares ([281aeb2](https://github.com/Rytass/BPMCore/commit/281aeb2))
- **template:** refuse a DYNAMIC_FORM resolver on a member field that can be left empty ([b3a3950](https://github.com/Rytass/BPMCore/commit/b3a3950))
- **template-designer:** sample a dry-run member field with a placeholder, not the initiator ([b567e41](https://github.com/Rytass/BPMCore/commit/b567e41))
- **template-designer:** name a member-field dry-run assignee by its field label ([465fcc3](https://github.com/Rytass/BPMCore/commit/465fcc3))
- **workflow-engine:** name the node and the org in approver-resolution errors and keep the dry run going ([f45bfaf](https://github.com/Rytass/BPMCore/commit/f45bfaf))
- **workflow-engine:** say 通知對象 for notify recipients ([226dbda](https://github.com/Rytass/BPMCore/commit/226dbda))
- **workflow-engine:** reject malformed member values on submit ([f13113e](https://github.com/Rytass/BPMCore/commit/f13113e))
- **workflow-engine:** translate missing org units and finish the dry-run edge cases ([b528aaa](https://github.com/Rytass/BPMCore/commit/b528aaa))
- **workflow-engine:** name the fallback problem in the dry-run manager message ([7f571f0](https://github.com/Rytass/BPMCore/commit/7f571f0))
- **workflow-engine:** harden business key lookup and count its length in characters ([844ce82](https://github.com/Rytass/BPMCore/commit/844ce82))
- **workflow-engine:** skip the submitter before choosing the initiator-manager replacement tier ([355373e](https://github.com/Rytass/BPMCore/commit/355373e))
- **workflow-engine:** keep every refused delegation on record when the dedupe or a kept stored member hides its row ([aad1c8c](https://github.com/Rytass/BPMCore/commit/aad1c8c))
- **workflow-engine:** leave out the refusals of seats the initiator exclusion removes ([959912e](https://github.com/Rytass/BPMCore/commit/959912e))
- **workflow-engine:** index the submitter column that the sent list now matches ([557f458](https://github.com/Rytass/BPMCore/commit/557f458))
- **workflow-engine:** bound the submitter name lookup inside the approval transaction ([dbf1d3b](https://github.com/Rytass/BPMCore/commit/dbf1d3b))
- **workflow-engine:** normalise the ad-hoc task nodeLabel like the list paths ([ded39e9](https://github.com/Rytass/BPMCore/commit/ded39e9))
- **workflow-engine:** consume the token of a NOTIFY node skipped by its entry condition ([#78](https://github.com/Rytass/BPMCore/issues/78))
- **workflow-engine:** end a dry-run skip reason with a full stop before the stop reason ([8a855f4](https://github.com/Rytass/BPMCore/commit/8a855f4))
- **workflow-engine:** read task node labels from the entity's own table path ([16d6e8e](https://github.com/Rytass/BPMCore/commit/16d6e8e))

### 🔥 Performance

- **notification:** name the submitter at submit instead of inside the approval transaction ([da64763](https://github.com/Rytass/BPMCore/commit/da64763))
- **workflow-engine:** read task node labels in Postgres instead of loading whole snapshots ([65bbbe1](https://github.com/Rytass/BPMCore/commit/65bbbe1))
- **workflow-engine:** batch the grade lookups of a manager-chain node's delegations ([99ae382](https://github.com/Rytass/BPMCore/commit/99ae382))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5.5
- Kai-Chieh Yang

## 0.14.0 (2026-10-12)

### 🚀 Features

- **designer:** configure the ORG_MANAGER_CHAIN resolver in the template designer ([ab64fe4](https://github.com/Rytass/BPMCore/commit/ab64fe4))
- **designer:** configure initiator exclusion on user task nodes ([b7b51cd](https://github.com/Rytass/BPMCore/commit/b7b51cd))
- **designer:** offer SEQUENTIAL again and show signing order in task views ([ed38d04](https://github.com/Rytass/BPMCore/commit/ed38d04))
- **workflow-engine:** add ORG_MANAGER_CHAIN resolver that walks up to a position level ([001af84](https://github.com/Rytass/BPMCore/commit/001af84))
- **workflow-engine:** let a user task exclude the initiator from its approvers ([a4c6e51](https://github.com/Rytass/BPMCore/commit/a4c6e51))
- ⚠️  **workflow-engine:** make SEQUENTIAL sign one candidate at a time ([70e9cde](https://github.com/Rytass/BPMCore/commit/70e9cde))
- **workflow-engine:** sign manager chains in order and keep the initiator out of re-delegation ([6eaf1e6](https://github.com/Rytass/BPMCore/commit/6eaf1e6))

### 🩹 Fixes

- **designer:** explain the chain policy switch and keep the chain fallback in the toolset ([743df14](https://github.com/Rytass/BPMCore/commit/743df14))
- **designer:** show the signing order and turn hand-offs in the instance timeline ([7ade44a](https://github.com/Rytass/BPMCore/commit/7ade44a))
- **toolset:** show initiator exclusion in node summaries ([5ea8ea5](https://github.com/Rytass/BPMCore/commit/5ea8ea5))
- **workflow-engine:** move open pre-approvals to the new holder on transfer ([685a387](https://github.com/Rytass/BPMCore/commit/685a387))
- **workflow-engine:** scope the transfer re-point to pre-approvals on the origin node ([70d99d7](https://github.com/Rytass/BPMCore/commit/70d99d7))
- **workflow-engine:** let ORG_MANAGER_CHAIN climb past unit heads under org-unit rules ([5baa2e6](https://github.com/Rytass/BPMCore/commit/5baa2e6))
- **workflow-engine:** filter the initiator before dedupe and keep exclusion nodes completable ([5a6570a](https://github.com/Rytass/BPMCore/commit/5a6570a))
- **workflow-engine:** pin the initiator-manager fallback and treat a null exclusion as off ([6402e54](https://github.com/Rytass/BPMCore/commit/6402e54))
- **workflow-engine:** follow a transfer when a pre-approval points at a transferred task ([5132a80](https://github.com/Rytass/BPMCore/commit/5132a80))
- **workflow-engine:** re-delegate on activation, anchor the SLA warning and give consumers a turn signal ([f50c781](https://github.com/Rytass/BPMCore/commit/f50c781))
- **workflow-engine:** reopen a rejected pre-approval for its requester on sequential tasks ([2cf8004](https://github.com/Rytass/BPMCore/commit/2cf8004))
- **workflow-engine:** reopen for the requester across a sequential transfer and align the sequential-origin check ([d657320](https://github.com/Rytass/BPMCore/commit/d657320))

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

- Chia Yu Pai @fantasywind
- Claude Opus 5.5
- Kai-Chieh Yang

## 0.13.5 (2026-10-12)

### 🩹 Fixes

- **deps:** patch critical advisories in next, handlebars, proxy-addr and shell-quote ([c58a51a](https://github.com/Rytass/BPMCore/commit/c58a51a))
- **workflow-engine:** keep ad-hoc fields on the task a transfer creates ([d6732ef](https://github.com/Rytass/BPMCore/commit/d6732ef))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5
- Claude Opus 5.5
- Kai-Chieh Yang

## 0.13.4 (2026-09-17)

### 🚀 Features

- **admin:** add the webhook endpoints page ([ac03c59](https://github.com/Rytass/BPMCore/commit/ac03c59))
- **api:** add demo webhook endpoints and an in-process receiver ([6e16f28](https://github.com/Rytass/BPMCore/commit/6e16f28))
- **api:** read the demo webhook secret from Vault and simulate receivers ([6db467b](https://github.com/Rytass/BPMCore/commit/6db467b))
- **api:** enable database webhook endpoints in the wrapper host ([1fceb88](https://github.com/Rytass/BPMCore/commit/1fceb88))
- **bpm:** make every BPMRootModule option optional and async-loadable ([0966edb](https://github.com/Rytass/BPMCore/commit/0966edb))
- **bpm:** wire the webhook endpoint registry into BPMRootModule ([0009643](https://github.com/Rytass/BPMCore/commit/0009643))
- **bpm-core-react:** give an approval comment its own line in the timeline ([2b03494](https://github.com/Rytass/BPMCore/commit/2b03494))
- **bpm-core-react:** let an approver add several people at once ([4543bee](https://github.com/Rytass/BPMCore/commit/4543bee))
- **client:** add webhook delivery listing and retry ([89387ae](https://github.com/Rytass/BPMCore/commit/89387ae))
- **client:** add the webhook endpoint catalog query ([9e2c927](https://github.com/Rytass/BPMCore/commit/9e2c927))
- **client:** add webhook endpoint administration API ([0fa9c2a](https://github.com/Rytass/BPMCore/commit/0fa9c2a))
- **instance-detail:** show webhook deliveries to administrators ([4e1e3c1](https://github.com/Rytass/BPMCore/commit/4e1e3c1))
- **template:** lint notify webhooks when publishing a template ([b6f75ec](https://github.com/Rytass/BPMCore/commit/b6f75ec))
- **template:** check webhook endpoints and bindings before publishing ([8c40553](https://github.com/Rytass/BPMCore/commit/8c40553))
- **template-designer:** configure notify node webhooks ([813a03e](https://github.com/Rytass/BPMCore/commit/813a03e))
- **workflow:** make a multi-person ad-hoc countersign need everyone ([f13e227](https://github.com/Rytass/BPMCore/commit/f13e227))
- **workflow:** add the notify webhook contract to the shared lib ([e240632](https://github.com/Rytass/BPMCore/commit/e240632))
- **workflow-webhook:** add the endpoint registry, catalog and allowlist ([82afe97](https://github.com/Rytass/BPMCore/commit/82afe97))
- **workflow-webhook:** deliver notify webhooks through a transactional outbox ([cbb277f](https://github.com/Rytass/BPMCore/commit/cbb277f))
- **workflow-webhook:** let administrators inspect and retry deliveries ([4a6128b](https://github.com/Rytass/BPMCore/commit/4a6128b))
- **workflow-webhook:** manage notify webhook endpoints in the database ([63e2f95](https://github.com/Rytass/BPMCore/commit/63e2f95))

### 🩹 Fixes

- **bpm-core-react:** restore the separator and colour of a timeline comment ([9f58b49](https://github.com/Rytass/BPMCore/commit/9f58b49))
- **bpm-core-react:** import ActivityLogRecord from the subpath that exports it ([31455c7](https://github.com/Rytass/BPMCore/commit/31455c7))
- **client:** tolerate hosts that omit the webhook deliveries field ([a0c00f1](https://github.com/Rytass/BPMCore/commit/a0c00f1))
- **delegation:** hand back an entity from the rule mutations ([02acc1b](https://github.com/Rytass/BPMCore/commit/02acc1b))
- **delegation:** let the member tooltip reach assistive technology ([c6c355f](https://github.com/Rytass/BPMCore/commit/c6c355f))
- **designer:** judge notify nodes with the shared rule ([30f1077](https://github.com/Rytass/BPMCore/commit/30f1077))
- **notification:** hand back an entity from the preference mutation ([3a9ab2c](https://github.com/Rytass/BPMCore/commit/3a9ab2c))
- **template-designer:** start number webhook constants empty ([c64bf20](https://github.com/Rytass/BPMCore/commit/c64bf20))
- **workflow:** keep cancelled rows as entities so their GraphQL getters resolve ([746fdb3](https://github.com/Rytass/BPMCore/commit/746fdb3))
- **workflow:** report the state a submit actually committed ([67da905](https://github.com/Rytass/BPMCore/commit/67da905))
- **workflow:** stop an end node completing the case twice ([e4b1931](https://github.com/Rytass/BPMCore/commit/e4b1931))
- **workflow:** guard the completion against an active task too ([3ae69e7](https://github.com/Rytass/BPMCore/commit/3ae69e7))
- **workflow:** drop a task from the inbox once that member has decided it ([187d38d](https://github.com/Rytass/BPMCore/commit/187d38d))
- **workflow:** keep a cast vote visible while the countersign waits ([a2a6f21](https://github.com/Rytass/BPMCore/commit/a2a6f21))
- **workflow:** let the engine pick its service task dispatcher ([21bcde4](https://github.com/Rytass/BPMCore/commit/21bcde4))
- **workflow-engine:** let a webhook-only notify node run ([2e2813a](https://github.com/Rytass/BPMCore/commit/2e2813a))
- **workflow-engine:** end dry-run branches at notify nodes ([6850920](https://github.com/Rytass/BPMCore/commit/6850920))
- **workflow-webhook:** harden the P1 catalog after independent review ([0ea9790](https://github.com/Rytass/BPMCore/commit/0ea9790))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5
- Claude Opus 5 (1M context)
- Kai-Chieh Yang

## 0.13.3 (2026-09-04)

### 🩹 Fixes

- **attachment:** validate the signing secret at bootstrap, not at import ([d07f996](https://github.com/Rytass/BPMCore/commit/d07f996))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5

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

- **bpm-auth:** let a host stamp its own route metadata on BPM resolvers ([49bedb7](https://github.com/Rytass/BPMCore/commit/49bedb7))
- **client:** add deletePosition ([2375fb2](https://github.com/Rytass/BPMCore/commit/2375fb2))
- **identity:** let a host turn off the identity GraphQL queries ([33630f8](https://github.com/Rytass/BPMCore/commit/33630f8))
- **orgs:** let an admin delete a position, and show why a delete was refused ([a9b3408](https://github.com/Rytass/BPMCore/commit/a9b3408))

### 🩹 Fixes

- ⚠️  **attachment:** refuse to sign production attachment URLs with the public dev key ([c40ce67](https://github.com/Rytass/BPMCore/commit/c40ce67))
- **bpm-auth:** list only real GraphQL handlers, and keep symbol metadata keys ([9cc4593](https://github.com/Rytass/BPMCore/commit/9cc4593))
- **condition:** load cel-js on first use, not on import ([e2a64c9](https://github.com/Rytass/BPMCore/commit/e2a64c9))
- **condition:** name the Node version when cel-js cannot be required ([2691e63](https://github.com/Rytass/BPMCore/commit/2691e63))
- **migrations:** explain what to do when CREATE EXTENSION is denied ([a0c9c38](https://github.com/Rytass/BPMCore/commit/a0c9c38))
- **migrations:** stop dropping extensions this migration may not have created ([88256d1](https://github.com/Rytass/BPMCore/commit/88256d1))
- **organization:** let update inputs say "leave this alone", and allow deleting a position ([e09e012](https://github.com/Rytass/BPMCore/commit/e09e012))
- **template:** let UpdateApprovalTemplateInput say "keep the category" ([c11c248](https://github.com/Rytass/BPMCore/commit/c11c248))

### ⚠️  Breaking Changes

- **attachment:** refuse to sign production attachment URLs with the public dev key  ([c40ce67](https://github.com/Rytass/BPMCore/commit/c40ce67))
  a NODE_ENV=production process that never set
  attachmentSignedUrlSecret no longer starts. BPMRootModule mounts
  AttachmentModule unconditionally, so this reaches hosts that serve no
  attachments at all. Set the secret, or set
  attachmentAllowInsecureSignedUrlSecret: true to acknowledge that the signing
  key is public.
  Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_016VKxnq3cFuySFMLMZhtd2E

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5

## 0.12.0 (2026-08-27)

### 🚀 Features

- **condition:** compile table emptiness from the row count ([624c96d](https://github.com/Rytass/BPMCore/commit/624c96d))
- **demo:** seed a table field purchase scenario ([ab5661e](https://github.com/Rytass/BPMCore/commit/ab5661e))
- **form:** add table field definitions to the shared contract ([5f97165](https://github.com/Rytass/BPMCore/commit/5f97165))
- **form:** lint table field structure before publishing ([d9e95ee](https://github.com/Rytass/BPMCore/commit/d9e95ee))
- **form:** validate submitted table form data ([69036d1](https://github.com/Rytass/BPMCore/commit/69036d1))
- **form:** validate and seed table values in the renderer helpers ([5c7edab](https://github.com/Rytass/BPMCore/commit/5c7edab))
- **form:** render table fields with per-row editing ([5a04d7d](https://github.com/Rytass/BPMCore/commit/5a04d7d))
- **form:** add table column factories and row-scoped binding rename ([0c8c07d](https://github.com/Rytass/BPMCore/commit/0c8c07d))
- **form:** design table fields in the builder ([f70ac0c](https://github.com/Rytass/BPMCore/commit/f70ac0c))
- **form:** resolve table column DataSources per cell ([ca40a4c](https://github.com/Rytass/BPMCore/commit/ca40a4c))
- **form:** wire cell-level DataSources through the client and renderer ([c7561ad](https://github.com/Rytass/BPMCore/commit/c7561ad))
- **template:** reject published conditions that address table internals ([04d74e3](https://github.com/Rytass/BPMCore/commit/04d74e3))
- **workflow:** keep tables out of case titles and summarise them by row count ([b5453c8](https://github.com/Rytass/BPMCore/commit/b5453c8))

### 🩹 Fixes

- **condition:** keep table values from deciding form conditions ([894ef00](https://github.com/Rytass/BPMCore/commit/894ef00))
- **condition:** never match an edge value comparison against row records ([58b4194](https://github.com/Rytass/BPMCore/commit/58b4194))
- **form:** validate and submit the values the renderer actually shows ([0dda76a](https://github.com/Rytass/BPMCore/commit/0dda76a))
- **form:** keep the column key input mounted while it is being typed ([5d15da8](https://github.com/Rytass/BPMCore/commit/5d15da8))
- **form:** read a required cell as an own property in the renderer validator ([f20a03f](https://github.com/Rytass/BPMCore/commit/f20a03f))
- **form:** keep the DataSource picker out of table column settings ([cd264d0](https://github.com/Rytass/BPMCore/commit/cd264d0))
- **form:** report a table column's binding lint as an actionable binding error ([ed4fed2](https://github.com/Rytass/BPMCore/commit/ed4fed2))
- **form:** read required DataSource parameters as own properties ([a5895a7](https://github.com/Rytass/BPMCore/commit/a5895a7))
- **form:** keep a table's row indexes stable past a malformed row ([21d5a57](https://github.com/Rytass/BPMCore/commit/21d5a57))
- **form:** warn about table columns bound to a field being removed ([80c7471](https://github.com/Rytass/BPMCore/commit/80c7471))
- **form:** keep the table field out of the single-column width cap ([0ca798f](https://github.com/Rytass/BPMCore/commit/0ca798f))
- **form:** make every table column type reachable in the builder ([b596640](https://github.com/Rytass/BPMCore/commit/b596640))
- **form:** name fields, columns and parameters in builder DataSource copy ([b9d703a](https://github.com/Rytass/BPMCore/commit/b9d703a))
- **form:** select a table column after its type changes ([2a511e2](https://github.com/Rytass/BPMCore/commit/2a511e2))
- **form:** stop the field settings sprawling across a wide screen ([a697705](https://github.com/Rytass/BPMCore/commit/a697705))
- **form:** size a table cell's control to the table it sits in ([db79e5e](https://github.com/Rytass/BPMCore/commit/db79e5e))
- **form:** track the open table column by index, not by key ([1928f61](https://github.com/Rytass/BPMCore/commit/1928f61))
- **form:** line up the field settings inputs across every field type ([2d8c128](https://github.com/Rytass/BPMCore/commit/2d8c128))
- **form:** only confirm a column retype when it discards something ([baf7c9b](https://github.com/Rytass/BPMCore/commit/baf7c9b))
- **form:** stop the DataSource parameter label breaking mid-word ([fe4c609](https://github.com/Rytass/BPMCore/commit/fe4c609))
- **form:** make the DataSource block readable by a process designer ([fec8518](https://github.com/Rytass/BPMCore/commit/fec8518))
- **form:** name the DataSource check for what it actually checks ([1138ef1](https://github.com/Rytass/BPMCore/commit/1138ef1))
- **form:** stop promising a search threshold the source does not have ([8c8b311](https://github.com/Rytass/BPMCore/commit/8c8b311))
- **form:** put each DataSource condition on one row ([051bb43](https://github.com/Rytass/BPMCore/commit/051bb43))
- **form:** drop the confirmation for changing the option source ([14ce722](https://github.com/Rytass/BPMCore/commit/14ce722))
- **form:** fit the condition table to what it has to show ([c89b4d1](https://github.com/Rytass/BPMCore/commit/c89b4d1))
- **template:** close the whitespace gap in the table-internals condition lint ([6d15d07](https://github.com/Rytass/BPMCore/commit/6d15d07))
- **workflow:** stop nested form writes from replacing a non-record value ([336951c](https://github.com/Rytass/BPMCore/commit/336951c))
- **workflow:** no-op indexed set-form-field paths and read cells as own properties ([952b7bf](https://github.com/Rytass/BPMCore/commit/952b7bf))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5 (1M context)

## 0.11.0 (2026-08-18)

### 🚀 Features

- **notification:** bound delivery dispatch with a timeout ([d8115f0](https://github.com/Rytass/BPMCore/commit/d8115f0))

### 🩹 Fixes

- **notification:** move nodemailer to ^9.0.1 ([e094738](https://github.com/Rytass/BPMCore/commit/e094738))
- **notification:** read claimed ids from the UPDATE result pair ([2fe6e44](https://github.com/Rytass/BPMCore/commit/2fe6e44))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5

## 0.10.0 (2026-08-18)

### 🚀 Features

- **form-data-source:** add read-only resolve queries and dependency-wait signals ([e8d9b78](https://github.com/Rytass/BPMCore/commit/e8d9b78))
- **notification:** honour recipient preferences instead of dropping rows ([576b8c4](https://github.com/Rytass/BPMCore/commit/576b8c4))
- **template:** let hosts observe changes and refuse deactivated publishes ([3882dc2](https://github.com/Rytass/BPMCore/commit/3882dc2))

### 🩹 Fixes

- **api:** accept full-size uploads and report oversized ones as 413 ([3b12d61](https://github.com/Rytass/BPMCore/commit/3b12d61))
- **api:** stop GraphQL errors leaking implementation detail ([5a31c6a](https://github.com/Rytass/BPMCore/commit/5a31c6a))
- **attachment:** widen the insecure-secret warning and reject blank tokens ([894b7ea](https://github.com/Rytass/BPMCore/commit/894b7ea))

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

- **bpm-core-react:** let the designer configure the decision policy ([6a4caf1](https://github.com/Rytass/BPMCore/commit/6a4caf1))
- **notification:** let a host observe notifications as they are created ([#21](https://github.com/Rytass/BPMCore/pull/21))
- **notification:** lift routing fields onto the created event ([e02270b](https://github.com/Rytass/BPMCore/commit/e02270b))
- **shared:** add a command for the user task decision policy ([9d719bb](https://github.com/Rytass/BPMCore/commit/9d719bb))
- **shared:** expose the decision policy to the workflow toolset ([f6152b0](https://github.com/Rytass/BPMCore/commit/f6152b0))
- **shared:** detect a quorum no approver set can ever satisfy ([5671497](https://github.com/Rytass/BPMCore/commit/5671497))

### 🩹 Fixes

- **bpm-core-react:** show only the latest member search results ([9804d37](https://github.com/Rytass/BPMCore/commit/9804d37))
- **bpm-core-react:** correct decision-policy panel review findings ([ebf0337](https://github.com/Rytass/BPMCore/commit/ebf0337))
- **bpm-core-react:** stop member pickers offering stale or phantom rows ([f4f82c9](https://github.com/Rytass/BPMCore/commit/f4f82c9))
- **bpm-core-react:** cap PERCENTAGE quorum threshold and sanitise every write ([d70528a](https://github.com/Rytass/BPMCore/commit/d70528a))
- **bpm-core-react:** tolerate malformed stored quorum policies ([f4fcb41](https://github.com/Rytass/BPMCore/commit/f4fcb41))
- **bpm-core-react:** stop re-applying an unsatisfiable policy ([e548f14](https://github.com/Rytass/BPMCore/commit/e548f14))
- **bpm-core-react:** keep the dropped-policy notice on screen ([7557dc8](https://github.com/Rytass/BPMCore/commit/7557dc8))
- **bpm-core-react:** finish the member picker's stale-response handling ([dda3692](https://github.com/Rytass/BPMCore/commit/dda3692))
- **bpm-core-react:** re-request members left as unresolved placeholders ([567c776](https://github.com/Rytass/BPMCore/commit/567c776))
- **bpm-core-react:** stop the dropped-policy notice outliving its subject ([7fddefe](https://github.com/Rytass/BPMCore/commit/7fddefe))
- **bpm-core-react:** stop the member resolve effect looping on failure ([a0bfa66](https://github.com/Rytass/BPMCore/commit/a0bfa66))
- **e2e:** poll on the expected value in the quorum threshold sanitiser spec ([099529f](https://github.com/Rytass/BPMCore/commit/099529f))
- **shared:** keep an approver change from discarding a workable policy ([ea6afbe](https://github.com/Rytass/BPMCore/commit/ea6afbe))
- **template:** block publishing a deadlocked quorum node ([89ab6a2](https://github.com/Rytass/BPMCore/commit/89ab6a2))
- **template:** let a template actually change category ([#17](https://github.com/Rytass/BPMCore/pull/17))
- ⚠️  **template:** reject deleting a referenced category ([#16](https://github.com/Rytass/BPMCore/pull/16))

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

## 0.7.0 (2026-08-10)

### 🚀 Features

- **api:** register a Taiwan business calendar for the wrapper app ([79a4bbe](https://github.com/Rytass/BPMCore/commit/79a4bbe))
- **bpm-core:** resolve task SLA due dates through a host business calendar ([3cb9d4d](https://github.com/Rytass/BPMCore/commit/3cb9d4d))
- **bpm-core:** enforce required return comments ([6cb288f](https://github.com/Rytass/BPMCore/commit/6cb288f))
- **bpm-core:** lint the new SLA and return-behaviour node fields ([f10c0bb](https://github.com/Rytass/BPMCore/commit/f10c0bb))
- **bpm-core-react:** add SLA and return-comment controls to the designer ([2f30f2c](https://github.com/Rytass/BPMCore/commit/2f30f2c))
- **shared:** add business-day SLA and required return comment contracts ([584acd7](https://github.com/Rytass/BPMCore/commit/584acd7))

### 🩹 Fixes

- **bpm-core:** stop SLA escalation from walking the whole management chain ([f7e4669](https://github.com/Rytass/BPMCore/commit/f7e4669))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5 (1M context)