import { useId } from "react";
import { cn } from "@/lib/utils";

const LOW = 252;
const HIGH = 92;
const LOW_HIGH = 196; // top of the climb in the low version

// The Tribe sunrise: ember sky, sun and sea. `progress` runs from 0 (sun on the
// horizon) to 1 (full sun), so the sun climbs as the day gets locked in.
// `low` is a short strip around the horizon, for a header.
export default function SunScene({ progress = 0.5, sunX = 292, low = false, className }) {
  const id = useId();
  const y = LOW - (LOW - (low ? LOW_HIGH : HIGH)) * Math.min(1, Math.max(0, progress));
  const rise = { transform: `translateY(${y}px)`, transition: "transform 900ms cubic-bezier(0.22, 1, 0.36, 1)" };
  return (
    <svg viewBox={low ? "0 108 390 192" : "0 0 390 340"} preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={cn("block h-full w-full", className)}>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8f1c16" />
          <stop offset="0.45" stopColor="#b3261e" />
          <stop offset="0.8" stopColor="#d8472a" />
          <stop offset="1" stopColor="#ee8240" />
        </linearGradient>
        <linearGradient id={`${id}sea`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3d7f90" />
          <stop offset="1" stopColor="#1f4e5f" />
        </linearGradient>
        <clipPath id={`${id}above`}><rect width="390" height="252" /></clipPath>
      </defs>

      <rect width="390" height="253" fill={`url(#${id}sky)`} />
      <g clipPath={`url(#${id}above)`}>
        <g style={rise}>
          <circle cx={sunX} r="148" fill="#ffb347" opacity="0.1" />
          <circle cx={sunX} r="104" fill="#ffb347" opacity="0.16" />
          <circle cx={sunX} r="54" fill="#ffd23f" />
        </g>
      </g>

      {/* Headland, with its shaded side away from the sun */}
      <path d="M0 197c26-7 41 2 60 13 22 13 41 10 63 21 14 7 30 14 47 21H0z" fill="#7a2a1e" />
      <path d="M0 215c20-3 36 5 52 15 17 10 33 13 52 22H0z" fill="#5c1d15" />

      <rect y="252" width="390" height="90" fill={`url(#${id}sea)`} />
      <g fill="#ffd23f">
        <rect x={sunX - 46} y="258" width="92" height="3" rx="1.5" opacity="0.85" />
        <rect x={sunX - 30} y="267" width="66" height="3" rx="1.5" opacity="0.6" />
        <rect x={sunX - 40} y="277" width="44" height="3" rx="1.5" opacity="0.4" />
        <rect x={sunX + 8} y="284" width="30" height="3" rx="1.5" opacity="0.28" />
      </g>
      <path d="M0 292c42-15 78-13 118 0s84 15 128 1 92-12 144 4v45H0z" fill="#2a6375" />
      <path d="M0 292c42-15 78-13 118 0s84 15 128 1 92-12 144 4" fill="none" stroke="#f4efe6" strokeOpacity="0.55" strokeWidth="2.5" />
      <path d="M0 318c46 9 82-13 132-9 52 4 74 21 128 14 48-6 78-20 130-7v26H0z" fill="#1f4e5f" />
    </svg>
  );
}
