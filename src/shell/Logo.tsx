// Brand mark for SoarScore: a top-view RC glider climbing a thermal.
// Inline SVG so the header renders it without an extra request and it stays
// crisp at any size. The favicon in public/favicon.svg is the same mark.

export function Logo({ size = 28, title = 'SoarScore logo' }: { size?: number; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={title}
      style={{ flexShrink: 0, display: 'block' }}
    >
      <defs>
        <linearGradient id="soarscore-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#339af0" />
          <stop offset="1" stopColor="#1971c2" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#soarscore-sky)" />
      <path
        d="M22 50c0-6 4-7 4-12 0-3.5-2.5-4.5-2.5-8"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.55"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M42 52c0-7 5-8 5-14 0-4-3-5-3-9"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.35"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g fill="#ffffff">
        <path d="M6 25.5c8-1.6 18-2.2 24.2-2.3l1.8-4.2 1.8 4.2c6.2.1 16.2.7 24.2 2.3l-1.2 2.8c-7.5-1.3-16.5-1.9-23.1-2L32 30l-1.7-3.7c-6.6.1-15.6.7-23.1 2L6 25.5z" />
        <path d="M24.5 36.5h15l-1.5 2.6h-12L24.5 36.5z" />
        <rect x="30.9" y="19" width="2.2" height="21" rx="1.1" />
      </g>
    </svg>
  )
}
