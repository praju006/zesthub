// Zee, the ZestBot mascot. <ZeeDefs /> must be rendered once (root layout).
export function ZeeDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="zee-fur-g" cx="40%" cy="30%" r="80%">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E3ECF4" />
        </radialGradient>
        <filter id="zee-fur" x="-6%" y="-6%" width="112%" height="112%">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="3.5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  )
}

const BODY =
  'M100 30C132 30 152 56 152 88C152 104 158 112 166 128C174 148 170 196 148 210C130 220 70 220 52 210C30 196 26 148 34 128C42 112 48 104 48 88C48 56 68 30 100 30Z'

export type Mood = 'idle' | 'happy' | 'thinking'

/** head = cropped avatar view (use for anything under ~64px). */
export function Zee({ size = 40, mood = 'idle', head = false, className }: { size?: number; mood?: Mood; head?: boolean; className?: string }) {
  const small = size < 48
  return (
    <svg
      role="img"
      aria-label="Zee, the ZestBot mascot"
      width={size}
      height={head ? size : size * 1.2}
      viewBox={head ? '30 24 140 140' : '0 0 200 240'}
      className={className}
    >
      {!head && <ellipse cx="100" cy="226" rx="50" ry="7" fill="#0A0A0A" opacity="0.08" />}
      <g
        filter={small ? undefined : 'url(#zee-fur)'}
        stroke="#D5E3EE"
        strokeWidth={small ? 5 : 2}
        fill="url(#zee-fur-g)"
      >
        {!head && (
          <>
            <ellipse cx="78" cy="214" rx="19" ry="12" />
            <ellipse cx="122" cy="214" rx="19" ry="12" />
          </>
        )}
        <path d={BODY} />
        {!head && (
          <>
            <ellipse cx="40" cy="152" rx="16" ry="34" transform="rotate(10 40 152)" />
            <ellipse cx="160" cy="152" rx="16" ry="34" transform="rotate(-10 160 152)" />
          </>
        )}
      </g>
      <ellipse cx="86" cy="44" rx="20" ry="9" fill="#FFFFFF" opacity="0.7" />
      {!head && <ellipse cx="100" cy="166" rx="34" ry="30" fill="#FFFFFF" opacity="0.5" />}
      <rect x="64" y="54" width="72" height="58" rx="29" fill="#F8E0CB" stroke="#E9CDB5" strokeWidth={small ? 3 : 2.5} />
      {mood === 'happy' ? (
        <>
          <path d="M78 84Q84 76 90 84" fill="none" stroke="#0A0A0A" strokeWidth="3" strokeLinecap="round" />
          <path d="M110 84Q116 76 122 84" fill="none" stroke="#0A0A0A" strokeWidth="3" strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse cx={mood === 'thinking' ? 87 : 84} cy={mood === 'thinking' ? 79 : 82} rx="4.8" ry="5.6" fill="#0A0A0A" />
          <ellipse cx={mood === 'thinking' ? 119 : 116} cy={mood === 'thinking' ? 79 : 82} rx="4.8" ry="5.6" fill="#0A0A0A" />
        </>
      )}
      <ellipse cx="75" cy="94" rx="8" ry="5" fill="#F2A9A0" fillOpacity="0.6" />
      <ellipse cx="125" cy="94" rx="8" ry="5" fill="#F2A9A0" fillOpacity="0.6" />
      {mood === 'thinking' ? (
        <path d="M96 96H106" fill="none" stroke="#0A0A0A" strokeWidth="2.5" strokeLinecap="round" />
      ) : mood === 'happy' ? (
        <path d="M93 92Q100 104 107 92Z" fill="#0A0A0A" stroke="#0A0A0A" strokeWidth="2" strokeLinejoin="round" />
      ) : (
        <path d="M94 93Q100 99 106 93" fill="none" stroke="#0A0A0A" strokeWidth="2.5" strokeLinecap="round" />
      )}
      {mood === 'thinking' && !head && (
        <>
          <circle cx="164" cy="42" r="4" fill="#BFD9EC" />
          <circle cx="177" cy="26" r="7" fill="#BFD9EC" />
        </>
      )}
    </svg>
  )
}
