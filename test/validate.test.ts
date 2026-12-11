// Tests for validateClaims (docs/TEST_CASES.md section 2.4).
// The model's answer is never trusted directly. Each claim must pass these checks,
// or it is thrown away. The quote check is the main defence against invented facts.
import { describe, it, expect } from 'vitest';
import { validateClaims } from '../src/extract/validate';

// The text of the item, as the model was shown it.
const text = 'We will switch off the v1 login endpoint on 12 January.';

// A claim that should pass every check.
const good = {
  action: 'removes', thing: 'v1 login endpoint', date: '2027-01-12',
  quote: 'switch off the v1 login endpoint', confidence: 0.9,
};

// Validate one claim against the test text with the default minimum confidence.
const run = (c: object) => validateClaims({ claims: [c] }, text, 0.6);

describe('validateClaims', () => {
  it('keeps a good claim', () => expect(run(good)).toHaveLength(1));
  it('drops an invented quote', () => expect(run({ ...good, quote: 'delete everything' })).toHaveLength(0));
  it('drops an unknown action', () => expect(run({ ...good, action: 'breaks' })).toHaveLength(0));
  it('drops low confidence', () => expect(run({ ...good, confidence: 0.4 })).toHaveLength(0));
  it('nulls an impossible date', () => expect(run({ ...good, date: '2027-02-30' })[0].date).toBeNull());
  it('ignores case and spacing in quotes', () =>
    expect(run({ ...good, quote: 'SWITCH  off the V1 login endpoint' })).toHaveLength(1));
  it('rejects non-objects', () => expect(validateClaims('nonsense', text, 0.6)).toEqual([]));
  it('caps at 15', () =>
    expect(validateClaims({ claims: Array(20).fill(good) }, text, 0.6)).toHaveLength(15));
});
