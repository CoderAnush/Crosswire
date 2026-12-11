// Reads one Jira issue as the app (docs/ARCHITECTURE.md section 7.2).
// Returns the text and facts the reader needs. Never stores the text itself.
import { asApp, route } from '@forge/api';
import { toText } from '../extract/toText';
import { FOLLOWUP_PROPERTY } from '../config';
import type { ItemRef, ItemText } from '../types';

// Jira's release dates are plain YYYY-MM-DD or null. Keep only real dates.
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

// The parts of a Jira fix version this file reads.
interface JiraFixVersion {
  released?: boolean;
  releaseDate?: unknown;
}

// The parts of a Jira issue response this file reads. Every field is optional,
// because the response is trusted to be well formed only as far as we check it.
interface JiraIssue {
  key?: string;
  self?: string;
  fields?: {
    summary?: unknown;
    description?: unknown;
    duedate?: unknown;
    fixVersions?: JiraFixVersion[];
    created?: string;
    project?: { key?: string };
    assignee?: { accountId?: string } | null;
    status?: { statusCategory?: { key?: string } };
  };
}

// Read one issue. Returns null when the issue does not exist or was deleted.
// Throws on any other error, so the queue retries the item later.
export async function fetchJiraItem(ref: ItemRef): Promise<ItemText | null> {
  const res = await asApp().requestJira(
    route`/rest/api/3/issue/${ref.id}?fields=summary,description,duedate,fixVersions,status,project,assignee,created`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`jira issue read failed status=${res.status}`);
  const data = (await res.json()) as JiraIssue;
  const f: NonNullable<JiraIssue['fields']> = data.fields ?? {};

  // The site address comes from the issue's own API link, so we never hard-code it.
  const base = new URL(String(data.self)).origin;

  // Due date: the issue's due date, else the earliest unreleased fix version date, else none.
  const fixDates = (f.fixVersions ?? [])
    .filter((v: JiraFixVersion) => !v.released && isDate(v.releaseDate))
    .map((v: JiraFixVersion) => v.releaseDate as string)
    .sort();
  const dueDate = isDate(f.duedate) ? f.duedate : fixDates[0] ?? null;

  // Is this issue one that Crosswire created itself? Those must never be read again.
  // A 404 on the property means "no property", which is normal.
  const prop = await asApp().requestJira(
    route`/rest/api/3/issue/${ref.id}/properties/${FOLLOWUP_PROPERTY}`);
  const isFollowup = prop.status === 200;

  return {
    ref,
    title: String(f.summary ?? ''),
    body: toText(f.description),
    url: `${base}/browse/${data.key}`,
    createdAt: new Date(f.created ?? Date.now()).toISOString(),
    dueDate,
    // The team is the project key. A team field can replace this later (ARCHITECTURE 7.2).
    teamId: String(f.project?.key ?? String(data.key).split('-')[0]),
    ownerId: f.assignee?.accountId ?? null,
    state: f.status?.statusCategory?.key === 'done' ? 'done' : 'active',
    isFollowup,
  };
}
