import { Connection, PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";
import type { TokenHolderEntry, TokenOnchainSecurity } from "./types";

const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";
const TOKEN_PROGRAM_ID = new PublicKey(
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
);
const TOKEN_2022_PROGRAM_ID = new PublicKey(
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
);
const WRAPPED_SOL_MINT = "So11111111111111111111111111111111111111112";

export interface SplHolding {
  mint: string;
  balance: number;
  decimals: number;
}

export interface OnchainWalletSnapshot {
  wallet: string;
  solBalance: number;
  holdings: SplHolding[];
}

export function isValidSolanaAddress(address: string): boolean {
  try {
    new PublicKey(address.trim());
    return true;
  } catch {
    return false;
  }
}

export async function fetchSolanaWalletHoldings(
  walletAddress: string
): Promise<OnchainWalletSnapshot> {
  const rpcUrl = process.env.SOLANA_RPC_URL?.trim() || DEFAULT_RPC;
  const connection = new Connection(rpcUrl, "confirmed");
  const owner = new PublicKey(walletAddress.trim());

  const [lamports, splAccounts, token2022Accounts] = await Promise.all([
    connection.getBalance(owner),
    connection.getParsedTokenAccountsByOwner(owner, {
      programId: TOKEN_PROGRAM_ID,
    }),
    connection
      .getParsedTokenAccountsByOwner(owner, {
        programId: TOKEN_2022_PROGRAM_ID,
      })
      .catch(() => ({ value: [] })),
  ]);

  const byMint = new Map<string, SplHolding>();

  for (const item of [...splAccounts.value, ...token2022Accounts.value]) {
    const parsed = item.account.data?.parsed;
    const info = parsed?.info;
    const tokenAmount = info?.tokenAmount;
    if (!info?.mint || !tokenAmount) continue;

    const uiAmount = Number(tokenAmount.uiAmount ?? 0);
    const decimals = Number(tokenAmount.decimals ?? 0);
    // Skip zero-balance accounts and NFTs (decimals === 0 && balance === 1)
    if (uiAmount <= 0 || (decimals === 0 && uiAmount === 1)) continue;

    const existing = byMint.get(info.mint);
    if (existing) {
      existing.balance += uiAmount;
    } else {
      byMint.set(info.mint, {
        mint: info.mint,
        balance: uiAmount,
        decimals,
      });
    }
  }

  // Cap at top 30 SPL holdings to respect CoinGecko multi-address endpoint limit (30 per call)
  const holdings = Array.from(byMint.values()).slice(0, 30);

  return {
    wallet: owner.toBase58(),
    solBalance: lamports / LAMPORTS_PER_SOL,
    holdings,
  };
}

/**
 * Reads live SPL / Token-2022 mint metadata and largest token accounts directly
 * from Solana Mainnet RPC to inspect Mint Authority, Freeze Authority, and Top-10 concentration.
 */
export async function fetchSolanaTokenOnchainSecurity(
  mintAddress: string
): Promise<TokenOnchainSecurity | null> {
  const trimmed = mintAddress.trim();
  if (!trimmed || trimmed === WRAPPED_SOL_MINT) {
    return {
      mintAuthorityActive: false,
      mintAuthority: null,
      freezeAuthorityActive: false,
      freezeAuthority: null,
      supply: null,
      decimals: 9,
      topHolderPct: null,
      top10HolderPct: null,
      topHolders: [],
      isToken2022: false,
    };
  }

  try {
    const rpcUrl = process.env.SOLANA_RPC_URL?.trim() || DEFAULT_RPC;
      const connection = new Connection(rpcUrl, {
      commitment: "confirmed",
      disableRetryOnRateLimit: true,
    });
    const mintPubkey = new PublicKey(trimmed);

    const largestWithTimeout = Promise.race([
      connection.getTokenLargestAccounts(mintPubkey).catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1800)),
    ]);

    const [accountInfo, largestAccounts] = await Promise.all([
      connection.getParsedAccountInfo(mintPubkey),
      largestWithTimeout,
    ]);

    const val = accountInfo.value;
    if (!val || typeof val.data !== "object" || !("parsed" in val.data)) {
      return null;
    }

    const parsed = val.data.parsed as {
      type?: string;
      info?: {
        mintAuthority?: string | null;
        freezeAuthority?: string | null;
        supply?: string;
        decimals?: number;
      };
    };

    const info = parsed?.info;
    if (!info) return null;

    const decimals = Number(info.decimals ?? 0);
    const rawSupply = Number(info.supply ?? 0);
    const supply =
      Number.isFinite(rawSupply) && rawSupply > 0
        ? rawSupply / Math.pow(10, decimals)
        : null;

    const mintAuthority = info.mintAuthority || null;
    const freezeAuthority = info.freezeAuthority || null;
    const isToken2022 = val.owner.equals(TOKEN_2022_PROGRAM_ID);

    const topHolders: TokenHolderEntry[] = [];
    if (largestAccounts?.value && supply && supply > 0) {
      for (const acc of largestAccounts.value.slice(0, 10)) {
        const uiAmt =
          Number(acc.uiAmount ?? 0) ||
          Number(acc.amount) / Math.pow(10, decimals);
        if (!Number.isFinite(uiAmt) || uiAmt <= 0) continue;
        const pct = (uiAmt / supply) * 100;
        topHolders.push({
          address: acc.address.toBase58(),
          amount: uiAmt,
          percentage: pct,
        });
      }
    }

    const topHolderPct =
      topHolders.length > 0 ? Number(topHolders[0].percentage.toFixed(2)) : null;
    const top10HolderPct =
      topHolders.length > 0
        ? Number(
            Math.min(
              100,
              topHolders.reduce((sum, h) => sum + h.percentage, 0)
            ).toFixed(2)
          )
        : null;

    return {
      mintAuthorityActive: Boolean(mintAuthority),
      mintAuthority,
      freezeAuthorityActive: Boolean(freezeAuthority),
      freezeAuthority,
      supply,
      decimals,
      topHolderPct,
      top10HolderPct,
      topHolders: topHolders.slice(0, 5),
      isToken2022,
    };
  } catch {
    return null;
  }
}
