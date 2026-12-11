// DEVELOPMENT ONLY. Runs the written accuracy cases through the real model and scores them
// (docs/TEST_CASES.md section 3, docs/BUILD_PROMPTS.md prompt 5).
// Each case is isolated: its own Things, its own two items, today fixed at 2027-01-01.
// Remove this file's button before release (prompt 17).
import cases from '../../test/cases/cases.json';
import { extractClaims, type ExtractStats } from '../extract/extract';
import { aliasKey } from '../match/alias';
import { findClashes } from '../match/rules';
import type { Claim, ClashType, ItemText, RawClaim, Severity } from '../types';

// The date every case is judged against, so results do not change with the calendar.
export const ACCURACY_TODAY = '2027-01-01';

// One side of a case, exactly as written in test/cases/cases.json.
interface Side { title: string; body: string; team: string; dueDate: string | null }

// One written case. expected is null for cases that must stay silent.
interface CaseSpec {
  id: string;
  group: 'clear' | 'hidden' | 'silent';
  note: string;
  expected: { type: ClashType; severity: Severity } | null;
  a: Side;
  b: Side;
}

// What the screen shows for each case.
export interface CaseResult {
  id: string;
  group: string;
  note: string;
  expectedType: ClashType | null;
  expectedSeverity: Severity | null;
  found: { type: ClashType; severity: Severity }[];
  pass: boolean;          // real: the expected type was found. silent: nothing was found.
  falseAlarm: boolean;    // a silent case that produced a clash
  modelClaims: number;    // claims the model returned for both items
  kept: number;           // claims that passed every check
  inTokens: number;
  outTokens: number;
}

// The JSON file is typed loosely by the bundler, so state its shape once here.
const CASES = cases as unknown as CaseSpec[];

// The list of case IDs and their expected types, for the screen to loop over.
export function listCases(): { id: string; group: string; expectedType: ClashType | null }[] {
  return CASES.map((c) => ({ id: c.id, group: c.group, expectedType: c.expected?.type ?? null }));
}

// Build the ItemText the reader expects from one side of a case.
// Ticket fields that do not matter for the test get fixed values.
function toItem(caseId: string, letter: 'A' | 'B', side: Side): ItemText {
  return {
    ref: { source: 'jira', id: `${caseId}-${letter}` },
    title: side.title,
    body: side.body,
    url: 'https://example.invalid/accuracy',
    createdAt: '2027-01-01T09:00:00Z',
    dueDate: side.dueDate,
    teamId: side.team,
    ownerId: null,
    state: 'active',
    isFollowup: false,
  };
}

// Give each raw claim a Thing ID. Names that match (after aliasKey) share one ID,
// as they would in the database. The map lives only for this case.
function resolveThings(
  raws: RawClaim[],
  item: ItemText,
  things: Map<string, string>,
  nextId: { n: number },
): Claim[] {
  const itemKey = `${item.ref.source}:${item.ref.id}`;
  return raws.map((r, i) => {
    // Every name the model gave for this thing, reduced to its key.
    const keys = [r.thing, ...r.aliases].map(aliasKey).filter(Boolean);
    // Reuse an existing Thing if any of its names is already known.
    let thingId = keys.map((k) => things.get(k)).find((x): x is string => !!x);
    if (!thingId) {
      nextId.n += 1;
      thingId = `t${nextId.n}`;
    }
    // Remember every name for this Thing.
    for (const k of keys) if (!things.has(k)) things.set(k, thingId);
    return {
      id: `${itemKey}#${i}`,
      itemKey,
      thingId,
      teamId: item.teamId,
      action: r.action,
      date: r.date,
      quote: r.quote,
      confidence: r.confidence,
      itemState: 'active',
    };
  });
}

// Run one case and score it. Returns null when the ID is not in the case list.
export async function runAccuracyCase(caseId: string): Promise<CaseResult | null> {
  // Never trust the ID from the screen: it must be one of our written cases.
  const spec = CASES.find((c) => c.id === caseId);
  if (!spec) return null;

  const things = new Map<string, string>();
  const nextId = { n: 0 };
  const itemA = toItem(spec.id, 'A', spec.a);
  const itemB = toItem(spec.id, 'B', spec.b);

  // Read A first with no known Things, as the real reader does.
  const statsA: ExtractStats = { modelClaims: 0, kept: 0, inTokens: 0, outTokens: 0 };
  const rawA = await extractClaims(itemA, [], ACCURACY_TODAY, statsA);
  const claimsA = resolveThings(rawA, itemA, things, nextId);

  // Then read B, showing it the names A used.
  const knownA = [...new Set(rawA.map((r) => r.thing))];
  const statsB: ExtractStats = { modelClaims: 0, kept: 0, inTokens: 0, outTokens: 0 };
  const rawB = await extractClaims(itemB, knownA, ACCURACY_TODAY, statsB);
  const claimsB = resolveThings(rawB, itemB, things, nextId);

  // The matching rules decide the clashes. No model is involved here.
  const drafts = findClashes([...claimsA, ...claimsB], ACCURACY_TODAY);
  const found = drafts.map((d) => ({ type: d.type, severity: d.severity }));

  const expectedType = spec.expected?.type ?? null;
  const pass = expectedType
    ? found.some((f) => f.type === expectedType)
    : found.length === 0;

  return {
    id: spec.id,
    group: spec.group,
    note: spec.note,
    expectedType,
    expectedSeverity: spec.expected?.severity ?? null,
    found,
    pass,
    falseAlarm: expectedType === null && found.length > 0,
    modelClaims: statsA.modelClaims + statsB.modelClaims,
    kept: statsA.kept + statsB.kept,
    inTokens: statsA.inTokens + statsB.inTokens,
    outTokens: statsA.outTokens + statsB.outTokens,
  };
}
