import { NextResponse } from "next/server";
import { fetchTrendingSolanaPools } from "@/lib/coingecko";

export async function GET() {
  try {
    const { pools, apiMode } = await fetchTrendingSolanaPools();
    return NextResponse.json({
      pools,
      apiMode,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load trending pools.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
