// Decides what to write after a rematch (docs/EXTRACTION_AND_MATCHING.md section 10 and
// docs/DATA_MODEL.md section 7). This file only decides; the database code applies the steps.
// Keeping the decision pure means the status rules can be tested without Forge.
import type { Clash, ClashDraft } from '../types';
import { fingerprint } from './fingerprint';

// One instruction for the database. The four kinds are the only ones allowed.
export type PlanStep =
  | { kind: 'insert'; draft: ClashDraft; fingerprint: string }   // new clash: save it as open
  | { kind: 'refresh'; id: string; draft: ClashDraft; reopen: boolean } // update text and severity
  | { kind: 'relink'; id: string; draft: ClashDraft }            // dismissed clash: update claim IDs only
  | { kind: 'resolve'; id: string };                             // no longer found: mark resolved

export function planClashChanges(stored: Clash[], drafts: ClashDraft[]): PlanStep[] {
  // Look up stored clashes by fingerprint.
  const byPrint = new Map(stored.map((c) => [c.fingerprint, c]));
  // Remember which stored fingerprints were found again this time.
  const seen = new Set<string>();
  const steps: PlanStep[] = [];

  for (const draft of drafts) {
    const fp = fingerprint(draft.type, draft.thingId, draft.a.itemKey, draft.b.itemKey);
    seen.add(fp);
    const old = byPrint.get(fp);
    if (!old) {
      // Never seen before: create it.
      steps.push({ kind: 'insert', draft, fingerprint: fp });
    } else if (old.status === 'not_a_clash') {
      // A person said "not a clash": never reopen, only keep the claim IDs current.
      steps.push({ kind: 'relink', id: old.id, draft });
    } else {
      // Still there. Reopen it only if it had been resolved.
      steps.push({ kind: 'refresh', id: old.id, draft, reopen: old.status === 'resolved' });
    }
  }

  // Any active clash that was not found again is no longer true, so resolve it.
  for (const old of stored) {
    const active = old.status === 'open' || old.status === 'acknowledged';
    if (active && !seen.has(old.fingerprint)) steps.push({ kind: 'resolve', id: old.id });
  }
  return steps;
}
