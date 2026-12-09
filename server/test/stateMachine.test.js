import { describe, expect, test } from 'vitest';
import { STATUSES, evaluateTransition, legalTargets } from '@tt/shared';

// T-030: every (from, to) pair against the table in docs/spec.md section 8.3.
const LEGAL = {
  'backlog>in_progress': 'start',
  'in_progress>in_review': 'submit_for_review',
  'in_progress>blocked': 'block',
  'in_review>done': 'complete',
  'in_review>blocked': 'block',
  'done>in_progress': 'reopen',
};

describe('state machine', () => {
  for (const from of STATUSES) {
    for (const to of STATUSES) {
      if (from === 'blocked') continue; // covered below, it depends on blockedFrom
      test(`${from} -> ${to}`, () => {
        const r = evaluateTransition(from, null, to);
        const expected = LEGAL[`${from}>${to}`];
        if (from === to) expect(r).toMatchObject({ legal: false, code: 'NO_OP_TRANSITION' });
        else if (expected) expect(r).toEqual({ legal: true, action: expected });
        else expect(r).toMatchObject({ legal: false, code: 'ILLEGAL_TRANSITION' });
      });
    }
  }

  test('blocked returns only to the status it was blocked from', () => {
    expect(evaluateTransition('blocked', 'in_progress', 'in_progress')).toEqual({ legal: true, action: 'unblock' });
    expect(evaluateTransition('blocked', 'in_review', 'in_review')).toEqual({ legal: true, action: 'unblock' });
    const wrong = evaluateTransition('blocked', 'in_progress', 'in_review');
    expect(wrong).toMatchObject({ legal: false, code: 'ILLEGAL_TRANSITION' });
    expect(wrong.message).toBe('This task was blocked from In Progress, so unblocking returns it to In Progress, not In Review.');
    for (const to of ['backlog', 'done']) {
      expect(evaluateTransition('blocked', 'in_progress', to).legal).toBe(false);
    }
    expect(evaluateTransition('blocked', 'in_progress', 'blocked')).toMatchObject({ code: 'NO_OP_TRANSITION' });
  });

  test('exactly 8 legal pairs overall', () => {
    let count = 0;
    for (const from of STATUSES) {
      for (const blockedFrom of from === 'blocked' ? ['in_progress', 'in_review'] : [null]) {
        for (const to of STATUSES) if (evaluateTransition(from, blockedFrom, to).legal) count += 1;
      }
    }
    expect(count).toBe(8);
  });

  test('rejection message explains why and lists the alternatives', () => {
    const r = evaluateTransition('backlog', null, 'done');
    expect(r.message).toBe("Can't move from Backlog to Done. A task in Backlog can only move to In Progress.");
    expect(r.legalTargets).toEqual(['in_progress']);
  });

  test('In Review cannot go back to In Progress; Done reopens to In Progress', () => {
    expect(evaluateTransition('in_review', null, 'in_progress').legal).toBe(false);
    expect(evaluateTransition('done', null, 'in_progress')).toEqual({ legal: true, action: 'reopen' });
  });

  test('legalTargets', () => {
    expect(legalTargets('in_review')).toEqual(['done', 'blocked']);
    expect(legalTargets('blocked', 'in_review')).toEqual(['in_review']);
  });
});
