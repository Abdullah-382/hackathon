'use client';

import { useCallback, useRef, useState } from 'react';
import { useConversation } from '@elevenlabs/react';
import { emptyJobSpec, type JobSpec, type Provenance } from '@/lib/types/job-spec';
import { unlockAudio, requestMicrophone, watchForSilentMic } from '@/lib/elevenlabs/mic';

export type Lane = 'idle' | 'voice' | 'text';
export type AgentState = 'connecting' | 'listening' | 'thinking' | 'speaking';

export interface Turn {
  who: 'agent' | 'you';
  text: string;
}

/**
 * Drives the Estimator session for both lanes.
 *
 * The voice and text lanes are the SAME agent with the same questions and the same
 * `update_spec` tool — text is a co-equal door, not a downgrade offered after a failure.
 */
export function useEstimator(jobId: string) {
  const [spec, setSpec] = useState<JobSpec>(() => emptyJobSpec(jobId, 'movers'));
  const [turns, setTurns] = useState<Turn[]>([]);
  const [lane, setLane] = useState<Lane>('idle');
  const [state, setState] = useState<AgentState>('connecting');
  const [notice, setNotice] = useState<string | null>(null);
  const [toolFired, setToolFired] = useState(false);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);

  const justLanded = useRef<Set<string>>(new Set());
  const [landedTick, setLandedTick] = useState(0);
  const cleanupMic = useRef<(() => void) | null>(null);

  const applyPatch = useCallback(
    (patch: Record<string, unknown>, provenance: Provenance) => {
      const touched: string[] = [];

      setSpec((prev) => {
        const next: JobSpec = { ...prev, field_provenance: { ...prev.field_provenance } };
        const mark = (field: keyof JobSpec) => {
          touched.push(field as string);
          next.field_provenance[field as string] = provenance;
        };

        const loc = (which: 'origin' | 'destination') => {
          const city = patch[`${which}_city`];
          const st = patch[`${which}_state`];
          const floor = patch[`${which}_floor`];
          const elev = patch[`${which}_elevator`];
          if (city === undefined && st === undefined && floor === undefined && elev === undefined)
            return;
          const base = next[which] ?? { city: '', state: '', floor: 1, elevator: false };
          next[which] = {
            city: typeof city === 'string' ? city : base.city,
            state: typeof st === 'string' ? st : base.state,
            floor: typeof floor === 'number' ? floor : base.floor,
            elevator: typeof elev === 'boolean' ? elev : base.elevator,
          };
          mark(which);
        };
        loc('origin');
        loc('destination');

        const scalar = (key: keyof JobSpec, type: 'number' | 'string') => {
          const v = patch[key as string];
          if (v === undefined || v === null) return;
          if (type === 'number' && typeof v === 'number') {
            (next[key] as number) = v;
            mark(key);
          } else if (type === 'string' && typeof v === 'string' && v.trim()) {
            (next[key] as string) = v.trim();
            mark(key);
          }
        };
        scalar('distance_mi', 'number');
        scalar('bedrooms', 'number');
        scalar('stairs_flights', 'number');
        scalar('long_carry_ft', 'number');
        scalar('parking', 'string');
        scalar('date', 'string');

        if (Array.isArray(patch.large_items)) {
          const items = (patch.large_items as unknown[]).filter(
            (i): i is string => typeof i === 'string',
          );
          if (items.length) {
            next.large_items = Array.from(new Set([...next.large_items, ...items]));
            mark('large_items');
          }
        }
        return next;
      });

      if (touched.length) {
        justLanded.current = new Set(touched);
        setLandedTick((t) => t + 1);
        setTimeout(() => {
          justLanded.current = new Set();
          setLandedTick((t) => t + 1);
        }, 700);
      }
    },
    [],
  );

  const conversation = useConversation({
    onConnect: () => setState('listening'),
    onDisconnect: () => setLane('idle'),
    onModeChange: ({ mode }: { mode: string }) =>
      setState(mode === 'speaking' ? 'speaking' : 'listening'),
    onMessage: ({ message, source }: { message: string; source: string }) => {
      if (!message?.trim()) return;
      setTurns((t) => [...t, { who: source === 'user' ? 'you' : 'agent', text: message }]);
    },
    onError: (e: unknown) => setNotice(typeof e === 'string' ? e : 'The session dropped.'),
    clientTools: {
      // Name is case-sensitive and must match the dashboard registration exactly.
      update_spec: (params: Record<string, unknown>) => {
        setToolFired(true);
        applyPatch(params, 'speech');
        return 'recorded';
      },
    },
  });

  const start = useCallback(
    async (which: 'voice' | 'text') => {
      setNotice(null);
      setState('connecting');

      // Synchronously, before ANY await — iOS Safari only unlocks audio inside the
      // gesture, and after an await the gesture is gone.
      const ctx = which === 'voice' ? unlockAudio() : null;

      if (which === 'voice') {
        const mic = await requestMicrophone(ctx);
        if (!mic.stream) {
          setNotice(mic.message);
          setLane('text');
          which = 'text';
        } else {
          setMicStream(mic.stream);
          if (ctx) cleanupMic.current = watchForSilentMic(mic.stream, ctx, (m) => setNotice(m));
        }
      }

      try {
        const res = await fetch('/api/eleven/token', { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? 'token request failed');

        // Assert against the agent's ACTUAL registered tools, not our own constant —
        // comparing a literal to itself would pass while the remote agent has nothing
        // registered, which is the silent failure this guards.
        if (
          Array.isArray(json.registeredTools) &&
          json.registeredTools.length > 0 &&
          !json.registeredTools.includes('update_spec')
        ) {
          setNotice(
            'The estimator agent has no update_spec tool registered — the spec card will not fill. Re-run npm run provision.',
          );
        }

        await conversation.startSession({
          conversationToken: json.token,
          connectionType: which === 'voice' ? 'webrtc' : 'websocket',
          ...(which === 'text' ? { textOnly: true } : {}),
        } as Parameters<typeof conversation.startSession>[0]);

        setLane(which);
      } catch (e) {
        setNotice(e instanceof Error ? e.message : 'Could not start the session.');
        setLane('idle');
      }
    },
    [conversation],
  );

  const stop = useCallback(async () => {
    cleanupMic.current?.();
    cleanupMic.current = null;
    micStream?.getTracks().forEach((t) => t.stop());
    setMicStream(null);
    await conversation.endSession().catch(() => undefined);
    setLane('idle');
  }, [conversation, micStream]);

  const sendText = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      conversation.sendUserMessage(text.trim());
      setTurns((t) => [...t, { who: 'you', text: text.trim() }]);
    },
    [conversation],
  );

  const typing = useCallback(() => {
    // Stops the agent talking over a judge who is mid-sentence.
    conversation.sendUserActivity?.();
  }, [conversation]);

  /**
   * Folds a parsed document into the same spec the interview is filling, then tells the
   * agent what arrived.
   *
   * Uses `sendContextualUpdate` rather than `sendUserMessage` deliberately: a contextual
   * update gives the agent the information without forcing an immediate reply, so it
   * folds the document into its next natural turn instead of interrupting the customer
   * mid-sentence to announce it.
   */
  const applyDocument = useCallback(
    (patch: Record<string, unknown>, summary: string) => {
      applyPatch(patch, 'document');

      const fields = Object.keys(patch);
      if (fields.length === 0) return;

      try {
        conversation.sendContextualUpdate?.(
          `The customer uploaded a document. It states: ${summary} ` +
            `Fields read from it: ${fields.join(', ')}. ` +
            `Acknowledge briefly what you now have, then ask only about what is still missing. ` +
            `Do not re-ask anything the document already answered.`,
        );
      } catch {
        // Non-fatal — the spec card is already updated either way.
      }
    },
    [applyPatch, conversation],
  );

  return {
    spec,
    setSpec,
    micStream,
    turns,
    lane,
    state,
    notice,
    toolFired,
    justLanded: justLanded.current,
    landedTick,
    start,
    stop,
    sendText,
    typing,
    applyPatch,
    applyDocument,
  };
}
