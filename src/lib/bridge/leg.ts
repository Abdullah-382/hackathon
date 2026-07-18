/**
 * One ElevenLabs conversation socket.
 *
 * Uses the RAW WebSocket transport, not WebRTC: the `audio` client event is not delivered
 * over WebRTC, and WebRTC hardcodes 48kHz. Both legs are pinned to pcm_16000 at provision
 * time, so relaying between two legs is a base64 passthrough with zero resampling.
 */

import WebSocket from 'ws';
import { EventEmitter } from 'node:events';

const WS_BASE = 'wss://api.elevenlabs.io/v1/convai/conversation';

export interface LegEvents {
  ready: () => void;
  /** Base64 pcm_16000 chunk produced by this agent. */
  audio: (base64: string) => void;
  /** What this agent SAID (its own TTS text). */
  agentText: (text: string) => void;
  /** What this agent HEARD (its ASR of the other side). */
  userText: (text: string) => void;
  toolCall: (call: { tool_name: string; tool_call_id: string; parameters: Record<string, unknown> }) => void;
  interruption: () => void;
  closed: (code: number) => void;
  error: (err: Error) => void;
}

export declare interface ElevenLabsLeg {
  on<K extends keyof LegEvents>(event: K, listener: LegEvents[K]): this;
  emit<K extends keyof LegEvents>(event: K, ...args: Parameters<LegEvents[K]>): boolean;
}

export class ElevenLabsLeg extends EventEmitter {
  private ws: WebSocket | null = null;
  private ready = false;
  private closedFlag = false;

  constructor(
    readonly label: 'negotiator' | 'counterparty',
    private readonly agentId: string,
    private readonly dynamicVariables: Record<string, string | number | boolean>,
  ) {
    super();
  }

  get isOpen(): boolean {
    return this.ready && !this.closedFlag;
  }

  /**
   * Connects, retrying transient failures.
   *
   * Back-to-back runs occasionally get a bare close 3000 with no reason before the
   * session is established — a brief pause and a retry clears it. Failing the whole
   * negotiation on the first flake would make the eval harness far noisier than the
   * agents actually are.
   */
  async connect(attempts = 3): Promise<void> {
    let lastErr: unknown;
    for (let i = 0; i < attempts; i += 1) {
      try {
        return await this.connectOnce();
      } catch (err) {
        lastErr = err;
        this.ready = false;
        this.closedFlag = false;
        if (i < attempts - 1) await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  }

  private connectOnce(): Promise<void> {
    const key = process.env.ELEVENLABS_API_KEY;
    if (!key) throw new Error('ELEVENLABS_API_KEY is not set');

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${WS_BASE}?agent_id=${encodeURIComponent(this.agentId)}`, {
        headers: { 'xi-api-key': key },
      });
      this.ws = ws;

      const failFast = (err: Error) => {
        if (!this.ready) reject(err);
        else this.emit('error', err);
      };

      ws.on('open', () => {
        // Only dynamic_variables here. Format overrides are NOT sent: they are honoured
        // solely when the agent was provisioned with matching platform_settings.overrides,
        // and ours are already pinned to pcm_16000 at provision time.
        ws.send(
          JSON.stringify({
            type: 'conversation_initiation_client_data',
            dynamic_variables: this.dynamicVariables,
          }),
        );
      });

      ws.on('message', (raw: WebSocket.RawData) => {
        let msg: Record<string, any>;
        try {
          msg = JSON.parse(raw.toString());
        } catch {
          return;
        }

        switch (msg.type) {
          case 'conversation_initiation_metadata':
            this.ready = true;
            this.emit('ready');
            resolve();
            break;

          case 'ping':
            // Unanswered pings drop the leg mid-negotiation.
            setTimeout(
              () => this.send({ type: 'pong', event_id: msg.ping_event?.event_id }),
              msg.ping_event?.ping_ms ?? 0,
            );
            break;

          case 'audio': {
            const chunk = msg.audio_event?.audio_base_64 ?? msg.audio_event?.audio_base64;
            if (chunk) this.emit('audio', chunk);
            break;
          }

          case 'agent_response': {
            const text = msg.agent_response_event?.agent_response;
            if (text) this.emit('agentText', text);
            break;
          }

          case 'user_transcript': {
            const text = msg.user_transcription_event?.user_transcript;
            if (text) this.emit('userText', text);
            break;
          }

          case 'client_tool_call':
            this.emit('toolCall', msg.client_tool_call);
            break;

          case 'interruption':
            // The consumer suppresses the last partial agent line rather than rendering
            // text the agent never finished saying.
            this.emit('interruption');
            break;

          default:
            break;
        }
      });

      ws.on('error', (err) => failFast(err instanceof Error ? err : new Error(String(err))));

      ws.on('close', (code, reasonBuf) => {
        this.closedFlag = true;
        this.emit('closed', code);
        if (!this.ready) {
          const reason = reasonBuf?.toString().trim();
          reject(
            new Error(
              `${this.label} socket closed before ready (code ${code}${reason ? `: ${reason}` : ', no reason given'})`,
            ),
          );
        }
      });

      setTimeout(() => {
        if (!this.ready) {
          ws.close();
          reject(new Error(`${this.label} did not become ready within 20s`));
        }
      }, 20_000);
    });
  }

  private send(payload: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(payload));
  }

  /** Feed audio from the other agent in as this agent's "user" input. */
  sendAudio(base64: string): void {
    this.send({ user_audio_chunk: base64 });
  }

  /**
   * A real turn trigger — the receiving agent treats it as its counterpart having spoken
   * and will answer. Used by the deadlock watchdog.
   *
   * NOT sendContextualUpdate: contextual updates are explicitly non-interrupting and only
   * colour the agent's NEXT turn. In a deadlock there is no next turn, so a contextual
   * update produces no speech in exactly the situation the watchdog exists for.
   */
  sendUserMessage(text: string): void {
    this.send({ type: 'user_message', text });
  }

  /** Non-interrupting context injection. This is what INTERJECT uses. */
  sendContextualUpdate(text: string): void {
    this.send({ type: 'contextual_update', text });
  }

  respondToTool(toolCallId: string, result: unknown, isError = false): void {
    this.send({
      type: 'client_tool_result',
      tool_call_id: toolCallId,
      result: typeof result === 'string' ? result : JSON.stringify(result),
      is_error: isError,
    });
  }

  close(): void {
    this.closedFlag = true;
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.close();
  }
}
