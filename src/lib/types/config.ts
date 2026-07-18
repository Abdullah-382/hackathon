/**
 * Vertical-specific parameters live in YAML, never in code.
 *
 * Challenge brief p3, a stated requirement: "switching your system from movers to auto
 * body shops should mean swapping a config file, not rewriting your agents."
 */

export interface RedFlagRule {
  id: string;
  /** Evaluated against `quote` and `benchmark`, e.g. "quote < benchmark * 0.70" */
  rule: string;
  message: string;
}

export interface BenchmarkConfig {
  source: string;
  model: string;
  params: Record<string, number>;
}

export interface VerticalConfig {
  vertical: string;
  job_spec_fields: string[];
  /** Subset of job_spec_fields the confirm gate demands before any call is placed. */
  required_fields: string[];
  benchmarks: BenchmarkConfig;
  red_flags: RedFlagRule[];
  negotiation_levers: string[];
  fee_taxonomy: string[];
  interview_questions: string[];
  /** Noun used in agent copy, e.g. "move" / "repair". */
  job_noun: string;
  /** Plural noun for counterparties, e.g. "moving companies" / "body shops". */
  counterparty_noun: string;
}

export interface ConcessionPolicy {
  /** Leverage types this counterparty actually yields to. */
  yields_to: string[];
  /** Pressure it deliberately ignores — politeness, repetition, vague pressure. */
  ignores: string[];
  max_concession_pct: number;
}

export interface HiddenFee {
  name: string;
  amount: number;
}

export interface CounterpartyConfig {
  company_id: string;
  name: string;
  persona: string;
  voice_id: string;
  opening_quote: number;
  /**
   * The true floor. Never revealed to the negotiator, and read back from THIS file for
   * the post-call reveal — never authored afterwards to flatter the delta.
   */
  hidden_reservation_price: number;
  hidden_fees: HiddenFee[];
  concession_policy: ConcessionPolicy;
  first_message: string;
}
