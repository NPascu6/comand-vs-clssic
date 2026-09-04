// A rule is a value: testable alone, listed by a handler, recorded by name in the trace.

import type { DomainError, RuleKind, Severity } from './types.ts';

/** No errors means the rule approved. */
export type RuleCheck<TCommand> = (command: TCommand) => DomainError[];

export interface Rule<TCommand> {
  name: string;
  description: string;
  kind: RuleKind;
  check: RuleCheck<TCommand>;
}

export const violation = (code: string, message: string, field?: string, severity: Severity = 'Error'): DomainError =>
  ({ code, message, field, severity });

/** Reads at the call site as `structural('ChangeIsAttributable', 'The release names its designer', check)`. */
export const structural = <TCommand>(name: string, description: string, check: RuleCheck<TCommand>): Rule<TCommand> =>
  ({ name, description, kind: 'Structural', check });
