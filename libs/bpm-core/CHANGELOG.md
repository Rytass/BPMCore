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

### 🔥 Performance

- **workflow-engine:** group task candidates in one pass ([d23a4cc5](https://github.com/Rytass/BPMCore/commit/d23a4cc5))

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
- **workflow-engine:** let a pre-approval go before its requester ([d6656000](https://github.com/Rytass/BPMCore/commit/d6656000))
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
- **workflow:** match only configuration values against filled-in field names ([b07d3f9e](https://github.com/Rytass/BPMCore/commit/b07d3f9e))
- **workflow:** compare who approvers act for when previewing excluded stages ([14ae7b3b](https://github.com/Rytass/BPMCore/commit/14ae7b3b))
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
- **workflow:** read prefixed service task field paths in the approver preview ([9e40d5c2](https://github.com/Rytass/BPMCore/commit/9e40d5c2))
- **notification:** auto-approve a task that several members sign only once ([6129910a](https://github.com/Rytass/BPMCore/commit/6129910a))
- **workflow-engine:** store org unit form values the way the directory spells them ([c60e47c1](https://github.com/Rytass/BPMCore/commit/c60e47c1))
- **react:** keep a late draft answer off the next launch form ([acbd0a29](https://github.com/Rytass/BPMCore/commit/acbd0a29))
- **workflow:** do not name approvers the preview cannot be sure of ([769fd4e6](https://github.com/Rytass/BPMCore/commit/769fd4e6))
- **form:** keep composed case titles after later fills and assistant undo ([7375b737](https://github.com/Rytass/BPMCore/commit/7375b737))
- **workflow:** check the org units a condition keeps, not only new ones ([165662c6](https://github.com/Rytass/BPMCore/commit/165662c6))
- **designer:** never show an org unit id in a condition ([22211ced](https://github.com/Rytass/BPMCore/commit/22211ced))
- **notification:** skip an escalation to any manager who has a seat ([80802088](https://github.com/Rytass/BPMCore/commit/80802088))
- **workflow-engine:** withdraw pre-approvals asked for before a transfer ([d280d097](https://github.com/Rytass/BPMCore/commit/d280d097))
- **notification:** escalate a task that several members sign only once ([ce7c4422](https://github.com/Rytass/BPMCore/commit/ce7c4422))
- **workflow-engine:** count the whole wait and withdraw every open pre-approval ([e8c75cf8](https://github.com/Rytass/BPMCore/commit/e8c75cf8))
- **workflow-engine:** keep a reopened pre-approval a pre-approval ([3c49a6e9](https://github.com/Rytass/BPMCore/commit/3c49a6e9))
- **notification:** send SLA notices to the members who still have to sign ([7a3c4929](https://github.com/Rytass/BPMCore/commit/7a3c4929))
- **workflow-engine:** record that a pre-approval handed the stage back ([c25462a8](https://github.com/Rytass/BPMCore/commit/c25462a8))
- **workflow-engine:** pause the SLA while a pre-approval holds its requester ([d6d19308](https://github.com/Rytass/BPMCore/commit/d6d19308))
- **notification:** never auto-approve as a signer who is on hold ([fe5cd113](https://github.com/Rytass/BPMCore/commit/fe5cd113))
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
- **organization:** refuse to delete targets named by viewer grants ([758e78b6](https://github.com/Rytass/BPMCore/commit/758e78b6))
- **workflow-engine:** administer template viewer grants ([004ccbbd](https://github.com/Rytass/BPMCore/commit/004ccbbd))
- **workflow-engine:** switch viewer grants on in the case queries ([6ff33e25](https://github.com/Rytass/BPMCore/commit/6ff33e25))
- **attachment:** let template viewer grants open case attachments ([00e8b89a](https://github.com/Rytass/BPMCore/commit/00e8b89a))
- **workflow-engine:** let template viewer grants open cases to read ([aa510898](https://github.com/Rytass/BPMCore/commit/aa510898))
- **template:** add the table of template viewer grants ([fcb40464](https://github.com/Rytass/BPMCore/commit/fcb40464))

### 🩹 Fixes

- **attachment:** log why an attachment list could not be read ([cba30615](https://github.com/Rytass/BPMCore/commit/cba30615))
- **attachment:** fail the list when a permission read fails ([3b9b4e22](https://github.com/Rytass/BPMCore/commit/3b9b4e22))
- **designer:** accept a condition stored as structured fields only ([13c23dba](https://github.com/Rytass/BPMCore/commit/13c23dba))
- ⚠️  **bpm-core:** require typeorm 0.3.25 or later ([4b5596b2](https://github.com/Rytass/BPMCore/commit/4b5596b2))
- **identity:** keep a slow lookup from caching older member metadata ([df9abcb9](https://github.com/Rytass/BPMCore/commit/df9abcb9))
- **identity:** cache the first entry of a member a search lists twice ([d7a6b538](https://github.com/Rytass/BPMCore/commit/d7a6b538))
- keep hosts of 0.32 working with template viewer grants ([81367702](https://github.com/Rytass/BPMCore/commit/81367702))
- **identity:** let overlapping requests cache the same member ([ab355d0f](https://github.com/Rytass/BPMCore/commit/ab355d0f))
- **workflow-engine:** accept any well-formed uuid in viewer grants ([cccae3d7](https://github.com/Rytass/BPMCore/commit/cccae3d7))
- **workflow-engine:** refuse to count a malformed viewer grant target ([c93b7305](https://github.com/Rytass/BPMCore/commit/c93b7305))
- **attachment:** open nothing when the host engine knows no viewer grants ([3f62632c](https://github.com/Rytass/BPMCore/commit/3f62632c))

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
- **core:** keep the people picked in the form out of a stage ([9b9e4315](https://github.com/Rytass/BPMCore/commit/9b9e4315))
- **core:** validate excludeFormMembers on save and publish ([676c278c](https://github.com/Rytass/BPMCore/commit/676c278c))
- **organization:** search memberships by member name, email or employee number ([70c9b042](https://github.com/Rytass/BPMCore/commit/70c9b042))
- **react:** let the inbox table scroll instead of folding columns ([32a257fe](https://github.com/Rytass/BPMCore/commit/32a257fe))
- **react:** let the inbox choose its columns, search and sort ([30b27b52](https://github.com/Rytass/BPMCore/commit/30b27b52))
- **client:** add the inbox page query ([295cc1ea](https://github.com/Rytass/BPMCore/commit/295cc1ea))
- **workflow-engine:** add the inbox page query with host columns ([ef4cddc3](https://github.com/Rytass/BPMCore/commit/ef4cddc3))
- **workflow-engine:** add the rules of the inbox page ([2477022e](https://github.com/Rytass/BPMCore/commit/2477022e))

### 🩹 Fixes

- **organization:** match position references whatever the case of the id ([f213f90c](https://github.com/Rytass/BPMCore/commit/f213f90c))
- **template:** refuse to publish a stage whose position was deleted ([6732f5a0](https://github.com/Rytass/BPMCore/commit/6732f5a0))
- **organization:** keep one primary membership per member and answer conflicts as such ([fec6a1b6](https://github.com/Rytass/BPMCore/commit/fec6a1b6))
- **workflow:** ask the read policy once for a whole list of cases ([311ad4c9](https://github.com/Rytass/BPMCore/commit/311ad4c9))
- **workflow:** refuse an ad-hoc target position that was deleted ([dd39107a](https://github.com/Rytass/BPMCore/commit/dd39107a))
- **form:** leave deleted forms out of the batch version lookup ([73bb867a](https://github.com/Rytass/BPMCore/commit/73bb867a))
- **api:** keep fixed ids that carry no uuid version in batch lookups ([e1d700d4](https://github.com/Rytass/BPMCore/commit/e1d700d4))
- **search:** name what the case search really matches ([07713043](https://github.com/Rytass/BPMCore/commit/07713043))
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
- **core:** replace a department head only from above every unit they head ([47940051](https://github.com/Rytass/BPMCore/commit/47940051))
- **core:** replace a picked department head along that department only ([9f6cd365](https://github.com/Rytass/BPMCore/commit/9f6cd365))
- **organization:** look the members up once for overlapping searches ([be3edc8b](https://github.com/Rytass/BPMCore/commit/be3edc8b))
- **workflow-engine:** limit what one inbox page request may send ([c85295f1](https://github.com/Rytass/BPMCore/commit/c85295f1))
- **workflow-engine:** give up on applicant names after the inbox timeout ([bcf7e4b7](https://github.com/Rytass/BPMCore/commit/bcf7e4b7))
- **workflow-engine:** keep foreign error text out of the inbox logs ([4d0dd86e](https://github.com/Rytass/BPMCore/commit/4d0dd86e))
- **react:** offer the inbox sort dropdown for folded columns ([7ba78829](https://github.com/Rytass/BPMCore/commit/7ba78829))
- **react:** wait for the input method before searching the inbox ([1a0df73a](https://github.com/Rytass/BPMCore/commit/1a0df73a))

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

- **designer:** keep the submission scope limit in step with the host and the assistant ([b3036ecc](https://github.com/Rytass/BPMCore/commit/b3036ecc))
- **designer:** shorten the stage exception setting names ([bcd7823c](https://github.com/Rytass/BPMCore/commit/bcd7823c))
- **workflow-engine:** refuse a scope-limited POSITION stage on a case without a scope ([1a333197](https://github.com/Rytass/BPMCore/commit/1a333197))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Luca

## 0.30.0 (2026-12-18)

### 🚀 Features

- **attachment:** cap how much of a refused upload body is drained ([10835b89](https://github.com/Rytass/BPMCore/commit/10835b89))
- **attachment:** add streaming upload and supplement REST handlers ([1645e22c](https://github.com/Rytass/BPMCore/commit/1645e22c))
- **bpm-core:** offer guarded REST handlers to resolverMetadataFactory ([744b0624](https://github.com/Rytass/BPMCore/commit/744b0624))
- **attachment:** stream uploads into storage from the attachment service ([45f9708f](https://github.com/Rytass/BPMCore/commit/45f9708f))
- **attachment:** parse streaming upload metadata header ([fad91ace](https://github.com/Rytass/BPMCore/commit/fad91ace))
- **attachment:** add attachmentUploadMaxBytes option for streaming uploads ([f0518f81](https://github.com/Rytass/BPMCore/commit/f0518f81))

### 🩹 Fixes

- **react:** show a dash in empty read-only fields ([e96bfaa9](https://github.com/Rytass/BPMCore/commit/e96bfaa9))
- **attachment:** refuse a stream upload whose client is already gone ([3b1f6e4a](https://github.com/Rytass/BPMCore/commit/3b1f6e4a))
- **bpm-core:** read and write the auth context on the request itself for http handlers ([fcae2092](https://github.com/Rytass/BPMCore/commit/fcae2092))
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
- **workflow-engine:** scope a submission to the organisations its template's initiator policy lists ([4bb9a353](https://github.com/Rytass/BPMCore/commit/4bb9a353))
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

- **workflow-engine:** judge a walk's other start against the same scope line ([fb177cdb](https://github.com/Rytass/BPMCore/commit/fb177cdb))
- **client:** send an empty submission scope for the server to refuse ([04474e61](https://github.com/Rytass/BPMCore/commit/04474e61))
- **workflow-engine:** let a scoped manager walk climb above a narrow scope ([882250a0](https://github.com/Rytass/BPMCore/commit/882250a0))
- **workflow-engine:** skip the scope lookup for a manager walk without a start ([4ec43fbe](https://github.com/Rytass/BPMCore/commit/4ec43fbe))
- **workflow-engine:** count a membership in a retired unit inside a submission scope ([0c1df8db](https://github.com/Rytass/BPMCore/commit/0c1df8db))
- **client:** read a case's submission scope in a query of its own ([04cc92cc](https://github.com/Rytass/BPMCore/commit/04cc92cc))
- **workflow-engine:** keep a scoped case limited when its scope units are gone ([961bba1b](https://github.com/Rytass/BPMCore/commit/961bba1b))
- **workflow-engine:** match a submission scope sent in uppercase ([148c87ff](https://github.com/Rytass/BPMCore/commit/148c87ff))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Luca

## 0.28.5 (2026-12-14)

### 🚀 Features

- **workflow-engine:** gate initiator recall on a host switch and refuse a recall that could not be resubmitted ([00c25039](https://github.com/Rytass/BPMCore/commit/00c25039))
- **workflow-engine:** let the initiator take a case back before anyone acts on it ([0cd8aef9](https://github.com/Rytass/BPMCore/commit/0cd8aef9))
- **shared:** add the allowInitiatorRecall switch and its refusal codes ([37b3e719](https://github.com/Rytass/BPMCore/commit/37b3e719))

### 🩹 Fixes

- **workflow-engine:** let a recall pass when the case's version is gone, as a resubmit does ([7d70800d](https://github.com/Rytass/BPMCore/commit/7d70800d))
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
- **organization:** read who a member field allows from the organization chart ([498073ab](https://github.com/Rytass/BPMCore/commit/498073ab))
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
- **form:** lint noOverlap, after and earliest in form schemas ([f38d00b4](https://github.com/Rytass/BPMCore/commit/f38d00b4))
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

### 🚀 Features

- **bpm-core:** record who acted as the decider on a task decision ([a6b09613](https://github.com/Rytass/BPMCore/commit/a6b09613))

### 🩹 Fixes

- **bpm-auth:** keep impersonatorMemberId on the current auth context ([53a369df](https://github.com/Rytass/BPMCore/commit/53a369df))

### ❤️ Thank You

- Kai-Chieh Yang

## 0.28.2 (2026-12-13)

### 🚀 Features

- **shared:** keep master-detail summary columns in step with table columns ([f495b2ed](https://github.com/Rytass/BPMCore/commit/f495b2ed))
- **react:** render a master-detail table field as a row list and an editor ([6691d73b](https://github.com/Rytass/BPMCore/commit/6691d73b))
- **shared:** let a table field opt into master-detail display ([e9301bb2](https://github.com/Rytass/BPMCore/commit/e9301bb2))

### 🩹 Fixes

- **form:** sharpen the masterDetail lint messages ([634e3b64](https://github.com/Rytass/BPMCore/commit/634e3b64))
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

- **attachment:** supplement attachments after close ([cbde364e](https://github.com/Rytass/BPMCore/commit/cbde364e))
- **attachment:** add source and note columns to attachments ([6ef8725b](https://github.com/Rytass/BPMCore/commit/6ef8725b))
- **template:** add supplementAttachments policy to workflow definitions ([f0070cc6](https://github.com/Rytass/BPMCore/commit/f0070cc6))
- **attachment:** bind approver-filled attachments on decide ([c2965370](https://github.com/Rytass/BPMCore/commit/c2965370))

### 🩹 Fixes

- **attachment:** authorize the case and task an upload names ([bd706e4f](https://github.com/Rytass/BPMCore/commit/bd706e4f))
- **attachment:** inject the supplement eligibility service and event writer ([b20719dc](https://github.com/Rytass/BPMCore/commit/b20719dc))
- **attachment:** read the parent instance in viewerCanSupplementAttachments ([a088d831](https://github.com/Rytass/BPMCore/commit/a088d831))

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
- **condition:** charge an interrupted evaluation its whole timeout ([1bd36f17](https://github.com/Rytass/BPMCore/commit/1bd36f17))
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
- **workflow-engine:** check who may look up ad-hoc target candidates ([fec79993](https://github.com/Rytass/BPMCore/commit/fec79993))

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

This was a version bump only for bpm-core to align it with other projects, there were no code changes.

## 0.25.1 (2026-11-24)

This was a version bump only for bpm-core to align it with other projects, there were no code changes.

## 0.25.0 (2026-11-24)

### 🚀 Features

- **workflow:** make skippable excludeNodeActors stages opt-in per host ([9bc4e81e](https://github.com/Rytass/BPMCore/commit/9bc4e81e))
- **designer:** follow the host's excludeNodeActors signed-stage rule ([53431b76](https://github.com/Rytass/BPMCore/commit/53431b76))
- **workflow:** let a host keep excludeNodeActors stages signer-only ([5d5e3f47](https://github.com/Rytass/BPMCore/commit/5d5e3f47))
- **workflow:** let excludeNodeActors list a stage that may be skipped ([dad715e9](https://github.com/Rytass/BPMCore/commit/dad715e9))
- **workflow:** let notify nodes use form-field and earlier-signer recipient sources ([6199dd9d](https://github.com/Rytass/BPMCore/commit/6199dd9d))

### 🩹 Fixes

- **workflow:** report a non-text notify recipient field instead of throwing ([8960508a](https://github.com/Rytass/BPMCore/commit/8960508a))
- **designer:** stop flagging a pass-through exclusive gateway as an unfinished condition split ([95bf2b75](https://github.com/Rytass/BPMCore/commit/95bf2b75))
- **shared:** let a pass-through exclusive gateway skip the condition and default checks ([c00b0ad2](https://github.com/Rytass/BPMCore/commit/c00b0ad2))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.24.1 (2026-11-18)

This was a version bump only for bpm-core to align it with other projects, there were no code changes.

## 0.24.0 (2026-11-14)

### 🚀 Features

- **bpm-core:** page the stuck approval instance list ([6cd50975](https://github.com/Rytass/BPMCore/commit/6cd50975))
- **bpm-core-react:** mount the stuck approval instances page like the other admin pages ([fc19c298](https://github.com/Rytass/BPMCore/commit/fc19c298))
- **bpm-core:** let an administrator cancel an approval instance and tell its initiator ([03674ced](https://github.com/Rytass/BPMCore/commit/03674ced))
- **bpm-core:** list the approval instances that are stuck for administrators ([51118ce4](https://github.com/Rytass/BPMCore/commit/51118ce4))
- **bpm-core:** record why an approval instance could not move on ([820c7fb7](https://github.com/Rytass/BPMCore/commit/820c7fb7))
- let reassignMemberTasks take an optional list of task ids ([4b3c22a1](https://github.com/Rytass/BPMCore/commit/4b3c22a1))
- **workflow-engine:** continue a manager chain where an earlier one stopped, or skip when its start already qualifies ([50397fbd](https://github.com/Rytass/BPMCore/commit/50397fbd))
- **bpm-core:** check a manager chain continuation at publish and translate its lint ([6662b051](https://github.com/Rytass/BPMCore/commit/6662b051))

### 🩹 Fixes

- **bpm-core:** tell the initiator of an administrator cancel only after it commits ([2fca97e7](https://github.com/Rytass/BPMCore/commit/2fca97e7))
- **bpm-core:** retry a failed ADVANCE_FAILED write once and log the lost row as an error ([71ec27ac](https://github.com/Rytass/BPMCore/commit/71ec27ac))
- **bpm-core:** export the administrator cancel input like the other workflow inputs ([988981ae](https://github.com/Rytass/BPMCore/commit/988981ae))

### 🔥 Performance

- **workflow-engine:** index the ADVANCE_FAILED rows the stuck list reads ([2cf16d8d](https://github.com/Rytass/BPMCore/commit/2cf16d8d))
- **workflow-engine:** page and count the stuck list in the database ([67d244c4](https://github.com/Rytass/BPMCore/commit/67d244c4))
- **workflow-engine:** read only in-flight instances for the stuck list ([a9867d18](https://github.com/Rytass/BPMCore/commit/a9867d18))
- **bpm-core:** read the unresolved failures of every stuck candidate in one batch ([c1a2e34d](https://github.com/Rytass/BPMCore/commit/c1a2e34d))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.23.0 (2026-11-14)

### 🚀 Features

- **form-data-source:** gate approver runtime options by fill units ([f6659766](https://github.com/Rytass/BPMCore/commit/f6659766))
- **workflow-engine:** list approver fill units for open tasks ([86d517b5](https://github.com/Rytass/BPMCore/commit/86d517b5))
- **workflow-engine:** answer approver-fill VALUE_NOT_RESOLVED as 400 formDataErrors ([3bb29a51](https://github.com/Rytass/BPMCore/commit/3bb29a51))
- **form-data-source:** locate approver-fill VALUE_NOT_RESOLVED on its field or cell ([1a17907a](https://github.com/Rytass/BPMCore/commit/1a17907a))
- **bpm-core-client:** expose host error code on BPMGraphQLRequestError ([3a388721](https://github.com/Rytass/BPMCore/commit/3a388721))
- **bpm-core-react:** pass column-mode table access to approver fill ([c4fcb87d](https://github.com/Rytass/BPMCore/commit/c4fcb87d))
- **bpm-core-react:** add per-table access to form renderer ([98cd5208](https://github.com/Rytass/BPMCore/commit/98cd5208))
- **field-access:** reject publish when a table dependent column is not opened ([a4f64372](https://github.com/Rytass/BPMCore/commit/a4f64372))
- **workflow-engine:** fail closed when a dependent column's source changes ([576de175](https://github.com/Rytass/BPMCore/commit/576de175))
- **field-access:** export dependency break helper for column fills ([d25212c6](https://github.com/Rytass/BPMCore/commit/d25212c6))
- **field-access:** allow approver-filled data-source columns in column mode ([3b8cb06a](https://github.com/Rytass/BPMCore/commit/3b8cb06a))
- **workflow-engine:** resolve approver-filled data-source cells on decide ([dd80b145](https://github.com/Rytass/BPMCore/commit/dd80b145))
- **workflow-engine:** enforce column-mode cell locks on decide ([16bb16ef](https://github.com/Rytass/BPMCore/commit/16bb16ef))
- **workflow-engine:** settle column-mode approver cells on submit and resubmit ([31655ee2](https://github.com/Rytass/BPMCore/commit/31655ee2))
- **workflow-engine:** resolve approver-filled data-source options on decide ([bd300033](https://github.com/Rytass/BPMCore/commit/bd300033))
- **field-access:** lint per-column fill conflicts and approver data sources ([2d081bb2](https://github.com/Rytass/BPMCore/commit/2d081bb2))
- **field-access:** read per-column fill units for table fields ([996bffcc](https://github.com/Rytass/BPMCore/commit/996bffcc))
- **notification:** keep SLA auto-approve open when the instance guard blocks it ([894a45ac](https://github.com/Rytass/BPMCore/commit/894a45ac))
- **workflow-engine:** expose recordTaskAutoDecisionFailed on the engine token ([40d69180](https://github.com/Rytass/BPMCore/commit/40d69180))
- **workflow-engine:** record case lifecycle instance events ([b7b5f791](https://github.com/Rytass/BPMCore/commit/b7b5f791))
- **instance-event:** export writer and expose enabled getter ([864e9db5](https://github.com/Rytass/BPMCore/commit/864e9db5))
- **instance-event:** expose admin list and retry resolvers ([4cbb84ac](https://github.com/Rytass/BPMCore/commit/4cbb84ac))
- **instance-event:** purge delivered rows past retention ([69d19f9a](https://github.com/Rytass/BPMCore/commit/69d19f9a))
- **instance-event:** schedule periodic delivery scans ([ac9b7dc3](https://github.com/Rytass/BPMCore/commit/ac9b7dc3))
- **instance-event:** deliver on commit via subscriber ([53641feb](https://github.com/Rytass/BPMCore/commit/53641feb))
- **instance-event:** add outbox delivery service ([b7ddcd3f](https://github.com/Rytass/BPMCore/commit/b7ddcd3f))
- **instance-event:** add outbox event writer ([fd891be4](https://github.com/Rytass/BPMCore/commit/fd891be4))
- **instance-event:** add lifecycle event outbox and observer wiring ([74dcdffd](https://github.com/Rytass/BPMCore/commit/74dcdffd))
- **workflow-engine:** add pre-decision host guard for submit, resubmit and decide ([8d450dd3](https://github.com/Rytass/BPMCore/commit/8d450dd3))
- **form:** add HOST_RULE issue reason with optional host code ([3d58779d](https://github.com/Rytass/BPMCore/commit/3d58779d))
- **template:** exclude host-managed templates from lists by default ([54fac148](https://github.com/Rytass/BPMCore/commit/54fac148))
- **form:** exclude host-managed forms from lists by default ([416fa081](https://github.com/Rytass/BPMCore/commit/416fa081))
- **template:** add approvalTemplateByKey query ([c936675c](https://github.com/Rytass/BPMCore/commit/c936675c))
- **template:** add service-only hostManaged flag to templates and forms ([cd292961](https://github.com/Rytass/BPMCore/commit/cd292961))
- **template:** upsert approval template by key on compose ([7c0b635e](https://github.com/Rytass/BPMCore/commit/7c0b635e))
- **template:** add a host-owned key to approval templates ([2aa09ba3](https://github.com/Rytass/BPMCore/commit/2aa09ba3))
- **form:** allow defaults on dynamic sources without value dependencies ([0e553c0a](https://github.com/Rytass/BPMCore/commit/0e553c0a))
- **bpm-core:** accept a required boolean the approver fills in ([5a0b4757](https://github.com/Rytass/BPMCore/commit/5a0b4757))
- **instances:** filter approval instances by template key ([18d496c7](https://github.com/Rytass/BPMCore/commit/18d496c7))
- **conditions:** optionally read unfilled form fields as null ([958d3be6](https://github.com/Rytass/BPMCore/commit/958d3be6))
- **template:** add a HOST_ONLY launch mode to template versions ([d83db05e](https://github.com/Rytass/BPMCore/commit/d83db05e))
- **initiator:** let a host add customFields to the built snapshot ([609bc5ab](https://github.com/Rytass/BPMCore/commit/609bc5ab))
- **inbox:** filter inbox and approval history by template ([6870883a](https://github.com/Rytass/BPMCore/commit/6870883a))
- **migrations:** add the host integration round schema ([34eef9b2](https://github.com/Rytass/BPMCore/commit/34eef9b2))

### 🩹 Fixes

- **workflow-engine:** trim the task filter template key ([b74446b8](https://github.com/Rytass/BPMCore/commit/b74446b8))
- **workflow-engine:** report only changed keys to the resubmit guard ([53d7bdb2](https://github.com/Rytass/BPMCore/commit/53d7bdb2))
- **template:** declare the live template key index on the entity ([49b37f69](https://github.com/Rytass/BPMCore/commit/49b37f69))
- **workflow-engine:** pass the approver auth context to the decide guard ([0569d7db](https://github.com/Rytass/BPMCore/commit/0569d7db))
- **workflow-engine:** skip the open-cell schema read for nodes without column fills ([5842bfb7](https://github.com/Rytass/BPMCore/commit/5842bfb7))
- **workflow-engine:** restore approver cells only on unchanged rows ([0d166129](https://github.com/Rytass/BPMCore/commit/0d166129))
- **workflow-engine:** read grant units for summaries and keep whole-field writes ([2fa00549](https://github.com/Rytass/BPMCore/commit/2fa00549))
- **workflow-engine:** record the deciding member as the actor of rejection and return events ([07ab1888](https://github.com/Rytass/BPMCore/commit/07ab1888))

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
- **workflow-engine:** refuse a submit or resubmit holding more files than maxFiles ([abf75d2f](https://github.com/Rytass/BPMCore/commit/abf75d2f))
- **template:** refuse at publish a chain start from a stage several people sign ([c5af7069](https://github.com/Rytass/BPMCore/commit/c5af7069))
- **workflow-engine:** let the host fill customFields of the initiator snapshot ([83894387](https://github.com/Rytass/BPMCore/commit/83894387))
- **workflow-engine:** start a manager chain from a form pick or an earlier stage ([2218246b](https://github.com/Rytass/BPMCore/commit/2218246b))
- **template:** lint the start settings of a manager chain at publish ([e2eb1f84](https://github.com/Rytass/BPMCore/commit/e2eb1f84))
- **workflow-engine:** keep earlier-stage approvers out of a node ([151adb0a](https://github.com/Rytass/BPMCore/commit/151adb0a))
- **template:** lint excludeNodeActors at save and publish ([1c5964cf](https://github.com/Rytass/BPMCore/commit/1c5964cf))
- **notification:** flag task notifications whose node requires an approval comment ([feb04f23](https://github.com/Rytass/BPMCore/commit/feb04f23))
- **react:** ask for the approval comment in the designer and on the approve dialog ([f80aaf04](https://github.com/Rytass/BPMCore/commit/f80aaf04))
- **workflow-engine:** require a comment when a person approves at a node ([84474780](https://github.com/Rytass/BPMCore/commit/84474780))

### 🩹 Fixes

- **shared:** count excludeNodeActors handing over to the initiator's managers as multiple approvers ([6c5e7de6](https://github.com/Rytass/BPMCore/commit/6c5e7de6))
- **bpm-core:** build one workflow engine so every caller sees the host resolver ([3e172843](https://github.com/Rytass/BPMCore/commit/3e172843))
- **workflow-engine:** time out the initiator customFields resolver and keep its errors server-side ([45ff109d](https://github.com/Rytass/BPMCore/commit/45ff109d))
- **shared:** refuse a manager chain notify recipient without a whole-number level ([cdca8b1e](https://github.com/Rytass/BPMCore/commit/cdca8b1e))
- **bpm-core:** localize comment-required errors and read the approval flag from the node ([06b21915](https://github.com/Rytass/BPMCore/commit/06b21915))
- **workflow-engine:** count a repeated file_upload id once, as the binding does ([d75adb5c](https://github.com/Rytass/BPMCore/commit/d75adb5c))
- **workflow-engine:** cover delegation for excludeNodeActors targets and delegators ([cd14ad00](https://github.com/Rytass/BPMCore/commit/cd14ad00))
- **shared:** keep manager chain level and stage ids as written ([1c741259](https://github.com/Rytass/BPMCore/commit/1c741259))
- **bpm-core:** lint a notify ORG_UNIT_MANAGER recipient without an organization ([35852288](https://github.com/Rytass/BPMCore/commit/35852288))
- **workflow-engine:** leave out one launchable template whose policy throws ([c2d62427](https://github.com/Rytass/BPMCore/commit/c2d62427))
- **workflow-engine:** hold a set-form-field write to member and unit value shapes ([c9d0523c](https://github.com/Rytass/BPMCore/commit/c9d0523c))
- **shared:** let the policy decide when a lone listed member may hand over to the initiator manager ([418b192b](https://github.com/Rytass/BPMCore/commit/418b192b))
- **workflow-engine:** make the customFields routing test reach the gateway and reject toJSON non-objects ([79cb5197](https://github.com/Rytass/BPMCore/commit/79cb5197))
- **react:** harden the notify recipient panel after review ([17fab8db](https://github.com/Rytass/BPMCore/commit/17fab8db))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.21.0 (2026-11-11)

### 🚀 Features

- **bpm-core-react:** place refused fill values on their fields by path ([0f26687](https://github.com/Rytass/BPMCore/commit/0f26687))
- **bpm-core-client:** expose refused form values on request errors ([3a5d406](https://github.com/Rytass/BPMCore/commit/3a5d406))
- **bpm-core:** return structured form data errors ([27963b9](https://github.com/Rytass/BPMCore/commit/27963b9))
- **shared:** add structured form data issue contract ([827e26d](https://github.com/Rytass/BPMCore/commit/827e26d))
- **client:** add a filterable expense example list built on field filters ([3d624fb](https://github.com/Rytass/BPMCore/commit/3d624fb))
- **react:** filterable toggle in the form builder and list field filters ([e8d58bf](https://github.com/Rytass/BPMCore/commit/e8d58bf))
- **client:** pass field filters and sort to the approval-instance list ([bbfd789](https://github.com/Rytass/BPMCore/commit/bbfd789))
- **workflow-engine:** filter and sort approval instances by form fields ([6e4a98f](https://github.com/Rytass/BPMCore/commit/6e4a98f))
- **template:** refuse to enable a filterable field over conflicting history ([42628b4](https://github.com/Rytass/BPMCore/commit/42628b4))
- **shared:** declare filterable form fields and the field filter contract ([166389e](https://github.com/Rytass/BPMCore/commit/166389e))
- **api:** add a staging notify webhook showcase pushed over SSE ([0cb3ea5](https://github.com/Rytass/BPMCore/commit/0cb3ea5))

### 🩹 Fixes

- **workflow-engine:** keep the row index on a filterable issue whose row is not an object ([04bb60d](https://github.com/Rytass/BPMCore/commit/04bb60d))
- **template:** check a draft update's status before parsing its workflow ([1b683d7](https://github.com/Rytass/BPMCore/commit/1b683d7))
- **bpm-core:** keep filterable issue paths in the documented address form ([8502ef6](https://github.com/Rytass/BPMCore/commit/8502ef6))
- **client:** read form data issues all or nothing ([c0e4281](https://github.com/Rytass/BPMCore/commit/c0e4281))
- **template:** lock the template row before draft writes, forks and composes ([38b41a7](https://github.com/Rytass/BPMCore/commit/38b41a7))
- **bpm-core:** re-check the template under the submit lock and type-check earlier ([5eb4d56](https://github.com/Rytass/BPMCore/commit/5eb4d56))
- **template:** lock the template row before activation toggles and edits ([d4e0010](https://github.com/Rytass/BPMCore/commit/d4e0010))
- **bpm-core:** word the submit-publish race refusal in Chinese ([ef4001a](https://github.com/Rytass/BPMCore/commit/ef4001a))
- **instance-filter:** lock template row around filterable field checks ([05a7bfb](https://github.com/Rytass/BPMCore/commit/05a7bfb))
- **bpm-core:** describe form data rejections by field label in Chinese ([34b0ebc](https://github.com/Rytass/BPMCore/commit/34b0ebc))
- **shared:** name the table, not a column, for a malformed filterable table ([c4b0420](https://github.com/Rytass/BPMCore/commit/c4b0420))
- **shared:** describe filterable value mismatches in Chinese ([afd27a7](https://github.com/Rytass/BPMCore/commit/afd27a7))
- **client:** name data-source values in case titles from the option snapshot ([14ade77](https://github.com/Rytass/BPMCore/commit/14ade77))

### 🔥 Performance

- **template:** read the in-force schema only when a publish has filterable fields ([20fdcfb](https://github.com/Rytass/BPMCore/commit/20fdcfb))
- **template:** scan instances only for fields a publish newly makes filterable ([b18dda2](https://github.com/Rytass/BPMCore/commit/b18dda2))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.20.1 (2026-11-10)

### 🩹 Fixes

- **workflow-graph:** read a multiple-selection "" as unfilled ([298753a](https://github.com/Rytass/BPMCore/commit/298753a))
- **workflow-engine:** fall back on a missing key only when it is the edge's field ([d2c5589](https://github.com/Rytass/BPMCore/commit/d2c5589))
- **workflow-engine:** fall back to structured fields only for an unfilled field ([1f626e0](https://github.com/Rytass/BPMCore/commit/1f626e0))
- **condition:** drop missing-key names after a computed index ([74d8081](https://github.com/Rytass/BPMCore/commit/74d8081))
- **workflow-engine:** cover empty strings and own keys in the structured fallback ([6371342](https://github.com/Rytass/BPMCore/commit/6371342))
- **condition:** echo only names written in the expression in CEL error messages ([098f7d9](https://github.com/Rytass/BPMCore/commit/098f7d9))
- **condition:** keep form and initiator values out of CEL error messages ([36757f4](https://github.com/Rytass/BPMCore/commit/36757f4))
- **workflow-engine:** route designer edges with unfilled fields through the structured evaluator ([a57f10f](https://github.com/Rytass/BPMCore/commit/a57f10f))
- **workflow-graph:** guard designer conditions against absent form keys ([a3d2cb6](https://github.com/Rytass/BPMCore/commit/a3d2cb6))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.20.0 (2026-11-08)

### 🚀 Features

- **workflow-chat:** require a BPM API session for /api/chat ([9906851](https://github.com/Rytass/BPMCore/commit/9906851))
- ⚠️  **form-data-source:** pass a binding's position explicitly and lint NOTIFY expressions ([9987b12](https://github.com/Rytass/BPMCore/commit/9987b12))
- **form-data-source:** bind DataSource and webhook parameters to expressions ([c2b18d3](https://github.com/Rytass/BPMCore/commit/c2b18d3))
- **designer:** write, preview and upgrade expressions in the designer ([ec36bb7](https://github.com/Rytass/BPMCore/commit/ec36bb7))
- **condition:** call registered functions from every evaluation and lint ([0c2a18f](https://github.com/Rytass/BPMCore/commit/0c2a18f))
- **template:** lint expressions against their AST at publish ([61d07f5](https://github.com/Rytass/BPMCore/commit/61d07f5))
- **expression-function:** register host and built-in functions ([f8763b4](https://github.com/Rytass/BPMCore/commit/f8763b4))
- **expression-function:** define the function registry contract ([31e7e16](https://github.com/Rytass/BPMCore/commit/31e7e16))
- **workflow-engine:** evaluate each definition in its expression dialect ([45b15c3](https://github.com/Rytass/BPMCore/commit/45b15c3))
- **delegation:** store the dialect of a rule's scope condition ([acea3d0](https://github.com/Rytass/BPMCore/commit/acea3d0))
- **condition:** evaluate expressions under a budget with sanitized errors ([38ef1f8](https://github.com/Rytass/BPMCore/commit/38ef1f8))

### 🩹 Fixes

- **form-data-source:** take a new pick over an expired EXPRESSION value ([3499115](https://github.com/Rytass/BPMCore/commit/3499115))
- **condition:** check cel-v2 function argument types and log engine warm-up ([0834758](https://github.com/Rytass/BPMCore/commit/0834758))
- **workflow-engine:** send webhooks after the transaction commits ([d74aba6](https://github.com/Rytass/BPMCore/commit/d74aba6))
- **workflow-engine:** bound the work of one dry run ([7afacec](https://github.com/Rytass/BPMCore/commit/7afacec))
- **workflow-engine:** keep transaction reads on one connection ([9bd9ee7](https://github.com/Rytass/BPMCore/commit/9bd9ee7))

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

- **bpm-core:** record the field that holds a form attachment now ([f6920de](https://github.com/Rytass/BPMCore/commit/f6920de))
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
- ⚠️  **bpm-core:** enforce text length and format on submit and fill ([c8ec5b3](https://github.com/Rytass/BPMCore/commit/c8ec5b3))
- **bpm-core:** refuse text formats that cannot be checked ([88635de](https://github.com/Rytass/BPMCore/commit/88635de))
- ⚠️  **bpm-core:** refuse ANY returns outside the applicant and earlier user tasks ([e6d5af0](https://github.com/Rytass/BPMCore/commit/e6d5af0))

### 🩹 Fixes

- **bpm-core:** ask the directory only about delegation rules in scope ([022304e](https://github.com/Rytass/BPMCore/commit/022304e))
- **bpm-core:** hold service-task text writes to the field's rules ([fcde1df](https://github.com/Rytass/BPMCore/commit/fcde1df))
- **bpm-core-react:** check formats off the main thread on the case pages ([58a1a9d](https://github.com/Rytass/BPMCore/commit/58a1a9d))
- **bpm-core:** keep the directory's error out of the delegation refusal ([14ccd0e](https://github.com/Rytass/BPMCore/commit/14ccd0e))
- **bpm-core:** refuse to dispatch when the delegation directory lookup fails ([8ef8a88](https://github.com/Rytass/BPMCore/commit/8ef8a88))
- **bpm-core:** stop waiting for a delegation directory lookup after 5 seconds ([c1473c6](https://github.com/Rytass/BPMCore/commit/c1473c6))
- **shared:** refuse a text pattern whose parentheses close the anchoring early ([330ef06](https://github.com/Rytass/BPMCore/commit/330ef06))
- **bpm-core:** check the type of a text field whose visibleWhen is false ([b256040](https://github.com/Rytass/BPMCore/commit/b256040))
- **bpm-core:** keep the task with the principal when the directory lookup fails ([aacccbe](https://github.com/Rytass/BPMCore/commit/aacccbe))
- **bpm-core:** refuse a table over its row limit before checking its rows ([d22afa7](https://github.com/Rytass/BPMCore/commit/d22afa7))
- **bpm-core:** charge only matching time to the pattern budget ([eddfb07](https://github.com/Rytass/BPMCore/commit/eddfb07))
- **bpm-core:** share one pattern time budget per validation pass ([8f81919](https://github.com/Rytass/BPMCore/commit/8f81919))
- **shared:** refuse every repeated group in a text field pattern ([d0daa77](https://github.com/Rytass/BPMCore/commit/d0daa77))
- **bpm-core:** run text field patterns under a time limit ([327d0a6](https://github.com/Rytass/BPMCore/commit/327d0a6))
- **bpm-core:** check the type of a hidden text field with rules ([1282eea](https://github.com/Rytass/BPMCore/commit/1282eea))
- **bpm-core:** refuse a format on a table column that is not text ([8308db8](https://github.com/Rytass/BPMCore/commit/8308db8))
- **shared:** refuse repeated alternations whose branches can start alike ([5e6e12e](https://github.com/Rytass/BPMCore/commit/5e6e12e))
- **bpm-core:** refuse nested text formats and formats on non-text fields ([471222c](https://github.com/Rytass/BPMCore/commit/471222c))
- **bpm-core:** refuse non-text values and leave approver-filled text to its fill step ([bad4656](https://github.com/Rytass/BPMCore/commit/bad4656))
- **shared:** keep a later stage that loops back out of the return targets ([86c2fd0](https://github.com/Rytass/BPMCore/commit/86c2fd0))
- **bpm-core:** skip delegation rules whose agent has been deactivated ([3434b25](https://github.com/Rytass/BPMCore/commit/3434b25))

### 🔥 Performance

- **bpm-core:** create the pattern test's vm context on its first run ([cbc8633](https://github.com/Rytass/BPMCore/commit/cbc8633))
- **bpm-core:** ask the host directory once per node when resolving delegation ([cb62b00](https://github.com/Rytass/BPMCore/commit/cb62b00))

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

- **bpm-core:** list deactivated members who still hold open tasks ([0ecf8f5](https://github.com/Rytass/BPMCore/commit/0ecf8f5))
- **bpm-core:** record the applicant's comment on a resubmission ([9961470](https://github.com/Rytass/BPMCore/commit/9961470))

### 🩹 Fixes

- **bpm-core:** keep member directory methods bound to their directory ([b5d3c51](https://github.com/Rytass/BPMCore/commit/b5d3c51))
- **bpm-core:** answer empty only when no identity service is registered ([5ba1dd2](https://github.com/Rytass/BPMCore/commit/5ba1dd2))
- **bpm-core:** read deactivated-member holders in one bounded query ([ac107c1](https://github.com/Rytass/BPMCore/commit/ac107c1))
- **bpm-core:** cap the resubmission comment at 2000 characters ([7616e4e](https://github.com/Rytass/BPMCore/commit/7616e4e))
- **bpm-core:** count only asked-about inactive members, sorted by stroke count ([384dbbe](https://github.com/Rytass/BPMCore/commit/384dbbe))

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
- **bpm-core-react:** let the fill node's approver fill in fields on the case page ([9cd9eb2](https://github.com/Rytass/BPMCore/commit/9cd9eb2))
- **bpm-core:** flag tasks whose node lets the approver fill in fields ([57f1d61](https://github.com/Rytass/BPMCore/commit/57f1d61))
- **bpm-core-react:** resolve per-field access for the instance viewer ([7cd040c](https://github.com/Rytass/BPMCore/commit/7cd040c))
- **bpm-core:** adopt fieldAccess node model per ADR 20 ([b25cf71](https://github.com/Rytass/BPMCore/commit/b25cf71))
- **bpm-core-client:** send approver-filled data and keep it off launch and resubmit forms ([a33d7f9](https://github.com/Rytass/BPMCore/commit/a33d7f9))
- **bpm-core:** refuse conditions that read approver-filled fields too early ([5ad995f](https://github.com/Rytass/BPMCore/commit/5ad995f))
- **bpm-core:** refuse form rules that clash with approver-filled fields ([a55253e](https://github.com/Rytass/BPMCore/commit/a55253e))
- **bpm-core:** refuse to publish field permissions the engine cannot honour ([7361a9e](https://github.com/Rytass/BPMCore/commit/7361a9e))
- **bpm-core:** flag task notifications that need the form opened ([77fd492](https://github.com/Rytass/BPMCore/commit/77fd492))
- **bpm-core:** validate approver-filled fields whenever the filling node approves ([3d5ae3d](https://github.com/Rytass/BPMCore/commit/3d5ae3d))
- **bpm-core:** let the filling node write approver-filled fields on approval ([502500c](https://github.com/Rytass/BPMCore/commit/502500c))
- **bpm-core:** keep approver-filled fields out of end-user submissions ([51fe897](https://github.com/Rytass/BPMCore/commit/51fe897))
- **shared:** add field permission helpers for approver-filled fields ([6386b1c](https://github.com/Rytass/BPMCore/commit/6386b1c))

### 🩹 Fixes

- **shared:** read a SET_FORM_FIELD path the way the engine writes it ([3ba2962](https://github.com/Rytass/BPMCore/commit/3ba2962))
- **bpm-core:** order task node summary rows by snapshot position ([091d808](https://github.com/Rytass/BPMCore/commit/091d808))
- **bpm-core:** let the first snapshot node win in task node summaries ([9637f4c](https://github.com/Rytass/BPMCore/commit/9637f4c))
- **bpm-core-react:** send only the fill fields the approver changed ([1250eac](https://github.com/Rytass/BPMCore/commit/1250eac))
- **template:** stop rethrowing designer save and publish errors ([af93e67](https://github.com/Rytass/BPMCore/commit/af93e67))
- **bpm-core-client:** update launch mocks for the template version definition ([452d600](https://github.com/Rytass/BPMCore/commit/452d600))
- **bpm-core:** keep the read-early lint from crashing on malformed drafts ([2fb2c26](https://github.com/Rytass/BPMCore/commit/2fb2c26))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.6 (2026-10-20)

This was a version bump only for bpm-core to align it with other projects, there were no code changes.

## 0.17.5 (2026-10-20)

### ⚠️ Upgrade notes

- **Migration `ActivityLogSeq0000000029000` locks `activity_logs` for its whole run.** It adds `activity_logs.seq` and backfills every existing row in one transaction, holding an ACCESS EXCLUSIVE lock from the `ADD COLUMN` through the backfill, `SET NOT NULL` and the unique index build. Nothing can read or write `activity_logs` meanwhile, and every submit, decision and history read touches it, so on a large table plan the run as downtime in a maintenance window. `lock_timeout` bounds only the wait to take the lock, not how long it is held.
- Run it inside a transaction (the default) and before serving 0.17.5.
- The backfill rewrites every row: leave free disk for roughly another copy of the table plus its WAL, and run `VACUUM (ANALYZE) activity_logs` afterwards.

### 🚀 Features

- **workflow-engine:** record the write order of activity logs ([d3a946a](https://github.com/Rytass/BPMCore/commit/d3a946a))

### 🩹 Fixes

- **organization:** open only the designer's three organization reads ([28b5146](https://github.com/Rytass/BPMCore/commit/28b5146))
- **organization:** let template designers read the organization ([4f76202](https://github.com/Rytass/BPMCore/commit/4f76202))
- **workflow-engine:** read activity logs in write order ([4b9865f](https://github.com/Rytass/BPMCore/commit/4b9865f))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Kai-Chieh Yang

## 0.17.4 (2026-10-19)

### 🚀 Features

- **form:** translate DataSource error copy per language ([787e7a3](https://github.com/Rytass/BPMCore/commit/787e7a3))

### 🩹 Fixes

- **workflow-engine:** route list-valued conditions by their structured fields ([ab2f848](https://github.com/Rytass/BPMCore/commit/ab2f848))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.17.3 (2026-10-19)

### 🚀 Features

- **react:** add a BPM message language provider ([355b15c](https://github.com/Rytass/BPMCore/commit/355b15c))
- **template:** translate publish lint lines per language ([60fa7bc](https://github.com/Rytass/BPMCore/commit/60fa7bc))
- **client:** translate structural publish-lint lines into designer copy ([490339c](https://github.com/Rytass/BPMCore/commit/490339c))

### 🩹 Fixes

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
- **template:** return the id of a deleted category ([784f69e](https://github.com/Rytass/BPMCore/commit/784f69e))

### ❤️ Thank You

- Chia Yu Pai @fantasywind

## 0.17.0 (2026-10-15)

### 🚀 Features

- ⚠️  **workflow-engine:** end SLA-terminated instances as EXPIRED ([7dcca4e](https://github.com/Rytass/BPMCore/commit/7dcca4e))
- **template:** allow lastDecision in edge conditions ([e8b4788](https://github.com/Rytass/BPMCore/commit/e8b4788))
- **workflow-engine:** add administrator in-place task reassignment ([02ce920](https://github.com/Rytass/BPMCore/commit/02ce920))
- **template:** lint blank POSITION fallback position ids ([2a29ece](https://github.com/Rytass/BPMCore/commit/2a29ece))
- **workflow-engine:** resolve POSITION fallbacks to every current holder ([a42bf54](https://github.com/Rytass/BPMCore/commit/a42bf54))
- ⚠️  **organization:** retire org units into a successor unit ([514e0b2](https://github.com/Rytass/BPMCore/commit/514e0b2))

### 🩹 Fixes

- **migrations:** check pg_trgm with the other required extensions ([30a1e58](https://github.com/Rytass/BPMCore/commit/30a1e58))
- **template:** check CEL roots per call site on publish ([868d236](https://github.com/Rytass/BPMCore/commit/868d236))
- **delegation:** check scope condition roots when a rule is saved ([bc8af75](https://github.com/Rytass/BPMCore/commit/bc8af75))
- ⚠️  **delegation:** order rules by priority, higher first ([96cca55](https://github.com/Rytass/BPMCore/commit/96cca55))
- **workflow-engine:** keep the task holder and reject decided targets on group transfer ([515b3c2](https://github.com/Rytass/BPMCore/commit/515b3c2))
- **organization:** keep a continued membership's original end date ([ce1f84f](https://github.com/Rytass/BPMCore/commit/ce1f84f))
- **workflow-engine:** keep a group stage open when a holder transfers ([2cb0a96](https://github.com/Rytass/BPMCore/commit/2cb0a96))
- **workflow-engine:** refuse unknown approver fallback types by name ([15b8d1c](https://github.com/Rytass/BPMCore/commit/15b8d1c))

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

- **workflow-engine:** count only the member's own tasks on the dashboard ([8f12de3](https://github.com/Rytass/BPMCore/commit/8f12de3))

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

- **organization:** read effective dates in a configurable organizationTimeZone ([905982c](https://github.com/Rytass/BPMCore/commit/905982c))
- **forms:** add store-only hidden fields and link display for text fields ([ae38a92](https://github.com/Rytass/BPMCore/commit/ae38a92))
- **workflow-engine:** expose the node name on tasks as nodeLabel ([25b0705](https://github.com/Rytass/BPMCore/commit/25b0705))
- **workflow-engine:** tell the applicant who submitted the document on their behalf ([3a20985](https://github.com/Rytass/BPMCore/commit/3a20985))
- **workflow-engine:** let the member who submitted for the applicant read the instance ([7416df8](https://github.com/Rytass/BPMCore/commit/7416df8))
- **workflow-engine:** keep the member who submitted on someone's behalf out of excluding nodes ([0e02334](https://github.com/Rytass/BPMCore/commit/0e02334))
- **workflow-engine:** add a nullable submitted-by column to approval instances ([06e7c97](https://github.com/Rytass/BPMCore/commit/06e7c97))
- **workflow-engine:** require delegates and transfer targets on manager chains to match the grade they replace ([2cc0432](https://github.com/Rytass/BPMCore/commit/2cc0432))
- **workflow-engine:** let hosts submit and look up instances by business key ([daa7d9d](https://github.com/Rytass/BPMCore/commit/daa7d9d))
- **workflow-engine:** add business_key column with per-template unique index ([cb1b9bf](https://github.com/Rytass/BPMCore/commit/cb1b9bf))
- **designer:** pick approvers from a member field and show readable dry-run assignees ([bc9592e](https://github.com/Rytass/BPMCore/commit/bc9592e))
- **forms:** add a member field type ([0fca8d4](https://github.com/Rytass/BPMCore/commit/0fca8d4))

### 🩹 Fixes

- **template-designer:** name a member-field dry-run assignee by its field label ([465fcc3](https://github.com/Rytass/BPMCore/commit/465fcc3))
- **workflow-engine:** read task node labels from the entity's own table path ([16d6e8e](https://github.com/Rytass/BPMCore/commit/16d6e8e))
- **template-designer:** sample a dry-run member field with a placeholder, not the initiator ([b567e41](https://github.com/Rytass/BPMCore/commit/b567e41))
- **template:** refuse a DYNAMIC_FORM resolver on a member field that can be left empty ([b3a3950](https://github.com/Rytass/BPMCore/commit/b3a3950))
- **workflow-engine:** end a dry-run skip reason with a full stop before the stop reason ([8a855f4](https://github.com/Rytass/BPMCore/commit/8a855f4))
- **organization:** default organizationTimeZone to Asia/Taipei ([cc6b908](https://github.com/Rytass/BPMCore/commit/cc6b908))
- **workflow-engine:** consume the token of a NOTIFY node skipped by its entry condition ([#78](https://github.com/Rytass/BPMCore/issues/78))
- **forms:** keep the new-tab cue out of copied link text ([4fcd8e8](https://github.com/Rytass/BPMCore/commit/4fcd8e8))
- **forms:** harden hidden fields and link display after review ([9ce1f82](https://github.com/Rytass/BPMCore/commit/9ce1f82))
- **workflow-engine:** normalise the ad-hoc task nodeLabel like the list paths ([ded39e9](https://github.com/Rytass/BPMCore/commit/ded39e9))
- **workflow-engine:** bound the submitter name lookup inside the approval transaction ([dbf1d3b](https://github.com/Rytass/BPMCore/commit/dbf1d3b))
- **workflow-engine:** index the submitter column that the sent list now matches ([557f458](https://github.com/Rytass/BPMCore/commit/557f458))
- **workflow-engine:** leave out the refusals of seats the initiator exclusion removes ([959912e](https://github.com/Rytass/BPMCore/commit/959912e))
- **workflow-engine:** keep every refused delegation on record when the dedupe or a kept stored member hides its row ([aad1c8c](https://github.com/Rytass/BPMCore/commit/aad1c8c))
- **workflow-engine:** skip the submitter before choosing the initiator-manager replacement tier ([355373e](https://github.com/Rytass/BPMCore/commit/355373e))
- **workflow-engine:** harden business key lookup and count its length in characters ([844ce82](https://github.com/Rytass/BPMCore/commit/844ce82))
- **forms:** keep member ids out of case titles and check member references on publish ([2b3c9c0](https://github.com/Rytass/BPMCore/commit/2b3c9c0))
- **workflow-engine:** name the fallback problem in the dry-run manager message ([7f571f0](https://github.com/Rytass/BPMCore/commit/7f571f0))
- **workflow-engine:** translate missing org units and finish the dry-run edge cases ([b528aaa](https://github.com/Rytass/BPMCore/commit/b528aaa))
- **workflow-engine:** reject malformed member values on submit ([f13113e](https://github.com/Rytass/BPMCore/commit/f13113e))
- **workflow-engine:** say 通知對象 for notify recipients ([226dbda](https://github.com/Rytass/BPMCore/commit/226dbda))
- **workflow-engine:** name the node and the org in approver-resolution errors and keep the dry run going ([f45bfaf](https://github.com/Rytass/BPMCore/commit/f45bfaf))

### 🔥 Performance

- **workflow-engine:** batch the grade lookups of a manager-chain node's delegations ([99ae382](https://github.com/Rytass/BPMCore/commit/99ae382))
- **workflow-engine:** read task node labels in Postgres instead of loading whole snapshots ([65bbbe1](https://github.com/Rytass/BPMCore/commit/65bbbe1))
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

- **workflow-engine:** reopen for the requester across a sequential transfer and align the sequential-origin check ([d657320](https://github.com/Rytass/BPMCore/commit/d657320))
- **workflow-engine:** reopen a rejected pre-approval for its requester on sequential tasks ([2cf8004](https://github.com/Rytass/BPMCore/commit/2cf8004))
- **designer:** show the signing order and turn hand-offs in the instance timeline ([7ade44a](https://github.com/Rytass/BPMCore/commit/7ade44a))
- **workflow-engine:** re-delegate on activation, anchor the SLA warning and give consumers a turn signal ([f50c781](https://github.com/Rytass/BPMCore/commit/f50c781))
- **workflow-engine:** follow a transfer when a pre-approval points at a transferred task ([5132a80](https://github.com/Rytass/BPMCore/commit/5132a80))
- **workflow-engine:** pin the initiator-manager fallback and treat a null exclusion as off ([6402e54](https://github.com/Rytass/BPMCore/commit/6402e54))
- **workflow-engine:** filter the initiator before dedupe and keep exclusion nodes completable ([5a6570a](https://github.com/Rytass/BPMCore/commit/5a6570a))
- **workflow-engine:** let ORG_MANAGER_CHAIN climb past unit heads under org-unit rules ([5baa2e6](https://github.com/Rytass/BPMCore/commit/5baa2e6))
- **workflow-engine:** scope the transfer re-point to pre-approvals on the origin node ([70d99d7](https://github.com/Rytass/BPMCore/commit/70d99d7))
- **workflow-engine:** move open pre-approvals to the new holder on transfer ([685a387](https://github.com/Rytass/BPMCore/commit/685a387))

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
- **client:** add webhook endpoint administration API ([0fa9c2a](https://github.com/Rytass/BPMCore/commit/0fa9c2a))
- **workflow-webhook:** manage notify webhook endpoints in the database ([63e2f95](https://github.com/Rytass/BPMCore/commit/63e2f95))
- **client:** add the webhook endpoint catalog query ([9e2c927](https://github.com/Rytass/BPMCore/commit/9e2c927))
- **instance-detail:** show webhook deliveries to administrators ([4e1e3c1](https://github.com/Rytass/BPMCore/commit/4e1e3c1))
- **client:** add webhook delivery listing and retry ([89387ae](https://github.com/Rytass/BPMCore/commit/89387ae))
- **workflow-webhook:** let administrators inspect and retry deliveries ([4a6128b](https://github.com/Rytass/BPMCore/commit/4a6128b))
- **workflow-webhook:** deliver notify webhooks through a transactional outbox ([cbb277f](https://github.com/Rytass/BPMCore/commit/cbb277f))
- **template:** check webhook endpoints and bindings before publishing ([8c40553](https://github.com/Rytass/BPMCore/commit/8c40553))
- **bpm:** wire the webhook endpoint registry into BPMRootModule ([0009643](https://github.com/Rytass/BPMCore/commit/0009643))
- **workflow-webhook:** add the endpoint registry, catalog and allowlist ([82afe97](https://github.com/Rytass/BPMCore/commit/82afe97))
- **template:** lint notify webhooks when publishing a template ([b6f75ec](https://github.com/Rytass/BPMCore/commit/b6f75ec))
- **workflow:** add the notify webhook contract to the shared lib ([e240632](https://github.com/Rytass/BPMCore/commit/e240632))
- **bpm:** make every BPMRootModule option optional and async-loadable ([0966edb](https://github.com/Rytass/BPMCore/commit/0966edb))
- **workflow:** make a multi-person ad-hoc countersign need everyone ([f13e227](https://github.com/Rytass/BPMCore/commit/f13e227))

### 🩹 Fixes

- **workflow-engine:** end dry-run branches at notify nodes ([6850920](https://github.com/Rytass/BPMCore/commit/6850920))
- **workflow-webhook:** harden the P1 catalog after independent review ([0ea9790](https://github.com/Rytass/BPMCore/commit/0ea9790))
- **workflow-engine:** let a webhook-only notify node run ([2e2813a](https://github.com/Rytass/BPMCore/commit/2e2813a))
- **workflow:** let the engine pick its service task dispatcher ([21bcde4](https://github.com/Rytass/BPMCore/commit/21bcde4))
- **workflow:** keep a cast vote visible while the countersign waits ([a2a6f21](https://github.com/Rytass/BPMCore/commit/a2a6f21))
- **workflow:** drop a task from the inbox once that member has decided it ([187d38d](https://github.com/Rytass/BPMCore/commit/187d38d))
- **workflow:** guard the completion against an active task too ([3ae69e7](https://github.com/Rytass/BPMCore/commit/3ae69e7))
- **workflow:** stop an end node completing the case twice ([e4b1931](https://github.com/Rytass/BPMCore/commit/e4b1931))
- **workflow:** report the state a submit actually committed ([67da905](https://github.com/Rytass/BPMCore/commit/67da905))
- **notification:** hand back an entity from the preference mutation ([3a9ab2c](https://github.com/Rytass/BPMCore/commit/3a9ab2c))
- **delegation:** hand back an entity from the rule mutations ([02acc1b](https://github.com/Rytass/BPMCore/commit/02acc1b))
- **workflow:** keep cancelled rows as entities so their GraphQL getters resolve ([746fdb3](https://github.com/Rytass/BPMCore/commit/746fdb3))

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
- **identity:** let a host turn off the identity GraphQL queries ([33630f8](https://github.com/Rytass/BPMCore/commit/33630f8))

### 🩹 Fixes

- **migrations:** stop dropping extensions this migration may not have created ([88256d1](https://github.com/Rytass/BPMCore/commit/88256d1))
- **condition:** name the Node version when cel-js cannot be required ([2691e63](https://github.com/Rytass/BPMCore/commit/2691e63))
- **bpm-auth:** list only real GraphQL handlers, and keep symbol metadata keys ([9cc4593](https://github.com/Rytass/BPMCore/commit/9cc4593))
- ⚠️  **attachment:** refuse to sign production attachment URLs with the public dev key ([c40ce67](https://github.com/Rytass/BPMCore/commit/c40ce67))
- **migrations:** explain what to do when CREATE EXTENSION is denied ([a0c9c38](https://github.com/Rytass/BPMCore/commit/a0c9c38))
- **condition:** load cel-js on first use, not on import ([e2a64c9](https://github.com/Rytass/BPMCore/commit/e2a64c9))
- **template:** let UpdateApprovalTemplateInput say "keep the category" ([c11c248](https://github.com/Rytass/BPMCore/commit/c11c248))
- **organization:** let update inputs say "leave this alone", and allow deleting a position ([e09e012](https://github.com/Rytass/BPMCore/commit/e09e012))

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

- **form:** wire cell-level DataSources through the client and renderer ([c7561ad](https://github.com/Rytass/BPMCore/commit/c7561ad))
- **form:** resolve table column DataSources per cell ([ca40a4c](https://github.com/Rytass/BPMCore/commit/ca40a4c))
- **form:** add table column factories and row-scoped binding rename ([0c8c07d](https://github.com/Rytass/BPMCore/commit/0c8c07d))
- **form:** validate and seed table values in the renderer helpers ([5c7edab](https://github.com/Rytass/BPMCore/commit/5c7edab))
- **template:** reject published conditions that address table internals ([04d74e3](https://github.com/Rytass/BPMCore/commit/04d74e3))
- **form:** validate submitted table form data ([69036d1](https://github.com/Rytass/BPMCore/commit/69036d1))
- **form:** lint table field structure before publishing ([d9e95ee](https://github.com/Rytass/BPMCore/commit/d9e95ee))
- **condition:** compile table emptiness from the row count ([624c96d](https://github.com/Rytass/BPMCore/commit/624c96d))
- **form:** add table field definitions to the shared contract ([5f97165](https://github.com/Rytass/BPMCore/commit/5f97165))

### 🩹 Fixes

- **form:** keep a table's row indexes stable past a malformed row ([21d5a57](https://github.com/Rytass/BPMCore/commit/21d5a57))
- **form:** read required DataSource parameters as own properties ([a5895a7](https://github.com/Rytass/BPMCore/commit/a5895a7))
- **form:** report a table column's binding lint as an actionable binding error ([ed4fed2](https://github.com/Rytass/BPMCore/commit/ed4fed2))
- **condition:** never match an edge value comparison against row records ([58b4194](https://github.com/Rytass/BPMCore/commit/58b4194))
- **workflow:** no-op indexed set-form-field paths and read cells as own properties ([952b7bf](https://github.com/Rytass/BPMCore/commit/952b7bf))
- **template:** close the whitespace gap in the table-internals condition lint ([6d15d07](https://github.com/Rytass/BPMCore/commit/6d15d07))
- **condition:** keep table values from deciding form conditions ([894ef00](https://github.com/Rytass/BPMCore/commit/894ef00))
- **workflow:** stop nested form writes from replacing a non-record value ([336951c](https://github.com/Rytass/BPMCore/commit/336951c))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5 (1M context)

## 0.11.0 (2026-08-18)

### 🚀 Features

- **notification:** bound delivery dispatch with a timeout ([d8115f0](https://github.com/Rytass/BPMCore/commit/d8115f0))

### 🩹 Fixes

- **notification:** read claimed ids from the UPDATE result pair ([2fe6e44](https://github.com/Rytass/BPMCore/commit/2fe6e44))
- **notification:** move nodemailer to ^9.0.1 ([e094738](https://github.com/Rytass/BPMCore/commit/e094738))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5

## 0.10.0 (2026-08-18)

### 🚀 Features

- **form-data-source:** add read-only resolve queries and dependency-wait signals ([e8d9b78](https://github.com/Rytass/BPMCore/commit/e8d9b78))
- **template:** let hosts observe changes and refuse deactivated publishes ([3882dc2](https://github.com/Rytass/BPMCore/commit/3882dc2))
- **notification:** honour recipient preferences instead of dropping rows ([576b8c4](https://github.com/Rytass/BPMCore/commit/576b8c4))

### 🩹 Fixes

- **attachment:** widen the insecure-secret warning and reject blank tokens ([894b7ea](https://github.com/Rytass/BPMCore/commit/894b7ea))
- **api:** accept full-size uploads and report oversized ones as 413 ([3b12d61](https://github.com/Rytass/BPMCore/commit/3b12d61))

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
- **template:** block publishing a deadlocked quorum node ([89ab6a2](https://github.com/Rytass/BPMCore/commit/89ab6a2))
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

### 🚀 Features

- **bpm-core:** lint the new SLA and return-behaviour node fields ([f10c0bb](https://github.com/Rytass/BPMCore/commit/f10c0bb))
- **bpm-core:** enforce required return comments ([6cb288f](https://github.com/Rytass/BPMCore/commit/6cb288f))
- **bpm-core:** resolve task SLA due dates through a host business calendar ([3cb9d4d](https://github.com/Rytass/BPMCore/commit/3cb9d4d))

### 🩹 Fixes

- **bpm-core:** stop SLA escalation from walking the whole management chain ([f7e4669](https://github.com/Rytass/BPMCore/commit/f7e4669))

### ❤️ Thank You

- Chia Yu Pai @fantasywind
- Claude Opus 5 (1M context)

# Changelog

All notable changes to `@rytass/bpm-core-nestjs-module` are documented in this
file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

### Added

- Form schema parsing now supports additive versioned option-source references
  and structural lint for bindings, dependency cycles, and dynamic defaults.
- Added `FORM_DATA_SOURCE_VALUE_NOT_RESOLVED` so a submitted value that is no
  longer selectable is reported separately from a provider contract breach.
- Added the host-provided versioned DataSource registry contract, guarded
  GraphQL catalog/preview/runtime queries, provider limits, and stable error
  codes for dynamic form options.
- Added server-side dynamic option resolution for submit/resubmit, persisted
  option-label snapshots, optimistic revision protection around resubmit, and
  the reversible `form_data_option_snapshot` migration.
- Resubmit mutations now return the refreshed persisted instance after dynamic
  option resolution and workflow processing, keeping GraphQL JSON accessors in
  sync with the committed form data and option snapshot.
- GraphQL DataSource input DTOs now carry explicit validation metadata so hosts
  using `ValidationPipe({ forbidUnknownValues: true })` can call preview/runtime
  option queries without bypassing input validation.
- Added the read-only `resolveFormFieldOptions` (authenticated) and
  `previewResolveFormFieldOptions` (designer-only) queries returning
  `BPMFormDataSourceResolveResult`. They confirm already-selected values and
  report the ones the source can no longer account for in `unresolvedValues`
  instead of throwing, so a renderer can mark dead options individually. The
  authoritative submit/resubmit resolve is unchanged and stays all-or-nothing.
- Both option results now carry `waitingForFieldKeys`. When a required parameter
  has no value the service returns that field-key list and makes no provider
  call, rather than raising an error the caller cannot act on — the browser
  never receives the descriptor, so it cannot tell a required parameter from an
  optional one on its own.

### Changed

- Binding, descriptor, and provider-result validation moved into one internal
  `form-data-source.validation.ts` shared by the query service and the
  submit-time value resolver. The two former copies had drifted: a non-finite
  number such as `1e999` passed a search and was only rejected at submit.
- Submit-time provider calls are now bounded to 4 concurrent requests, so a form
  with many dynamic fields does not turn a single submit into a burst against
  the host's upstream systems.
- Every browser-controlled DataSource GraphQL input field now carries a
  `@MaxLength` bound and reports an over-long input with the stable
  `FORM_DATA_SOURCE_INVALID_BINDING` code instead of a class-validator sentence
  describing the limits.
- A snapshot whose recorded `revalidationPolicy` is `ALWAYS` is no longer reused
  when its source has left the registry; only non-`ALWAYS` snapshots (including
  older ones written before the field existed) keep the previous reuse
  behaviour.

Releases are managed by [`nx release`](https://nx.dev/recipes/nx-release) with
Conventional Commits — see `nx.json` for the release config.

## 0.6.0 — 2026-08-04

### Added

- **Opt-in org-unit depth filtering for manager resolution.** The
  `ORG_MANAGER` and `ORG_UNIT_MANAGER` approver resolvers now accept an
  optional `preferClosestOrgUnit: boolean` flag. When enabled, the engine
  keeps only the deepest org-unit-level manager rules on the winning
  priority tier — ancestor catch-all rules (e.g. a company-wide fallback)
  no longer join the approver list. Sibling org units at the same depth
  are still preserved so multi-manager steps continue to work. Depth is
  derived from the org unit `path` ltree (segment count).

### Fixed

- **Rolling back to an archived version now honours the registry gate.**
  `rollbackFormDefinitionVersion` republished an archived form without checking
  the host registry, so a version referencing a source the host had dropped
  could become current again.
- **An illegal empty value no longer counts as "cleared".** `''` clears a
  single-select and `[]` clears a multiple one; the mismatched shapes are
  rejected instead of persisting a value the primitive contract forbids.
- **A corrupt instance form snapshot returns a controlled error.** Snapshot
  readers dereferenced field entries, so `fields: [null]` raised a `TypeError`
  out of submit/resubmit; such a snapshot is now rejected as invalid.
- **A `SET_FORM_FIELD` service task no longer leaves a wrong option label.**
  Writing into a DataSource-backed field kept the previous option snapshot, so
  instance history rendered the old label next to the new value. The snapshot
  for that field is now dropped (the raw value is shown instead) and the
  activity log records which field was cleared. The service task runs inside the
  write transaction, so re-resolving through the host provider there would
  breach the ADR's transaction boundary.
- **Clearing a dynamic option now removes its snapshot on resubmit.** A host
  without a registry kept the old label for a field the user had emptied. An
  empty array only clears a `multiple` field; on a single-select it stays an
  illegal value instead of silently dropping the snapshot.
- **A binding-only preview failure now reports `FORM_DATA_SOURCE_INVALID_BINDING`.**
  Binding lint lines stay prose because they quote a host-chosen parameter name,
  so they carried no code and the preview fell back to `INVALID_DESCRIPTOR` —
  telling the designer to contact an administrator about a binding they could
  fix themselves. The code is now derived from the line shape.
- **The preview error code now follows the first lint error.** It was picked by
  scanning the error-code list for a substring match, so the reported code
  depended on enum declaration order and would misfire once one code became a
  substring of another. It is now read only from the code-bearing lint shape
  `<path>.dataSource <CODE>`, so prose such as an unbound parameter whose name
  looks like a code is no longer reported as that code.
- **Publish lint no longer mislabels an unregistered DataSource key.** A key the
  host never registered reported `FORM_DATA_SOURCE_VERSION_MISSING`, telling
  designers to pick another version of a source that no longer exists. It now
  reports `FORM_DATA_SOURCE_MISSING`, matching the runtime query path, and an
  unsupported bounded control is reported once instead of twice.
- **A host without a DataSource registry can no longer publish or submit
  dynamic option fields — but drafts stay editable.** The registry check runs
  only where a published version is produced, so a draft that references an
  unavailable source is still saved verbatim, as the ADR requires. Both the publish lint and the submit/resubmit
  resolution degraded to no-ops when no registry was provided, so a
  DataSource-backed value could reach the database with nothing able to
  validate it. Both paths now fail with `FORM_DATA_SOURCE_MISSING`; static
  forms are unaffected.
- **`initiatorMemberId` is no longer a required GraphQL input.** Submit and
  resubmit inputs demanded a value the resolver always replaced with the
  authenticated member id. The field is now optional and deprecated; the engine
  still requires the server-derived id.
- **Manager resolution priority now respected.**
  `resolveManagerResolutionCandidates` previously returned every active
  resolution regardless of priority. Now it keeps only the top-priority
  tier (matching `OrganizationService.resolveManagerMemberId` which
  already picks `active[0]`), so a low-priority company-wide catch-all
  rule no longer appends its manager to every member's approver list.
- **Top-level `managerMemberId` fallback restored when `customFields` is
  an empty object.** `readManagerMemberIdFromInitiatorSnapshot` previously
  short-circuited to `undefined` as soon as `customFields` was any object
  (including `{}`), preventing the top-level `managerMemberId` fallback
  from ever executing. Now it only takes the `customFields` branch when
  `customFields.managerMemberId` is actually present.

### Changed

- Peer dependency `@rytass/bpm-core-shared` now requires ^0.6.0.
- `readOrgUnitAndAncestorIds` refactored to `readOrgUnitAndAncestors`
  (returns full `OrgUnitEntity[]` instead of just IDs) so callers can
  compute depth maps without duplicate DB queries.

## 0.5.1 — 2026-07-06

### Fixed

- **Broken 0.5.0 tarball.** 0.5.0 was published from the project source root, so
  the npm tarball shipped only TypeScript sources (`src/*.ts`, tsconfig, jest
  config) with no compiled `.js`/`.d.ts`, while `main`/`exports` point at
  `./src/index.js` — downstream installs failed with webpack
  `Module not found` and NestJS `require` errors. 0.5.1 is republished from the
  build output (`dist/libs/bpm-core`), which contains the compiled `.js` +
  `.d.ts` and a `generatePackageJson` manifest.

### Changed

- Configured the `nx-release-publish` target with
  `packageRoot: dist/libs/bpm-core` so `nx release publish` always publishes the
  build artifacts instead of the source root, preventing a recurrence. No API or
  runtime source changes from 0.5.0.

## 0.5.0 — 2026-07-06

### Added

- Optional `searchPaged(searchText, { page, pageSize })` on `BPMMemberResolver`
  (returning `{ items, total }`) and the matching optional `searchMembersPaged`
  on `BPMMemberBaseDirectory`. When a host implements it, BPM delegates
  pagination and total counting to the host's source (e.g. DB `LIMIT/OFFSET` +
  `COUNT`) instead of pulling everything through the ~50-cap member-picker
  `search` and paginating in memory. New exported types `BPMMemberSearchPage`,
  `BPMMemberSearchPageOptions`, and `BPMMemberBaseSearchPage`.

### Changed

- `searchMembers` and `memberCount` (via `IdentityService`) now detect the new
  `searchPaged` capability: present → real paged delegation with an accurate
  total and per-id `member_metadata_cache` backfill of the returned page;
  absent → the pre-0.5.0 `search`-and-slice-in-memory path, unchanged. The
  `search?` contract is clarified as member-picker-only (~50 matches, not
  paginated).
- Peer dependency `@rytass/bpm-core-shared` now requires ^0.5.0.

> Behavior note: hosts that have **not** implemented `searchMembersPaged` still
> see the admin members list (`admin/users`) capped by whatever their `search()`
> returns (~50 rows) with a matching total. Implement `searchMembersPaged` to
> page a larger directory and report the true total.

## 0.4.0 — 2026-07-02

### Added

- `all` option on `listOrgUnits` and the `orgUnits` GraphQL query that bypasses
  pagination and returns the complete list, giving org tree / full-scan
  consumers an explicit entry instead of relying on the implicit
  "omit `pageSize` = return everything" behavior.

### Changed

- Oversized `pageSize` values are now clamped against a named `MAX_PAGE_SIZE`
  constant and a warning is logged, so requests above the cap are clamped
  loudly rather than silently truncated. Existing pagination behavior is
  otherwise unchanged.
- Peer dependency `@rytass/bpm-core-shared` now requires ^0.4.0.

## 0.3.0 — 2026-06-06

### Added

- **Ad-hoc directives** — stage approvers can attach instance-scoped
  directives that never modify the workflow template:
  - `COUNTERSIGN` (臨時會簽): a parallel ad-hoc task joins the next user
    task; the token only advances once every task on that stage is
    approved.
  - `PRE_APPROVAL` (臨時加簽): a blocking ad-hoc task on the current stage
    with configurable rejection behavior (`REJECT_INSTANCE` /
    `RETURN_TO_ORIGIN`).
  - `STAGE_NOTIFY` / `COMPLETION_NOTIFY`: notify members, positions, org
    units, or webhooks when the stage ends (any outcome) or the instance
    reaches a terminal state.
- GraphQL surface: mutations `requestAdhocCountersign`,
  `requestAdhocPreApproval`, `configureAdhocStageNotification`,
  `configureAdhocCompletionNotification`, `cancelAdhocDirective`; query
  `adhocDirectives(instanceId)`. Countersign / pre-approval are gated by
  the node's `allowAddSigner` flag.
- `AdhocDirectiveEntity` (`task_adhoc_directives`) plus ad-hoc columns on
  `tasks`, created by migration `AdhocDirectives0000000017000` (included
  in `BPM_CORE_MIGRATIONS`). Run migrations before serving traffic.
- Notification recipients of ad-hoc directives gain read access to the
  instance they were notified about.
- `NotificationService.createAdhocWorkflowNotifications` for ad-hoc
  directive delivery.

### Changed

- `rejectInstance` now consumes open runtime state (open tokens and tasks,
  including parallel branches and ad-hoc tasks) and supersedes lingering
  actionable notifications, matching the cancel path.

## 0.2.0 — 2026-06-04

### Breaking

- **`forkFormDefinition` is removed** from `FormService` and from the
  GraphQL schema. Form definitions no longer keep a DRAFT version in
  parallel with a published one: before the first publish the single
  draft is updated in place; after publishing, every save publishes a
  brand-new version directly. Callers that previously chained
  `forkFormDefinition` → `updateFormDefinitionDraft` →
  `publishFormDefinitionVersion` should call the new
  `publishFormDefinitionContent` mutation instead.
- **Parallel drafts are archived by migration.** Migration
  `ArchiveParallelFormDrafts0000000016000` marks every DRAFT version
  whose definition already has a published current version as
  `ARCHIVED`. Their content is preserved in the version history but is
  no longer editable.
- **`updateFormDefinitionDraft` is now only valid before the first
  publish.** It still rejects non-DRAFT versions with a 409, and after
  this release a published definition never has a DRAFT version to
  update.

### Added

- **`publishFormDefinitionContent(input, publishedByMemberId?, manager?)`**
  (service + GraphQL mutation + `PublishFormDefinitionContentInput`):
  publishes the given schema/uiSchema as the current version atomically.
  Before the first publish it updates the in-place draft and publishes
  it; afterwards it creates and publishes a brand-new version
  (version + 1). Content identical to the current published version is
  a no-op that returns the current version.
- **`composeApprovalTemplateWithForm`** (service + GraphQL mutation +
  `ComposeApprovalTemplateWithFormInput` / result object): creates or
  updates a form definition and an approval template draft in one
  transaction, optionally publishing both. Published forms bind through
  `publishFormDefinitionContent`; never-published forms keep their
  in-place draft until publish.
- **Notification resolution lifecycle.** Actionable task notifications
  (`TASK_ASSIGNED` / `TASK_TRANSFERRED`) now carry a
  `resolution` (`APPROVED` / `REJECTED` / `RETURNED` / `TRANSFERRED` /
  `SUPERSEDED`) and `resolvedAt`. The workflow engine resolves them on
  task decisions and transfers (`NotificationService.resolveTaskNotifications`),
  and migration `BackfillStaleNotificationResolution0000000015000`
  backfills rows created before the wiring existed.
- **Legacy migration-name reconciliation.**
  `reconcileLegacyMigrationNames(dataSource)` renames stale rows in the
  TypeORM migrations table on boot so renumbered migration classes are
  not re-run against existing databases.
- Migrations `0000000014000-notification-resolution`,
  `0000000015000-backfill-stale-notification-resolution`, and
  `0000000016000-archive-parallel-form-drafts` — `BPM_CORE_MIGRATIONS`
  now lists 17 classes.

### Why a minor

Removes `forkFormDefinition` and retires the parallel-draft model —
breaking under 0.x SemVer conventions (0.1.x → 0.2.0).

## 0.1.10 — 2026-05-28

### Documentation

- **Pattern A response status contract table** added — explicit success
  / auth-fail / validation-fail HTTP status codes for `/auth/login`,
  `/auth/me`, `/auth/logout`. Also notes that `roles` and `permissions`
  must be arrays (not `null`/`undefined`), and shows the
  `projectMemberToApiMember` skeleton mapping `ApiMember.email: string`
  (not `string | null`).
- **"Concrete wiring" snippet** for the recommended same-database
  separate-schema option B: dual `TypeOrmModule.forRootAsync` with
  `name: 'bpm'` so the host's existing connection and BPM's stay
  isolated. Also shows handing `typeormConnectionName: 'bpm'` to
  `BPMRootModule.forRootAsync`.
- **`createBPMMemberBaseResolverProvider<HostMember>` generic** added
  to the README example with a callout about why omitting it causes
  TS to infer `unknown`.
- "Current version" line refreshed to `0.1.10`.

### Why a patch

Documentation only.

## 0.1.9 — 2026-05-28

### Documentation

- **README "Machine-to-machine authentication" section** added under
  Auth Context. Documents three patterns for server-side scripts (org
  seeds, cron workers, integration tests) to authenticate against BPM:
  (1) service member + login flow with cookie-jar fetch (recommended),
  (2) service token header for hosts that issue long-lived JWTs,
  (3) direct cookie injection for testing only.
- **README "Coexisting with a host's existing `<AuthProvider>`"** added
  under Auth Context. Explains that BPM's React provider is a separate
  context safe to nest under a host provider, with three rules of
  thumb (scope to sub-tree, share cookie jar same-origin, don't
  double-wrap `<AuthProvider>` directly).

### Why a patch

Documentation only.

## 0.1.8 — 2026-05-28

### Documentation

- **Casbin example BPMAuthContext shape corrected.** The 0.1.6/0.1.7
  example returned `{ memberId, email, name, roles, permissions,
  metadata }` — the actual `BPMAuthContext` interface is
  `{ memberId, roles, permissions, metadata }` (no `email`, no `name`).
  Example now stashes display data inside `metadata`, with an explicit
  callout that name/email reach resolvers through `BPMMemberResolver`
  instead.
- **`createPosition` / `updatePosition` / `createMembership` /
  `updateMembership` / `createManagerResolution` exact signatures
  added** to the org Worked Example section. The 0.1.7 README only
  listed function names; downstream developers were guessing input
  shapes (e.g. mandatory `level` and `metadataJson` on positions).
- **`metadataJson` write-only clarification.** The "host-FK stash"
  rule was misleading: `metadataJson` is accepted by every mutation
  but the records returned by `readOrganizationDashboard` do NOT
  surface a `metadata` field. Updated to "always reconcile by `code`;
  treat `metadataJson` as audit/debugging breadcrumb, not a live FK
  pointer."

### Why a patch

Documentation only. No source change.

## 0.1.7 — 2026-05-28

### Documentation

- **README "Bring-your-own-host-auth" recipe** added under Auth
  Context. Documents the `ApiMember` JSON shape, the expected status
  codes for `/auth/login`, `/auth/me`, `/auth/logout`, and two
  integration patterns: (A) extend the host API with `/auth/*`
  controllers that emit `ApiMember` (recommended for member-base
  hosts), or (B) run a thin wrapper host on a separate subdomain.
- **README "Sharing a Postgres cluster with the host"** added under
  Database Setup. Compares same-schema / separate-schema / separate-DB
  trade-offs, recommends separate-schema, clarifies Vault path
  isolation between host and BPM.
- **`commitOrgUnitTreeDraft` signature corrected** in the Worked
  Example listing — previously `{ baseUpdatedAt, draft }` (incorrect),
  now `{ moves: { id, parentId, baseUpdatedAt }[] }` matching the
  actual export.
- **`OrgUnitType` literal case corrected** in the README's example
  comment — previously `'COMPANY' | 'DIVISION' | ...`, now `'company'
  | 'division' | ...`. (See `@rytass/bpm-core-shared@0.1.7` for the
  actual TS type change.)
- **"Positions are intentionally not deletable" note** added to the
  Organization mirror pattern. Explains why no `deletePosition`
  mutation exists and how to retire a position safely.
- **README "Package Status" current-version line refreshed** to
  `0.1.7`.

### Why a patch

Documentation-only. No public API change beyond what
`@rytass/bpm-core-shared@0.1.7` ships.

## 0.1.6 — 2026-05-28

### Added

- **`MemberNotFoundException`** is now exported from the root barrel
  (and `/identity` subpath). The `BPMMemberResolver.resolve` JSDoc has
  referenced this class for two releases without actually shipping it;
  hosts can now `throw new MemberNotFoundException(memberId)` directly.

### Documentation

- **README "Mapping from a host RBAC system (e.g. Casbin)"**: worked
  example showing how to project a host's grouping policy
  (`enforcer.getRolesForUser(memberId)`) into BPM's exact-string role
  literals inside `authContextFactory`.
- **README "Cross-origin authentication"** under Attachment Storage:
  documents that signed URLs carry auth inside the URL (not via cookie),
  what the TTL controls, and the production-grade defenses on top.
- **README "Disabling the `/auth/test-members` endpoint in production"**:
  clarifies that the endpoint is wrapper-host-owned (BPM does not
  register it) and that the React client degrades gracefully when the
  endpoint is absent.
- **README Worked Example rewritten** to call the actual published
  `@rytass/bpm-core-client/organization` exports
  (`readOrganizationDashboard`, flat-input `createOrgUnit` /
  `updateOrgUnit`) — the 0.1.5 example called functions that didn't
  exist. Adds an "Atomicity caveat" note clarifying that only
  `commitOrgUnitTreeDraft` is transactional; sequential
  `createMembership` calls are independent.

### Why a patch

`MemberNotFoundException` is purely additive. Other changes are docs.

## 0.1.5 — 2026-05-28

### Documentation

- **Identity contract clarifications.** `BPMMemberResolver.resolve` JSDoc
  now states the unknown-id contract explicitly (throw
  `MemberNotFoundException`); `resolveMany` documents the diverging
  partial-success contract (omit unknown ids from the returned `Map`).
  Both methods cross-link `identityMemberMetadataCacheTtlMs`
  (default 5 min) so consumers know BPM caches their resolver responses.
- **`BPMRootModule` JSDoc dangling refs removed.** The previous
  references to `docs/10-bpm-embedding-auth.md` and
  `docs/11-consumer-quickstart.md` (files that never shipped) are now
  inline pointers to the README sections.
- **New "Organization data ownership" README section.** Documents that
  BPM is authoritative for `org_units`, `positions`, `memberships`, and
  `manager_resolutions` (no host-injectable resolver pattern, unlike
  members), the rationale (approver-routing / tree-diff hot path), the
  mirror pattern using `OrgUnit.code` as the natural key and the
  `metadata` JSON for host foreign-keys, and an idempotent worked
  example using only `@rytass/bpm-core-client/organization` exports.

### Why a patch

No public type signatures change. JSDoc + README only.

## 0.1.4 — 2026-05-27

### Fixed

- **Re-publish of the 0.1.3 release.** The 0.1.3 tarball was inadvertently
  published from `libs/bpm-core/` instead of from `dist/libs/bpm-core/`,
  shipping only TypeScript sources with `main: "./src/index.js"` pointing
  at non-existent files. 0.1.3 has been **deprecated on npm**. The
  publish procedure (`docs/api-reference.md` Publish Procedure section
  and `tools/publish/finalize-dist-package.mjs` header) now codifies the
  correct flow: `nx build` → `finalize-dist-package.mjs` →
  `cd dist/libs/<pkg> && npm publish`.

### Documentation

- Publish-procedure-from-dist section added to `docs/api-reference.md`.
- `tools/publish/finalize-dist-package.mjs` header warning expanded.

## 0.1.3 — 2026-05-27 (deprecated on npm)

**DO NOT INSTALL — broken release.** Published from source dir instead
of dist dir; tarball contains only `.ts` files. Use 0.1.4 or newer.

## 0.1.2 — 2026-05-27

### Fixed

- **First migration class-name suffix collision with TypeORM timestamp
  validation.** `EnablePostgresExtensions0000000000000` from 0.1.1
  parsed to a JavaScript timestamp of `0`, which TypeORM 0.3's
  `MigrationExecutor.getMigrations()` rejects with
  `migration name is wrong. Migration class name should have a JavaScript
  timestamp appended.` (the check is `!timestamp || isNaN(timestamp)`).
  Renamed to `EnablePostgresExtensions0000000000001` (timestamp `1`).
  The file was also renamed
  `0000000000000-enable-postgres-extensions.ts` →
  `0000000000001-enable-postgres-extensions.ts` so file ordering still
  matches class ordering.

  Consumers on 0.1.0 / 0.1.1 should upgrade directly to 0.1.2.

## 0.1.1 — 2026-05-27

### Fixed

- **Migration class-name suffix consistency.** Seven migrations
  (`EnablePostgresExtensions`, `IdentityOrganizationFoundation`,
  `FormBuilderFoundation`, `ApprovalTemplateFoundation`,
  `WorkflowEngineFoundation`, `ApprovalTemplateCategories`,
  `TaskCandidates`) previously used 13-digit date suffixes
  (`...2026050404000`) while the remaining seven used sequence suffixes
  (`...0000000005000`). TypeORM's `MigrationExecutor` sorts by the
  trailing numeric tail of the class name, so date-suffixed migrations
  ran AFTER sequence-suffixed ones — producing
  `relation "approval_instances" does not exist` when
  `NotificationsSla0000000006000` tried to FK-reference a table that
  `WorkflowEngineFoundation2026050404000` would only create later.

  All 14 migration classes now use the sequence suffix that matches the
  file-name prefix (`EnablePostgresExtensions0000000000000` …
  `WorkflowQueryIndexes0000000013000`). Array order in
  `BPM_CORE_MIGRATIONS` is unchanged.

  **Breaking for fresh deployments only**: the migration bookkeeping
  table records class names, so consumers upgrading from 0.1.0 in a
  production database would see the renamed migrations as "pending"
  again. Since 0.1.0 is a same-week release and there are no recorded
  production deployments yet, no migration backfill is shipped. If a
  consumer needs to upgrade in place, manually
  `UPDATE migrations SET name = REPLACE(name, '2026...', '00000...')`
  in the migrations table to retain the executed state.

## 0.1.0 — Unreleased

### Added

- Initial published surface: `BPMRootModule.forRoot` / `forRootAsync`,
  domain modules (identity, organization, form, template, workflow engine,
  delegation, notification, signature, attachment), TypeORM migrations
  (`BPM_CORE_MIGRATIONS`), GraphQL resolvers, and shared host contracts
  (`BPMAuthContext`, `BPMMemberResolver`, `ATTACHMENT_STORAGE`,
  `BPM_WORKFLOW_SERVICE_TASK_DISPATCHER`, `BPM_NOTIFICATION_DISPATCHER`).
- Role / permission contract (`BPM_ADMIN`, `BPM_DESIGNER`, plus permission
  string sets) enforced by `BPMAdminGuard` and `BPMDesignerGuard`, with
  `BPMAuthenticated()`, `BPMAdminOnly()`, `BPMDesignerOnly()`,
  `BPMCurrentAuthContext`, and `BPMCurrentMemberId` decorators.
- Dynamic attachment controller path via `attachmentRoutePrefix` (no Nest
  `setGlobalPrefix` required).
- `AllExceptionsFilter` global Nest exception filter.

### Changed

- `@rytass/bpm-core-shared` is now a `peerDependency` (`^0.1.0`) so
  consumers manage shared version themselves.
- `@rytass/secret-adapter-vault-nestjs` moved to optional `peerDependency`,
  accepting `^0.4.5 || ^0.5.0`.
- `express` moved to optional `peerDependency`.
