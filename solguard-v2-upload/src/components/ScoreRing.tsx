"use client";

import type { HealthStatus } from "@/lib/types";

interface ScoreRingProps {
  score: number;
  status: HealthStatus;
  size?: number;
  label?: string;
}

export function ScoreRing({
  score,
  status,
  size = 112,
  label = "Health Score",
}: ScoreRingProps) {
  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const dashOffset = circumference - (clamped / 100) * circumference;

  const colorMap: Record<HealthStatus, { stroke: string; text: string; glow: string }> = {
    healthy: {
      stroke: "#10b981",
      text: "text-emerald-400",
      glow: "drop-shadow-[0_0_12px_rgba(16,185,129,0.4)]",
    },
    caution: {
      stroke: "#f59e0b",
      text: "text-amber-400",
      glow: "drop-shadow-[0_0_12px_rgba(245,158,11,0.4)]",
    },
    risk: {
      stroke: "#ef4444",
      text: "text-rose-400",
      glow: "drop-shadow-[0_0_12px_rgba(239,68,68,0.4)]",
    },
  };

  const palette = colorMap[status];

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#1e293b"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={palette.stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            className={`transition-all duration-700 ease-out ${palette.glow}`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`text-2xl font-bold tracking-tight ${palette.text}`}>
            {clamped}
          </span>
          <span className="text-[10px] uppercase tracking-wider text-slate-400">
            / 100
          </span>
        </div>
      </div>
      {label && (
        <span className="mt-1.5 text-xs font-medium text-slate-400">{label}</span>
      )}
    </div>
  );
}
