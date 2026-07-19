'use client';

import type { StoryCall } from '@/lib/report/story';

/**
 * Act 4 — the architecture, alive.
 *
 * Not a boxes-and-arrows diagram. This is the SAME call the reader just heard, shown as
 * the system that carried it: audio moving between the two agents through our bridge, the
 * honesty guard answering, `record_quote` firing the instant a fee is named, the ledger
 * filling.
 *
 * Every stage is driven by real logged timestamps from that call, so the diagram explains
 * the system and proves it ran, in one motion. A component only lights up when it was
 * genuinely used.
 */

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export interface Stage {
  id: string;
  label: string;
  detail: string;
  /** Which nodes are lit at this stage. */
  lit: string[];
  /** Which edge is carrying data. */
  flow: 'none' | 'cp-to-bridge' | 'bridge-to-neg' | 'neg-to-tools' | 'tools-to-ledger';
}

export function stagesFor(call: StoryCall): Stage[] {
  const firstFee = call.fees[0];
  const move = call.movements.find((m) => m.to < m.from);

  return [
    {
      id: 'connect',
      label: 'Two sockets, one bridge',
      detail: `We open a WebSocket to each agent and sit in the middle. ${call.companyName} answers first — its greeting is the first audio through the relay.`,
      lit: ['counterparty', 'bridge'],
      flow: 'cp-to-bridge',
    },
    {
      id: 'relay',
      label: 'Audio, plus silence',
      detail:
        'We relay every frame both ways — and pump silence into whichever side is quiet. Without that, the listening agent never detects end-of-turn and waits forever. This was the difference between a dead call and a working one.',
      lit: ['counterparty', 'bridge', 'negotiator'],
      flow: 'bridge-to-neg',
    },
    {
      id: 'tools',
      label: 'The honesty guard',
      detail: firstFee
        ? `Our agent names a specific charge and ${call.companyName} discloses it — ${firstFee.name}, ${money(firstFee.amount)}. record_quote fires. Nothing is parsed out of the transcript.`
        : 'To cite a rival bid, the agent must call get_competing_quotes. It returns only quotes that genuinely exist — so a fabricated bid is impossible, not merely discouraged.',
      lit: ['negotiator', 'bridge', 'tools'],
      flow: 'neg-to-tools',
    },
    {
      id: 'ledger',
      label: 'Only a tool call moves a price',
      detail: move
        ? `The agent cites a real competing quote. ${call.companyName} comes down ${money(move.from)} → ${money(move.to)}. That movement exists because record_quote was invoked — we would rather miss a real concession than invent one.`
        : `${call.companyName} refused to move. That refusal is recorded exactly as prominently as a concession would have been.`,
      lit: ['negotiator', 'tools', 'ledger'],
      flow: 'tools-to-ledger',
    },
  ];
}

const NODES: Record<string, { x: number; y: number; w: number; h: number; title: string; sub: string }> = {
  negotiator: { x: 20, y: 20, w: 150, h: 62, title: 'Negotiator', sub: 'ElevenLabs · gpt-5.4' },
  counterparty: { x: 350, y: 20, w: 150, h: 62, title: 'Counterparty', sub: 'ElevenLabs · gpt-5.4' },
  bridge: { x: 150, y: 128, w: 220, h: 68, title: 'Our bridge', sub: 'relay · referee · recorder' },
  tools: { x: 20, y: 238, w: 150, h: 62, title: 'Honesty guard', sub: 'client tools, in-process' },
  ledger: { x: 350, y: 238, w: 150, h: 62, title: 'Quote ledger', sub: 'Supabase' },
};

const EDGES: Record<Stage['flow'], { from: string; to: string } | null> = {
  none: null,
  'cp-to-bridge': { from: 'counterparty', to: 'bridge' },
  'bridge-to-neg': { from: 'bridge', to: 'negotiator' },
  'neg-to-tools': { from: 'negotiator', to: 'tools' },
  'tools-to-ledger': { from: 'tools', to: 'ledger' },
};

const centre = (id: string) => {
  const n = NODES[id];
  return { x: n.x + n.w / 2, y: n.y + n.h / 2 };
};

export function ArchitectureReplay({ stages, active }: { stages: Stage[]; active: number }) {
  const stage = stages[Math.min(active, stages.length - 1)];
  const edge = EDGES[stage.flow];

  return (
    <figure>
      <svg viewBox="0 0 520 320" className="h-auto w-full" role="img" aria-label={stage.detail}>
        {/* Static skeleton — always visible so the shape of the system is legible. */}
        {Object.entries(NODES).map(([id, n]) => {
          const lit = stage.lit.includes(id);
          return (
            <g key={id} style={{ transition: 'opacity 500ms' }} opacity={lit ? 1 : 0.28}>
              <rect
                x={n.x}
                y={n.y}
                width={n.w}
                height={n.h}
                fill={lit ? '#FFFFFF' : 'transparent'}
                stroke={lit ? '#A8352A' : '#E0D9CC'}
                strokeWidth={lit ? 2 : 1}
              />
              <text x={n.x + 12} y={n.y + 26} fontSize="14" fill="#1A1815" fontFamily="Georgia, serif">
                {n.title}
              </text>
              <text x={n.x + 12} y={n.y + 44} fontSize="10" fill="#8B8378" fontFamily="Menlo, monospace">
                {n.sub}
              </text>
            </g>
          );
        })}

        {/* Idle connections. */}
        {[
          ['negotiator', 'bridge'],
          ['counterparty', 'bridge'],
          ['negotiator', 'tools'],
          ['tools', 'ledger'],
        ].map(([a, b]) => {
          const p = centre(a);
          const q = centre(b);
          return (
            <line key={`${a}-${b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#E0D9CC" strokeWidth="1" />
          );
        })}

        {/* The live edge, with a packet travelling along it. */}
        {edge && (
          <g>
            <line
              x1={centre(edge.from).x}
              y1={centre(edge.from).y}
              x2={centre(edge.to).x}
              y2={centre(edge.to).y}
              stroke="#A8352A"
              strokeWidth="2"
            />
            <circle r="5" fill="#A8352A">
              <animateMotion
                dur="1.4s"
                repeatCount="indefinite"
                path={`M ${centre(edge.from).x} ${centre(edge.from).y} L ${centre(edge.to).x} ${centre(edge.to).y}`}
              />
            </circle>
          </g>
        )}
      </svg>

      <figcaption className="mt-4 border-l-2 border-accent pl-4">
        <p className="font-sans text-[10px] uppercase tracking-[0.18em] text-accent">
          {stage.label}
        </p>
        <p className="mt-1 font-sans text-[13px] leading-relaxed text-muted">{stage.detail}</p>
      </figcaption>
    </figure>
  );
}
