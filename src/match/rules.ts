// The clash rules (docs/EXTRACTION_AND_MATCHING.md section 8).
// Given the claims about one Thing, this file says which pairs of teams clash, how
// severe each clash is, and when the damage would start. It is pure: no database,
// no Forge, no clock. "Today" is passed in so tests are repeatable.
import type { Claim, ClashDraft, ClashType, Severity } from '../types';

// Milliseconds in one day, used to count days between two dates.
const DAY = 86_400_000;

// Turn a YYYY-MM-DD date into a whole number of days since 1970, for subtraction.
const toDays = (d: string) => Math.floor(Date.parse(d + 'T00:00:00Z') / DAY);

// Make a severity one level lower: critical becomes warning, anything else becomes watch.
const lower = (s: Severity): Severity => (s === 'critical' ? 'warning' : 'watch');

// Should this claim take part in matching at all?
// Deleted items never count. Finished items count only for a removal still to come.
function counts(c: Claim, today: string): boolean {
  if (c.itemState === 'deleted') return false;
  if (c.itemState === 'done') return c.action === 'removes' && c.date !== null && c.date >= today;
  return true;
}

// Decide what kind of clash two claims make, if any. "a" is the side that acts.
function judge(a: Claim, b: Claim): { type: ClashType; severity: Severity; hitDate: string | null } | null {
  // Rule R1 and R2: one team removes something another team needs.
  if (a.action === 'removes' && b.action === 'needs') {
    // No date on the removal: we cannot tell the order, so warn.
    if (!a.date || !b.date) return { type: 'removed_while_in_use', severity: 'warning', hitDate: a.date };
    // Removal on or before the need: critical.
    if (a.date <= b.date) return { type: 'removed_before_needed', severity: 'critical', hitDate: a.date };
    // Removal after the need: the need is probably met first, so only watch.
    return { type: 'removed_while_in_use', severity: 'watch', hitDate: a.date };
  }
  // Rule R3: one team changes something another team relies on.
  if (a.action === 'changes' && b.action === 'needs') {
    return { type: 'changed_under_you', severity: 'warning', hitDate: a.date };
  }
  // Rule R4: a delivery that arrives after it is needed.
  if (a.action === 'delivers' && b.action === 'needs') {
    if (a.date && b.date && a.date > b.date) {
      return { type: 'delivered_too_late', severity: 'critical', hitDate: b.date };
    }
    return null;
  }
  // Rule R5: two teams changing the same thing at about the same time.
  if (a.action === 'changes' && b.action === 'changes') {
    // Compare item keys so each pair is reported once, not twice.
    if (a.itemKey >= b.itemKey) return null;
    // Dates more than 14 days apart are too far apart to clash.
    if (a.date && b.date && Math.abs(toDays(a.date) - toDays(b.date)) > 14) return null;
    // The earlier known date is the start of the damage.
    const dates = [a.date, b.date].filter((d): d is string => d !== null).sort();
    return { type: 'two_hands', severity: 'watch', hitDate: dates[0] ?? null };
  }
  return null;
}

// Find every clash between the claims about one Thing.
export function findClashes(claims: Claim[], today: string): ClashDraft[] {
  // Only claims that still count take part.
  const live = claims.filter((c) => counts(c, today));
  // Keep one clash per (type, item pair). If a pair produces two, keep the more severe.
  const found = new Map<string, ClashDraft>();
  const rank: Record<Severity, number> = { critical: 3, warning: 2, watch: 1 };

  for (const a of live) {
    for (const b of live) {
      // Skip the same item, the same team, or claims about different Things.
      if (a.itemKey === b.itemKey || a.teamId === b.teamId || a.thingId !== b.thingId) continue;
      const result = judge(a, b);
      if (!result) continue;

      let { severity } = result;
      // A critical clash more than 30 days away is only a warning for now.
      if (severity === 'critical' && result.hitDate && toDays(result.hitDate) - toDays(today) > 30) {
        severity = 'warning';
      }
      // If either claim is not very sure, lower the severity by one level.
      if (Math.min(a.confidence, b.confidence) < 0.75) severity = lower(severity);

      const draft: ClashDraft = {
        type: result.type,
        severity,
        thingId: a.thingId,
        a,
        b,
        hitDate: result.hitDate,
        // Overdue when the hit date has already passed.
        overdue: result.hitDate !== null && result.hitDate < today,
      };
      // The key includes the Thing, so one item pair can clash over two different Things.
      const key = `${draft.type}|${a.thingId}|${a.itemKey}|${b.itemKey}`;
      const prev = found.get(key);
      if (!prev || rank[draft.severity] > rank[prev.severity]) found.set(key, draft);
    }
  }
  return [...found.values()];
}
