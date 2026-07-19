/**
 * Dana — Redline Moving Co. The measured professional.
 *
 * Bob haircut, thin glasses, a dispatcher's headset. Her accent detail is the red
 * earcup: she is the one you actually want to reach on the phone. Talking alternates a
 * calm closed mouth with a small open one — she never over-emotes, because her persona
 * doesn't either.
 */

const INK = '#1A1815';
const ACCENT = '#A8352A';
const PAPER = '#FFFFFF';

export function DanaPortrait({
  talking = false,
  frame = false,
  dimmed = false,
}: {
  talking?: boolean;
  frame?: boolean;
  dimmed?: boolean;
}) {
  const mouthOpen = talking && frame;

  return (
    <svg
      viewBox="0 0 120 140"
      role="img"
      aria-label={talking ? 'Dana from Redline Moving, speaking' : 'Dana from Redline Moving'}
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
      <ellipse cx="60" cy="52" rx="26" ry="30" fill={PAPER} stroke={INK} strokeWidth="2.5" />

      {/* bob — filled ink, tucked behind the right ear */}
      <path
        d="M34 56 C28 24 52 14 62 15 C82 16 92 30 87 50
           C86 40 80 30 70 28 C74 36 74 40 73 44
           C66 34 50 32 42 40 C38 46 37 52 38 60
           C35 60 34 58 34 56 Z"
        fill={INK}
      />
      <path d="M34 56 C33 66 35 72 39 76 C36 66 36 60 37 56 Z" fill={INK} />

      {/* glasses */}
      <rect x="42" y="44" width="14" height="10" rx="2.5" fill="none" stroke={INK} strokeWidth="2" />
      <rect x="64" y="44" width="14" height="10" rx="2.5" fill="none" stroke={INK} strokeWidth="2" />
      <line x1="56" y1="48" x2="64" y2="48" stroke={INK} strokeWidth="2" />
      <circle cx="49" cy="49" r="2.2" fill={INK} />
      <circle cx="71" cy="49" r="2.2" fill={INK} />

      {/* nose */}
      <path d="M60 54 C59 58 58 60 61 61" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />

      {/* mouth — professional, no theatrics */}
      {mouthOpen ? (
        <ellipse cx="60" cy="70" rx="5" ry="3.6" fill={INK} />
      ) : (
        <path d="M53 69 Q60 72.5 67 69" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      )}

      {/* headset: band over the hair, red earcup, mic boom toward the mouth */}
      <path d="M35 42 C38 20 82 20 85 42" fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="86" cy="50" r="5.5" fill={ACCENT} stroke={INK} strokeWidth="2" />
      <path d="M85 55 C82 66 74 70 68 71" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <circle cx="67" cy="71.5" r="2" fill={INK} />

      {/* shoulders, blouse collar */}
      <path
        d="M18 140 C18 112 38 102 60 102 C82 102 102 112 102 140"
        fill={PAPER}
        stroke={INK}
        strokeWidth="2.5"
      />
      <path d="M52 103 L57 111 L60 104 L63 111 L68 103" fill="none" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}
