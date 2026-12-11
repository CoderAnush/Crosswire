// Database schema for Crosswire (docs/DATA_MODEL.md sections 4 and 5).
// Each statement is registered once, with a name that is never reused.
// Never edit an applied migration: add a new one such as v014_add_column instead.
import { migrationRunner } from '@forge/sql';

// The tables. Forge SQL has no foreign keys, so relationships are kept by our code.
const THINGS = `CREATE TABLE IF NOT EXISTS things (
  id          VARCHAR(36)  PRIMARY KEY,
  name        VARCHAR(200) NOT NULL,
  kind        VARCHAR(30)  NOT NULL,
  merged_into VARCHAR(36)  NULL,
  created_at  DATETIME     NOT NULL
)`;

// Alias keys are the primary key, so two readers cannot create the same name twice.
const ALIASES = `CREATE TABLE IF NOT EXISTS thing_aliases (
  alias_key VARCHAR(200) PRIMARY KEY,
  thing_id  VARCHAR(36)  NOT NULL,
  display   VARCHAR(200) NOT NULL
)`;

const ITEMS = `CREATE TABLE IF NOT EXISTS items (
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
)`;

const CLAIMS = `CREATE TABLE IF NOT EXISTS claims (
  id         VARCHAR(36)  PRIMARY KEY,
  item_key   VARCHAR(100) NOT NULL,
  thing_id   VARCHAR(36)  NOT NULL,
  action     VARCHAR(10)  NOT NULL,
  due_date   DATE         NULL,
  quote      VARCHAR(500) NOT NULL,
  confidence DECIMAL(3,2) NOT NULL
)`;

const CLASHES = `CREATE TABLE IF NOT EXISTS clashes (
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
)`;

// Named counters for scan progress and the daily read limit.
const COUNTERS = `CREATE TABLE IF NOT EXISTS counters (
  name  VARCHAR(60) PRIMARY KEY,
  value INT         NOT NULL
)`;

// Indexes speed up the lookups the screens and the matcher do most.
const IDX_ALIAS_THING = 'CREATE INDEX idx_alias_thing ON thing_aliases (thing_id)';
const IDX_CLAIMS_THING = 'CREATE INDEX idx_claims_thing ON claims (thing_id)';
const IDX_CLAIMS_ITEM = 'CREATE INDEX idx_claims_item ON claims (item_key)';
const IDX_CLASH_STATUS = 'CREATE INDEX idx_clash_status ON clashes (status, severity)';
const IDX_CLASH_THING = 'CREATE INDEX idx_clash_thing ON clashes (thing_id)';
const IDX_CLASH_ITEM_A = 'CREATE INDEX idx_clash_item_a ON clashes (item_a)';
const IDX_CLASH_ITEM_B = 'CREATE INDEX idx_clash_item_b ON clashes (item_b)';

// Register all 13 in dependency order. The runner records which ones have run.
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
  .enqueue('v013_idx_clash_item_b', IDX_CLASH_ITEM_B);

// Run every migration that has not run yet, and return the names that ran this time.
export async function runMigrations(): Promise<string[]> {
  return migrations.run();
}
