/* The Loomy mark, scaled down for header use — a white note card with a
 * face, woven through with five coloured threads on the brand gradient. */

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg viewBox="0 0 256 256" width={size} height={size} aria-label="Loomy logo">
      <defs>
        <linearGradient id="loomy-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8A7CFF" />
          <stop offset="1" stopColor="#C08CFF" />
        </linearGradient>
      </defs>
      <rect width="256" height="256" rx="60" fill="url(#loomy-bg)" />
      <path
        d="M30 22 L33.5 30.5 L42 34 L33.5 37.5 L30 46 L26.5 37.5 L18 34 L26.5 30.5 Z"
        fill="#fff"
        opacity=".9"
      />
      <circle cx="230" cy="30" r="5" fill="#fff" opacity=".6" />
      <rect x="48" y="40" width="160" height="176" rx="28" fill="#2D2A4A" opacity=".18" />
      <rect x="48" y="40" width="160" height="176" rx="28" fill="#fff" />
      <circle cx="104" cy="92" r="9" fill="#2D2A4A" />
      <circle cx="152" cy="92" r="9" fill="#2D2A4A" />
      <circle cx="107" cy="89" r="3" fill="#fff" />
      <circle cx="155" cy="89" r="3" fill="#fff" />
      <ellipse cx="86" cy="112" rx="10" ry="6" fill="#FFB3C7" opacity=".85" />
      <ellipse cx="170" cy="112" rx="10" ry="6" fill="#FFB3C7" opacity=".85" />
      <path
        d="M116 110 Q128 124 140 110"
        fill="none"
        stroke="#2D2A4A"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <g strokeWidth="14" strokeLinecap="round" fill="none">
        <line x1="66" y1="160" x2="190" y2="160" stroke="#8E7BFF" />
        <line x1="66" y1="182" x2="190" y2="182" stroke="#4DA3FF" />
      </g>
      <g strokeWidth="14" strokeLinecap="round" fill="none">
        <line x1="88" y1="138" x2="88" y2="200" stroke="#FF8FB1" />
        <line x1="128" y1="138" x2="128" y2="200" stroke="#FFC857" />
        <line x1="168" y1="138" x2="168" y2="200" stroke="#5EE0C0" />
      </g>
      <g strokeWidth="14" strokeLinecap="butt" fill="none">
        <line x1="128" y1="152" x2="128" y2="168" stroke="#FFC857" />
        <line x1="88" y1="174" x2="88" y2="190" stroke="#FF8FB1" />
        <line x1="168" y1="174" x2="168" y2="190" stroke="#5EE0C0" />
      </g>
    </svg>
  );
}
