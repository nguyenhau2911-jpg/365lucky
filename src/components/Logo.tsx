import { useId } from 'react'

/** 365 Lucky mark: a golden piggy bank with US dollar bills falling around it. */
export function Logo({ size = 44 }: { size?: number }) {
  const clipId = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" role="img" aria-label="365 Lucky logo">
      <defs>
        <clipPath id={clipId}>
          <rect width="48" height="48" rx="14" />
        </clipPath>
      </defs>
      <rect width="48" height="48" rx="14" fill="#122d45" />
      <g clipPath={`url(#${clipId})`}>

      {/* falling US dollar bills */}
      {[
        { x: 9.5, y: 11.5, r: -28, k: 1, dur: 3.4, delay: 0 },
        { x: 23, y: 6.5, r: 14, k: 0.9, dur: 3.9, delay: -1.3 },
        { x: 38, y: 10.5, r: -16, k: 1, dur: 3.2, delay: -2.1 },
        { x: 42, y: 22.5, r: 32, k: 0.75, dur: 4.3, delay: -0.7 },
      ].map((bill) => (
        <g key={`${bill.x}-${bill.y}`} transform={`translate(${bill.x} ${bill.y})`}>
         <g className="bill-fall" style={{ animationDuration: `${bill.dur}s`, animationDelay: `${bill.delay}s` }}>
          <g transform={`rotate(${bill.r}) scale(${bill.k})`}>
          <rect x="-4.6" y="-2.9" width="9.2" height="5.8" rx="0.9" fill="#4cc07a" stroke="#1f7a45" strokeWidth="0.8" />
          <circle r="1.7" fill="#2e9b5c" />
          <text x="0" y="1.1" fontSize="3" fontWeight="700" textAnchor="middle" fill="#e8fff1" fontFamily="Space Grotesk, sans-serif">
            $
          </text>
          </g>
         </g>
        </g>
      ))}

      {/* golden pig */}
      <path d="M10 28.5c-3.2-1.6-3.6-4.6-1.6-6 1.6-1.1 2.6.4 1.9 1.6" stroke="#f5c542" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="14" y="35" width="4.4" height="6" rx="1.8" fill="#e0a21f" />
      <rect x="28" y="35" width="4.4" height="6" rx="1.8" fill="#e0a21f" />
      <ellipse cx="23" cy="29.5" rx="14" ry="10" fill="#f5c542" />
      <ellipse cx="19" cy="26" rx="6" ry="3" fill="#ffe08a" opacity="0.55" />
      <path d="M29.5 21.5 33 16l2.8 6.2z" fill="#e0a21f" />
      <ellipse cx="37" cy="30" rx="4.6" ry="4" fill="#e0a21f" />
      <circle cx="35.8" cy="30" r="0.9" fill="#7a4e08" />
      <circle cx="38.6" cy="30" r="0.9" fill="#7a4e08" />
      <circle cx="33.2" cy="25.6" r="1.3" fill="#122d45" />
      <path d="M18.5 20.2h7.5" stroke="#a8730c" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </svg>
  )
}
