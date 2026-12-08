import type { WalletHealthResponse } from "./types";

function formatUsdCompact(val: number): string {
  if (!Number.isFinite(val)) return "$0.00";
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) {
    return `$${val.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }
  return `$${val.toFixed(2)}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function downloadWalletReportCardPng(data: WalletHealthResponse): void {
  const width = 1200;
  const height = 630;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#070b14");
  bg.addColorStop(0.55, "#0b1324");
  bg.addColorStop(1, "#081a18");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient emerald glow
  const glow = ctx.createRadialGradient(220, 120, 10, 220, 120, 420);
  glow.addColorStop(0, "rgba(16, 185, 129, 0.20)");
  glow.addColorStop(1, "rgba(16, 185, 129, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Outer card frame
  drawRoundedRect(ctx, 44, 44, width - 88, height - 88, 28);
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
  ctx.stroke();

  // Brand header
  drawRoundedRect(ctx, 84, 82, 46, 46, 12);
  ctx.fillStyle = "#10b981";
  ctx.fill();
  ctx.fillStyle = "#022c22";
  ctx.font = "bold 24px system-ui, -apple-system, sans-serif";
  ctx.fillText("SG", 92, 113);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 30px system-ui, -apple-system, sans-serif";
  ctx.fillText("SolGuard", 146, 108);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "16px system-ui, -apple-system, sans-serif";
  ctx.fillText("Solana Wallet Health & Token Guard", 146, 132);

  // Wallet short address badge (top right)
  const shortWallet = `${data.wallet.slice(0, 6)}...${data.wallet.slice(-6)}`;
  drawRoundedRect(ctx, width - 330, 86, 246, 40, 12);
  ctx.fillStyle = "rgba(2, 6, 23, 0.75)";
  ctx.fill();
  ctx.strokeStyle = "rgba(51, 65, 85, 0.9)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "600 17px ui-monospace, monospace";
  ctx.fillText(shortWallet, width - 294, 112);

  // Score Ring (left center)
  const cx = 230;
  const cy = 325;
  const r = 104;
  const statusColor =
    data.overallStatus === "healthy"
      ? "#10b981"
      : data.overallStatus === "caution"
      ? "#f59e0b"
      : "#ef4444";

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 18;
  ctx.stroke();

  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + (Math.max(0, Math.min(100, data.overallScore)) / 100) * Math.PI * 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, startAngle, endAngle);
  ctx.strokeStyle = statusColor;
  ctx.lineWidth = 18;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.fillStyle = statusColor;
  ctx.font = "800 62px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(data.overallScore), cx, cy + 16);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("OUT OF 100", cx, cy + 44);
  ctx.textAlign = "left";

  // Right metrics area
  const rx = 400;
  const statusLabel =
    data.overallStatus === "healthy"
      ? "HEALTHY WALLET"
      : data.overallStatus === "caution"
      ? "CAUTION ADVISED"
      : "HIGH RISK DETECTED";

  drawRoundedRect(ctx, rx, 200, 230, 38, 999);
  ctx.fillStyle =
    data.overallStatus === "healthy"
      ? "rgba(16, 185, 129, 0.16)"
      : data.overallStatus === "caution"
      ? "rgba(245, 158, 11, 0.16)"
      : "rgba(239, 68, 68, 0.16)";
  ctx.fill();
  ctx.fillStyle = statusColor;
  ctx.font = "bold 16px system-ui, -apple-system, sans-serif";
  ctx.fillText(statusLabel, rx + 22, 225);

  // Estimated Portfolio Value & Native SOL
  ctx.fillStyle = "#94a3b8";
  ctx.font = "17px system-ui, -apple-system, sans-serif";
  ctx.fillText("Estimated Portfolio Value", rx, 275);
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 44px system-ui, -apple-system, sans-serif";
  ctx.fillText(formatUsdCompact(data.totalPortfolioUsd), rx, 326);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "17px system-ui, -apple-system, sans-serif";
  ctx.fillText("Native SOL Balance", rx + 360, 275);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "700 34px system-ui, -apple-system, sans-serif";
  ctx.fillText(`${data.solBalance.toFixed(2)} SOL`, rx + 360, 322);

  // Breakdown boxes
  const pills = [
    { label: "Healthy", value: data.counts.healthy, color: "#34d399", bg: "rgba(16,185,129,0.14)" },
    { label: "Caution", value: data.counts.caution, color: "#fbbf24", bg: "rgba(245,158,11,0.14)" },
    { label: "High Risk", value: data.counts.risk, color: "#fb7185", bg: "rgba(239,68,68,0.14)" },
    { label: "Scanned", value: data.counts.total, color: "#cbd5e1", bg: "rgba(148,163,184,0.12)" },
  ];

  pills.forEach((pill, i) => {
    const px = rx + i * 176;
    const py = 368;
    drawRoundedRect(ctx, px, py, 160, 86, 16);
    ctx.fillStyle = pill.bg;
    ctx.fill();
    ctx.fillStyle = pill.color;
    ctx.font = "800 30px system-ui, -apple-system, sans-serif";
    ctx.fillText(String(pill.value), px + 18, py + 44);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 15px system-ui, -apple-system, sans-serif";
    ctx.fillText(pill.label, px + 18, py + 68);
  });

  // Footer attribution & disclaimer
  ctx.fillStyle = "#64748b";
  ctx.font = "14px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "Read-only informational report (not financial advice) • Generated by SolGuard",
    84,
    height - 74
  );

  ctx.fillStyle = "#34d399";
  ctx.font = "bold 16px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("Data Powered by CoinGecko API", width - 84, height - 74);

  const link = document.createElement("a");
  link.download = `solguard-report-${data.wallet.slice(0, 6)}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
