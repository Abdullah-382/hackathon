/**
 * Live audio fan-out from the bridge to listening browsers.
 *
 * The bridge relays PCM between the two agents entirely server-side, which meant the most
 * compelling moment in the product — two AIs actually negotiating — was SILENT in the
 * browser. A judge watched a transcript scroll and heard nothing until the recording was
 * written after the call ended.
 *
 * This is the missing pipe. The bridge publishes every frame it relays; any browser
 * listening to that run receives it and plays it. Process-local, matching the bridge
 * itself.
 */

type Side = 'negotiator' | 'counterparty';

export interface LiveFrame {
  side: Side;
  /** base64 pcm_16000 mono */
  audio: string;
  at_s: number;
}

type Listener = (frame: LiveFrame) => void;

const listeners = new Map<string, Set<Listener>>();
/** Rolling tail so a browser joining mid-call hears the current turn, not silence. */
const recent = new Map<string, LiveFrame[]>();

const TAIL_FRAMES = 40; // ~2s at 50ms/frame

export function publishFrame(runId: string, frame: LiveFrame): void {
  const tail = recent.get(runId) ?? [];
  tail.push(frame);
  if (tail.length > TAIL_FRAMES) tail.shift();
  recent.set(runId, tail);

  const subs = listeners.get(runId);
  if (!subs) return;
  for (const fn of subs) {
    try {
      fn(frame);
    } catch {
      // A broken listener must never take down a live negotiation.
    }
  }
}

export function subscribe(runId: string, fn: Listener): () => void {
  let set = listeners.get(runId);
  if (!set) {
    set = new Set();
    listeners.set(runId, set);
  }
  set.add(fn);

  // Replay the tail immediately so playback starts on the current turn.
  for (const frame of recent.get(runId) ?? []) {
    try {
      fn(frame);
    } catch {
      // ignore
    }
  }

  return () => {
    set?.delete(fn);
    if (set && set.size === 0) listeners.delete(runId);
  };
}

export function hasListeners(runId: string): boolean {
  return (listeners.get(runId)?.size ?? 0) > 0;
}

/** Called when a run finishes so the tail does not leak. */
export function clearRun(runId: string): void {
  recent.delete(runId);
  listeners.delete(runId);
}
