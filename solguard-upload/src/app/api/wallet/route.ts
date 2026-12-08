import { NextRequest, NextResponse } from "next/server";
import { fetchMultiSolanaTokens } from "@/lib/coingecko";
import { evaluateTokenHealth, WRAPPED_SOL_MINT } from "@/lib/scoring";
import {
  fetchSolanaWalletHoldings,
  isValidSolanaAddress,
} from "@/lib/solana";
import type {
  HealthStatus,
  TokenGuardReport,
  WalletHealthResponse,
} from "@/lib/types";

export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address")?.trim() || "";

  if (!address || !isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: "Please enter a valid Solana wallet address (Base58)." },
      { status: 400 }
    );
  }

  try {
    const snapshot = await fetchSolanaWalletHoldings(address);

    // Include Wrapped SOL so we always fetch live SOL price in the same CoinGecko call
    const mintsToQuery = [
      WRAPPED_SOL_MINT,
      ...snapshot.holdings.map((h) => h.mint),
    ];

    const { map: cgMap, apiMode } = await fetchMultiSolanaTokens(mintsToQuery);

    const solData = cgMap.get(WRAPPED_SOL_MINT);
    const solPriceUsd = solData?.priceUsd ?? null;
    const solValueUsd =
      solPriceUsd !== null ? snapshot.solBalance * solPriceUsd : null;

    const tokens: TokenGuardReport[] = [];

    // Add native SOL entry if balance > 0
    if (snapshot.solBalance > 0) {
      const solHealth = evaluateTokenHealth({
        priceUsd: solPriceUsd,
        priceChange24h: solData?.priceChange24h ?? null,
        volume24hUsd: solData?.volume24hUsd ?? null,
        liquidityUsd: solData?.liquidityUsd ?? null,
        fdvUsd: solData?.fdvUsd ?? null,
        marketCapUsd: solData?.marketCapUsd ?? null,
        coingeckoCoinId: "solana",
        isNativeSol: true,
      });

      tokens.push({
        mint: WRAPPED_SOL_MINT,
        symbol: "SOL",
        name: "Solana (Native)",
        imageUrl: solData?.imageUrl ?? null,
        balance: snapshot.solBalance,
        valueUsd: solValueUsd,
        priceUsd: solPriceUsd,
        priceChange24h: solData?.priceChange24h ?? null,
        volume24hUsd: solData?.volume24hUsd ?? null,
        liquidityUsd: solData?.liquidityUsd ?? null,
        fdvUsd: solData?.fdvUsd ?? null,
        marketCapUsd: solData?.marketCapUsd ?? null,
        coingeckoCoinId: "solana",
        score: solHealth.score,
        status: solHealth.status,
        signals: solHealth.signals,
        topPools: solData?.topPools,
        dataSource: apiMode,
      });
    }

    // Add SPL token holdings enriched with CoinGecko market & liquidity data
    for (const holding of snapshot.holdings) {
      if (holding.mint === WRAPPED_SOL_MINT) continue;

      const cg = cgMap.get(holding.mint);
      if (cg) {
        const valueUsd =
          cg.priceUsd !== null ? holding.balance * cg.priceUsd : null;
        tokens.push({
          ...cg,
          balance: holding.balance,
          valueUsd,
        });
      } else {
        const unlistedEval = evaluateTokenHealth({
          priceUsd: null,
          priceChange24h: null,
          volume24hUsd: null,
          liquidityUsd: null,
          fdvUsd: null,
          marketCapUsd: null,
          coingeckoCoinId: null,
        });

        tokens.push({
          mint: holding.mint,
          symbol: `${holding.mint.slice(0, 4)}…`,
          name: "Unlisted SPL Token",
          imageUrl: null,
          balance: holding.balance,
          valueUsd: null,
          priceUsd: null,
          priceChange24h: null,
          volume24hUsd: null,
          liquidityUsd: null,
          fdvUsd: null,
          marketCapUsd: null,
          coingeckoCoinId: null,
          score: unlistedEval.score,
          status: unlistedEval.status,
          signals: unlistedEval.signals,
          dataSource: "unlisted",
        });
      }
    }

    // Sort by USD value descending, then by health score descending
    tokens.sort((a, b) => {
      const valA = a.valueUsd ?? -1;
      const valB = b.valueUsd ?? -1;
      if (valB !== valA) return valB - valA;
      return b.score - a.score;
    });

    const totalPortfolioUsd = tokens.reduce(
      (sum, t) => sum + (t.valueUsd ?? 0),
      0
    );

    const counts = {
      healthy: tokens.filter((t) => t.status === "healthy").length,
      caution: tokens.filter((t) => t.status === "caution").length,
      risk: tokens.filter((t) => t.status === "risk").length,
      total: tokens.length,
    };

    // Value-weighted average score if portfolio has USD value; otherwise simple average
    let overallScore = 100;
    if (tokens.length > 0) {
      if (totalPortfolioUsd > 0) {
        const weighted = tokens.reduce(
          (sum, t) => sum + t.score * ((t.valueUsd ?? 0) / totalPortfolioUsd),
          0
        );
        // Penalize slightly if many unlisted/risky dust tokens exist
        const riskPenalty = Math.min(15, counts.risk * 3);
        overallScore = Math.max(0, Math.round(weighted - riskPenalty));
      } else {
        overallScore = Math.round(
          tokens.reduce((sum, t) => sum + t.score, 0) / tokens.length
        );
      }
    }

    const overallStatus: HealthStatus =
      overallScore >= 70 ? "healthy" : overallScore >= 40 ? "caution" : "risk";

    const response: WalletHealthResponse = {
      wallet: snapshot.wallet,
      solBalance: snapshot.solBalance,
      solPriceUsd,
      solValueUsd,
      totalPortfolioUsd,
      overallScore,
      overallStatus,
      counts,
      tokens,
      fetchedAt: new Date().toISOString(),
      apiMode,
    };

    return NextResponse.json(response);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to inspect Solana wallet.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
