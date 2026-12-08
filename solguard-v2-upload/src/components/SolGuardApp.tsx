"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Filter,
  Flame,
  Info,
  Loader2,
  Lock,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  Unlock,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import type {
  HealthStatus,
  TokenGuardReport,
  TrendingPoolItem,
  WalletHealthResponse,
} from "@/lib/types";
import { downloadWalletReportCardPng } from "@/lib/reportCard";
import { ScoreRing } from "./ScoreRing";
import { Sparkline } from "./Sparkline";
import { TokenAvatar } from "./TokenAvatar";

interface SolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  connect: () => Promise<{ publicKey: { toString: () => string } }>;
  disconnect?: () => Promise<void>;
}

declare global {
  interface Window {
    phantom?: { solana?: SolanaProvider };
    solana?: SolanaProvider;
    solflare?: SolanaProvider;
  }
}

const SAMPLE_WALLETS = [
  {
    label: "Toly (Solana Co-Founder)",
    pubkey: "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY",
  },
  {
    label: "Active Solana DeFi Wallet",
    pubkey: "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg",
  },
  {
    label: "Jupiter Ecosystem Wallet",
    pubkey: "2rN7nM8P4aF2p9jE5rF4L9z4gK4P8gW4Y2u4B8kQ7h2S",
  },
];

const SAMPLE_TOKENS = [
  { symbol: "SOL", mint: "So11111111111111111111111111111111111111112" },
  { symbol: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
  { symbol: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
  { symbol: "WIF", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm" },
  { symbol: "RAY", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R" },
];

const COMPARE_PRESETS = [
  {
    label: "JUP vs RAY",
    a: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    b: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
  },
  {
    label: "BONK vs WIF",
    a: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    b: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  },
  {
    label: "SOL vs JUP",
    a: "So11111111111111111111111111111111111111112",
    b: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  },
];

function formatUsd(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  if (val === 0) return "$0.00";
  if (val < 0.0001) return `$${val.toExponential(2)}`;
  if (val < 1) return `$${val.toFixed(4)}`;
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) {
    return `$${val.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }
  return `$${val.toFixed(2)}`;
}

function formatQty(val: number | undefined): string {
  if (val === undefined || !Number.isFinite(val)) return "0";
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(2)}K`;
  if (val < 0.01) return val.toFixed(5);
  return val.toFixed(3);
}

function shortAddr(addr: string): string {
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 5)}…${addr.slice(-4)}`;
}

function StatusBadge({ status }: { status: HealthStatus }) {
  if (status === "healthy") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
        <ShieldCheck className="h-3.5 w-3.5" />
        Healthy
      </span>
    );
  }
  if (status === "caution") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-300">
        <AlertTriangle className="h-3.5 w-3.5" />
        Caution
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-300">
      <ShieldAlert className="h-3.5 w-3.5" />
      High Risk
    </span>
  );
}

export function SolGuardApp() {
  const [activeTab, setActiveTab] = useState<"wallet" | "token" | "compare">(
    "wallet"
  );

  // Connected wallet state (read-only)
  const [connectedWallet, setConnectedWallet] = useState<string | null>(null);
  const [walletConnectError, setWalletConnectError] = useState<string | null>(
    null
  );

  // Wallet scan state
  const [walletInput, setWalletInput] = useState(SAMPLE_WALLETS[0].pubkey);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletData, setWalletData] = useState<WalletHealthResponse | null>(
    null
  );
  const [expandedMint, setExpandedMint] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Wallet holdings filter state
  const [statusFilter, setStatusFilter] = useState<"all" | HealthStatus>("all");
  const [hideDust, setHideDust] = useState(false);
  const [holdingSearch, setHoldingSearch] = useState("");

  // Token guard state
  const [tokenInput, setTokenInput] = useState(SAMPLE_TOKENS[1].mint);
  const [tokenLoading, setTokenLoading] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [tokenReport, setTokenReport] = useState<TokenGuardReport | null>(null);

  // Compare tokens state
  const [compareInputA, setCompareInputA] = useState(COMPARE_PRESETS[0].a);
  const [compareInputB, setCompareInputB] = useState(COMPARE_PRESETS[0].b);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareData, setCompareData] = useState<{
    tokenA: TokenGuardReport;
    tokenB: TokenGuardReport;
    apiMode: string;
  } | null>(null);

  // Trending Solana pools
  const [trending, setTrending] = useState<TrendingPoolItem[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(false);

  const scanWallet = useCallback(async (address: string) => {
    const trimmed = address.trim();
    if (!trimmed) return;
    setWalletLoading(true);
    setWalletError(null);
    setExpandedMint(null);
    setStatusFilter("all");
    setHoldingSearch("");
    try {
      const res = await fetch(
        `/api/wallet?address=${encodeURIComponent(trimmed)}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to scan wallet.");
      }
      setWalletData(data as WalletHealthResponse);
    } catch (err) {
      setWalletError(
        err instanceof Error ? err.message : "Could not scan wallet."
      );
      setWalletData(null);
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const checkToken = useCallback(async (mint: string) => {
    const trimmed = mint.trim();
    if (!trimmed) return;
    setTokenLoading(true);
    setTokenError(null);
    try {
      const res = await fetch(`/api/token?mint=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to check token.");
      }
      setTokenReport(data.report as TokenGuardReport);
    } catch (err) {
      setTokenError(
        err instanceof Error ? err.message : "Could not inspect token."
      );
      setTokenReport(null);
    } finally {
      setTokenLoading(false);
    }
  }, []);

  const runCompare = useCallback(async (mintA: string, mintB: string) => {
    const a = mintA.trim();
    const b = mintB.trim();
    if (!a || !b) return;
    setCompareLoading(true);
    setCompareError(null);
    try {
      const res = await fetch(
        `/api/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to compare tokens.");
      }
      setCompareData({
        tokenA: data.tokenA as TokenGuardReport,
        tokenB: data.tokenB as TokenGuardReport,
        apiMode: data.apiMode as string,
      });
    } catch (err) {
      setCompareError(
        err instanceof Error ? err.message : "Could not compare tokens."
      );
      setCompareData(null);
    } finally {
      setCompareLoading(false);
    }
  }, []);

  const loadTrending = useCallback(async () => {
    setTrendingLoading(true);
    try {
      const res = await fetch("/api/trending");
      if (res.ok) {
        const data = await res.json();
        setTrending((data.pools as TrendingPoolItem[]) || []);
      }
    } catch {
      // Best effort
    } finally {
      setTrendingLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrending();
  }, [loadTrending]);

  // Filtered wallet holdings
  const filteredTokens = useMemo(() => {
    if (!walletData) return [];
    const q = holdingSearch.trim().toLowerCase();
    return walletData.tokens.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (hideDust && (t.valueUsd === null || (t.valueUsd ?? 0) < 1)) {
        return false;
      }
      if (q) {
        const hit =
          t.symbol.toLowerCase().includes(q) ||
          t.name.toLowerCase().includes(q) ||
          t.mint.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [walletData, statusFilter, hideDust, holdingSearch]);

  // Smart consumer safety insights derived from wallet scan
  const walletInsights = useMemo(() => {
    if (!walletData || walletData.tokens.length === 0) return [];
    const notes: Array<{ tone: "warn" | "info"; title: string; text: string }> =
      [];

    const dustOrUnlisted = walletData.tokens.filter(
      (t) =>
        t.dataSource === "unlisted" ||
        (t.status === "risk" && (t.valueUsd === null || (t.valueUsd ?? 0) < 1))
    ).length;

    if (dustOrUnlisted >= 3) {
      notes.push({
        tone: "warn",
        title: `${dustOrUnlisted} Unlisted or Dust Tokens Detected`,
        text: "Solana wallets often receive unsolicited spam airdrops. Avoid clicking links in unknown token names or signing unfamiliar transactions. Toggle 'Hide Dust (< $1)' below for a cleaner view.",
      });
    }

    if (walletData.totalPortfolioUsd > 0 && walletData.tokens.length > 1) {
      const topToken = walletData.tokens[0];
      const topShare =
        ((topToken.valueUsd ?? 0) / walletData.totalPortfolioUsd) * 100;
      if (topShare >= 85) {
        notes.push({
          tone: "info",
          title: `Portfolio Concentration: ${topShare.toFixed(1)}% in ${topToken.symbol}`,
          text: `Most of this wallet's measured USD value is held in ${topToken.symbol} (${formatUsd(topToken.valueUsd)}).`,
        });
      }
    }

    return notes;
  }, [walletData]);

  const handleConnectWallet = async () => {
    setWalletConnectError(null);
    const provider =
      window.phantom?.solana || window.solana || window.solflare;
    if (!provider) {
      setWalletConnectError(
        "No Solana browser wallet detected (Phantom/Solflare). Paste any public Solana address below to try SolGuard!"
      );
      return;
    }
    try {
      const resp = await provider.connect();
      const pubkey = resp.publicKey.toString();
      setConnectedWallet(pubkey);
      setWalletInput(pubkey);
      setActiveTab("wallet");
      await scanWallet(pubkey);
    } catch {
      setWalletConnectError("Wallet connection was cancelled.");
    }
  };

  const handleDisconnectWallet = async () => {
    const provider =
      window.phantom?.solana || window.solana || window.solflare;
    try {
      await provider?.disconnect?.();
    } catch {
      // ignore
    }
    setConnectedWallet(null);
  };

  const handleCopySummary = () => {
    if (!walletData) return;
    const text = [
      `SolGuard Wallet Health Report (${shortAddr(walletData.wallet)})`,
      `Overall Score: ${walletData.overallScore}/100 (${walletData.overallStatus.toUpperCase()})`,
      `Portfolio Value: ${formatUsd(walletData.totalPortfolioUsd)} (${walletData.solBalance.toFixed(3)} SOL)`,
      `Tokens: ${walletData.counts.healthy} Healthy | ${walletData.counts.caution} Caution | ${walletData.counts.risk} Risk`,
      `Data powered by CoinGecko API`,
    ].join("\n");
    navigator.clipboard.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const openTokenInGuard = (mint: string) => {
    setTokenInput(mint);
    setActiveTab("token");
    checkToken(mint);
  };

  const openTokenInCompare = (mint: string) => {
    setCompareInputA(mint);
    const defaultB =
      mint === SAMPLE_TOKENS[1].mint
        ? SAMPLE_TOKENS[4].mint
        : SAMPLE_TOKENS[1].mint;
    setCompareInputB(defaultB);
    setActiveTab("compare");
    runCompare(mint, defaultB);
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.12),_transparent_55%)]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070b14]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-slate-950 shadow-lg shadow-emerald-500/20">
              <Shield className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-white">
                  SolGuard
                </span>
                <span className="hidden rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300 sm:inline-block">
                  Solana Mainnet
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Wallet Health &amp; Pre-Buy Token Guard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300 md:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              Powered by CoinGecko API
            </a>

            {connectedWallet ? (
              <button
                onClick={handleDisconnectWallet}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
              >
                <Wallet className="h-4 w-4" />
                {shortAddr(connectedWallet)}
              </button>
            ) : (
              <button
                onClick={handleConnectWallet}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-md shadow-emerald-500/20 transition hover:bg-emerald-400"
              >
                <Wallet className="h-4 w-4" />
                Connect Wallet
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {walletConnectError && (
          <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>{walletConnectError}</span>
          </div>
        )}

        {/* Hero Section */}
        <section className="mb-8 text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-xs text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Read-Only &bull; No Private Keys &bull; Live Solana + CoinGecko Data
          </div>
          <h1 className="mx-auto max-w-3xl text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Understand Your Solana Wallet &amp; Token Risks in Seconds
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-400 sm:text-base">
            SolGuard turns live Solana onchain holdings and CoinGecko liquidity,
            volume, and volatility data into a simple traffic-light health score
            anyone can read.
          </p>
        </section>

        {/* Mode Switcher (3 Consumer Modes) */}
        <div className="mx-auto mb-7 grid max-w-xl grid-cols-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-1.5">
          <button
            onClick={() => setActiveTab("wallet")}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
              activeTab === "wallet"
                ? "bg-emerald-500 text-slate-950 shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Wallet className="h-4 w-4" />
            Wallet Health
          </button>
          <button
            onClick={() => setActiveTab("token")}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
              activeTab === "token"
                ? "bg-emerald-500 text-slate-950 shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Search className="h-4 w-4" />
            Token Guard
          </button>
          <button
            onClick={() => setActiveTab("compare")}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
              activeTab === "compare"
                ? "bg-emerald-500 text-slate-950 shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <ArrowLeftRight className="h-4 w-4" />
            Compare
          </button>
        </div>

        {/* WALLET HEALTH TAB */}
        {activeTab === "wallet" && (
          <div className="space-y-6">
            {/* Search Card */}
            <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5 shadow-xl">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  scanWallet(walletInput);
                }}
                className="flex flex-col gap-3 sm:flex-row"
              >
                <div className="relative flex-1">
                  <Wallet className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={walletInput}
                    onChange={(e) => setWalletInput(e.target.value)}
                    placeholder="Paste any Solana wallet address (Base58)..."
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-3 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={walletLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  {walletLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Scanning…
                    </>
                  ) : (
                    <>
                      <Activity className="h-4 w-4" />
                      Scan Wallet
                    </>
                  )}
                </button>
              </form>

              <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>Try a live wallet:</span>
                {SAMPLE_WALLETS.map((sample) => (
                  <button
                    key={sample.pubkey}
                    type="button"
                    onClick={() => {
                      setWalletInput(sample.pubkey);
                      scanWallet(sample.pubkey);
                    }}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>

              {walletError && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                  <XCircle className="h-4 w-4 shrink-0" />
                  {walletError}
                </div>
              )}
            </div>

            {/* Wallet Results */}
            {walletData && (
              <>
                {/* Summary Banner */}
                <div className="grid gap-5 rounded-2xl border border-slate-800/90 bg-slate-900/60 p-6 md:grid-cols-[auto_1fr_auto] md:items-center">
                  <ScoreRing
                    score={walletData.overallScore}
                    status={walletData.overallStatus}
                    label="Wallet Score"
                  />

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <StatusBadge status={walletData.overallStatus} />
                      <span className="font-mono text-xs text-slate-400">
                        {shortAddr(walletData.wallet)}
                      </span>
                      <a
                        href={`https://solscan.io/account/${walletData.wallet}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline"
                      >
                        Solscan <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                      <div>
                        <p className="text-xs text-slate-400">
                          Estimated Portfolio
                        </p>
                        <p className="text-2xl font-bold text-white">
                          {formatUsd(walletData.totalPortfolioUsd)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">Native SOL</p>
                        <p className="text-xl font-semibold text-slate-100">
                          {walletData.solBalance.toFixed(3)} SOL
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatUsd(walletData.solValueUsd)}
                        </p>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <p className="text-xs text-slate-400">
                          Token Breakdown ({walletData.counts.total})
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1.5 text-xs font-medium">
                          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                            {walletData.counts.healthy} Healthy
                          </span>
                          <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-300">
                            {walletData.counts.caution} Caution
                          </span>
                          <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-rose-300">
                            {walletData.counts.risk} Risk
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-2 md:items-end">
                    <button
                      onClick={() => downloadWalletReportCardPng(walletData)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40 transition hover:bg-emerald-500/25"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Report Card (PNG)
                    </button>
                    <button
                      onClick={handleCopySummary}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copiedSummary ? "Copied!" : "Copy Text Summary"}
                    </button>
                    <span className="text-[11px] text-slate-500">
                      Source: CoinGecko ({walletData.apiMode})
                    </span>
                  </div>
                </div>

                {/* Smart Safety Insights (Dust & Concentration) */}
                {walletInsights.length > 0 && (
                  <div className="grid gap-3 md:grid-cols-2">
                    {walletInsights.map((note, idx) => (
                      <div
                        key={idx}
                        className={`flex items-start gap-3 rounded-2xl border p-4 text-xs ${
                          note.tone === "warn"
                            ? "border-amber-500/30 bg-amber-500/10 text-amber-100"
                            : "border-sky-500/30 bg-sky-500/10 text-sky-100"
                        }`}
                      >
                        {note.tone === "warn" ? (
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        ) : (
                          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                        )}
                        <div>
                          <p className="font-semibold">{note.title}</p>
                          <p className="mt-1 opacity-85">{note.text}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Holdings Table + Smart Filters */}
                <div className="overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/60">
                  <div className="flex flex-col gap-3 border-b border-slate-800 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-white">
                        Wallet Holdings &amp; Risk Diagnostics
                      </h2>
                      <p className="text-xs text-slate-400">
                        Showing {filteredTokens.length} of{" "}
                        {walletData.tokens.length} tokens &bull; Click any row
                        to inspect risk signals
                      </p>
                    </div>

                    {/* Filter Toolbar */}
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-1 text-xs">
                        {(
                          [
                            { id: "all", label: "All", count: walletData.counts.total },
                            {
                              id: "healthy",
                              label: "Healthy",
                              count: walletData.counts.healthy,
                            },
                            {
                              id: "caution",
                              label: "Caution",
                              count: walletData.counts.caution,
                            },
                            { id: "risk", label: "Risk", count: walletData.counts.risk },
                          ] as const
                        ).map((pill) => (
                          <button
                            key={pill.id}
                            type="button"
                            onClick={() => setStatusFilter(pill.id)}
                            className={`rounded-lg px-2.5 py-1 font-medium transition ${
                              statusFilter === pill.id
                                ? "bg-emerald-500 text-slate-950"
                                : "text-slate-400 hover:text-white"
                            }`}
                          >
                            {pill.label} ({pill.count})
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setHideDust((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                          hideDust
                            ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                            : "border-slate-800 bg-slate-950/70 text-slate-400 hover:text-white"
                        }`}
                      >
                        <Filter className="h-3.5 w-3.5" />
                        Hide Dust (&lt; $1)
                      </button>

                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                        <input
                          type="text"
                          value={holdingSearch}
                          onChange={(e) => setHoldingSearch(e.target.value)}
                          placeholder="Filter symbol..."
                          className="w-36 rounded-xl border border-slate-800 bg-slate-950/70 py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                  </div>

                  {filteredTokens.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-400">
                      No tokens match your current filters. Try disabling
                      &ldquo;Hide Dust&rdquo; or switching back to &ldquo;All&rdquo;.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800/80">
                      {filteredTokens.map((token) => {
                        const isOpen = expandedMint === token.mint;
                        const changePositive = (token.priceChange24h ?? 0) >= 0;
                        return (
                          <div
                            key={token.mint}
                            className="transition hover:bg-slate-800/30"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedMint(isOpen ? null : token.mint)
                              }
                              className="grid w-full grid-cols-2 items-center gap-3 px-5 py-4 text-left sm:grid-cols-[1.6fr_1fr_1fr_1fr_auto]"
                            >
                              <div className="flex items-center gap-3">
                                <TokenAvatar
                                  imageUrl={token.imageUrl}
                                  symbol={token.symbol}
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate font-semibold text-white">
                                      {token.symbol}
                                    </span>
                                    <span className="hidden truncate text-xs text-slate-400 sm:inline">
                                      {token.name}
                                    </span>
                                  </div>
                                  <p className="font-mono text-[11px] text-slate-500">
                                    {formatQty(token.balance)} {token.symbol}
                                  </p>
                                </div>
                              </div>

                              <div>
                                <p className="text-sm font-semibold text-white">
                                  {formatUsd(token.valueUsd)}
                                </p>
                                <p className="text-xs text-slate-400">
                                  {formatUsd(token.priceUsd)}
                                  {token.priceChange24h !== null && (
                                    <span
                                      className={`ml-1.5 ${
                                        changePositive
                                          ? "text-emerald-400"
                                          : "text-rose-400"
                                      }`}
                                    >
                                      {changePositive ? "+" : ""}
                                      {token.priceChange24h.toFixed(1)}%
                                    </span>
                                  )}
                                </p>
                              </div>

                              <div className="hidden sm:block">
                                <p className="text-xs text-slate-400">
                                  DEX Liquidity
                                </p>
                                <p className="text-sm font-medium text-slate-200">
                                  {formatUsd(token.liquidityUsd)}
                                </p>
                              </div>

                              <div className="flex items-center justify-end gap-2 sm:justify-start">
                                <StatusBadge status={token.status} />
                                <span className="text-xs font-bold text-slate-300">
                                  {token.score}
                                </span>
                              </div>

                              <div className="hidden justify-end text-slate-500 sm:flex">
                                {isOpen ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </div>
                            </button>

                            {isOpen && (
                              <div className="border-t border-slate-800/70 bg-slate-950/60 px-5 py-4">
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-mono text-xs text-slate-400">
                                    Mint: {token.mint}
                                  </span>
                                  <div className="flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openTokenInGuard(token.mint)}
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
                                    >
                                      <Search className="h-3.5 w-3.5" />
                                      Deep Token Guard
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openTokenInCompare(token.mint)
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/40 hover:text-white"
                                    >
                                      <ArrowLeftRight className="h-3.5 w-3.5" />
                                      Compare
                                    </button>
                                  </div>
                                </div>

                                <div className="grid gap-2.5 sm:grid-cols-2">
                                  {token.signals.map((sig, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-start gap-2.5 rounded-xl border border-slate-800/90 bg-slate-900/70 p-3"
                                    >
                                      {sig.severity === "pass" && (
                                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                                      )}
                                      {sig.severity === "warn" && (
                                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                                      )}
                                      {sig.severity === "fail" && (
                                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                                      )}
                                      <div>
                                        <p className="text-xs font-semibold text-white">
                                          {sig.label}
                                        </p>
                                        <p className="mt-0.5 text-xs text-slate-400">
                                          {sig.detail}
                                        </p>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* TOKEN GUARD TAB */}
        {activeTab === "token" && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5 shadow-xl">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  checkToken(tokenInput);
                }}
                className="flex flex-col gap-3 sm:flex-row"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste any Solana SPL Token Mint Address..."
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-3 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={tokenLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  {tokenLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Checking…
                    </>
                  ) : (
                    <>
                      <Shield className="h-4 w-4" />
                      Run Guard Check
                    </>
                  )}
                </button>
              </form>

              <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>Quick checks:</span>
                {SAMPLE_TOKENS.map((t) => (
                  <button
                    key={t.mint}
                    type="button"
                    onClick={() => {
                      setTokenInput(t.mint);
                      checkToken(t.mint);
                    }}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
                  >
                    {t.symbol}
                  </button>
                ))}
              </div>

              {tokenError && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                  <XCircle className="h-4 w-4 shrink-0" />
                  {tokenError}
                </div>
              )}
            </div>

            {tokenReport && (
              <div className="space-y-5 rounded-2xl border border-slate-800/90 bg-slate-900/60 p-6">
                <div className="grid gap-6 md:grid-cols-[auto_1fr_auto] md:items-center">
                  <ScoreRing
                    score={tokenReport.score}
                    status={tokenReport.status}
                    label="Guard Score"
                  />

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <TokenAvatar
                        imageUrl={tokenReport.imageUrl}
                        symbol={tokenReport.symbol}
                        size="lg"
                      />
                      <h2 className="text-2xl font-bold text-white">
                        {tokenReport.name}{" "}
                        <span className="text-slate-400">
                          ({tokenReport.symbol})
                        </span>
                      </h2>
                      <StatusBadge status={tokenReport.status} />
                      <button
                        type="button"
                        onClick={() => openTokenInCompare(tokenReport.mint)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-emerald-500/40 hover:text-white"
                      >
                        <ArrowLeftRight className="h-3 w-3" />
                        Compare
                      </button>
                    </div>
                    <p className="font-mono text-xs text-slate-400">
                      {tokenReport.mint}
                    </p>
                    <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4">
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <p className="text-[11px] text-slate-400">Price</p>
                        <p className="text-base font-bold text-white">
                          {formatUsd(tokenReport.priceUsd)}
                        </p>
                        {tokenReport.priceChange24h !== null && (
                          <p
                            className={`text-xs ${
                              tokenReport.priceChange24h >= 0
                                ? "text-emerald-400"
                                : "text-rose-400"
                            }`}
                          >
                            {tokenReport.priceChange24h >= 0 ? "+" : ""}
                            {tokenReport.priceChange24h.toFixed(2)}% (24h)
                          </p>
                        )}
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <p className="text-[11px] text-slate-400">
                          DEX Liquidity
                        </p>
                        <p className="text-base font-bold text-white">
                          {formatUsd(tokenReport.liquidityUsd)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <p className="text-[11px] text-slate-400">24h Volume</p>
                        <p className="text-base font-bold text-white">
                          {formatUsd(tokenReport.volume24hUsd)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <p className="text-[11px] text-slate-400">FDV</p>
                        <p className="text-base font-bold text-white">
                          {formatUsd(
                            tokenReport.fdvUsd ?? tokenReport.marketCapUsd
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-start md:items-end">
                    <span className="mb-1 text-[11px] text-slate-400">
                      24h Hourly Price (CoinGecko OHLCV)
                    </span>
                    <Sparkline
                      data={tokenReport.sparkline || []}
                      positive={(tokenReport.priceChange24h ?? 0) >= 0}
                    />
                  </div>
                </div>

                {/* Solana On-Chain Security & Top-10 Holders */}
                {tokenReport.onchainSecurity && (
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                        <Lock className="h-4 w-4 text-emerald-400" />
                        Solana On-Chain Security &amp; Holder Distribution
                      </h3>
                      <span className="rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-400">
                        {tokenReport.onchainSecurity.isToken2022
                          ? "Token-2022 Program"
                          : "SPL Token Program"}{" "}
                        &bull; Live Mainnet RPC
                      </span>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
                        <p className="text-[11px] text-slate-400">
                          Mint Authority
                        </p>
                        <div className="mt-1 flex items-center gap-1.5">
                          {tokenReport.onchainSecurity.mintAuthorityActive ? (
                            <>
                              <Unlock className="h-4 w-4 text-rose-400" />
                              <span className="text-sm font-bold text-rose-300">
                                Active (Mintable)
                              </span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-4 w-4 text-emerald-400" />
                              <span className="text-sm font-bold text-emerald-300">
                                Revoked (Fixed)
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
                        <p className="text-[11px] text-slate-400">
                          Freeze Authority
                        </p>
                        <div className="mt-1 flex items-center gap-1.5">
                          {tokenReport.onchainSecurity.freezeAuthorityActive ? (
                            <>
                              <Unlock className="h-4 w-4 text-rose-400" />
                              <span className="text-sm font-bold text-rose-300">
                                Active (Freezable)
                              </span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-4 w-4 text-emerald-400" />
                              <span className="text-sm font-bold text-emerald-300">
                                Revoked (Safe)
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
                        {tokenReport.onchainSecurity.top10HolderPct !== null ? (
                          <>
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span className="inline-flex items-center gap-1">
                                <Users className="h-3.5 w-3.5" />
                                Top 10 Accounts
                              </span>
                              <span className="font-semibold text-white">
                                {tokenReport.onchainSecurity.top10HolderPct.toFixed(1)}%
                              </span>
                            </div>
                            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  tokenReport.onchainSecurity.top10HolderPct >= 75
                                    ? "bg-rose-500"
                                    : tokenReport.onchainSecurity.top10HolderPct >= 45
                                    ? "bg-amber-400"
                                    : "bg-emerald-400"
                                }`}
                                style={{
                                  width: `${Math.min(
                                    100,
                                    tokenReport.onchainSecurity.top10HolderPct
                                  )}%`,
                                }}
                              />
                            </div>
                            <p className="mt-1 text-[10px] text-slate-500">
                              Includes DEX pools &amp; exchange vaults
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <Users className="h-3.5 w-3.5" />
                              Verified On-Chain Supply
                            </p>
                            <p className="mt-1 text-sm font-bold text-white">
                              {tokenReport.onchainSecurity.supply !== null
                                ? `${formatQty(tokenReport.onchainSecurity.supply)} ${tokenReport.symbol}`
                                : "Native SOL"}
                            </p>
                            <p className="mt-0.5 text-[10px] text-slate-500">
                              {tokenReport.onchainSecurity.decimals !== null
                                ? `${tokenReport.onchainSecurity.decimals} decimals • Solana Mainnet`
                                : "Solana Mainnet"}
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    {tokenReport.onchainSecurity.topHolders.length > 0 && (
                      <div className="mt-3 border-t border-slate-800/80 pt-3">
                        <p className="mb-2 text-[11px] font-medium text-slate-400">
                          Largest Onchain Token Accounts (Top 5)
                        </p>
                        <div className="grid gap-1.5 sm:grid-cols-5">
                          {tokenReport.onchainSecurity.topHolders.map(
                            (holder, idx) => (
                              <a
                                key={holder.address}
                                href={`https://solscan.io/account/${holder.address}`}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-[11px] transition hover:border-emerald-500/40"
                              >
                                <span className="font-mono text-slate-400">
                                  #{idx + 1} {shortAddr(holder.address)}
                                </span>
                                <span className="font-semibold text-emerald-300">
                                  {holder.percentage.toFixed(1)}%
                                </span>
                              </a>
                            )
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Risk Signals */}
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-white">
                    Risk &amp; Liquidity Diagnostics
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {tokenReport.signals.map((sig, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
                      >
                        {sig.severity === "pass" && (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        )}
                        {sig.severity === "warn" && (
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        )}
                        {sig.severity === "fail" && (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                        )}
                        <div>
                          <p className="text-xs font-semibold text-white">
                            {sig.label}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {sig.detail}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Top Solana DEX Pools */}
                {tokenReport.topPools && tokenReport.topPools.length > 0 && (
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-white">
                      Top Solana Liquidity Pools
                    </h3>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {tokenReport.topPools.map((pool) => (
                        <div
                          key={pool.address}
                          className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-white">
                              {pool.name}
                            </p>
                            <p className="uppercase text-slate-400">
                              {pool.dex}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold text-slate-200">
                              Liq: {formatUsd(pool.reserveUsd)}
                            </p>
                            <p className="text-slate-400">
                              Vol 24h: {formatUsd(pool.volume24hUsd)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* COMPARE TOKENS TAB */}
        {activeTab === "compare" && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5 shadow-xl">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runCompare(compareInputA, compareInputB);
                }}
                className="grid gap-3 md:grid-cols-[1fr_auto_1fr_auto]"
              >
                <input
                  type="text"
                  value={compareInputA}
                  onChange={(e) => setCompareInputA(e.target.value)}
                  placeholder="Token A Mint Address..."
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none focus:border-emerald-500"
                />
                <div className="flex items-center justify-center text-xs font-bold uppercase text-slate-500">
                  vs
                </div>
                <input
                  type="text"
                  value={compareInputB}
                  onChange={(e) => setCompareInputB(e.target.value)}
                  placeholder="Token B Mint Address..."
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={compareLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  {compareLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Comparing…
                    </>
                  ) : (
                    <>
                      <ArrowLeftRight className="h-4 w-4" />
                      Compare
                    </>
                  )}
                </button>
              </form>

              <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>Popular matchups:</span>
                {COMPARE_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setCompareInputA(p.a);
                      setCompareInputB(p.b);
                      runCompare(p.a, p.b);
                    }}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {compareError && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                  <XCircle className="h-4 w-4 shrink-0" />
                  {compareError}
                </div>
              )}
            </div>

            {compareData && (
              <div className="space-y-5">
                {/* Side-by-side Token Cards */}
                <div className="grid gap-5 md:grid-cols-2">
                  {[compareData.tokenA, compareData.tokenB].map((t, idx) => {
                    const other =
                      idx === 0 ? compareData.tokenB : compareData.tokenA;
                    const higherScore = t.score > other.score;
                    return (
                      <div
                        key={t.mint}
                        className={`rounded-2xl border p-6 ${
                          higherScore
                            ? "border-emerald-500/40 bg-slate-900/80"
                            : "border-slate-800/90 bg-slate-900/60"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <TokenAvatar
                              imageUrl={t.imageUrl}
                              symbol={t.symbol}
                              size="lg"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="text-lg font-bold text-white">
                                  {t.symbol}
                                </h3>
                                <StatusBadge status={t.status} />
                              </div>
                              <p className="text-xs text-slate-400">{t.name}</p>
                            </div>
                          </div>
                          <ScoreRing
                            score={t.score}
                            status={t.status}
                            size={84}
                            label=""
                          />
                        </div>

                        {higherScore && (
                          <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300">
                            <Trophy className="h-3.5 w-3.5" />
                            Higher Guard Health Score (+{t.score - other.score}{" "}
                            pts)
                          </div>
                        )}

                        <div className="mt-4 flex items-center justify-between">
                          <div>
                            <p className="text-xl font-bold text-white">
                              {formatUsd(t.priceUsd)}
                            </p>
                            {t.priceChange24h !== null && (
                              <p
                                className={`text-xs font-medium ${
                                  t.priceChange24h >= 0
                                    ? "text-emerald-400"
                                    : "text-rose-400"
                                }`}
                              >
                                {t.priceChange24h >= 0 ? "+" : ""}
                                {t.priceChange24h.toFixed(2)}% (24h)
                              </p>
                            )}
                          </div>
                          <Sparkline
                            data={t.sparkline || []}
                            positive={(t.priceChange24h ?? 0) >= 0}
                            width={150}
                            height={44}
                          />
                        </div>

                        <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                            <p className="text-[11px] text-slate-400">
                              Liquidity
                            </p>
                            <p className="mt-0.5 font-semibold text-white">
                              {formatUsd(t.liquidityUsd)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                            <p className="text-[11px] text-slate-400">
                              24h Vol
                            </p>
                            <p className="mt-0.5 font-semibold text-white">
                              {formatUsd(t.volume24hUsd)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                            <p className="text-[11px] text-slate-400">FDV</p>
                            <p className="mt-0.5 font-semibold text-white">
                              {formatUsd(t.fdvUsd ?? t.marketCapUsd)}
                            </p>
                          </div>
                        </div>

                        {t.onchainSecurity && (
                          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${
                                t.onchainSecurity.mintAuthorityActive
                                  ? "bg-rose-500/15 text-rose-300"
                                  : "bg-emerald-500/15 text-emerald-300"
                              }`}
                            >
                              {t.onchainSecurity.mintAuthorityActive
                                ? "Mint Active"
                                : "Mint Revoked"}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${
                                t.onchainSecurity.freezeAuthorityActive
                                  ? "bg-rose-500/15 text-rose-300"
                                  : "bg-emerald-500/15 text-emerald-300"
                              }`}
                            >
                              {t.onchainSecurity.freezeAuthorityActive
                                ? "Freeze Active"
                                : "Freeze Revoked"}
                            </span>
                            {t.onchainSecurity.top10HolderPct !== null && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-0.5 font-medium text-slate-300">
                                Top 10: {t.onchainSecurity.top10HolderPct.toFixed(1)}%
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Head-to-Head Metric Summary */}
                <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5">
                  <h3 className="mb-3 text-sm font-semibold text-white">
                    Head-to-Head Data Highlights (Informational Only)
                  </h3>
                  <div className="grid gap-3 text-xs sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                      <p className="text-slate-400">Deeper DEX Liquidity</p>
                      <p className="mt-1 text-sm font-bold text-emerald-300">
                        {(compareData.tokenA.liquidityUsd ?? 0) >=
                        (compareData.tokenB.liquidityUsd ?? 0)
                          ? compareData.tokenA.symbol
                          : compareData.tokenB.symbol}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                      <p className="text-slate-400">Higher 24h DEX Volume</p>
                      <p className="mt-1 text-sm font-bold text-emerald-300">
                        {(compareData.tokenA.volume24hUsd ?? 0) >=
                        (compareData.tokenB.volume24hUsd ?? 0)
                          ? compareData.tokenA.symbol
                          : compareData.tokenB.symbol}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                      <p className="text-slate-400">Lower 24h Volatility</p>
                      <p className="mt-1 text-sm font-bold text-emerald-300">
                        {Math.abs(compareData.tokenA.priceChange24h ?? 999) <=
                        Math.abs(compareData.tokenB.priceChange24h ?? 999)
                          ? compareData.tokenA.symbol
                          : compareData.tokenB.symbol}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Trending Solana Pools Section (always visible below) */}
        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-400" />
              <h2 className="text-base font-bold text-white">
                Trending Solana Pools — 1-Click Guard Check
              </h2>
            </div>
            <span className="text-xs text-slate-400">
              Live via CoinGecko Onchain API
            </span>
          </div>

          {trendingLoading && trending.length === 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {trending.map((pool) => {
                const pos = (pool.priceChange24h ?? 0) >= 0;
                return (
                  <button
                    key={pool.poolAddress}
                    type="button"
                    onClick={() => openTokenInGuard(pool.tokenMint)}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-900/50 p-4 text-left transition hover:border-emerald-500/40 hover:bg-slate-900/90"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-white group-hover:text-emerald-300">
                          {pool.symbol}
                        </p>
                        <p className="truncate text-[11px] uppercase text-slate-500">
                          {pool.dex}
                        </p>
                      </div>
                      <StatusBadge status={pool.status} />
                    </div>
                    <div className="mt-3 flex items-end justify-between text-xs">
                      <div>
                        <p className="font-semibold text-slate-200">
                          {formatUsd(pool.priceUsd)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Liq {formatUsd(pool.liquidityUsd)}
                        </p>
                      </div>
                      {pool.priceChange24h !== null && (
                        <span
                          className={`font-semibold ${
                            pos ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {pos ? "+" : ""}
                          {pool.priceChange24h.toFixed(1)}%
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Footer with Required CoinGecko Attribution & Legal Disclaimer */}
      <footer className="mt-14 border-t border-slate-800/80 bg-slate-950/70 py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1">
            <p className="font-semibold text-slate-300">
              SolGuard — Solana Wallet Health &amp; Token Guard
            </p>
            <p className="max-w-xl text-slate-500">
              Informational &amp; educational tool only — not financial advice.
              SolGuard is strictly read-only and never requests private keys,
              seed phrases, or transaction signatures.
            </p>
          </div>
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-emerald-400 hover:underline"
            >
              Crypto &amp; Onchain Data Powered by CoinGecko API
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <span className="text-slate-500">
              Built for the CoinGecko × Superteam Long Tail Hackathon
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
