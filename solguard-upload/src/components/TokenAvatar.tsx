"use client";

import { useState } from "react";

interface TokenAvatarProps {
  imageUrl: string | null;
  symbol: string;
  size?: "sm" | "md" | "lg";
}

export function TokenAvatar({ imageUrl, symbol, size = "md" }: TokenAvatarProps) {
  const [failed, setFailed] = useState(false);

  const sizeClass =
    size === "sm"
      ? "h-7 w-7 text-[10px]"
      : size === "lg"
      ? "h-10 w-10 text-xs"
      : "h-9 w-9 text-xs";

  if (imageUrl && !failed) {
    return (
      <img
        src={imageUrl}
        alt={symbol}
        onError={() => setFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full border border-slate-700 bg-slate-900 object-cover`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-gradient-to-br from-slate-800 to-slate-900 font-bold text-emerald-300`}
    >
      {symbol.slice(0, 3)}
    </div>
  );
}
