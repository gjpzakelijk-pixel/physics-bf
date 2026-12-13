// Physics BF mascot: a cartoon shark lifting dumbbells. Original artwork, also exported as public/icons/logo.svg.
export function SharkLogo({ size = 48, className, title = 'Physics BF' }: { size?: number; className?: string; title?: string }) {
  return (
    <svg viewBox="14 52 484 446" width={size} height={size * 446 / 484} className={className} role="img" aria-label={title}>
      <defs><linearGradient id="pbf-skin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7cc4ec"/><stop offset="1" stopColor="#4b93c4"/></linearGradient></defs>
      <g stroke="#0a2233" strokeWidth="10" strokeLinejoin="round" strokeLinecap="round">
    {/* tail */}
    <path d="M256 440 L206 488 Q256 470 306 488 Z" fill="#4b93c4"/>
    {/* dorsal fin */}
    <path d="M226 132 Q262 52 300 66 Q284 104 292 138 Z" fill="#5aa6d6"/>
    {/* body */}
    <path d="M256 120 C352 120 392 210 388 300 C384 392 330 452 256 452 C182 452 128 392 124 300 C120 210 160 120 256 120 Z" fill="url(#pbf-skin)"/>
    {/* belly */}
    <path d="M256 312 C304 312 330 350 326 388 C322 426 294 444 256 444 C218 444 190 426 186 388 C182 350 208 312 256 312 Z" fill="#eaf6ff"/>
    {/* mouth */}
    <path d="M190 282 Q256 352 322 282 Q256 304 190 282 Z" fill="#0a2233"/>
  </g>
  {/* teeth */}
  <path d="M206 290 l8 14 l8 -12 l8 14 l8 -13 l9 14 l9 -14 l8 13 l8 -14 l8 12 l8 -14 Z" fill="#fff"/>
  {/* eyes */}
  <g stroke="#0a2233" strokeWidth="8">
    <circle cx="214" cy="224" r="27" fill="#fff"/><circle cx="298" cy="224" r="27" fill="#fff"/>
  </g>
  <circle cx="221" cy="228" r="13" fill="#0a2233"/><circle cx="291" cy="228" r="13" fill="#0a2233"/>
  <circle cx="226" cy="222" r="4.5" fill="#fff"/><circle cx="296" cy="222" r="4.5" fill="#fff"/>
  {/* determined brows */}
  <g stroke="#0a2233" strokeWidth="10" strokeLinecap="round"><path d="M186 190 L236 202"/><path d="M326 190 L276 202"/></g>
  {/* gills */}
  <g stroke="#2f6f99" strokeWidth="6" strokeLinecap="round" fill="none"><path d="M150 262 q-8 14 0 28"/><path d="M164 258 q-8 16 0 32"/><path d="M362 262 q8 14 0 28"/><path d="M348 258 q8 16 0 32"/></g>
  {/* arms */}
  <g stroke="#0a2233" strokeWidth="10" strokeLinejoin="round" fill="#5aa6d6">
    <path d="M168 318 Q108 300 84 206 Q102 186 122 198 Q136 262 186 284 Z"/>
    <path d="M344 318 Q404 300 428 206 Q410 186 390 198 Q376 262 326 284 Z"/>
  </g>
  {/* dumbbells */}
  <g stroke="#0a2233" strokeWidth="8" strokeLinejoin="round">
    <g transform="translate(100 168) rotate(-18)">
      <rect x="-48" y="-6" width="96" height="12" rx="6" fill="#9aa4ad"/>
      <rect x="-62" y="-28" width="20" height="56" rx="7" fill="#2a3138"/><rect x="42" y="-28" width="20" height="56" rx="7" fill="#2a3138"/>
      <rect x="-76" y="-20" width="14" height="40" rx="6" fill="#2a3138"/><rect x="62" y="-20" width="14" height="40" rx="6" fill="#2a3138"/>
    </g>
    <g transform="translate(412 168) rotate(18)">
      <rect x="-48" y="-6" width="96" height="12" rx="6" fill="#9aa4ad"/>
      <rect x="-62" y="-28" width="20" height="56" rx="7" fill="#2a3138"/><rect x="42" y="-28" width="20" height="56" rx="7" fill="#2a3138"/>
      <rect x="-76" y="-20" width="14" height="40" rx="6" fill="#2a3138"/><rect x="62" y="-20" width="14" height="40" rx="6" fill="#2a3138"/>
    </g>
  </g>
  {/* fin tips gripping the bars */}
  <g stroke="#0a2233" strokeWidth="8" fill="#5aa6d6">
    <ellipse cx="100" cy="176" rx="17" ry="14"/><ellipse cx="412" cy="176" rx="17" ry="14"/>
  </g>

    </svg>
  );
}
