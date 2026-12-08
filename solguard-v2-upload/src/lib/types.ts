export type HealthStatus = "healthy" | "caution" | "risk";

export interface RiskSignal {
  label: string;
  severity: "pass" | "warn" | "fail";
  detail: string;
}

export interface TokenPoolSummary {
  address: string;
  name: string;
  dex: string;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24h: number | null;
}

export interface TokenHolderEntry {
  address: string;
  amount: number;
  percentage: number;
}

export interface TokenOnchainSecurity {
  mintAuthorityActive: boolean;
  mintAuthority: string | null;
  freezeAuthorityActive: boolean;
  freezeAuthority: string | null;
  supply: number | null;
  decimals: number | null;
  topHolderPct: number | null;
  top10HolderPct: number | null;
  topHolders: TokenHolderEntry[];
  isToken2022: boolean;
}

export interface TokenGuardReport {
  mint: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  balance?: number;
  valueUsd?: number | null;
  priceUsd: number | null;
  priceChange24h: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  coingeckoCoinId: string | null;
  score: number; // 0-100
  status: HealthStatus;
  signals: RiskSignal[];
  topPools?: TokenPoolSummary[];
  sparkline?: number[];
  onchainSecurity?: TokenOnchainSecurity | null;
  dataSource: "coingecko-pro" | "coingecko-demo" | "coingecko-onchain" | "unlisted";
}

export interface WalletHealthResponse {
  wallet: string;
  solBalance: number;
  solPriceUsd: number | null;
  solValueUsd: number | null;
  totalPortfolioUsd: number;
  overallScore: number;
  overallStatus: HealthStatus;
  counts: {
    healthy: number;
    caution: number;
    risk: number;
    total: number;
  };
  tokens: TokenGuardReport[];
  fetchedAt: string;
  apiMode: "coingecko-pro" | "coingecko-demo" | "coingecko-onchain";
}

export interface TrendingPoolItem {
  poolAddress: string;
  tokenMint: string;
  name: string;
  symbol: string;
  dex: string;
  priceUsd: number | null;
  priceChange24h: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  fdvUsd: number | null;
  score: number;
  status: HealthStatus;
}
