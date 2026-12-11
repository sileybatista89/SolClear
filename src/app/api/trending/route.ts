import { NextResponse } from "next/server";
import { getSolPriceUsd, getTrendingSolanaTokens } from "@/lib/coingecko";

export async function GET() {
  const [trending, sol] = await Promise.all([
    getTrendingSolanaTokens(),
    getSolPriceUsd(),
  ]);

  return NextResponse.json({
    solPriceUsd: sol.priceUsd,
    solChange24h: sol.change24h,
    tokens: trending.tokens,
    dataTier: trending.dataTier,
    updatedAt: new Date().toISOString(),
  });
}
