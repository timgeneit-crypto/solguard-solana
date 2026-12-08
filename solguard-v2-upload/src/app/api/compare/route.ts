import { NextRequest, NextResponse } from "next/server";
import { fetchSingleSolanaToken } from "@/lib/coingecko";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(req: NextRequest) {
  const mintA = req.nextUrl.searchParams.get("a")?.trim() || "";
  const mintB = req.nextUrl.searchParams.get("b")?.trim() || "";

  if (!mintA || !mintB || !isValidSolanaAddress(mintA) || !isValidSolanaAddress(mintB)) {
    return NextResponse.json(
      { error: "Please enter two valid Solana token mint addresses (Base58)." },
      { status: 400 }
    );
  }

  try {
    const [resA, resB] = await Promise.all([
      fetchSingleSolanaToken(mintA),
      fetchSingleSolanaToken(mintB),
    ]);

    return NextResponse.json({
      tokenA: resA.report,
      tokenB: resB.report,
      apiMode: resA.apiMode,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to compare tokens.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
