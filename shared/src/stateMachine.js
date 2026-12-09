// The task lifecycle rules (docs/spec.md section 8.3). Pure functions, no database: the server uses
// them to enforce the rules and to build `allowedTransitions`, the browser only displays the result.
import { STATUSES, STATUS_LABELS } from './enums.js';

// What each status may move to. 'blocked' is special: it can only go back to where it came from.
const TARGETS = Object.freeze({
  backlog: ['in_progress'],
  in_progress: ['in_review', 'blocked'],
  in_review: ['done', 'blocked'],
  blocked: [], // decided by blockedFrom
  done: ['in_progress'], // reopen
});

function actionFor(from, to) {
  if (to === 'blocked') return 'block';
  if (from === 'blocked') return 'unblock';
  if (to === 'done') return 'complete';
  if (from === 'done') return 'reopen';
  if (to === 'in_review') return 'submit_for_review';
  return 'start';
}

const label = (s) => STATUS_LABELS[s] ?? s;

/** The statuses a task may legally move to right now (not counting the "all blockers done" check). */
export function legalTargets(from, blockedFrom = null) {
  if (from === 'blocked') return blockedFrom ? [blockedFrom] : [];
  return [...(TARGETS[from] ?? [])];
}

function listLabels(statuses) {
  const names = statuses.map(label);
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
}

/**
 * @returns {{legal: true, action: string}
 *         | {legal: false, code: 'ILLEGAL_TRANSITION'|'NO_OP_TRANSITION', message: string, legalTargets: string[]}}
 */
export function evaluateTransition(from, blockedFrom, to) {
  const targets = legalTargets(from, blockedFrom);
  if (!STATUSES.includes(to)) {
    return { legal: false, code: 'ILLEGAL_TRANSITION', message: `"${to}" is not a task status.`, legalTargets: targets };
  }
  if (from === to) {
    return {
      legal: false,
      code: 'NO_OP_TRANSITION',
      message: `The task is already ${label(from)}.`,
      legalTargets: targets,
    };
  }
  if (targets.includes(to)) return { legal: true, action: actionFor(from, to) };

  let message;
  if (from === 'blocked' && blockedFrom && STATUSES.includes(to) && (to === 'in_progress' || to === 'in_review')) {
    message = `This task was blocked from ${label(blockedFrom)}, so unblocking returns it to ${label(blockedFrom)}, not ${label(to)}.`;
  } else if (targets.length === 0) {
    message = `Can't move from ${label(from)} to ${label(to)}. A task in ${label(from)} has no legal moves.`;
  } else {
    message = `Can't move from ${label(from)} to ${label(to)}. A task in ${label(from)} can only move to ${listLabels(targets)}.`;
  }
  return { legal: false, code: 'ILLEGAL_TRANSITION', message, legalTargets: targets };
}
