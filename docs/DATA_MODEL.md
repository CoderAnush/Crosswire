# Crosswire — Data Model

Everything Crosswire stores, why it stores it, and the exact queries it runs. Types referred to here are defined in `ARCHITECTURE.md` section 4.

Markers: **[VERIFY]** means check the current Atlassian documentation first.

---

## 1. Where data lives

| Data | Store | Why |
|---|---|---|
| Things, aliases, items, claims, clashes | Forge SQL | joined, filtered, sorted |
| Settings | Forge key-value storage | one small record |
| Scan progress | Forge SQL | needs safe increments from parallel consumers |
| Daily read counter | Forge SQL | same reason |
| Follow-up link | `clashes.followup_key` | stops a second task |
| Follow-up marker | Jira issue property | stops the app reading its own task |
| Page and issue text | **not stored** | fetched when needed |

Crosswire keeps only the quote sentences, which are needed as evidence.

## 2. Forge SQL facts that shape the design

- MySQL-compatible, based on TiDB.
- **No foreign keys.** The code keeps relationships correct.
- **One statement per query.**
- Per installation: 1 GiB in production, 256 MiB in staging, 128 MiB in development, 200 tables.
- Query timeouts: 5 s for SELECT, 10 s for INSERT, UPDATE and DELETE, 20 s for schema changes.
- Response up to 4 MiB and request up to 1 MiB per query.

## 3. Entity relationships

```
 things 1 ───< thing_aliases
   │
   │ 1
   ▼
 claims >─── 1 items
   ▲  ▲
   │  │ claim_a, claim_b
   └──┴───── clashes
```

- One **item** has zero to fifteen **claims**.
- One **claim** is about exactly one **thing**.
- One **thing** has one or more **aliases**.
- One **clash** refers to exactly two claims of the same thing, from two teams.

## 4. Tables

### 4.1 `things`

| Column | Type | Meaning |
|---|---|---|
| id | VARCHAR(36) | UUID |
| name | VARCHAR(200) | display name, as first seen or renamed |
| kind | VARCHAR(30) | api, service, table, library, screen, vendor, environment, process, other |
| merged_into | VARCHAR(36) NULL | set when merged away |
| created_at | DATETIME | |

```sql
CREATE TABLE IF NOT EXISTS things (
  id          VARCHAR(36)  PRIMARY KEY,
  name        VARCHAR(200) NOT NULL,
  kind        VARCHAR(30)  NOT NULL,
  merged_into VARCHAR(36)  NULL,
  created_at  DATETIME     NOT NULL
)
```

### 4.2 `thing_aliases`

| Column | Type | Meaning |
|---|---|---|
| alias_key | VARCHAR(200) | normalised name (see `aliasKey`) |
| thing_id | VARCHAR(36) | the thing |
| display | VARCHAR(200) | the name as written |

```sql
CREATE TABLE IF NOT EXISTS thing_aliases (
  alias_key VARCHAR(200) PRIMARY KEY,
  thing_id  VARCHAR(36)  NOT NULL,
  display   VARCHAR(200) NOT NULL
)
```

The primary key on `alias_key` is what stops two parallel readers from creating the same Thing twice.

### 4.3 `items`

| Column | Type | Meaning |
|---|---|---|
| item_key | VARCHAR(100) | `jira:<id>` or `conf:<id>` |
| source | VARCHAR(10) | `jira` or `conf` |
| source_id | VARCHAR(50) | product ID |
| title | VARCHAR(300) | for display after a permission check |
| url | VARCHAR(500) | link |
| team_id | VARCHAR(80) | team, project key or space key |
| owner_id | VARCHAR(128) NULL | account ID |
| content_hash | CHAR(64) | of title, body, due date, team, state |
| state | VARCHAR(20) | active, done, deleted |
| read_at | DATETIME | last successful read |

```sql
CREATE TABLE IF NOT EXISTS items (
  item_key     VARCHAR(100) PRIMARY KEY,
  source       VARCHAR(10)  NOT NULL,
  source_id    VARCHAR(50)  NOT NULL,
  title        VARCHAR(300) NOT NULL,
  url          VARCHAR(500) NOT NULL,
  team_id      VARCHAR(80)  NOT NULL,
  owner_id     VARCHAR(128) NULL,
  content_hash CHAR(64)     NOT NULL,
  state        VARCHAR(20)  NOT NULL,
  read_at      DATETIME     NOT NULL
)
```

### 4.4 `claims`

| Column | Type | Meaning |
|---|---|---|
| id | VARCHAR(36) | new on every read |
| item_key | VARCHAR(100) | owner item |
| thing_id | VARCHAR(36) | subject |
| action | VARCHAR(10) | removes, changes, needs, delivers |
| due_date | DATE NULL | when |
| quote | VARCHAR(500) | exact sentence |
| confidence | DECIMAL(3,2) | 0 to 1 |

```sql
CREATE TABLE IF NOT EXISTS claims (
  id         VARCHAR(36)  PRIMARY KEY,
  item_key   VARCHAR(100) NOT NULL,
  thing_id   VARCHAR(36)  NOT NULL,
  action     VARCHAR(10)  NOT NULL,
  due_date   DATE         NULL,
  quote      VARCHAR(500) NOT NULL,
  confidence DECIMAL(3,2) NOT NULL
)
```

### 4.5 `clashes`

| Column | Type | Meaning |
|---|---|---|
| id | VARCHAR(36) | |
| fingerprint | CHAR(64) UNIQUE | identity across re-reads |
| type | VARCHAR(30) | clash type |
| severity | VARCHAR(10) | critical, warning, watch |
| status | VARCHAR(15) | open, acknowledged, resolved, not_a_clash |
| thing_id | VARCHAR(36) | |
| item_a, item_b | VARCHAR(100) | stable item keys |
| claim_a, claim_b | VARCHAR(36) | current claims |
| hit_date | DATE NULL | when damage starts |
| verdict_by | VARCHAR(128) NULL | account ID |
| verdict_note | VARCHAR(500) NULL | reason |
| followup_key | VARCHAR(50) NULL | created task |
| updated_at | DATETIME | |

```sql
CREATE TABLE IF NOT EXISTS clashes (
  id           VARCHAR(36)  PRIMARY KEY,
  fingerprint  CHAR(64)     NOT NULL UNIQUE,
  type         VARCHAR(30)  NOT NULL,
  severity     VARCHAR(10)  NOT NULL,
  status       VARCHAR(15)  NOT NULL,
  thing_id     VARCHAR(36)  NOT NULL,
  item_a       VARCHAR(100) NOT NULL,
  item_b       VARCHAR(100) NOT NULL,
  claim_a      VARCHAR(36)  NOT NULL,
  claim_b      VARCHAR(36)  NOT NULL,
  hit_date     DATE         NULL,
  verdict_by   VARCHAR(128) NULL,
  verdict_note VARCHAR(500) NULL,
  followup_key VARCHAR(50)  NULL,
  updated_at   DATETIME     NOT NULL
)
```

Explanations are not stored. They are built from templates when shown, so they never go out of date and never leak a hidden team name.

### 4.6 `counters`

```sql
CREATE TABLE IF NOT EXISTS counters (
  name  VARCHAR(60) PRIMARY KEY,
  value INT         NOT NULL
)
```

Names used: `scan_total`, `scan_done`, `scan_failed`, `reads:YYYY-MM-DD`.

Increment safely:
```sql
INSERT INTO counters (name, value) VALUES (?, 1)
ON DUPLICATE KEY UPDATE value = value + 1
```

### 4.7 Indexes

```sql
CREATE INDEX idx_alias_thing  ON thing_aliases (thing_id)
CREATE INDEX idx_claims_thing ON claims (thing_id)
CREATE INDEX idx_claims_item  ON claims (item_key)
CREATE INDEX idx_clash_status ON clashes (status, severity)
CREATE INDEX idx_clash_thing  ON clashes (thing_id)
CREATE INDEX idx_clash_item_a ON clashes (item_a)
CREATE INDEX idx_clash_item_b ON clashes (item_b)
```

## 5. Migrations

Register each statement with a unique, never-reused name, in dependency order.

```ts
import { migrationRunner } from '@forge/sql';

export const migrations = migrationRunner
  .enqueue('v001_things', THINGS)
  .enqueue('v002_aliases', ALIASES)
  .enqueue('v003_items', ITEMS)
  .enqueue('v004_claims', CLAIMS)
  .enqueue('v005_clashes', CLASHES)
  .enqueue('v006_counters', COUNTERS)
  .enqueue('v007_idx_alias_thing', IDX_ALIAS_THING)
  .enqueue('v008_idx_claims_thing', IDX_CLAIMS_THING)
  .enqueue('v009_idx_claims_item', IDX_CLAIMS_ITEM)
  .enqueue('v010_idx_clash_status', IDX_CLASH_STATUS)
  .enqueue('v011_idx_clash_thing', IDX_CLASH_THING)
  .enqueue('v012_idx_clash_item_a', IDX_CLASH_ITEM_A)
  .enqueue('v013_idx_clash_item_b', IDX_CLASH_ITEM_B)
  .run();   // nothing executes until run() is called
```

Rules:
- **Never edit an applied migration.** Add a new one, such as `v014_add_column`.
- Migrations run from a queue consumer after install and major upgrade.
- The upgrade event fires only on major upgrades, so keep a development-only "Run migrations" button until release.
- Check results with `migrationRunner.list()`.

## 6. Queries

All values are passed as parameters, never built into the SQL string.

```ts
import sql from '@forge/sql';
const res = await sql.prepare('SELECT id FROM things WHERE id = ?').bindParams(id).execute();
// res.rows
```
Confirmed in Atlassian's docs: `import sql from '@forge/sql'`, `sql.prepare(...).bindParams(...).execute()`, and the result's `.rows`.

**[VERIFY]** `INSERT IGNORE` and `INSERT ... ON DUPLICATE KEY UPDATE` are not mentioned in Atlassian's Forge SQL reference. Test both on the test site before relying on them, because the race-safe design in section 6.1 and 6.4 depends on them.

### 6.1 Things

Find by alias, following a merge:
```sql
SELECT t.id, t.merged_into
FROM thing_aliases a
JOIN things t ON t.id = a.thing_id
WHERE a.alias_key = ?
```

Create:
```sql
INSERT INTO things (id, name, kind, merged_into, created_at) VALUES (?, ?, ?, NULL, NOW())
```
```sql
INSERT IGNORE INTO thing_aliases (alias_key, thing_id, display) VALUES (?, ?, ?)
```
```sql
SELECT thing_id FROM thing_aliases WHERE alias_key = ?
```

`resolveThing(name, kind, aliases)`:
1. Compute keys for the name and each alias. Drop empty keys.
2. Select any existing rows for those keys. If found, use the first match, following `merged_into`.
3. Otherwise insert a Thing, then the primary alias with `INSERT IGNORE`.
4. Select the alias again. If another reader won, delete the unused Thing and use theirs.
5. Add the remaining aliases with `INSERT IGNORE`. An alias that already belongs to another Thing stays there.

Names for the prompt:
```sql
SELECT name FROM things WHERE merged_into IS NULL ORDER BY created_at DESC LIMIT 500
```
Rank these in code by how many words each shares with the item text, and pass the best 50.

List for the Things page:
```sql
SELECT t.id, t.name, t.kind, COUNT(DISTINCT i.team_id) AS teams
FROM things t
LEFT JOIN claims c ON c.thing_id = t.id
LEFT JOIN items i  ON i.item_key = c.item_key AND i.state <> 'deleted'
WHERE t.merged_into IS NULL
GROUP BY t.id, t.name, t.kind
ORDER BY teams DESC, t.name
LIMIT 200
```
Then fetch aliases and item keys for those IDs, and apply the visibility rule: a Thing is listed only if the user can see at least one item that mentions it.

### 6.2 Items

```sql
SELECT * FROM items WHERE item_key = ?
```
```sql
INSERT INTO items (item_key, source, source_id, title, url, team_id, owner_id, content_hash, state, read_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
ON DUPLICATE KEY UPDATE
  title = VALUES(title), url = VALUES(url), team_id = VALUES(team_id),
  owner_id = VALUES(owner_id), content_hash = VALUES(content_hash),
  state = VALUES(state), read_at = NOW()
```

When an item is deleted, remove its claims and keep the row with `state = 'deleted'`, title and URL blanked:
```sql
UPDATE items SET state = 'deleted', title = '', url = '', read_at = NOW() WHERE item_key = ?
```

### 6.3 Claims

Remember the Things first, then replace:
```sql
SELECT DISTINCT thing_id FROM claims WHERE item_key = ?
```
```sql
DELETE FROM claims WHERE item_key = ?
```
```sql
INSERT INTO claims (id, item_key, thing_id, action, due_date, quote, confidence)
VALUES (?, ?, ?, ?, ?, ?, ?)
```

For matching:
```sql
SELECT c.id, c.item_key, c.thing_id, i.team_id, c.action,
       DATE_FORMAT(c.due_date, '%Y-%m-%d') AS due_date,
       c.quote, c.confidence, i.state
FROM claims c
JOIN items i ON i.item_key = c.item_key
WHERE c.thing_id = ? AND i.state <> 'deleted'
```

Formatting dates in SQL avoids time-zone shifts when values become JavaScript dates.

### 6.4 Clashes

Radar:
```sql
SELECT * FROM clashes
WHERE status = ?
ORDER BY FIELD(severity, 'critical', 'warning', 'watch'),
         hit_date IS NULL, hit_date, updated_at DESC
LIMIT 50 OFFSET ?
```
Add `AND severity = ?`, `AND type = ?` as chosen. For a team filter:
```sql
AND (item_a IN (SELECT item_key FROM items WHERE team_id = ?)
  OR item_b IN (SELECT item_key FROM items WHERE team_id = ?))
```

Counts:
```sql
SELECT severity, COUNT(*) AS n FROM clashes WHERE status = 'open' GROUP BY severity
```
These counts include clashes the user may not be able to see in full. Counts reveal no content, which is acceptable, but if your site is strict, count the filtered views instead.

By item:
```sql
SELECT * FROM clashes
WHERE (item_a = ? OR item_b = ?) AND status IN ('open', 'acknowledged')
```

Insert or refresh, never touching `status`:
```sql
INSERT INTO clashes (id, fingerprint, type, severity, status, thing_id,
  item_a, item_b, claim_a, claim_b, hit_date, updated_at)
VALUES (?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, NOW())
ON DUPLICATE KEY UPDATE
  severity = VALUES(severity), claim_a = VALUES(claim_a), claim_b = VALUES(claim_b),
  hit_date = VALUES(hit_date), updated_at = NOW()
```

Status changes:
```sql
UPDATE clashes SET status = ?, verdict_by = ?, verdict_note = ?, updated_at = NOW() WHERE id = ?
```

## 7. Status rules

`planClashChanges(stored, drafts)` returns a list of steps.

| Stored status | Draft with same fingerprint? | Step |
|---|---|---|
| none | yes | insert as `open` |
| open | yes | refresh |
| acknowledged | yes | refresh, keep status |
| resolved by the system | yes | refresh and reopen |
| resolved by a person | yes | refresh and reopen |
| not_a_clash | yes | refresh claim IDs only |
| open or acknowledged | no | set `resolved` |
| resolved or not_a_clash | no | nothing |

A person marking "Resolved" means "we fixed it". If the text still shows a clash, it reopens. A person marking "Not a clash" means "you were wrong", and that is never reopened.

When the system resolves a clash, `verdict_by` is null.

## 8. Merging two Things

Run in this order; each step is safe to repeat.

```sql
UPDATE claims SET thing_id = ? WHERE thing_id = ?
```
```sql
UPDATE thing_aliases SET thing_id = ? WHERE thing_id = ?
```
```sql
UPDATE things SET merged_into = ? WHERE id = ?
```
Then, for each clash of the merged Thing, recompute the fingerprint with the kept Thing's ID:
```sql
SELECT id, type, item_a, item_b, status FROM clashes WHERE thing_id = ?
```
```sql
UPDATE clashes SET thing_id = ?, fingerprint = ? WHERE id = ?
```
If the new fingerprint already exists, delete the duplicate, keeping the row with `not_a_clash` if either has it. Finally rematch the kept Thing.

There is no multi-statement transaction in this design, so if a step fails, running the merge again finishes the job.

## 9. Settings

Stored under the key `settings`:
```json
{ "projects": ["PAY", "MOB"], "spaces": ["ENG"], "minConfidence": 0.6, "dailyLimit": 500 }
```
Validation on save: `minConfidence` between 0.3 and 0.95; `dailyLimit` between 10 and 5000; at most 50 projects and 50 spaces.

## 10. Retention and deletion

| Event | Effect |
|---|---|
| Item deleted | claims deleted, title and URL blanked, clashes resolved |
| Item moved out of watched scope | same as deleted |
| Project or space unwatched | its items are treated as deleted on save |
| App uninstalled | Forge removes app storage according to Atlassian's policy **[VERIFY]** |

## 11. Size estimate

A claim row is under 1 KB. Ten thousand items with three claims each is about 30,000 rows, well within the 128 MiB development limit. Storage is not a risk for this project.

## 12. Example: one clash, row by row

**things**

| id | name | kind |
|---|---|---|
| t1 | v1 login endpoint | api |

**thing_aliases**

| alias_key | thing_id |
|---|---|
| v1 login endpoint | t1 |
| v1 login | t1 |

**items**

| item_key | team_id | state |
|---|---|---|
| conf:555 | PAY | active |
| jira:10042 | MOB | active |

**claims**

| id | item_key | thing_id | action | due_date |
|---|---|---|---|---|
| c1 | conf:555 | t1 | removes | 2027-01-12 |
| c2 | jira:10042 | t1 | needs | 2027-01-15 |

**clashes**

| type | severity | status | item_a | item_b | hit_date |
|---|---|---|---|---|---|
| removed_before_needed | critical | open | conf:555 | jira:10042 | 2027-01-12 |

## 13. Checks after building

Run these on the test site after the pipeline works:

1. Editing an item twice with the same text creates no new claim IDs.
2. No two Things share an alias key.
3. Every claim's `item_key` exists in `items`.
4. Every open clash has two claims that exist.
5. No clash joins two items of one team.

```sql
SELECT c.id FROM claims c LEFT JOIN items i ON i.item_key = c.item_key WHERE i.item_key IS NULL
```
```sql
SELECT k.id FROM clashes k
JOIN items a ON a.item_key = k.item_a
JOIN items b ON b.item_key = k.item_b
WHERE a.team_id = b.team_id
```
Both should return no rows.
