// Tests for planClashChanges: deciding what to write to the database after a rematch.
// Each case matches one row of the status rules in docs/DATA_MODEL.md section 7.
import { describe, it, expect } from 'vitest';
import { planClashChanges } from '../src/match/plan';
import { fingerprint } from '../src/match/fingerprint';
import type { Clash, ClashDraft, Status } from '../src/types';
import { claim } from './helpers';

// A draft clash between item conf:1 (acts) and jira:2 (affected).
const draft: ClashDraft = {
  type: 'removed_before_needed',
  severity: 'critical',
  thingId: 't1',
  a: claim({ id: 'a', itemKey: 'conf:1', action: 'removes', teamId: 'PAY', date: '2027-01-12' }),
  b: claim({ id: 'b', itemKey: 'jira:2', action: 'needs', teamId: 'MOB', date: '2027-01-15' }),
  hitDate: '2027-01-12',
  overdue: false,
};

// The fingerprint the same draft gets when it is stored.
const fp = fingerprint(draft.type, draft.thingId, draft.a.itemKey, draft.b.itemKey);

// A clash as already saved in the database, with the given status.
const stored = (status: Status): Clash => ({
  id: 'clash-1', fingerprint: fp, type: 'removed_before_needed', severity: 'critical',
  status, thingId: 't1', itemA: 'conf:1', itemB: 'jira:2', claimA: 'a', claimB: 'b',
  hitDate: '2027-01-12', verdictBy: null, verdictNote: null, followupKey: null,
  updatedAt: '2027-01-01T00:00:00Z',
});

describe('planClashChanges', () => {
  it('a new draft gives insert', () => {
    const steps = planClashChanges([], [draft]);
    expect(steps).toEqual([{ kind: 'insert', draft, fingerprint: fp }]);
  });

  it('an open clash gives refresh and keeps it open', () => {
    const steps = planClashChanges([stored('open')], [draft]);
    expect(steps).toEqual([{ kind: 'refresh', id: 'clash-1', draft, reopen: false }]);
  });

  it('a resolved clash gives refresh with reopen true', () => {
    const steps = planClashChanges([stored('resolved')], [draft]);
    expect(steps).toEqual([{ kind: 'refresh', id: 'clash-1', draft, reopen: true }]);
  });

  it('a not_a_clash gives relink only, so the dismissal survives', () => {
    const steps = planClashChanges([stored('not_a_clash')], [draft]);
    expect(steps).toEqual([{ kind: 'relink', id: 'clash-1', draft }]);
  });

  it('an open clash with no draft gives resolve', () => {
    const steps = planClashChanges([stored('open')], []);
    expect(steps).toEqual([{ kind: 'resolve', id: 'clash-1' }]);
  });

  it('a resolved clash with no draft gives nothing', () => {
    expect(planClashChanges([stored('resolved')], [])).toEqual([]);
  });
});
