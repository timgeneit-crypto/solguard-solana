import { NextRequest, NextResponse } from "next/server";
import { fetchSingleSolanaToken } from "@/lib/coingecko";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(req: NextRequest) {
  const mint = req.nextUrl.searchParams.get("mint")?.trim() || "";

  if (!mint || !isValidSolanaAddress(mint)) {
    return NextResponse.json(
      { error: "Please enter a valid Solana token mint address (Base58)." },
      { status: 400 }
    );
  }

  try {
    const { report, apiMode } = await fetchSingleSolanaToken(mint);
    return NextResponse.json({
      report,
      apiMode,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to check token.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
