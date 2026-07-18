/**
 * Microphone acquisition.
 *
 * The ordering here is load-bearing and easy to get wrong:
 *
 *  1. Construct and resume() the AudioContext SYNCHRONOUSLY inside the click handler,
 *     before any await. iOS Safari only unlocks audio during a real user gesture — after
 *     an await the gesture context is gone, the context stays suspended, and agent audio
 *     never plays with no error anywhere.
 *  2. Then call getUserMedia and nothing else. On denial there is nothing to tear down
 *     and the text lane opens cold.
 *
 * We deliberately do NOT pre-check with enumerateDevices: Safari and hardened Firefox
 * return empty or label-less device lists before permission is granted, which would
 * false-negative mic-capable judges into text mode.
 */

export type MicFailure = 'denied' | 'missing' | 'busy' | 'insecure' | 'unsupported' | 'silent';

export interface MicResult {
  stream: MediaStream | null;
  audioContext: AudioContext | null;
  failure: MicFailure | null;
  message: string | null;
}

/** Copy is per-cause: a judge told the right thing retries, a judge told "error" leaves. */
export const MIC_MESSAGES: Record<MicFailure, string> = {
  denied: 'No microphone access. Switched to text — same questions, same result.',
  missing: 'No microphone on this machine. Text it is — you lose nothing.',
  busy: 'Your microphone is held by another app — Zoom, Teams or Meet. Close it and retry, or type instead.',
  insecure: 'Microphones need a secure connection. Use https, or type instead.',
  unsupported: 'This browser will not share a microphone. Type instead — same agent.',
  silent:
    'Your mic is connected but sending silence — it may be muted in the OS or on the hardware. Check it, or type instead.',
};

/** Must be called synchronously from a click handler, before any await. */
export function unlockAudio(): AudioContext | null {
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export async function requestMicrophone(audioContext: AudioContext | null): Promise<MicResult> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    const failure: MicFailure =
      typeof window !== 'undefined' && !window.isSecureContext ? 'insecure' : 'unsupported';
    return { stream: null, audioContext, failure, message: MIC_MESSAGES[failure] };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return { stream, audioContext, failure: null, message: null };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    const failure: MicFailure =
      name === 'NotAllowedError' || name === 'SecurityError'
        ? 'denied'
        : name === 'NotFoundError' || name === 'OverconstrainedError'
          ? 'missing'
          : name === 'NotReadableError' || name === 'AbortError'
            ? 'busy'
            : 'denied';
    return { stream: null, audioContext, failure, message: MIC_MESSAGES[failure] };
  }
}

/**
 * Watches a granted stream for a mic that reports success but sends silence.
 *
 * This is the failure everyone forgets: permission is GRANTED, the stream object exists,
 * and it produces nothing because the OS muted it or another app holds the device. The
 * agent then waits on silence forever while the judge concludes the product is broken.
 */
export function watchForSilentMic(
  stream: MediaStream,
  audioContext: AudioContext,
  onSilent: (message: string) => void,
  windowMs = 6000,
): () => void {
  let cancelled = false;
  let peak = 0;

  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);

  const buf = new Uint8Array(analyser.frequencyBinCount);
  const sample = () => {
    if (cancelled) return;
    analyser.getByteTimeDomainData(buf);
    for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);

  const timer = setTimeout(() => {
    if (!cancelled && peak < 2) onSilent(MIC_MESSAGES.silent);
  }, windowMs);

  return () => {
    cancelled = true;
    clearTimeout(timer);
    try {
      source.disconnect();
    } catch {
      // already torn down
    }
  };
}
