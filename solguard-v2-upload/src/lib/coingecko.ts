import {
  evaluateTokenHealth,
  KNOWN_STABLE_MINTS,
  WRAPPED_SOL_MINT,
} from "./scoring";
import { fetchSolanaTokenOnchainSecurity } from "./solana";
import type {
  TokenGuardReport,
  TokenPoolSummary,
  TrendingPoolItem,
} from "./types";

export type ApiMode = "coingecko-pro" | "coingecko-demo" | "coingecko-onchain";

interface ApiEndpointConfig {
  baseUrl: string;
  headers: Record<string, string>;
  mode: ApiMode;
}

function getEndpointCandidates(): ApiEndpointConfig[] {
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  const tier = (process.env.COINGECKO_API_TIER || "pro").toLowerCase();
  const candidates: ApiEndpointConfig[] = [];

  if (apiKey) {
    const proConfig: ApiEndpointConfig = {
      baseUrl: "https://pro-api.coingecko.com/api/v3/onchain",
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": apiKey,
      },
      mode: "coingecko-pro",
    };
    const demoConfig: ApiEndpointConfig = {
      baseUrl: "https://api.coingecko.com/api/v3/onchain",
      headers: {
        accept: "application/json",
        "x-cg-demo-api-key": apiKey,
      },
      mode: "coingecko-demo",
    };

    if (tier === "demo") {
      candidates.push(demoConfig, proConfig);
    } else {
      candidates.push(proConfig, demoConfig);
    }
  }

  candidates.push({
    baseUrl: "https://api.geckoterminal.com/api/v2",
    headers: { accept: "application/json" },
    mode: "coingecko-onchain",
  });

  return candidates;
}

async function fetchCoinGeckoOnchain<T>(
  path: string,
  revalidateSeconds = 45
): Promise<{ data: T; apiMode: ApiMode }> {
  const candidates = getEndpointCandidates();
  let lastStatus = 0;

  for (const cfg of candidates) {
    try {
      const res = await fetch(`${cfg.baseUrl}${path}`, {
        headers: cfg.headers,
        next: { revalidate: revalidateSeconds },
      });

      if (res.ok) {
        const json = (await res.json()) as T;
        return { data: json, apiMode: cfg.mode };
      }

      lastStatus = res.status;
      // Only fall through to next tier on auth/plan/rate-limit errors (400/401/403/429)
      if (![400, 401, 403, 429].includes(res.status)) {
        throw new Error(`CoinGecko API returned HTTP ${res.status}`);
      }
    } catch (err) {
      if (cfg === candidates[candidates.length - 1]) {
        throw err;
      }
    }
  }

  throw new Error(
    `CoinGecko API request failed (last HTTP status: ${lastStatus || "unknown"})`
  );
}

function parseNum(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

interface RawTokenAttributes {
  address?: string;
  name?: string;
  symbol?: string;
  image_url?: string | null;
  coingecko_coin_id?: string | null;
  price_usd?: string | number | null;
  fdv_usd?: string | number | null;
  market_cap_usd?: string | number | null;
  total_reserve_in_usd?: string | number | null;
  volume_usd?: { h24?: string | number | null };
  price_change_percentage?: { h24?: string | number | null };
}

interface RawTokenItem {
  id: string;
  type: string;
  attributes: RawTokenAttributes;
  relationships?: {
    top_pools?: {
      data?: Array<{ id: string; type: string }>;
    };
  };
}

interface RawPoolItem {
  id: string;
  type: string;
  attributes: {
    address?: string;
    name?: string;
    base_token_price_usd?: string | number | null;
    reserve_in_usd?: string | number | null;
    fdv_usd?: string | number | null;
    volume_usd?: { h24?: string | number | null };
    price_change_percentage?: { h24?: string | number | null };
  };
  relationships?: {
    base_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
}

function cleanImageUrl(url: string | null | undefined): string | null {
  if (!url || url === "missing.png" || !url.startsWith("http")) return null;
  return url;
}

export async function fetchMultiSolanaTokens(
  mints: string[]
): Promise<{
  map: Map<string, TokenGuardReport>;
  apiMode: ApiMode;
}> {
  const resultMap = new Map<string, TokenGuardReport>();
  const uniqueMints = Array.from(new Set(mints.filter(Boolean))).slice(0, 30);

  if (uniqueMints.length === 0) {
    return { map: resultMap, apiMode: getEndpointCandidates()[0].mode };
  }

  const encoded = uniqueMints.map((m) => encodeURIComponent(m)).join(",");
  const { data: json, apiMode } = await fetchCoinGeckoOnchain<{
    data?: RawTokenItem[];
    included?: RawPoolItem[];
  }>(`/networks/solana/tokens/multi/${encoded}?include=top_pools`, 45);

  const poolsById = new Map<string, RawPoolItem>();
  for (const inc of json.included ?? []) {
    if (inc.type === "pool") {
      poolsById.set(inc.id, inc);
    }
  }

  for (const item of json.data ?? []) {
    const attr = item.attributes;
    const mint = attr.address;
    if (!mint) continue;

    const topPoolIds = item.relationships?.top_pools?.data ?? [];
    const topPools: TokenPoolSummary[] = topPoolIds
      .map((ref) => poolsById.get(ref.id))
      .filter((p): p is RawPoolItem => Boolean(p))
      .slice(0, 3)
      .map((p) => ({
        address: p.attributes.address || p.id.replace("solana_", ""),
        name: p.attributes.name || "Solana Pool",
        dex: p.relationships?.dex?.data?.id || "solana-dex",
        reserveUsd: parseNum(p.attributes.reserve_in_usd) ?? 0,
        volume24hUsd: parseNum(p.attributes.volume_usd?.h24) ?? 0,
        priceChange24h: parseNum(p.attributes.price_change_percentage?.h24),
      }));

    const priceUsd = parseNum(attr.price_usd);
    const volume24hUsd = parseNum(attr.volume_usd?.h24);
    const liquidityUsd =
      parseNum(attr.total_reserve_in_usd) ??
      (topPools.length > 0 ? topPools[0].reserveUsd : null);
    const fdvUsd = parseNum(attr.fdv_usd);
    const marketCapUsd = parseNum(attr.market_cap_usd);
    const priceChange24h =
      parseNum(attr.price_change_percentage?.h24) ??
      (topPools.length > 0 ? topPools[0].priceChange24h : null);

    const { score, status, signals } = evaluateTokenHealth({
      priceUsd,
      priceChange24h,
      volume24hUsd,
      liquidityUsd,
      fdvUsd,
      marketCapUsd,
      coingeckoCoinId: attr.coingecko_coin_id ?? null,
      isNativeSol: mint === WRAPPED_SOL_MINT,
      isKnownStable: KNOWN_STABLE_MINTS.has(mint),
    });

    resultMap.set(mint, {
      mint,
      symbol: (attr.symbol || "UNKNOWN").toUpperCase(),
      name: attr.name || "Unknown Token",
      imageUrl: cleanImageUrl(attr.image_url),
      priceUsd,
      priceChange24h,
      volume24hUsd,
      liquidityUsd,
      fdvUsd,
      marketCapUsd,
      coingeckoCoinId: attr.coingecko_coin_id ?? null,
      score,
      status,
      signals,
      topPools,
      dataSource: apiMode,
    });
  }

  return { map: resultMap, apiMode };
}

export async function fetchSingleSolanaToken(mint: string): Promise<{
  report: TokenGuardReport;
  apiMode: ApiMode;
}> {
  const trimmedMint = mint.trim();
  const [{ data: json, apiMode }, onchainSecurity] = await Promise.all([
    fetchCoinGeckoOnchain<{
      data?: RawTokenItem;
      included?: RawPoolItem[];
    }>(`/networks/solana/tokens/${encodeURIComponent(trimmedMint)}?include=top_pools`, 30),
    fetchSolanaTokenOnchainSecurity(trimmedMint),
  ]);

  const item = json.data;
  if (!item) {
    throw new Error("Token not found on CoinGecko Solana network.");
  }

  const attr = item.attributes;
  const poolsById = new Map<string, RawPoolItem>();
  for (const inc of json.included ?? []) {
    if (inc.type === "pool") poolsById.set(inc.id, inc);
  }

  const topPoolRefs = item.relationships?.top_pools?.data ?? [];
  const topPools: TokenPoolSummary[] = topPoolRefs
    .map((ref) => poolsById.get(ref.id))
    .filter((p): p is RawPoolItem => Boolean(p))
    .slice(0, 4)
    .map((p) => ({
      address: p.attributes.address || p.id.replace("solana_", ""),
      name: p.attributes.name || "Solana Pool",
      dex: p.relationships?.dex?.data?.id || "solana-dex",
      reserveUsd: parseNum(p.attributes.reserve_in_usd) ?? 0,
      volume24hUsd: parseNum(p.attributes.volume_usd?.h24) ?? 0,
      priceChange24h: parseNum(p.attributes.price_change_percentage?.h24),
    }));

  // Fetch 24h hourly OHLCV sparkline from the top pool (best-effort)
  let sparkline: number[] = [];
  if (topPools.length > 0) {
    try {
      const { data: ohlcvJson } = await fetchCoinGeckoOnchain<{
        data?: { attributes?: { ohlcv_list?: number[][] } };
      }>(
        `/networks/solana/pools/${encodeURIComponent(
          topPools[0].address
        )}/ohlcv/hour?aggregate=1&limit=24`,
        120
      );
      const list = ohlcvJson.data?.attributes?.ohlcv_list ?? [];
      sparkline = list
        .slice()
        .reverse()
        .map((row) => Number(row[4]))
        .filter((n) => Number.isFinite(n));
    } catch {
      sparkline = [];
    }
  }

  const priceUsd = parseNum(attr.price_usd);
  const volume24hUsd = parseNum(attr.volume_usd?.h24);
  const liquidityUsd =
    parseNum(attr.total_reserve_in_usd) ??
    (topPools.length > 0 ? topPools[0].reserveUsd : null);
  const fdvUsd = parseNum(attr.fdv_usd);
  const marketCapUsd = parseNum(attr.market_cap_usd);
  const priceChange24h =
    parseNum(attr.price_change_percentage?.h24) ??
    (topPools.length > 0 ? topPools[0].priceChange24h : null);

  const { score, status, signals } = evaluateTokenHealth({
    priceUsd,
    priceChange24h,
    volume24hUsd,
    liquidityUsd,
    fdvUsd,
    marketCapUsd,
    coingeckoCoinId: attr.coingecko_coin_id ?? null,
    onchainSecurity,
    isNativeSol: trimmedMint === WRAPPED_SOL_MINT,
    isKnownStable: KNOWN_STABLE_MINTS.has(trimmedMint),
  });

  return {
    report: {
      mint: attr.address || trimmedMint,
      symbol: (attr.symbol || "UNKNOWN").toUpperCase(),
      name: attr.name || "Unknown Token",
      imageUrl: cleanImageUrl(attr.image_url),
      priceUsd,
      priceChange24h,
      volume24hUsd,
      liquidityUsd,
      fdvUsd,
      marketCapUsd,
      coingeckoCoinId: attr.coingecko_coin_id ?? null,
      score,
      status,
      signals,
      topPools,
      sparkline,
      onchainSecurity,
      dataSource: apiMode,
    },
    apiMode,
  };
}

export async function fetchTrendingSolanaPools(): Promise<{
  pools: TrendingPoolItem[];
  apiMode: ApiMode;
}> {
  const { data: json, apiMode } = await fetchCoinGeckoOnchain<{
    data?: RawPoolItem[];
  }>("/networks/solana/trending_pools?page=1", 60);

  const seenMints = new Set<string>();
  const pools: TrendingPoolItem[] = [];

  for (const item of json.data ?? []) {
    const baseTokenId = item.relationships?.base_token?.data?.id || "";
    const tokenMint = baseTokenId.replace(/^solana_/, "");
    if (!tokenMint || seenMints.has(tokenMint)) continue;
    seenMints.add(tokenMint);

    const priceUsd = parseNum(item.attributes.base_token_price_usd);
    const priceChange24h = parseNum(item.attributes.price_change_percentage?.h24);
    const volume24hUsd = parseNum(item.attributes.volume_usd?.h24);
    const liquidityUsd = parseNum(item.attributes.reserve_in_usd);
    const fdvUsd = parseNum(item.attributes.fdv_usd);

    const { score, status } = evaluateTokenHealth({
      priceUsd,
      priceChange24h,
      volume24hUsd,
      liquidityUsd,
      fdvUsd,
      marketCapUsd: null,
      coingeckoCoinId: null,
      isNativeSol: tokenMint === WRAPPED_SOL_MINT,
      isKnownStable: KNOWN_STABLE_MINTS.has(tokenMint),
    });

    const rawName = item.attributes.name || "Solana Pool";
    const symbol = rawName.split("/")[0]?.trim() || "TOKEN";

    pools.push({
      poolAddress: item.attributes.address || item.id.replace("solana_", ""),
      tokenMint,
      name: rawName,
      symbol,
      dex: item.relationships?.dex?.data?.id || "solana",
      priceUsd,
      priceChange24h,
      volume24hUsd,
      liquidityUsd,
      fdvUsd,
      score,
      status,
    });

    if (pools.length >= 8) break;
  }

  return { pools, apiMode };
}
