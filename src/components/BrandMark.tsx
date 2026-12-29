import type { CSSProperties } from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * SmartFarm AI brand mark: a growing leaf above cultivated field lines.
 * Kept as inline SVG so it stays crisp at favicon, navigation and hero sizes.
 */
export function BrandMark({ size = 44, className = '' }: BrandMarkProps) {
  const style: CSSProperties = { width: size, height: size };

  return (
    <span
      className={`brand-mark ${className}`.trim()}
      style={style}
      aria-hidden="true"
    >
      <span className="brand-mark__glow" />
      <svg
        viewBox="0 0 64 64"
        width="100%"
        height="100%"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="49" cy="14.5" r="4.6" fill="#FDE68A" />
        <path
          d="M31.8 48.8C32.5 40.8 33.8 33.1 36.6 25.4"
          stroke="#F8FAFC"
          strokeWidth="3.1"
          strokeLinecap="round"
        />
        <path
          d="M32.7 36.5C20.8 37.8 13.6 31.7 13.9 20.1C25.5 18.8 33.5 24.8 32.7 36.5Z"
          fill="#D9F99D"
        />
        <path
          d="M32.2 35.3C28.3 30.4 23.9 26.9 18.6 23.8"
          stroke="#4D7C0F"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M35.1 30.2C34.7 19.2 41.6 12.5 53.1 12.7C54.3 24.3 47.9 31.5 35.1 30.2Z"
          fill="#A7F3D0"
        />
        <path
          d="M37 28.3C41.1 23.5 45.1 20.1 50.1 17.1"
          stroke="#0F766E"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M9.5 46.7C20.1 42.4 43.7 42.4 54.5 46.7"
          stroke="#ECFCCB"
          strokeOpacity=".92"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <path
          d="M14.5 52.3C23.2 49.7 40.8 49.7 49.5 52.3"
          stroke="#CCFBF1"
          strokeOpacity=".76"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
