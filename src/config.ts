// Crosswire settings that you may want to tune.
// docs/ARCHITECTURE.md section 5 defines these values. Keep every tunable number here
// and nowhere else in the code.

// The AI model used to read items. Confirm it is listed as "active" with list() first.
export const MODEL = 'claude-haiku-5-5';

// The name of the queue that holds item IDs waiting to be read.
export const QUEUE_KEY = 'read-queue';

// How many items the queue reads at the same time.
export const CONCURRENCY = 3;

// The longest piece of text (in characters) sent to the model in one call.
export const CHUNK_CHARS = 8000;

// The most claims we keep from one item. Extra claims are dropped.
export const MAX_CLAIMS = 15;

// How many existing Thing names we show the model so it reuses them.
export const MAX_KNOWN_THINGS = 50;

// Settings used until an admin saves their own.
export const DEFAULT_SETTINGS = {
  projects: [] as string[],
  spaces: [] as string[],
  minConfidence: 0.6,   // claims below this confidence are dropped
  dailyLimit: 500,      // how many items may be read per day
};

// The Jira issue property that marks a task Crosswire created, so it never reads its own work.
export const FOLLOWUP_PROPERTY = 'crosswire.followup';
