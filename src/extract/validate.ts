// Checks the model's answer before anything is saved (docs/EXTRACTION_AND_MATCHING.md section 6).
// Bad claims are dropped one by one; good claims in the same answer are kept.
// This file imports only shared types, so it runs in plain Node tests.
import type { Action, RawClaim } from '../types';

// The four actions the model may report. Anything else is rejected.
const ACTIONS: Action[] = ['removes', 'changes', 'needs', 'delivers'];

// Make text comparable: lower case, and any run of spaces becomes one space.
const squash = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

// True only for a real calendar date written as YYYY-MM-DD (rejects 2027-02-30).
export function isRealDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// Check every claim in the model's answer against the item text.
// raw is whatever the model returned; itemText is the text it was shown; minConfidence is from settings.
// One entry of the model's answer before it is checked. Every field is unknown until checked.
interface RawItem {
  action?: unknown;
  thing?: unknown;
  thingKind?: unknown;
  aliases?: unknown;
  date?: unknown;
  quote?: unknown;
  confidence?: unknown;
}

export function validateClaims(raw: unknown, itemText: string, minConfidence: number): RawClaim[] {
  // The answer must look like { claims: [...] }. Anything else gives no claims.
  const list = (raw as { claims?: unknown })?.claims;
  if (!Array.isArray(list)) return [];

  // The item text in a comparable form, used for the quote check.
  const haystack = squash(itemText);
  const out: RawClaim[] = [];

  for (const c of list as RawItem[]) {
    // Drop anything that is not an object or has an unknown action.
    if (!c || !(ACTIONS as unknown[]).includes(c.action)) continue;
    // The thing name must be text and not too long.
    if (typeof c.thing !== 'string' || !c.thing.trim() || c.thing.length > 200) continue;
    // The quote must appear word for word (ignoring case and spacing) in the item text.
    // This is the main protection against invented facts.
    if (typeof c.quote !== 'string' || !squash(c.quote) || !haystack.includes(squash(c.quote))) continue;
    // Keep only claims the model is sure enough about.
    if (typeof c.confidence !== 'number' || !(c.confidence >= minConfidence)) continue;

    out.push({
      action: c.action as Action,
      thing: c.thing.trim(),
      thingKind: typeof c.thingKind === 'string' ? c.thingKind.slice(0, 30) : 'other',
      aliases: Array.isArray(c.aliases)
        ? c.aliases.filter((a: unknown) => typeof a === 'string').slice(0, 10)
        : [],
      // An impossible or missing date becomes null rather than a wrong date.
      date: isRealDate(c.date) ? c.date : null,
      quote: c.quote.slice(0, 500),
      confidence: Math.min(1, c.confidence),
    });
  }
  // Most confident first, and never more than 15 claims per item.
  return out.sort((a, b) => b.confidence - a.confidence).slice(0, 15);
}
