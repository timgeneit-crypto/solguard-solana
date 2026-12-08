import { Connection, PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";

const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";
const TOKEN_PROGRAM_ID = new PublicKey(
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
);
const TOKEN_2022_PROGRAM_ID = new PublicKey(
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
);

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
