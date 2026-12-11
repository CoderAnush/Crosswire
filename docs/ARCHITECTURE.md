# Crosswire — Architecture

This document tells the coding assistant how Crosswire is put together: every part, every file, every shared type, every function other parts rely on, and every path data takes. The product reasons are in `docs/idea.md`. Where this file and `docs/idea.md` differ, this file wins.

Markers: **[VERIFY]** means the detail was not confirmed against Atlassian documentation and must be checked before use.

---

## 1. System overview

Crosswire is a single Forge app installed on one Atlassian cloud site, on both Jira and Confluence. It has no server of its own.

It has four jobs, and the code is split along them:

| Job | What happens | Main folders |
|---|---|---|
| Listen | notice that work changed | `triggers.ts`, `source/` |
| Understand | turn text into claims | `extract/` |
| Compare | turn claims into clashes | `match/`, `data/` |
| Tell | show, answer, act | `service/`, `resolvers/`, `frontend/`, `actions/` |

```
        JIRA                      CONFLUENCE
          │ issue events              │ page events
          └──────────┬────────────────┘
                     ▼
                 triggers.ts  ── IDs only ──►  read-queue
                                                   │
                                                   ▼
                                              consumer.ts
                              fetchItem → hash → extractClaims → validate
                                                   │
                                   things / items / claims (Forge SQL)
                                                   │
                                            findClashes (pure)
                                                   │
                                          clashes (Forge SQL)
                                                   │
                                           service/ (permission filter)
                           ┌───────────────┬───────┴────────┬──────────────┐
                           ▼               ▼                ▼              ▼
                      global page     issue panel      Rovo agent     MCP client
```

### 1.1 Design principles
1. **One direction.** Data flows from sources to claims to clashes to screens. Screens never write claims.
2. **AI at one point only.** Only `extract/extract.ts` calls a model. Everything after it is ordinary code.
3. **One door out.** Everything shown to a person passes through `service/`, where permissions are applied.
4. **Pure core.** `match/` and `extract/validate.ts` have no Forge imports, so they are tested on your own computer.
5. **Safe to repeat.** Every background step can run twice without creating duplicates.
6. **Fail small.** One unreadable item must not stop a scan.

## 2. Execution contexts

Forge runs your code in different places, with different identities and time limits. Mixing them up is the most common source of bugs.

| Context | Entry | Identity to use | Time limit |
|---|---|---|---|
| Product event trigger | `onChange` | app (`asApp`) | 55 s by default; up to 900 s with `timeoutSeconds` |
| Lifecycle trigger | `onLifecycle` | app | 55 s |
| Queue consumer | `readItem` | app | 300 s as configured (maximum 900) |
| UI resolver | `resolver` | user (`asUser`) | 25 s |
| Rovo and MCP action | `actions.*` | user | 55 s |
| Frontend | `global.tsx`, `panel.tsx` | user | browser |

Rules that follow from this table:
- Background code reads content **as the app**. It may see things a particular person cannot, so its results must be filtered later.
- UI and action code checks and writes **as the user**.
- A resolver never calls the model. Anything slow is queued.
- `scanStart` only queues work; it does not wait for it.

## 3. Repository layout

```
crosswire/
├─ manifest.yml
├─ package.json
├─ tsconfig.json
├─ vitest.config.ts
├─ .gitignore
├─ CLAUDE.md
│
├─ docs/                  (idea.md and the other documents)
├─ src/
│  ├─ index.ts
│  ├─ types.ts
│  ├─ config.ts
│  ├─ triggers.ts
│  ├─ consumer.ts
│  ├─ migrations.ts
│  ├─ source/
│  │  ├─ jira.ts
│  │  └─ confluence.ts
│  ├─ extract/
│  │  ├─ toText.ts
│  │  ├─ prompt.ts
│  │  ├─ extract.ts
│  │  └─ validate.ts
│  ├─ match/
│  │  ├─ alias.ts
│  │  ├─ rules.ts
│  │  ├─ fingerprint.ts
│  │  ├─ plan.ts
│  │  └─ explain.ts
│  ├─ data/
│  │  ├─ db.ts
│  │  ├─ things.ts
│  │  ├─ items.ts
│  │  ├─ claims.ts
│  │  ├─ clashes.ts
│  │  └─ settings.ts
│  ├─ access/
│  │  ├─ canSee.ts
│  │  └─ isAdmin.ts
│  ├─ service/
│  │  ├─ clashView.ts
│  │  ├─ checkChange.ts
│  │  ├─ followup.ts
│  │  ├─ scan.ts
│  │  └─ things.ts
│  ├─ graph/
│  │  └─ people.ts
│  ├─ actions/
│  │  └─ index.ts
│  ├─ resolvers/
│  │  └─ index.ts
│  ├─ seed/
│  │  └─ sampleData.ts
│  ├─ dev/
│  │  └─ accuracy.ts
│  └─ frontend/
│     ├─ global.tsx
│     ├─ panel.tsx
│     ├─ radar/
│     ├─ detail/
│     ├─ things/
│     ├─ settings/
│     └─ shared/
└─ test/
   ├─ alias.test.ts
   ├─ rules.test.ts
   ├─ plan.test.ts
   ├─ validate.test.ts
   ├─ clashView.test.ts
   └─ cases/cases.json
```

### 3.1 What may import what

| Folder | May import | Must not import |
|---|---|---|
| `match/` | `types.ts` | anything from Forge, `data/`, `extract/` |
| `extract/validate.ts` | `types.ts` | Forge |
| `extract/extract.ts` | `@forge/llm`, `prompt`, `validate` | `data/` |
| `data/` | `types.ts`, `@forge/sql`, `@forge/kvs` **[VERIFY package name]** | `service/`, `resolvers/` |
| `service/` | `data/`, `match/`, `access/`, `graph/` | `frontend/` |
| `resolvers/`, `actions/` | `service/` | `data/` directly for anything shown to users |
| `frontend/` | `@forge/react`, `@forge/bridge`, types | backend modules |

The last two rows are a safety rule. If a resolver reads `data/clashes.ts` directly and returns it, the permission filter is skipped.

## 4. Shared types (`src/types.ts`)

```ts
export type Source = 'jira' | 'conf';

export interface ItemRef {
  source: Source;
  id: string;
}

export type Action = 'removes' | 'changes' | 'needs' | 'delivers';
export type ItemState = 'active' | 'done' | 'deleted';

export interface ItemText {
  ref: ItemRef;
  title: string;
  body: string;
  url: string;
  createdAt: string;          // ISO date-time
  dueDate: string | null;     // YYYY-MM-DD
  teamId: string;
  ownerId: string | null;
  state: ItemState;
  isFollowup: boolean;
}

export interface RawClaim {
  action: Action;
  thing: string;
  thingKind: string;
  aliases: string[];
  date: string | null;
  quote: string;
  confidence: number;
}

export interface Claim {
  id: string;
  itemKey: string;
  thingId: string;
  teamId: string;
  action: Action;
  date: string | null;
  quote: string;
  confidence: number;
  itemState: ItemState;
}

export type ClashType =
  | 'removed_before_needed'
  | 'removed_while_in_use'
  | 'changed_under_you'
  | 'delivered_too_late'
  | 'two_hands';

export type Severity = 'critical' | 'warning' | 'watch';
export type Status = 'open' | 'acknowledged' | 'resolved' | 'not_a_clash';

export interface ClashDraft {
  type: ClashType;
  severity: Severity;
  thingId: string;
  a: Claim;                   // the side that acts
  b: Claim;                   // the side affected
  hitDate: string | null;
  overdue: boolean;
}

export interface Clash {
  id: string;
  fingerprint: string;
  type: ClashType;
  severity: Severity;
  status: Status;
  thingId: string;
  itemA: string;              // item keys, stable across re-reads
  itemB: string;
  claimA: string;
  claimB: string;
  hitDate: string | null;
  verdictBy: string | null;
  verdictNote: string | null;
  followupKey: string | null;
  updatedAt: string;
}

export interface SideView {
  visible: boolean;
  teamId: string | null;
  action: Action | null;
  date: string | null;
  quote: string | null;
  title: string | null;
  url: string | null;
  ownerId: string | null;
}

export interface ClashView {
  id: string;
  type: ClashType;
  severity: Severity;
  status: Status;
  thingName: string;
  hitDate: string | null;
  daysLeft: number | null;
  overdue: boolean;
  explanation: string;
  a: SideView;
  b: SideView;
}

export interface Affected {
  teamId: string;
  itemKey: string;
  type: ClashType;
  severity: Severity;
  needDate: string | null;
}

export interface Settings {
  projects: string[];
  spaces: string[];
  minConfidence: number;
  dailyLimit: number;
}

export interface ReadMessage {
  source: Source;
  id: string;
  force?: boolean;
  deleted?: boolean;
}
```

## 5. Configuration (`src/config.ts`)

```ts
export const MODEL = 'claude-haiku-5-5';
export const QUEUE_KEY = 'read-queue';
export const CONCURRENCY = 3;
export const CHUNK_CHARS = 8000;
export const MAX_CLAIMS = 15;
export const MAX_KNOWN_THINGS = 50;
export const DEFAULT_SETTINGS = {
  projects: [], spaces: [], minConfidence: 0.6, dailyLimit: 500,
};
export const FOLLOWUP_PROPERTY = 'crosswire.followup';
```

Keep tunable numbers here and nowhere else.

## 6. Data paths in detail

### 6.1 An item changes
1. Forge calls `onChange(event)`.
2. `onChange` works out `source` and `id` from the event name and payload.
3. If the source's project or space is not watched, stop.
4. Push `{ source, id }`, or `{ source, id, deleted: true }` for deletions.

The trigger fetches nothing and calls no model. It should finish in well under a second.

### 6.2 The consumer reads it
```
readItem(event):
  msg = event.body
  if msg.deleted:            removeItem(msg) ; rematch(oldThingIds) ; stop
  item = fetchItem(msg)
  if item is null:           treat as deleted
  if item.isFollowup:        stop
  hash = sha256(title, body, dueDate, teamId, state)
  if not msg.force and hash equals stored hash: stop
  if daily limit reached:    count as skipped ; stop
  known = findSimilarThingNames(item, 50)
  raw = extractClaims(item, known)
  resolve each raw claim to a thingId
  replace this item's claims
  save the item row with the new hash        ← last, so a failure is retried
  for thingId in union(old things, new things): rematch(thingId)
```

Two details matter.

**State is part of the hash.** If an issue moves to Done, its text is unchanged but its claims must stop counting. Including state in the hash makes this work.

**The hash is saved last.** If the model call fails, the old hash remains, so a retry reads the item again.

### 6.3 Rematching one Thing
```
rematch(thingId):
  claims  = claimsByThing(thingId)
  drafts  = findClashes(claims, today)
  stored  = listClashes({ thingId })
  actions = planClashChanges(stored, drafts)    // pure, in match/plan.ts
  apply actions
```

Splitting the *decision* (pure) from the *writing* (database) means the status rules can be tested without Forge.

### 6.4 A person opens the radar
```
getRadar(filters):
  rows  = listClashes(filters)
  views = buildViews(rows, canSee)     // one canSee call per distinct item
  return counts and views
```
Cache `canSee` results inside the single request. Never cache them between requests or users.

### 6.5 A person gives a verdict
`setVerdict(clashId, status, note)` first builds the view. If the user can see **neither** side, refuse. Otherwise store status, account ID, note and time.

### 6.6 A first scan
`startScan` lists issues in watched projects (not Done) and pages in watched spaces, resets the progress counter, and pushes IDs in groups of at most 50. Each consumer run increments `done` or `failed`.

## 7. Module contracts

### 7.1 `triggers.ts`
```ts
export async function onChange(event: any, context: any): Promise<void>
export async function onLifecycle(event: any): Promise<void>   // enqueue migrations
```

### 7.2 `source/jira.ts` and `source/confluence.ts`
```ts
export async function fetchItem(ref: ItemRef): Promise<ItemText | null>
export async function listIds(scope: string[]): Promise<string[]>
```
- `null` means not found or deleted.
- Jira fields: summary, description, duedate, fixVersions, status category, project key, team field, assignee, created, and the `crosswire.followup` issue property.
- `state` is `done` when the status category is Done.
- Due date: the issue due date, else the earliest unreleased fix version date, else null.
- The team field's ID differs between sites. Find it by field type at runtime, and fall back to the project key. **[VERIFY]**
- Confluence: title, body in `atlas_doc_format`, space key, owner, created, status. Archived or trashed pages are `deleted`.

### 7.3 `extract/`
```ts
export function toText(doc: unknown): string
export function buildMessages(item: ItemText, chunk: string, known: string[], today: string): Message[]
export async function extractClaims(item: ItemText, knownThings: string[]): Promise<RawClaim[]>
export function validateClaims(raw: unknown, itemText: string, minConfidence: number): RawClaim[]
```
`extractClaims` throws on a model or network error so that the queue can retry. It returns `[]` for an empty body and for answers that fail validation.

### 7.4 `match/`
```ts
export function aliasKey(name: string): string
export function findClashes(claims: Claim[], today: string): ClashDraft[]
export function fingerprint(type: ClashType, thingId: string, a: string, b: string): string
export function planClashChanges(stored: Clash[], drafts: ClashDraft[]): PlanStep[]
export function explain(type: ClashType, p: ExplainParts): string
```

### 7.5 `data/`
```ts
resolveThing(name: string, kind: string, aliases: string[]): Promise<string>
findThing(name: string): Promise<string | null>
findSimilarThingNames(text: string, limit: number): Promise<string[]>
getItem(itemKey), saveItem(row), deleteItem(itemKey)
replaceClaims(itemKey, claims): Promise<string[]>     // returns affected thingIds
claimsByThing(thingId): Promise<Claim[]>
listClashes(filter), clashesByItem(itemKey), getClash(id)
insertClash(draft), updateClash(id, patch)
getSettings(), saveSettings(s)
```

### 7.6 `service/`
```ts
buildViews(rows: Clash[], see: (ref: ItemRef) => Promise<boolean>): Promise<ClashView[]>
checkChange(thing: string, changeType: 'removes' | 'changes', date: string | null): Promise<Affected[]>
createFollowup(clashId: string): Promise<{ key: string; created: boolean }>
startScan(): Promise<{ total: number }>
mergeThings(keepId: string, mergeId: string): Promise<void>
```
`buildViews` receives the permission function as an argument. That lets a test pass a fake one.

### 7.7 `access/`
```ts
canSee(ref: ItemRef): Promise<boolean>
isAdmin(): Promise<boolean>
```
`canSee` requests the item **as the user** and returns true only for a successful response. Any error returns false. When in doubt, hide.

### 7.8 `graph/people.ts`
```ts
suggestContacts(ownerId: string, itemRef: ItemRef): Promise<{ accountId: string; reason: string }[]>
```
Never throws. Returns an empty list when nothing is found.

## 8. UI backend (resolvers)

| Name | Payload | Returns | Admin |
|---|---|---|---|
| `getRadar` | `{severity?, teamId?, type?, status?}` | `{counts, clashes, teams, setupNeeded}` | no |
| `getClash` | `{clashId}` | `{clash, contacts}` | no |
| `setVerdict` | `{clashId, status, note?}` | `{status}` | no |
| `createFollowup` | `{clashId}` | `{key, created}` | no |
| `getPanel` | `{}` (issue from context) | `{read, lastReadAt, clashes, more}` | no |
| `listThings` | `{}` | `{things}` | no |
| `mergeThings` | `{keepId, mergeId}` | `{}` | yes |
| `getSettings` | `{}` | `{settings, projects, spaces, isAdmin}` | no |
| `saveSettings` | `Settings` | `{settings}` | yes |
| `startScan` | `{}` | `{total}` | yes |
| `scanStatus` | `{}` | `{total, done, failed, running}` | no |
| `loadSampleData` | `{}` | `{queued}` | yes |
| `runAccuracy` | `{}` | `{queued}` | yes, development only |

Every resolver returns `{ ok: true, data }` or `{ ok: false, code, message }`. Codes: `not_admin`, `not_found`, `no_access`, `limit`, `invalid`, `error`. The frontend maps codes to the messages in `UI_SPEC.md`; it never shows a raw error.

**Never trust the payload.** The issue ID for `getPanel` comes from the Forge context, not from the payload. `status` is checked against the allowed values.

## 9. Manifest

The shape below is built from documented module forms. Run `forge lint`, which reports missing scopes, and check the live manifest reference for each module before relying on it.

```yaml
app:
  id: ari:cloud:ecosystem::app/<generated by forge create>
  runtime:
    name: nodejs26.x          # Atlassian's current recommendation; 22.x and 24.x are also supported

modules:
  jira:globalPage:
    - key: radar
      title: Crosswire
      resource: global
      render: native
      resolver: { function: resolver }
  jira:issuePanel:
    - key: panel
      title: Crosswire
      resource: panel
      render: native
      resolver: { function: resolver }
      icon: https://developer.atlassian.com/platform/forge/images/icons/issue-panel-icon.svg
  llm:
    - key: crosswire-llm
      model: [claude]
  trigger:
    - key: content-changed
      function: onChange
      events:
        - avi:jira:created:issue
        - avi:jira:updated:issue
        - avi:jira:deleted:issue
        - avi:confluence:created:page
        - avi:confluence:updated:page
        - avi:confluence:deleted:page
        - avi:confluence:trashed:page
        - avi:confluence:archived:page
        - avi:confluence:restored:page
        - avi:confluence:unarchived:page
      filter:
        ignoreSelf: true
    - key: lifecycle
      function: onLifecycle
      events: [avi:forge:installed:app, avi:forge:upgraded:app]
  consumer:
    - key: reader
      queue: read-queue
      function: readItem
    - key: migrator
      queue: schema-migration-queue
      function: runMigration
  rovo:agent:
    - key: crosswire-agent
      name: Crosswire
      description: Finds where teams' work will collide.
      prompt: resource:agent-prompt;crosswire.md    # relative paths need Forge CLI 10.6.0 or later
      conversationStarters:
        - What could break my team's work?
        - Who depends on the orders table?
        - I want to remove an API. Is that safe?
      actions: [list-clashes, get-clash, check-change, create-followup, set-verdict]
  action:
    - key: list-clashes
      name: List clashes
      function: listClashesAction
      actionVerb: GET
      description: List open clashes between teams, optionally for one team or severity.
      inputs:
        team: { title: Team, type: string, required: false, description: Team or project key }
        severity: { title: Severity, type: string, required: false, description: critical, warning or watch }
    - key: get-clash
      name: Get clash
      function: getClashAction
      actionVerb: GET
      description: Full detail of one clash with the evidence quotes.
      inputs:
        clashId: { title: Clash ID, type: string, required: true, description: ID from list-clashes }
    - key: check-change
      name: Check a planned change
      function: checkChangeAction
      actionVerb: GET
      description: Say who would be affected if a shared thing is removed or changed.
      inputs:
        thing: { title: Thing, type: string, required: true, description: API, service, table or library name }
        changeType: { title: Change, type: string, required: true, description: removes or changes }
        date: { title: Date, type: string, required: false, description: YYYY-MM-DD }
    - key: create-followup
      name: Create follow-up task
      function: createFollowupAction
      actionVerb: CREATE
      description: Create one Jira task to resolve a clash.
      inputs:
        clashId: { title: Clash ID, type: string, required: true, description: ID of the clash }
    - key: set-verdict
      name: Set verdict
      function: setVerdictAction
      actionVerb: UPDATE
      description: Mark a clash acknowledged, resolved or not a clash.
      inputs:
        clashId: { title: Clash ID, type: string, required: true, description: ID of the clash }
        status: { title: Status, type: string, required: true, description: acknowledged, resolved or not_a_clash }
        note: { title: Note, type: string, required: false, description: Reason }
  rovo:mcp:
    - key: crosswire-mcp
      name: Crosswire
      tools: [check-change, list-clashes, get-clash]
  function:
    - { key: resolver, handler: index.resolver }
    - { key: onChange, handler: index.onChange }
    - { key: onLifecycle, handler: index.onLifecycle }
    - { key: readItem, handler: index.readItem, timeoutSeconds: 300 }
    - { key: runMigration, handler: index.runMigration, timeoutSeconds: 900 }
    - { key: listClashesAction, handler: index.listClashesAction }
    - { key: getClashAction, handler: index.getClashAction }
    - { key: checkChangeAction, handler: index.checkChangeAction }
    - { key: createFollowupAction, handler: index.createFollowupAction }
    - { key: setVerdictAction, handler: index.setVerdictAction }
  # sql module: copy the current form from the Forge SQL docs [VERIFY]

resources:
  - { key: global, path: src/frontend/global.tsx }
  - { key: panel, path: src/frontend/panel.tsx }
  - { key: agent-prompt, path: prompts }

permissions:
  scopes:
    # read:jira-work is a classic scope. Run `forge lint` to check it is not
    # reported as deprecated before relying on it. [VERIFY]
    - read:jira-work
    - write:jira-work
    - read:jira-user
    - storage:app
    - read:page:confluence
    - read:space:confluence
    - write:page:confluence       # only for sample data
    - read:graph:user:atlassian
    - read:graph:team:atlassian
    - read:graph:issue:jira
    - read:graph:page:confluence
```

From 5 January 2027, apps with `rovo:mcp` must also define `app.rovo` metadata, or deploys are blocked. It goes under `app:` in `manifest.yml`, with three required keys:

```yaml
app:
  id: ari:cloud:ecosystem::app/<generated by forge create>
  rovo:
    tag: crosswire                      # max 8 characters
    description: Finds where teams' work will collide.   # max 100 characters
    keywords: [dependencies, clashes, releases]          # combined max 50 characters
```

## 10. Error handling

| Failure | Where | Response |
|---|---|---|
| Model rate limit | consumer | ask the queue to retry after a delay |
| Model returns no tool call | extract | return `[]`, log the item key |
| Model output fails validation | validate | drop the bad claims, keep the good |
| Item not found | source | treat as deleted |
| Source returns 403 to the app | source | skip, count as failed |
| SQL timeout | data | let the consumer retry |
| Graph error | graph | return `[]` |
| `canSee` error | access | return false |
| Resolver throws | resolvers | return `{ok:false, code:'error'}` |

Retries are **at least once**: the same message can arrive twice. Everything in section 6.2 is written so that this is harmless.

### 10.1 Race conditions
- **Two consumers create the same Thing.** `alias_key` is a primary key. Insert with `INSERT IGNORE`, then select the winner's `thing_id`.
- **Two consumers insert the same clash.** `fingerprint` is unique. Use `INSERT ... ON DUPLICATE KEY UPDATE`, and never overwrite `status` in the update part.
- **Two edits of one item.** The later read replaces the earlier claims. If this causes trouble, set the queue concurrency key to the item key.

## 11. Logging

Log one line per read: item key, outcome (`read`, `unchanged`, `skipped_limit`, `failed`), number of claims, tokens used and duration. Never log titles, bodies, quotes or names.

```
read item=jira:10001 outcome=read claims=2 in=1840 out=310 ms=4200
```

Watch logs with `forge logs` or `forge tunnel`.

## 12. Performance budget

| Operation | Target |
|---|---|
| Radar load with 100 clashes | under 3 s |
| Issue panel load | under 2 s |
| Change to visible clash | under 2 minutes |
| `check-change` | under 5 s |
| Scan of 200 items | under 15 minutes |

The radar can be slow because of one `canSee` call per item. Check each distinct item once, in parallel groups of 10, and show at most 50 clashes per page.

## 13. Security summary

1. Filter every output through `service/`.
2. Hide the whole side of a clash that the user cannot see, including team, owner and date.
3. A Thing's name is shown only if the user can see at least one item that mentions it. This also applies to the "similar names" suggestions and the Things page.
4. Treat item text as data. The extractor has no tool that changes anything.
5. Writes happen only on a person's action.
6. No external network calls.

## 14. Environments and releases

| Environment | Used for |
|---|---|
| development | daily work, `forge tunnel` |
| staging | clean reinstall tests |
| production | the installation link you give judges |

```
forge deploy                      # development
forge deploy -e production
forge install -e production
```

Freeze the production version after 19 December except for real bugs. Any change that adds a scope or module needs admin approval again.

## 15. Decisions log

| Decision | Reason |
|---|---|
| UI Kit, not Custom UI | less code, native look, safer for a beginner |
| Forge SQL, not key-value only | claims and clashes are joined and filtered |
| Own matching rules | repeatable and testable |
| IDs only on the queue | size limit, and no content stored in transit |
| Permission check at read time | permissions change; stored answers go stale |
| Read-only MCP | outside tools must not change verdicts |
| English only | testing other languages does not fit the schedule |
