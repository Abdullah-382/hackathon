/**
 * Our negotiator, drawn honestly: not a fake human, a machine with a voice.
 *
 * The mouth IS a waveform — five bars that move while it speaks. That is the whole
 * visual thesis of the product in one face: its voice is its identity, and it never
 * pretends to be a person. The antenna is the same admission, made friendly.
 *
 * Line style matches the Editorial system: single-weight ink strokes on paper, one
 * accent detail (the waveform mouth).
 */

const INK = '#1A1815';
const ACCENT = '#A8352A';
const PAPER = '#FFFFFF';

/** Bar heights for the two alternating "talking" frames, and the quiet state. */
const QUIET = [3, 3, 3, 3, 3];
const FRAME_A = [6, 13, 8, 15, 6];
const FRAME_B = [12, 6, 15, 7, 11];

export function AgentPortrait({
  talking = false,
  frame = false,
  dimmed = false,
}: {
  talking?: boolean;
  frame?: boolean;
  dimmed?: boolean;
}) {
  const bars = talking ? (frame ? FRAME_A : FRAME_B) : QUIET;

  return (
    <svg
      viewBox="0 0 120 140"
      role="img"
      aria-label={talking ? 'Our negotiator, speaking' : 'Our negotiator'}
      style={{
        width: '100%',
        height: 'auto',
        display: 'block',
        opacity: dimmed ? 0.45 : 1,
        filter: dimmed ? 'grayscale(1)' : 'none',
        transition: 'opacity 300ms, filter 300ms',
      }}
    >
      {/* antenna — the honest "this is a machine" detail */}
      <line x1="60" y1="18" x2="60" y2="8" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="60" cy="6" r="3" fill={talking ? ACCENT : INK} />

      {/* head */}
      <rect x="30" y="18" width="60" height="62" rx="18" fill={PAPER} stroke={INK} strokeWidth="2.5" />

      {/* eyes — calm dots, slightly asymmetric so it reads drawn, not generated */}
      <circle cx="47" cy="43" r="3.4" fill={INK} />
      <circle cx="73" cy="44" r="3.4" fill={INK} />

      {/* the waveform mouth */}
      <g>
        {bars.map((h, i) => (
          <rect
            key={i}
            x={48 + i * 6}
            y={64 - h / 2}
            width="3.2"
            height={h}
            rx="1.6"
            fill={ACCENT}
            style={{ transition: 'height 120ms, y 120ms' }}
          />
        ))}
      </g>

      {/* shoulders and a suit collar — it represents you, so it dresses for the call */}
      <path
        d="M18 140 C18 110 38 100 60 100 C82 100 102 110 102 140"
        fill={PAPER}
        stroke={INK}
        strokeWidth="2.5"
      />
      <path d="M52 101 L60 114 L68 101" fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
