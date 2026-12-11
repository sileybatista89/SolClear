import { NextResponse } from "next/server";
import { getSolanaTokenMarket } from "@/lib/coingecko";
import { getOnChainTokenSecurity, isValidSolanaAddress } from "@/lib/solana";
import { evaluateTokenSafety } from "@/lib/safety";

export async function GET(
  _req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const { mint } = await context.params;
  const cleanMint = decodeURIComponent(mint).trim();

  if (!isValidSolanaAddress(cleanMint)) {
    return NextResponse.json(
      { error: "Please enter a valid Solana token mint address." },
      { status: 400 }
    );
  }

  const [market, security] = await Promise.all([
    getSolanaTokenMarket(cleanMint),
    getOnChainTokenSecurity(cleanMint),
  ]);

  if (!market && !security.validMint) {
    return NextResponse.json(
      { error: "Token not found on Solana mainnet or CoinGecko DEX pools." },
      { status: 404 }
    );
  }

  const safety = evaluateTokenSafety(market, security);

  return NextResponse.json({
    mint: cleanMint,
    market,
    security,
    safety,
    checkedAt: new Date().toISOString(),
  });
}
