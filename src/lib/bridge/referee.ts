/**
 * Deadlock watchdog for two voice agents talking to each other.
 *
 * DESIGN NOTE — this class used to hold a "speaking token" and the relay dropped audio
 * from whichever side did not hold it. That broke the very first live call: the
 * counterparty's greeting was discarded because the negotiator had claimed the floor, so
 * the negotiator heard nothing, and monologued for 75 seconds while the watchdog nudged
 * it in circles.
 *
 * The lesson: dropping frames does not arbitrate a turn, it deletes half the
 * conversation. Turn-taking is already handled properly by ElevenLabs' VAD plus the
 * asymmetric turn_timeout we set at provision time (negotiator 5s, counterparty 12s —
 * the gap is what stops "after you / no, after you").
 *
 * So this is now purely an observer. It never blocks audio. Its only job is to notice
 * when NEITHER side has spoken for a while and poke the conversation back into life.
 */

export type Side = 'negotiator' | 'counterparty';

export interface RefereeOptions {
  /**
   * Mutual silence beyond this triggers a nudge. Generous on purpose: an agent thinking
   * and generating its first audio chunk can easily take 2-3 seconds, and nudging into
   * that is what produced the repeat-loop in the first live call.
   */
  deadlockMs?: number;
  /** Give up and end the call after this many consecutive nudges go unanswered. */
  maxNudges?: number;
  onNudge: (target: Side, reason: string) => void;
  onGiveUp?: () => void;
}

export class TurnReferee {
  private lastAudioAt = Date.now();
  private lastSpeaker: Side | null = null;
  private timer: NodeJS.Timeout | null = null;
  private nudges = 0;
  private consecutiveNudges = 0;

  private readonly deadlockMs: number;
  private readonly maxNudges: number;
  private readonly onNudge: (target: Side, reason: string) => void;
  private readonly onGiveUp?: () => void;

  constructor(opts: RefereeOptions) {
    this.deadlockMs = opts.deadlockMs ?? 7_000;
    this.maxNudges = opts.maxNudges ?? 4;
    this.onNudge = opts.onNudge;
    this.onGiveUp = opts.onGiveUp;
  }

  get stats() {
    return { nudges: this.nudges, lastSpeaker: this.lastSpeaker };
  }

  start(): void {
    this.lastAudioAt = Date.now();
    this.timer = setInterval(() => this.tick(), 1_000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Audio was seen from this side. Never blocks — observation only. */
  observe(side: Side): void {
    this.lastAudioAt = Date.now();
    this.lastSpeaker = side;
    this.consecutiveNudges = 0;
  }

  private tick(): void {
    if (Date.now() - this.lastAudioAt < this.deadlockMs) return;

    this.nudges += 1;
    this.consecutiveNudges += 1;
    this.lastAudioAt = Date.now();

    if (this.consecutiveNudges > this.maxNudges) {
      this.onGiveUp?.();
      return;
    }

    // Nudge whoever did NOT speak last — asking the same agent to repeat itself into a
    // wall is exactly the failure mode we are trying to break.
    const target: Side = this.lastSpeaker === 'negotiator' ? 'counterparty' : 'negotiator';
    this.onNudge(target, 'Sorry — are you still there?');
  }
}
