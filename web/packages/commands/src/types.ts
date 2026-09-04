export type Severity = 'Error' | 'Warning';

export interface DomainError {
  code: string;
  message: string;
  field?: string | null;
  severity: Severity;
}

export type RuleKind = 'Structural' | 'Upstream';
export type RuleOutcome = 'Passed' | 'Failed';

export interface TraceEntry {
  rule: string;
  description: string;
  kind: RuleKind;
  outcome: RuleOutcome;
  elapsedMs: number;
  messages: string[];
}

/** Every rule a command ran, in order, with its outcome — the audit record a decision leaves. */
export interface DecisionTrace {
  correlationId: string;
  command: string;
  entries: TraceEntry[];
  approved: boolean;
  passed: number;
  failed: number;
  totalRuleMs: number;
}
