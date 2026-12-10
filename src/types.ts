// Shared types for Crosswire.
// These names are fixed by docs/ARCHITECTURE.md section 4. Use them exactly.
// This file imports nothing, so every other folder can use it safely.

// Where an item came from: 'jira' for an issue, 'conf' for a Confluence page.
export type Source = 'jira' | 'conf';

// Points at one item in one product, for example { source: 'jira', id: '10042' }.
export interface ItemRef {
  source: Source;
  id: string;
}

// The four things an item can do to a shared thing.
export type Action = 'removes' | 'changes' | 'needs' | 'delivers';

// Whether the item is still going on, finished, or deleted.
export type ItemState = 'active' | 'done' | 'deleted';

// Everything we know about one item after reading it.
export interface ItemText {
  ref: ItemRef;
  title: string;
  body: string;
  url: string;
  createdAt: string;          // ISO date-time, e.g. 2027-01-01T09:00:00Z
  dueDate: string | null;     // YYYY-MM-DD, or null when there is no date
  teamId: string;
  ownerId: string | null;
  state: ItemState;
  isFollowup: boolean;        // true when Crosswire itself created this item
}

// A claim exactly as the AI model reported it, before we check it.
export interface RawClaim {
  action: Action;
  thing: string;
  thingKind: string;
  aliases: string[];
  date: string | null;
  quote: string;
  confidence: number;
}

// A checked claim, stored in the database and used by the matching rules.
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

// The five kinds of clash Crosswire can report.
export type ClashType =
  | 'removed_before_needed'
  | 'removed_while_in_use'
  | 'changed_under_you'
  | 'delivered_too_late'
  | 'two_hands';

export type Severity = 'critical' | 'warning' | 'watch';
export type Status = 'open' | 'acknowledged' | 'resolved' | 'not_a_clash';

// A clash the matching rules found, before it is saved.
export interface ClashDraft {
  type: ClashType;
  severity: Severity;
  thingId: string;
  a: Claim;                   // the side that acts
  b: Claim;                   // the side affected
  hitDate: string | null;
  overdue: boolean;
}

// A clash as saved in the database.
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

// One side of a clash, as the current user is allowed to see it.
// If visible is false, every other field must be null.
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

// A clash ready to show a person.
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

// One affected item, used by the "check a change" question.
export interface Affected {
  teamId: string;
  itemKey: string;
  type: ClashType;
  severity: Severity;
  needDate: string | null;
}

// Admin settings, saved in Forge key-value storage.
export interface Settings {
  projects: string[];
  spaces: string[];
  minConfidence: number;
  dailyLimit: number;
}

// The message put on the read queue. It carries IDs only, never content.
export interface ReadMessage {
  source: Source;
  id: string;
  force?: boolean;
  deleted?: boolean;
}
