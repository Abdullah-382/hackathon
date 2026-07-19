/**
 * Marcus — Apex Relocation. The lowball upseller.
 *
 * Quiffed hair, eyebrows permanently raised in salesmanship, and the widest grin on the
 * board. His accent detail is the loud red tie. When he talks the grin opens into a
 * full sell — he is delighted to hold that rate for you today.
 */

const INK = '#1A1815';
const ACCENT = '#A8352A';
const PAPER = '#FFFFFF';

export function MarcusPortrait({
  talking = false,
  frame = false,
  dimmed = false,
}: {
  talking?: boolean;
  frame?: boolean;
  dimmed?: boolean;
}) {
  const selling = talking && frame;

  return (
    <svg
      viewBox="0 0 120 140"
      role="img"
      aria-label={talking ? 'Marcus from Apex Relocation, mid-pitch' : 'Marcus from Apex Relocation'}
      style={{
        width: '100%',
        height: 'auto',
        display: 'block',
        opacity: dimmed ? 0.45 : 1,
        filter: dimmed ? 'grayscale(1)' : 'none',
        transition: 'opacity 300ms, filter 300ms',
      }}
    >
      {/* face */}
      <ellipse cx="60" cy="52" rx="25" ry="29" fill={PAPER} stroke={INK} strokeWidth="2.5" />

      {/* the quiff — a confident swoop, filled ink */}
      <path
        d="M37 40 C36 22 58 12 74 18 C84 21 90 14 92 20
           C93 26 88 27 86 32 C84 38 84 40 85 44
           C78 30 60 26 48 34 C42 38 39 40 37 40 Z"
        fill={INK}
      />

      {/* eyebrows — raised, always closing */}
      <path d="M44 38 Q50 33 56 37" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M64 37 Q70 32 76 37" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />

      {/* eyes */}
      <circle cx="50" cy="46" r="2.8" fill={INK} />
      <circle cx="70" cy="46" r="2.8" fill={INK} />

      {/* nose */}
      <path d="M60 50 C59 55 58 58 62 59" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />

      {/* the grin — closed it is wide; talking it opens with teeth */}
      {selling ? (
        <g>
          <path d="M45 64 Q60 82 75 64 Q60 74 45 64 Z" fill={INK} />
          <path d="M49 65.5 Q60 71 71 65.5 L70 68 Q60 73 50 68 Z" fill={PAPER} />
        </g>
      ) : (
        <path d="M45 65 Q60 76 75 65" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      )}

      {/* shoulders, jacket, the tie */}
      <path
        d="M18 140 C18 112 38 102 60 102 C82 102 102 112 102 140"
        fill={PAPER}
        stroke={INK}
        strokeWidth="2.5"
      />
      <path d="M48 102 L58 112 L60 108 L62 112 L72 102" fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M57 108 L60 104 L63 108 L60 112 Z" fill={ACCENT} stroke={INK} strokeWidth="1.5" />
      <path d="M58 112 L60 132 L64 114 Z" fill={ACCENT} stroke={INK} strokeWidth="1.5" />
    </svg>
  );
}
