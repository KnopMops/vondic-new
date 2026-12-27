interface VondicLogoProps {
  size?: number;
}

export function VondicLogo({ size = 34 }: VondicLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Vondic Logo"
    >
      <defs>
        <linearGradient id="vondicGrad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B9EFF" />
          <stop offset="100%" stopColor="#2168C4" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#vondicGrad)" />
      <path
        d="M10.5 11.5L17.1 24.5C17.45 25.18 18.55 25.18 18.9 24.5L25.5 11.5"
        stroke="white"
        strokeWidth="3.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="26" cy="24.5" r="2.2" fill="#6EE7B7" />
    </svg>
  );
}
