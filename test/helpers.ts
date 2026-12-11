// Shared test helpers. Used by the matching tests to build claims quickly.
// Each test overrides only the fields it cares about.
import type { Claim } from '../src/types';

// A default claim. "needs" by team PAY... see the tests for the overrides they use.
export const claim = (over: Partial<Claim>): Claim => ({
  id: 'c', itemKey: 'jira:1', thingId: 't1', teamId: 'PAY', action: 'needs',
  date: null, quote: 'q', confidence: 0.9, itemState: 'active', ...over,
});

// "Today" is fixed so date rules are repeatable on every run.
export const TODAY = '2027-01-01';
