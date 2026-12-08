import type { HealthStatus, RiskSignal, TokenOnchainSecurity } from "./types";

export interface ScoreInput {
  priceUsd: number | null;
  priceChange24h: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  coingeckoCoinId: string | null;
  onchainSecurity?: TokenOnchainSecurity | null;
  isNativeSol?: boolean;
  isKnownStable?: boolean;
}

export const KNOWN_STABLE_MINTS = new Set([
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", // PYUSD
  "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA", // USDS
]);

export const WRAPPED_SOL_MINT = "So11111111111111111111111111111111111111112";

/**
 * Computes a transparent, purely data-driven 0-100 health score
 * from CoinGecko market and Solana onchain liquidity metrics.
 * Informational only — not financial advice.
 */
export function evaluateTokenHealth(input: ScoreInput): {
  score: number;
  status: HealthStatus;
  signals: RiskSignal[];
} {
  if (input.isNativeSol) {
    return {
      score: 98,
      status: "healthy",
      signals: [
        {
          label: "Native Solana Asset",
          severity: "pass",
          detail: "SOL is the native gas and staking token of the Solana network.",
        },
        {
          label: "Deep Global Liquidity",
          severity: "pass",
          detail: "Actively traded across all major centralized and decentralized venues.",
        },
      ],
    };
  }

  const signals: RiskSignal[] = [];
  let score = 100;

  // 1. Price & Listing Discovery
  if (input.priceUsd === null || input.priceUsd <= 0) {
    score -= 45;
    signals.push({
      label: "No Active Market Price",
      severity: "fail",
      detail: "No verified USD price found on CoinGecko Solana pools. Token may be illiquid or unlisted.",
    });
  } else if (input.coingeckoCoinId) {
    signals.push({
      label: "Verified CoinGecko Listing",
      severity: "pass",
      detail: "Tracked in CoinGecko's curated token catalog.",
    });
  } else {
    score -= 10;
    signals.push({
      label: "Onchain-Only Discovery",
      severity: "warn",
      detail: "Indexed via Solana DEX pools, not yet in CoinGecko's main curated catalog.",
    });
  }

  // 2. Liquidity Depth
  const liq = input.liquidityUsd;
  if (liq === null || liq < 10_000) {
    score -= 40;
    signals.push({
      label: "Critical Liquidity Depth",
      severity: "fail",
      detail:
        liq === null
          ? "No measurable DEX pool liquidity detected."
          : `Very low DEX liquidity ($${formatCompact(liq)}). High slippage and exit risk.`,
    });
  } else if (liq < 100_000) {
    score -= 20;
    signals.push({
      label: "Moderate Liquidity",
      severity: "warn",
      detail: `Pool liquidity is $${formatCompact(liq)}. Larger trades may face noticeable slippage.`,
    });
  } else {
    signals.push({
      label: "Strong Pool Liquidity",
      severity: "pass",
      detail: `Healthy DEX reserve depth ($${formatCompact(liq)}).`,
    });
  }

  // 3. 24h Trading Activity
  const vol = input.volume24hUsd;
  if (vol === null || vol < 1_000) {
    score -= 15;
    signals.push({
      label: "Low 24h Trading Activity",
      severity: "warn",
      detail:
        vol === null
          ? "No 24h DEX volume reported."
          : `Low 24h volume ($${formatCompact(vol)}). Market interest is currently thin.`,
    });
  } else if (liq && liq > 0 && vol / liq > 25 && !input.isKnownStable) {
    score -= 12;
    signals.push({
      label: "Unusual Volume-to-Liquidity Ratio",
      severity: "warn",
      detail: `24h volume ($${formatCompact(vol)}) is ${(vol / liq).toFixed(1)}x pool liquidity. Watch for extreme churn or bot activity.`,
    });
  } else {
    signals.push({
      label: "Active 24h Volume",
      severity: "pass",
      detail: `$${formatCompact(vol)} traded over the last 24 hours.`,
    });
  }

  // 4. 24h Price Volatility
  const change = input.priceChange24h;
  if (change !== null && Math.abs(change) >= 40) {
    score -= 15;
    signals.push({
      label: "Extreme 24h Volatility",
      severity: "fail",
      detail: `Price moved ${change > 0 ? "+" : ""}${change.toFixed(1)}% in 24h.`,
    });
  } else if (change !== null && Math.abs(change) >= 20) {
    score -= 7;
    signals.push({
      label: "Elevated 24h Volatility",
      severity: "warn",
      detail: `Price moved ${change > 0 ? "+" : ""}${change.toFixed(1)}% in 24h.`,
    });
  } else if (change !== null) {
    signals.push({
      label: "Stable 24h Price Range",
      severity: "pass",
      detail: `24h price change is ${change > 0 ? "+" : ""}${change.toFixed(2)}%.`,
    });
  }

  // 5. FDV / Liquidity Ratio (Microcap or inflated FDV check)
  const fdv = input.fdvUsd ?? input.marketCapUsd;
  if (fdv && liq && liq > 0 && fdv / liq > 200 && !input.isKnownStable) {
    score -= 10;
    signals.push({
      label: "Thin Liquidity Relative to FDV",
      severity: "warn",
      detail: `FDV ($${formatCompact(fdv)}) is over 200x available DEX liquidity.`,
    });
  }

  // 6. Live Solana On-Chain Authority & Top-10 Holder Checks
  const sec = input.onchainSecurity;
  if (sec) {
    if (sec.mintAuthorityActive) {
      if (input.isKnownStable) {
        signals.push({
          label: "Regulated Issuer Mint Authority",
          severity: "pass",
          detail: "Mint authority is active as expected for a fiat-backed stablecoin.",
        });
      } else {
        score -= 18;
        signals.push({
          label: "Active Mint Authority",
          severity: "fail",
          detail:
            "Onchain mint authority is still enabled — the authority wallet can mint unlimited new tokens.",
        });
      }
    } else {
      signals.push({
        label: "Mint Authority Revoked",
        severity: "pass",
        detail: "Verified on Solana Mainnet: fixed token supply, no new tokens can be minted.",
      });
    }

    if (sec.freezeAuthorityActive) {
      if (input.isKnownStable) {
        signals.push({
          label: "Regulated Issuer Freeze Authority",
          severity: "pass",
          detail: "Freeze authority is active as expected for a compliance-backed stablecoin.",
        });
      } else {
        score -= 15;
        signals.push({
          label: "Active Freeze Authority",
          severity: "fail",
          detail:
            "Onchain freeze authority is enabled — holder token accounts can be frozen by the authority.",
        });
      }
    } else {
      signals.push({
        label: "Freeze Authority Revoked",
        severity: "pass",
        detail: "Verified on Solana Mainnet: holder token accounts cannot be frozen.",
      });
    }

    if (sec.top10HolderPct !== null && !input.isKnownStable) {
      if (sec.top10HolderPct >= 75) {
        score -= 12;
        signals.push({
          label: "High Top-10 Holder Concentration",
          severity: "warn",
          detail: `Top 10 Solana accounts hold ${sec.top10HolderPct.toFixed(1)}% of total supply (may include CEX vaults, treasuries, or DEX pools).`,
        });
      } else if (sec.top10HolderPct >= 45) {
        score -= 4;
        signals.push({
          label: "Moderate Top-10 Holder Share",
          severity: "warn",
          detail: `Top 10 Solana accounts hold ${sec.top10HolderPct.toFixed(1)}% of total supply (often includes DEX/CEX vaults).`,
        });
      } else {
        signals.push({
          label: "Well-Distributed Supply",
          severity: "pass",
          detail: `Top 10 Solana accounts hold ${sec.top10HolderPct.toFixed(1)}% of total supply.`,
        });
      }
    }
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const status: HealthStatus =
    clamped >= 70 ? "healthy" : clamped >= 40 ? "caution" : "risk";

  return { score: clamped, status, signals };
}

export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toFixed(2);
}
