// The queue readers: turn one item ID into claims and clashes (docs/ARCHITECTURE.md sections 6.2 and 6.3).
import { createHash } from 'node:crypto';
import { MAX_KNOWN_THINGS } from './config';
import { bumpCounter, readCounter } from './data/db';
import { claimsByThing, replaceClaims, type NewClaim } from './data/claims';
import { insertClash, listClashes, updateClashStatus } from './data/clashes';
import { deleteItem, getItem, saveItem } from './data/items';
import { getSettings } from './data/settings';
import { findSimilarThingNames, resolveThing } from './data/things';
import { extractClaims, type ExtractStats } from './extract/extract';
import { fingerprint } from './match/fingerprint';
import { planClashChanges, type PlanStep } from './match/plan';
import { findClashes } from './match/rules';
import { runMigrations } from './migrations';
import { fetchItem } from './source';
import type { ClashDraft, ItemText, ReadMessage } from './types';

const today = (): string => new Date().toISOString().slice(0, 10);

// Log one line with IDs and counts only. Never titles, bodies, quotes or names.
function log(itemKey: string, outcome: string, extra: Record<string, number> = {}): void {
  console.log(JSON.stringify({ item: itemKey, outcome, ...extra }));
}

// Hash of the fields that matter. State is included, so moving an issue to Done changes the hash.
function contentHash(item: ItemText): string {
  return createHash('sha256')
    .update(JSON.stringify([item.title, item.body, item.dueDate, item.teamId, item.state]))
    .digest('hex');
}

// Stop counting an item: drop its claims, remove the row, and re-match the Things it touched.
async function removeItem(itemKey: string): Promise<void> {
  const touched = await replaceClaims(itemKey, []);
  await deleteItem(itemKey);
  for (const thingId of touched) await rematch(thingId);
  log(itemKey, 'deleted', { things: touched.length });
}

// Save a draft as an open clash, or refresh the stored one with the same fingerprint.
// insertClash never overwrites status, so a "not a clash" verdict survives.
async function saveDraft(id: string, fp: string, d: ClashDraft): Promise<void> {
  await insertClash({
    id, fingerprint: fp, type: d.type, severity: d.severity, thingId: d.thingId,
    itemA: d.a.itemKey, itemB: d.b.itemKey, claimA: d.a.id, claimB: d.b.id, hitDate: d.hitDate,
  });
}

// Apply one planned change to the clashes table.
async function applyStep(step: PlanStep): Promise<void> {
  if (step.kind === 'insert') {
    await saveDraft(crypto.randomUUID(), step.fingerprint, step.draft);
  } else if (step.kind === 'refresh') {
    const fp = fingerprint(step.draft.type, step.draft.thingId, step.draft.a.itemKey, step.draft.b.itemKey);
    await saveDraft(step.id, fp, step.draft);
    if (step.reopen) await updateClashStatus(step.id, 'open', null, null);
  } else if (step.kind === 'relink') {
    const fp = fingerprint(step.draft.type, step.draft.thingId, step.draft.a.itemKey, step.draft.b.itemKey);
    await saveDraft(step.id, fp, step.draft);
  } else {
    await updateClashStatus(step.id, 'resolved', null, null);
  }
}

// Match one Thing again from its claims (ARCHITECTURE 6.3).
export async function rematch(thingId: string): Promise<void> {
  const claims = await claimsByThing(thingId);
  const drafts = findClashes(claims, today());
  const stored = await listClashes({ thingId });
  for (const step of planClashChanges(stored, drafts)) await applyStep(step);
}

// The queue reader for one item (ARCHITECTURE 6.2). Throwing makes the queue retry the message.
export async function readItem(event: { body: ReadMessage }): Promise<void> {
  const msg = event.body;
  const itemKey = `${msg.source}:${msg.id}`;

  if (msg.deleted) {
    await removeItem(itemKey);
    return;
  }

  const item = await fetchItem({ source: msg.source, id: msg.id });
  if (!item) {
    await removeItem(itemKey);
    return;
  }

  // Crosswire's own follow-up tasks are never read, so they cannot trigger loops.
  if (item.isFollowup) {
    log(itemKey, 'followup');
    return;
  }

  const hash = contentHash(item);
  const stored = await getItem(itemKey);
  if (!msg.force && stored?.contentHash === hash) {
    log(itemKey, 'unchanged');
    return;
  }

  // Daily limit: count the attempt before the model call, so a crash cannot skip the count.
  const settings = await getSettings();
  const counter = `reads:${today()}`;
  if ((await readCounter(counter)) >= settings.dailyLimit) {
    log(itemKey, 'skipped_limit');
    return;
  }
  await bumpCounter(counter);

  const known = await findSimilarThingNames(`${item.title}\n${item.body}`, MAX_KNOWN_THINGS);
  const stats: ExtractStats = { modelClaims: 0, kept: 0, inTokens: 0, outTokens: 0 };
  const raws = await extractClaims(item, known, today(), stats);

  // Resolve one at a time so two claims about the same new Thing cannot race.
  const claims: NewClaim[] = [];
  for (const raw of raws) {
    const thingId = await resolveThing(raw.thing, raw.thingKind, raw.aliases);
    claims.push({ thingId, action: raw.action, date: raw.date, quote: raw.quote, confidence: raw.confidence });
  }

  const touched = await replaceClaims(itemKey, claims);
  // Save the hash last, so a failure above leaves the old hash and the next retry reads again.
  await saveItem({
    itemKey, source: msg.source, sourceId: msg.id, title: item.title, url: item.url,
    teamId: item.teamId, ownerId: item.ownerId, contentHash: hash, state: item.state,
  });
  for (const thingId of touched) await rematch(thingId);

  log(itemKey, 'read', {
    claims: claims.length, things: touched.length,
    inTokens: stats.inTokens, outTokens: stats.outTokens,
  });
}

// The schema migration reader (queued on install and upgrade).
export async function runMigration(): Promise<void> {
  await runMigrations();
}
