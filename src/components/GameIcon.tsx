import { useId } from 'react';

interface GameIconProps {
  size?: number;
  className?: string;
  animated?: boolean;
}

export default function GameIcon({
  size = 48,
  className = '',
  animated = false,
}: GameIconProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `gi-bg-${uid}`;
  const rimId = `gi-rim-${uid}`;
  const towerId = `gi-tower-${uid}`;
  const waveId = `gi-wave-${uid}`;
  const exitId = `gi-exit-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      className={className}
      role="img"
      aria-label="Ikon Game Simulasi Gempa Kuat"
    >
      <defs>
        <linearGradient id={bgId} x1="16" y1="8" x2="112" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1e334f" />
          <stop offset="55%" stopColor="#132238" />
          <stop offset="100%" stopColor="#0b1524" />
        </linearGradient>
        <linearGradient id={rimId} x1="64" y1="4" x2="64" y2="124" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.65" />
          <stop offset="45%" stopColor="#334155" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#0b1524" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id={towerId} x1="64" y1="22" x2="64" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2c4a6e" />
          <stop offset="100%" stopColor="#132238" />
        </linearGradient>
        <linearGradient id={waveId} x1="18" y1="64" x2="110" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f59e0b" />
          <stop offset="48%" stopColor="#fbbf24" />
          <stop offset="72%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>
        <linearGradient id={exitId} x1="64" y1="86" x2="64" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>

      <rect
        x="4"
        y="4"
        width="120"
        height="120"
        rx="28"
        fill={`url(#${bgId})`}
        stroke={`url(#${rimId})`}
        strokeWidth="3.5"
      />
      <rect
        x="11"
        y="11"
        width="106"
        height="106"
        rx="22"
        stroke="#60a5fa"
        strokeOpacity="0.18"
        strokeWidth="1.5"
      />

      <circle cx="23" cy="23" r="3" fill="#93c5fd" fillOpacity="0.65" />
      <circle cx="105" cy="23" r="3" fill="#93c5fd" fillOpacity="0.65" />

      <path
        d="M22 92 C34 106, 50 112, 64 112 C78 112, 94 106, 106 92"
        stroke="#10b981"
        strokeOpacity="0.45"
        strokeWidth="4"
        strokeLinecap="round"
      />

      <g className={animated ? 'k3-icon-sway' : undefined}>
        <g transform="rotate(-3 64 60)">
          <rect
            x="38"
            y="22"
            width="52"
            height="72"
            rx="5"
            fill={`url(#${towerId})`}
            stroke="#7dc0ff"
            strokeOpacity="0.48"
            strokeWidth="2"
          />
          <rect x="54" y="16" width="20" height="6" rx="2" fill="#1e4f86" />
          <rect x="62" y="11" width="4" height="6" rx="1.5" fill="#F5A623" />

          <rect x="45" y="29" width="15" height="6" rx="1.5" fill="#93c5fd" fillOpacity="0.85" />
          <rect x="68" y="29" width="15" height="6" rx="1.5" fill="#93c5fd" fillOpacity="0.55" />

          <rect x="45" y="40" width="15" height="6" rx="1.5" fill="#93c5fd" fillOpacity="0.65" />
          <rect x="68" y="40" width="15" height="6" rx="1.5" fill="#F5A623" fillOpacity="0.85" />

          <rect x="45" y="51" width="15" height="6" rx="1.5" fill="#ff785a" fillOpacity="0.85" />
          <rect x="68" y="51" width="15" height="6" rx="1.5" fill="#93c5fd" fillOpacity="0.6" />

          <rect x="45" y="62" width="15" height="6" rx="1.5" fill="#93c5fd" fillOpacity="0.55" />
          <rect x="68" y="62" width="15" height="6" rx="1.5" fill="#6ee7b7" fillOpacity="0.85" />

          <rect x="45" y="73" width="15" height="6" rx="1.5" fill="#6ee7b7" fillOpacity="0.72" />
          <rect x="68" y="73" width="15" height="6" rx="1.5" fill="#6ee7b7" fillOpacity="0.95" />
        </g>
      </g>

      <path
        d="M46 90 L64 106 L82 90 L74 90 L64 99 L54 90 Z"
        fill={`url(#${exitId})`}
      />

      <path
        d="M15 67 L34 67 L43 52 L53 84 L64 38 L75 88 L85 50 L94 67 L113 67"
        stroke="#051324"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15 67 L34 67 L43 52 L53 84 L64 38 L75 88 L85 50 L94 67 L113 67"
        stroke={`url(#${waveId})`}
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={animated ? 'k3-wave-trace' : undefined}
      />
    </svg>
  );
}
