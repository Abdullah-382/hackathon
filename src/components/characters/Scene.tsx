'use client';

/**
 * The call, as one drawn scene — the Pudding lesson applied for real this time.
 *
 * Screenshotting the reference showed what "the art" actually is: not floating portraits
 * but a full illustrated environment in one committed colour world, chunky uniform
 * outlines, paper-grain texture, and the story staged inside the picture. So this is a
 * split-screen phone call: our agent's desk on the left, the company's office on the
 * right, a red cord carrying the call across the tear, and the price hanging between
 * them as a swinging tag.
 *
 * Palette is the Editorial system pushed into scene tints: warm papers for walls, ink
 * for every outline, red reserved for the things that matter — the cord, the tag, the
 * one prop each character owns.
 */

import { memo } from 'react';

const INK = '#221E1A';
const WALL_L = '#F4EDDD';
const WALL_R = '#EDE3CC';
const DESK = '#E0D0AE';
const PAPER = '#FBF6E8';
const ACCENT = '#A8352A';
const SUIT = '#3A342D';
const SKIN = '#F6E7D3';

export type SceneSpeaker = 'negotiator' | 'counterparty' | null;

export interface SceneProps {
  companyId: string;
  speaker: SceneSpeaker;
  frame: boolean;
  opening: number | null;
  current: number | null;
  playing: boolean;
}

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export const Scene = memo(function Scene({
  companyId,
  speaker,
  frame,
  opening,
  current,
  playing,
}: SceneProps) {
  const agentTalking = speaker === 'negotiator';
  const cpTalking = speaker === 'counterparty';
  const dropped = opening !== null && current !== null && current < opening;

  return (
    <svg viewBox="0 0 1200 700" style={{ width: '100%', height: 'auto', display: 'block' }} role="img"
      aria-label="Our AI negotiator on a call with the moving company, the current price hanging between them">
      <defs>
        {/* paper grain, the texture that makes flat fills read as printed */}
        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.04 0" />
          <feComposite operator="over" in2="SourceGraphic" />
        </filter>
        <clipPath id="clipL"><path d="M0 0 H612 L588 175 L616 350 L590 525 L612 700 H0 Z" /></clipPath>
        <clipPath id="clipR"><path d="M612 0 H1200 V700 H612 L590 525 L616 350 L588 175 Z" /></clipPath>
      </defs>

      {/* ══ LEFT — our agent's study ══ */}
      <g clipPath="url(#clipL)" opacity={playing && !agentTalking ? 0.68 : 1}
        style={{ transition: 'opacity 400ms' }}>
        <rect x="0" y="0" width="620" height="700" fill={WALL_L} />
        <rect x="0" y="0" width="620" height="700" filter="url(#grain)" fill="none" />
        <rect x="0" y="560" width="620" height="140" fill="#E7DCC2" />
        <line x1="0" y1="560" x2="620" y2="560" stroke={INK} strokeWidth="4" />

        {/* window with the truck that started all this */}
        <rect x="58" y="60" width="200" height="150" fill={PAPER} stroke={INK} strokeWidth="5" />
        <line x1="158" y1="60" x2="158" y2="210" stroke={INK} strokeWidth="4" />
        <line x1="58" y1="135" x2="258" y2="135" stroke={INK} strokeWidth="4" />
        <path d="M70 200 L110 168 L128 200 M140 190 L180 150 L226 200" fill="none" stroke={INK} strokeWidth="3" />
        <g>
          <rect x="82" y="150" width="44" height="26" rx="3" fill={PAPER} stroke={INK} strokeWidth="3" />
          <rect x="126" y="158" width="20" height="18" rx="2" fill={PAPER} stroke={INK} strokeWidth="3" />
          <circle cx="94" cy="178" r="6" fill={INK} />
          <circle cx="134" cy="178" r="6" fill={INK} />
        </g>

        {/* corkboard of gathered quotes */}
        <rect x="320" y="70" width="220" height="150" fill="#EAD9B5" stroke={INK} strokeWidth="5" />
        <rect x="338" y="90" width="70" height="48" fill={PAPER} stroke={INK} strokeWidth="3" transform="rotate(-4 373 114)" />
        <rect x="432" y="88" width="70" height="48" fill={PAPER} stroke={INK} strokeWidth="3" transform="rotate(3 467 112)" />
        <rect x="380" y="150" width="76" height="50" fill={PAPER} stroke={INK} strokeWidth="3" transform="rotate(-2 418 175)" />
        <text x="352" y="120" fontSize="17" fontFamily="Georgia, serif" fill={INK} transform="rotate(-4 373 114)">$1,790</text>
        <text x="446" y="118" fontSize="17" fontFamily="Georgia, serif" fill={INK} transform="rotate(3 467 112)">$3,340</text>
        <text x="394" y="181" fontSize="17" fontFamily="Georgia, serif" fill={ACCENT} transform="rotate(-2 418 175)">beat: ?</text>
        <circle cx="373" cy="94" r="4" fill={ACCENT} />
        <circle cx="467" cy="92" r="4" fill={ACCENT} />
        <circle cx="418" cy="154" r="4" fill={ACCENT} />

        {/* the desk */}
        <rect x="40" y="470" width="540" height="34" rx="6" fill={DESK} stroke={INK} strokeWidth="5" />
        <rect x="70" y="504" width="26" height="130" fill={DESK} stroke={INK} strokeWidth="5" />
        <rect x="500" y="504" width="26" height="130" fill={DESK} stroke={INK} strokeWidth="5" />

        {/* laptop showing its own little ledger — the product inside the product */}
        <g transform="translate(96 386)">
          <rect x="0" y="0" width="150" height="86" rx="6" fill="#2C2823" stroke={INK} strokeWidth="5" />
          <rect x="10" y="10" width="130" height="66" rx="3" fill={PAPER} />
          {[14, 26, 38, 50, 62, 74, 86, 98, 110, 122].map((x, i) => (
            <rect key={x} x={x} y={40 - (i % 4) * 7 - 6} width="7" height={(i % 4) * 7 + 12}
              fill={i % 2 ? ACCENT : INK} opacity="0.85" />
          ))}
        </g>

        {/* coffee — the negotiator does not drink it, which is rather the point */}
        <g transform="translate(300 420)">
          <rect x="0" y="8" width="44" height="44" rx="6" fill={ACCENT} stroke={INK} strokeWidth="4.5" />
          <path d="M44 18 q18 8 0 24" fill="none" stroke={INK} strokeWidth="4.5" />
          <path d="M10 0 q4 -8 8 0 M24 -2 q4 -8 8 0" fill="none" stroke={INK} strokeWidth="3" opacity="0.5" />
        </g>

        {/* our agent */}
        <g transform="translate(360 250)">
          {/* body */}
          <path d="M-14 220 C-14 150 30 128 78 128 C126 128 170 150 170 220 L170 236 L-14 236 Z"
            fill={SUIT} stroke={INK} strokeWidth="5" />
          <path d="M56 132 L78 168 L100 132" fill={PAPER} stroke={INK} strokeWidth="4" />
          {/* arm raising the handset */}
          <path d="M150 190 C186 176 196 130 186 96" fill="none" stroke={SUIT} strokeWidth="26" strokeLinecap="round" />
          <path d="M150 190 C186 176 196 130 186 96" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round"
            style={{ paintOrder: 'stroke' }} opacity="0.001" />
          {/* handset in red */}
          <g transform="rotate(-24 186 84)">
            <rect x="164" y="66" width="46" height="20" rx="10" fill={ACCENT} stroke={INK} strokeWidth="4.5" />
          </g>
          {/* head — the honest machine */}
          <rect x="18" y="8" width="120" height="118" rx="30" fill={PAPER} stroke={INK} strokeWidth="5.5" />
          <line x1="78" y1="8" x2="78" y2="-12" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="78" cy="-18" r="6" fill={agentTalking ? ACCENT : INK} />
          <circle cx="53" cy="56" r="6.5" fill={INK} />
          <circle cx="103" cy="58" r="6.5" fill={INK} />
          {/* waveform mouth */}
          {(agentTalking ? (frame ? [10, 24, 14, 28, 10] : [22, 12, 28, 12, 20]) : [6, 6, 6, 6, 6]).map((h, i) => (
            <rect key={i} x={54 + i * 11} y={96 - h / 2} width="6" height={h} rx="3" fill={ACCENT}
              style={{ transition: 'all 120ms' }} />
          ))}
        </g>
      </g>

      {/* ══ RIGHT — the company's office ══ */}
      <g clipPath="url(#clipR)" opacity={playing && !cpTalking ? 0.68 : 1}
        style={{ transition: 'opacity 400ms' }}>
        <rect x="588" y="0" width="612" height="700" fill={WALL_R} />
        <rect x="588" y="0" width="612" height="700" filter="url(#grain)" fill="none" />
        <rect x="588" y="560" width="612" height="140" fill="#E2D5B8" />
        <line x1="588" y1="560" x2="1200" y2="560" stroke={INK} strokeWidth="4" />
        <CompanyPanel companyId={companyId} talking={cpTalking} frame={frame} />
      </g>

      {/* ══ the tear between the two worlds ══ */}
      <path d="M612 0 L588 175 L616 350 L590 525 L612 700" fill="none" stroke={INK} strokeWidth="6" />

      {/* the call itself: one red cord crossing the tear, marching while live */}
      <path d="M540 348 C570 320 588 372 616 344 C640 322 652 366 682 348"
        fill="none" stroke={ACCENT} strokeWidth="6" strokeLinecap="round"
        strokeDasharray={playing ? '14 10' : 'none'}>
        {playing && (
          <animate attributeName="stroke-dashoffset" from="48" to="0" dur="0.9s" repeatCount="indefinite" />
        )}
      </path>

      {/* the price, hanging over the middle of the deal */}
      <g transform="rotate(-6 604 120)">
        <line x1="604" y1="24" x2="604" y2="86" stroke={ACCENT} strokeWidth="4" />
        <g>
          <path d="M528 86 L680 86 L706 122 L680 158 L528 158 Z" fill={PAPER} stroke={INK} strokeWidth="5.5" />
          <circle cx="666" cy="122" r="7" fill="none" stroke={INK} strokeWidth="4" />
          {opening !== null && dropped && (
            <text x="546" y="116" fontSize="24" fontFamily="Menlo, monospace" fill={INK}
              textDecoration="line-through" opacity="0.55">
              {money(opening)}
            </text>
          )}
          {current !== null && (
            <text x="546" y={dropped ? 148 : 132} fontSize={dropped ? 30 : 34}
              fontFamily="Menlo, monospace" fontWeight="bold" fill={dropped ? ACCENT : INK}>
              {money(current)}
            </text>
          )}
        </g>
      </g>
    </svg>
  );
});

/** The right-hand office, dressed for whoever answers. */
function CompanyPanel({ companyId, talking, frame }: { companyId: string; talking: boolean; frame: boolean }) {
  if (companyId === 'apex') return <MarcusPanel talking={talking} frame={frame} />;
  if (companyId === 'harbor') return <RayPanel talking={talking} frame={frame} />;
  return <DanaPanel talking={talking} frame={frame} />;
}

function DanaPanel({ talking, frame }: { talking: boolean; frame: boolean }) {
  const mouthOpen = talking && frame;
  return (
    <g>
      {/* dispatch board */}
      <rect x="700" y="58" width="300" height="170" fill={PAPER} stroke={INK} strokeWidth="5" />
      <path d="M724 120 Q790 84 850 128 T 976 108" fill="none" stroke={ACCENT} strokeWidth="4" strokeDasharray="10 7" />
      <circle cx="724" cy="120" r="7" fill={INK} />
      <circle cx="976" cy="108" r="7" fill={ACCENT} />
      <text x="722" y="205" fontSize="15" fontFamily="Georgia, serif" fill={INK} opacity="0.7">CAMBRIDGE → BROOKLYN · 215 MI</text>
      {/* boxes in the corner: it is a moving company */}
      <g transform="translate(1035 380)">
        <rect x="0" y="60" width="110" height="82" fill="#E8D9B8" stroke={INK} strokeWidth="5" />
        <rect x="14" y="-8" width="88" height="70" fill="#EFE3C6" stroke={INK} strokeWidth="5" />
        <line x1="0" y1="100" x2="110" y2="100" stroke={INK} strokeWidth="3" />
        <text x="24" y="34" fontSize="15" fontFamily="Georgia, serif" fill={ACCENT} transform="rotate(-2 58 27)">FRAGILE</text>
      </g>
      {/* counter */}
      <rect x="640" y="470" width="380" height="34" rx="6" fill={DESK} stroke={INK} strokeWidth="5" />
      <rect x="680" y="504" width="26" height="130" fill={DESK} stroke={INK} strokeWidth="5" />
      <rect x="940" y="504" width="26" height="130" fill={DESK} stroke={INK} strokeWidth="5" />
      {/* Dana */}
      <g transform="translate(700 250)">
        <path d="M0 220 C0 152 42 130 88 130 C134 130 176 152 176 220 L176 236 L0 236 Z"
          fill="#5A5248" stroke={INK} strokeWidth="5" />
        <ellipse cx="88" cy="66" rx="52" ry="60" fill={SKIN} stroke={INK} strokeWidth="5.5" />
        <path d="M38 60 C32 4 96 -14 118 10 C142 26 146 62 138 92 C136 68 128 44 108 38 C114 52 114 60 112 68 C98 44 62 42 48 60 C42 72 40 84 42 98 C36 90 36 74 38 60 Z" fill={INK} />
        {/* glasses */}
        <rect x="52" y="52" width="30" height="22" rx="5" fill="none" stroke={INK} strokeWidth="4" />
        <rect x="94" y="52" width="30" height="22" rx="5" fill="none" stroke={INK} strokeWidth="4" />
        <line x1="82" y1="62" x2="94" y2="62" stroke={INK} strokeWidth="4" />
        <circle cx="67" cy="63" r="4.5" fill={INK} />
        <circle cx="109" cy="63" r="4.5" fill={INK} />
        <path d="M88 74 C86 82 84 86 90 88" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
        {mouthOpen
          ? <ellipse cx="88" cy="102" rx="9" ry="7" fill={INK} />
          : <path d="M74 100 Q88 108 102 100" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />}
        {/* headset, red earcup, boom */}
        <path d="M40 48 C46 8 130 8 136 48" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        <circle cx="138" cy="62" r="11" fill={ACCENT} stroke={INK} strokeWidth="4" />
        <path d="M136 72 C130 94 114 102 102 104" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        <circle cx="100" cy="105" r="4" fill={INK} />
      </g>
      {/* handset resting — she's on the headset */}
      <g transform="translate(900 430) rotate(8)">
        <rect x="0" y="0" width="64" height="22" rx="11" fill={ACCENT} stroke={INK} strokeWidth="4.5" />
      </g>
    </g>
  );
}

function MarcusPanel({ talking, frame }: { talking: boolean; frame: boolean }) {
  const selling = talking && frame;
  return (
    <g>
      {/* the starburst poster */}
      <g transform="translate(730 70)">
        <path d="M90 0 L108 40 L152 26 L130 66 L172 84 L128 98 L146 140 L104 122 L88 164 L72 122 L28 138 L48 98 L4 82 L48 66 L26 26 L70 40 Z"
          fill={ACCENT} stroke={INK} strokeWidth="5" />
        <text x="52" y="78" fontSize="24" fontFamily="Georgia, serif" fontWeight="bold" fill={PAPER}>BEST</text>
        <text x="46" y="106" fontSize="22" fontFamily="Georgia, serif" fontWeight="bold" fill={PAPER}>RATES!</text>
      </g>
      <text x="940" y="150" fontSize="16" fontFamily="Georgia, serif" fill={INK} opacity="0.55"
        transform="rotate(4 990 145)">*base rate only</text>
      {/* trophy */}
      <g transform="translate(1040 400)">
        <path d="M20 0 H76 L70 44 C66 66 56 74 48 74 C40 74 30 66 26 44 Z" fill="#E9C46A" stroke={INK} strokeWidth="4.5" />
        <rect x="36" y="74" width="24" height="14" fill="#E9C46A" stroke={INK} strokeWidth="4" />
        <rect x="24" y="88" width="48" height="12" fill={INK} />
        <text x="30" y="34" fontSize="12" fontFamily="Georgia, serif" fill={INK}>SALES</text>
      </g>
      <rect x="640" y="470" width="380" height="34" rx="6" fill={DESK} stroke={INK} strokeWidth="5" />
      <rect x="680" y="504" width="26" height="130" fill={DESK} stroke={INK} strokeWidth="5" />
      <rect x="940" y="504" width="26" height="130" fill={DESK} stroke={INK} strokeWidth="5" />
      {/* Marcus */}
      <g transform="translate(700 252)">
        <path d="M0 220 C0 152 42 130 88 130 C134 130 176 152 176 220 L176 236 L0 236 Z"
          fill="#4A4238" stroke={INK} strokeWidth="5" />
        <path d="M62 134 L88 172 L114 134" fill={PAPER} stroke={INK} strokeWidth="4" />
        <path d="M80 150 L88 142 L96 150 L88 162 Z" fill={ACCENT} stroke={INK} strokeWidth="3" />
        <path d="M82 162 L88 214 L96 166 Z" fill={ACCENT} stroke={INK} strokeWidth="3" />
        <ellipse cx="88" cy="64" rx="50" ry="58" fill={SKIN} stroke={INK} strokeWidth="5.5" />
        {/* quiff */}
        <path d="M40 40 C38 4 84 -18 122 0 C142 8 150 -2 154 8 C156 20 146 22 142 32 C138 44 140 48 142 56 C126 26 84 18 60 34 C50 40 44 42 40 40 Z" fill={INK} />
        <path d="M52 42 Q64 32 78 40" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
        <path d="M98 40 Q110 30 124 40" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
        <circle cx="66" cy="56" r="5" fill={INK} />
        <circle cx="112" cy="56" r="5" fill={INK} />
        <path d="M88 62 C86 72 84 76 92 78" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
        {selling ? (
          <g>
            <path d="M62 90 Q88 122 116 90 Q88 106 62 90 Z" fill={INK} />
            <path d="M68 92 Q88 102 108 92 L106 97 Q88 105 70 97 Z" fill={PAPER} />
          </g>
        ) : (
          <path d="M60 92 Q88 112 116 92" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
        )}
        {/* handset pressed to ear with enthusiasm */}
        <g transform="rotate(-30 156 70)">
          <rect x="132" y="56" width="52" height="21" rx="10" fill={ACCENT} stroke={INK} strokeWidth="4.5" />
        </g>
      </g>
    </g>
  );
}

function RayPanel({ talking, frame }: { talking: boolean; frame: boolean }) {
  const jiggle = talking && frame ? 2 : 0;
  return (
    <g>
      {/* warehouse shelving */}
      {[70, 150].map((y) => (
        <g key={y}>
          <line x1="660" y1={y + 60} x2="1160" y2={y + 60} stroke={INK} strokeWidth="5" />
          <rect x={690 + (y % 100)} y={y} width="90" height="58" fill="#E8DABA" stroke={INK} strokeWidth="4" />
          <rect x={840 + (y % 60)} y={y + 8} width="110" height="50" fill="#EFE4C8" stroke={INK} strokeWidth="4" />
          <rect x={1020} y={y + 4} width="70" height="54" fill="#E4D5B2" stroke={INK} strokeWidth="4" />
        </g>
      ))}
      {/* hand truck */}
      <g transform="translate(1060 400) rotate(12)">
        <line x1="0" y1="0" x2="0" y2="150" stroke={INK} strokeWidth="6" />
        <line x1="26" y1="0" x2="26" y2="150" stroke={INK} strokeWidth="6" />
        <line x1="-16" y1="150" x2="26" y2="150" stroke={INK} strokeWidth="6" />
        <circle cx="30" cy="158" r="16" fill="none" stroke={INK} strokeWidth="5" />
      </g>
      <rect x="640" y="470" width="380" height="34" rx="6" fill={DESK} stroke={INK} strokeWidth="5" />
      <rect x="680" y="504" width="26" height="130" fill={DESK} stroke={INK} strokeWidth="5" />
      <rect x="940" y="504" width="26" height="130" fill={DESK} stroke={INK} strokeWidth="5" />
      {/* the phone lies on the counter, on speaker: he will not hold it for you */}
      <g transform="translate(880 442)">
        <rect x="0" y="0" width="70" height="24" rx="12" fill={ACCENT} stroke={INK} strokeWidth="4.5" />
        {talking && (
          <g stroke={INK} strokeWidth="3" opacity="0.6">
            <path d="M78 4 q10 8 0 16" fill="none" />
            <path d="M88 -2 q16 14 0 28" fill="none" />
          </g>
        )}
      </g>
      {/* Ray, arms crossed */}
      <g transform="translate(700 258)">
        <path d="M0 214 C0 148 42 126 88 126 C134 126 176 148 176 214 L176 230 L0 230 Z"
          fill="#6A5F50" stroke={INK} strokeWidth="5" />
        {/* crossed arms */}
        <path d="M18 178 C50 150 126 150 158 178 L150 200 C118 176 58 176 26 200 Z"
          fill="#7A6E5C" stroke={INK} strokeWidth="5" />
        <ellipse cx="88" cy="66" rx="52" ry="56" fill={SKIN} stroke={INK} strokeWidth="5.5" />
        {/* cap */}
        <path d="M36 46 C36 6 140 6 140 46 L140 52 L36 52 Z" fill={INK} />
        <path d="M28 52 L158 52 L164 64 L28 64 Z" fill={INK} />
        <rect x="72" y="20" width="32" height="22" rx="4" fill={ACCENT} stroke={PAPER} strokeWidth="3" />
        {/* brows + eyes */}
        <path d="M52 78 L78 74" stroke={INK} strokeWidth="7" strokeLinecap="round" />
        <path d="M98 74 L124 78" stroke={INK} strokeWidth="7" strokeLinecap="round" />
        <circle cx="66" cy="86" r="4.5" fill={INK} />
        <circle cx="110" cy="86" r="4.5" fill={INK} />
        <path d="M88 90 C86 96 84 99 90 100" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
        {/* the moustache that tells you nothing */}
        <g style={{ transform: `translateY(${jiggle}px)`, transition: 'transform 140ms' }}>
          <path d="M56 108 C64 96 112 96 120 108 C116 122 100 118 88 114 C76 118 60 122 56 108 Z" fill={INK} />
        </g>
      </g>
    </g>
  );
}
