// Tests for the clash rules (docs/EXTRACTION_AND_MATCHING.md section 8).
// Each test describes one situation in plain words. Rules here are exact: change a
// rule only after the test for it is updated on purpose, never just to make a test pass.
import { describe, it, expect } from 'vitest';
import { findClashes } from '../src/match/rules';
import { claim, TODAY } from './helpers';

// A removal from the Payments team, in item conf:1.
const removes = (date: string | null, o = {}) =>
  claim({ id: 'a', itemKey: 'conf:1', teamId: 'PAY', action: 'removes', date, ...o });
// A need from the Mobile team, in item jira:2.
const needs = (date: string | null, o = {}) =>
  claim({ id: 'b', itemKey: 'jira:2', teamId: 'MOB', action: 'needs', date, ...o });
// Run the rules with today fixed.
const one = (claims: ReturnType<typeof claim>[]) => findClashes(claims, TODAY);

describe('findClashes', () => {
  it('removal before need is critical', () => {
    expect(one([removes('2027-01-12'), needs('2027-01-15')])[0])
      .toMatchObject({ type: 'removed_before_needed', severity: 'critical', hitDate: '2027-01-12' });
  });
  it('same day counts as before', () => {
    expect(one([removes('2027-01-15'), needs('2027-01-15')])[0].type).toBe('removed_before_needed');
  });
  it('removal after need is only watch', () => {
    expect(one([removes('2027-01-20'), needs('2027-01-15')])[0])
      .toMatchObject({ type: 'removed_while_in_use', severity: 'watch' });
  });
  it('missing date is a warning', () => {
    expect(one([removes(null), needs('2027-01-15')])[0])
      .toMatchObject({ type: 'removed_while_in_use', severity: 'warning' });
  });
  it('change under a user is a warning', () => {
    const c = claim({ id: 'a', itemKey: 'conf:1', action: 'changes', date: '2027-01-18' });
    expect(one([c, needs(null)])[0]).toMatchObject({ type: 'changed_under_you', severity: 'warning' });
  });
  it('late delivery is critical on the need date', () => {
    const d = claim({ id: 'a', itemKey: 'conf:1', action: 'delivers', date: '2027-01-30' });
    expect(one([d, needs('2027-01-20')])[0])
      .toMatchObject({ type: 'delivered_too_late', severity: 'critical', hitDate: '2027-01-20' });
  });
  it('early delivery is silent', () => {
    const d = claim({ id: 'a', itemKey: 'conf:1', action: 'delivers', date: '2027-01-10' });
    expect(one([d, needs('2027-01-20')])).toHaveLength(0);
  });
  it('two changes appear once', () => {
    const x = claim({ id: 'a', itemKey: 'jira:1', teamId: 'G', action: 'changes', date: '2027-01-10' });
    const y = claim({ id: 'b', itemKey: 'jira:2', teamId: 'S', action: 'changes', date: '2027-01-15' });
    expect(one([x, y])).toHaveLength(1);
    expect(one([y, x])[0]).toMatchObject({ type: 'two_hands', severity: 'watch', hitDate: '2027-01-10' });
  });
  it('changes far apart are silent', () => {
    const x = claim({ itemKey: 'jira:1', teamId: 'G', action: 'changes', date: '2027-01-01' });
    const y = claim({ itemKey: 'jira:2', teamId: 'S', action: 'changes', date: '2027-02-01' });
    expect(one([x, y])).toHaveLength(0);
  });
  it('same team is silent', () => {
    expect(one([removes('2027-01-12'), needs('2027-01-15', { teamId: 'PAY' })])).toHaveLength(0);
  });
  it('different things are silent', () => {
    expect(one([removes('2027-01-12'), needs('2027-01-15', { thingId: 't2' })])).toHaveLength(0);
  });
  it('more than 30 days away is lowered', () => {
    expect(one([removes('2027-02-01'), needs('2027-02-05')])[0].severity).toBe('warning');
  });
  it('exactly 30 days stays critical', () => {
    expect(one([removes('2027-01-31'), needs('2027-02-05')])[0].severity).toBe('critical');
  });
  it('low confidence lowers one level', () => {
    expect(one([removes('2027-01-12', { confidence: 0.7 }), needs('2027-01-15')])[0].severity).toBe('warning');
  });
  it('past date is overdue', () => {
    expect(one([removes('2026-12-20'), needs('2027-01-15')])[0].overdue).toBe(true);
  });
  it('done need is ignored', () => {
    expect(one([removes('2027-01-12'), needs('2027-01-15', { itemState: 'done' })])).toHaveLength(0);
  });
  it('done removal with a future date still counts', () => {
    expect(one([removes('2027-01-12', { itemState: 'done' }), needs('2027-01-15')])).toHaveLength(1);
  });
  it('repeated sentences make one clash', () => {
    expect(one([removes('2027-01-12'), removes('2027-01-12', { id: 'a2' }), needs('2027-01-15')])).toHaveLength(1);
  });
  it('two different things with the same items both clash', () => {
    // Regression: the one-per-pair key used to leave out thingId, so the second
    // Thing's clash silently replaced the first one.
    const drafts = one([
      removes('2027-01-12', { thingId: 't1' }),
      needs('2027-01-15', { thingId: 't1' }),
      removes('2027-01-12', { id: 'a3', thingId: 't2' }),
      needs('2027-01-15', { id: 'b3', thingId: 't2' }),
    ]);
    expect(drafts.map((d) => d.thingId).sort()).toEqual(['t1', 't2']);
  });
});
