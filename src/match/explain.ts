// Builds the one-sentence explanation of a clash from a template (UI and rules spec).
// Templates are free, instant and never invent facts. The AI is not used here.
import type { ClashType } from '../types';

// The names and dates the sentence needs. Hidden sides are passed as "another team".
export interface ExplainParts {
  A: string; B: string; T: string; aDate: string | null; bDate: string | null;
}

// Add " on <date>" when there is a date, otherwise add nothing.
const on = (d: string | null) => (d ? ` on ${d}` : '');

export function explain(type: ClashType, p: ExplainParts): string {
  switch (type) {
    case 'removed_before_needed':
      return `${p.B} needs ${p.T}${on(p.bDate)}, but ${p.A} plans to remove it${on(p.aDate)}.`;
    case 'removed_while_in_use':
      return `${p.A} plans to remove ${p.T}${on(p.aDate)}, and ${p.B} still needs it.`;
    case 'changed_under_you':
      return `${p.A} is changing ${p.T}${on(p.aDate)}, which ${p.B} depends on.`;
    case 'delivered_too_late':
      return `${p.B} needs ${p.T}${on(p.bDate)}, but ${p.A} delivers it${on(p.aDate)}.`;
    case 'two_hands':
      return `${p.A} and ${p.B} are both changing ${p.T}.`;
  }
}
