/**
 * Ray — Harbor Line Movers. The stonewaller.
 *
 * Trucker cap, heavy brows, and a walrus moustache that completely hides his mouth —
 * that is the visual pun: thirty years in the business and you will never see him give
 * anything away. When he talks the moustache barely moves. His accent detail is the
 * patch on the cap.
 */

const INK = '#1A1815';
const ACCENT = '#A8352A';
const PAPER = '#FFFFFF';

export function RayPortrait({
  talking = false,
  frame = false,
  dimmed = false,
}: {
  talking?: boolean;
  frame?: boolean;
  dimmed?: boolean;
}) {
  // The moustache gives one reluctant millimetre. That is all you get.
  const jiggle = talking && frame ? 1.5 : 0;

  return (
    <svg
      viewBox="0 0 120 140"
      role="img"
      aria-label={talking ? 'Ray from Harbor Line, saying as little as possible' : 'Ray from Harbor Line'}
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
      <ellipse cx="60" cy="56" rx="26" ry="29" fill={PAPER} stroke={INK} strokeWidth="2.5" />

      {/* trucker cap: filled crown, long brim, red patch */}
      <path d="M34 42 C34 22 86 22 86 42 L86 44 L34 44 Z" fill={INK} />
      <path d="M30 44 L96 44 L98 49 L30 49 Z" fill={INK} />
      <rect x="52" y="28" width="16" height="11" rx="2" fill={ACCENT} stroke={PAPER} strokeWidth="1.5" />

      {/* brows: two heavy bars, angled in — permanently unimpressed */}
      <path d="M42 55 L56 52" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <path d="M64 52 L78 55" stroke={INK} strokeWidth="4" strokeLinecap="round" />

      {/* eyes, small and level under the brows */}
      <circle cx="50" cy="60" r="2.6" fill={INK} />
      <circle cx="70" cy="60" r="2.6" fill={INK} />

      {/* nose */}
      <path d="M60 63 C59 68 58 70 62 71" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />

      {/* the moustache — where the mouth would be, if you ever got to see it */}
      <g style={{ transform: `translateY(${jiggle}px)`, transition: 'transform 140ms' }}>
        <path
          d="M42 76 C48 68 72 68 78 76 C76 84 66 82 60 79 C54 82 44 84 42 76 Z"
          fill={INK}
        />
      </g>

      {/* shoulders, flannel collar */}
      <path
        d="M18 140 C18 112 38 104 60 104 C82 104 102 112 102 140"
        fill={PAPER}
        stroke={INK}
        strokeWidth="2.5"
      />
      <path d="M46 106 L54 116 M50 104 L58 114" stroke={INK} strokeWidth="1.6" />
      <path d="M74 106 L66 116 M70 104 L62 114" stroke={INK} strokeWidth="1.6" />
    </svg>
  );
}
