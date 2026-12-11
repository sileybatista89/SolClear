import { NextResponse } from "next/server";
import { getMultiTokenMarkets, getSolPriceUsd } from "@/lib/coingecko";
import { getWalletSnapshot, isValidSolanaAddress } from "@/lib/solana";

export async function GET(
  _req: Request,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  const cleanAddr = decodeURIComponent(address).trim();

  if (!isValidSolanaAddress(cleanAddr)) {
    return NextResponse.json(
      { error: "Please enter a valid Solana wallet address." },
      { status: 400 }
    );
  }

  const [snapshot, solPrice] = await Promise.all([
    getWalletSnapshot(cleanAddr),
    getSolPriceUsd(),
  ]);

  if (!snapshot) {
    return NextResponse.json(
      { error: "Could not load wallet balances from Solana RPC. Please try again." },
      { status: 502 }
    );
  }

  const mints = snapshot.tokens.map((t) => t.mint);
  const marketMap = await getMultiTokenMarkets(mints);

  const solValueUsd = snapshot.solBalance * solPrice.priceUsd;

  const holdings = snapshot.tokens
    .map((t) => {
      const m = marketMap.get(t.mint);
      const priceUsd = m?.priceUsd ?? 0;
      const valueUsd = t.amount * priceUsd;
      const liquidityUsd = m?.liquidityUsd ?? 0;
      const verified = Boolean(m?.coingeckoCoinId);
      const riskTag: "verified" | "caution" | "illiquid" = verified && liquidityUsd >= 100_000
        ? "verified"
        : liquidityUsd >= 10_000
        ? "caution"
        : "illiquid";

      return {
        mint: t.mint,
        name: m?.name || "Unverified SPL Token",
        symbol: m?.symbol || `${t.mint.slice(0, 4)}...`,
        imageUrl: m?.imageUrl || null,
        amount: t.amount,
        priceUsd,
        valueUsd,
        liquidityUsd,
        verified,
        riskTag,
      };
    })
    .sort((a, b) => b.valueUsd - a.valueUsd);

  const tokenTotalUsd = holdings.reduce((sum, h) => sum + h.valueUsd, 0);
  const totalValueUsd = solValueUsd + tokenTotalUsd;

  const safeValueUsd =
    solValueUsd +
    holdings
      .filter((h) => h.riskTag === "verified")
      .reduce((sum, h) => sum + h.valueUsd, 0);

  const healthPct = totalValueUsd > 0 ? Math.round((safeValueUsd / totalValueUsd) * 100) : 100;
  const illiquidCount = holdings.filter((h) => h.riskTag === "illiquid").length;

  return NextResponse.json({
    address: snapshot.address,
    solBalance: snapshot.solBalance,
    solPriceUsd: solPrice.priceUsd,
    solChange24h: solPrice.change24h,
    solValueUsd,
    totalValueUsd,
    healthPct,
    illiquidCount,
    holdingsCount: holdings.length,
    holdings: holdings.slice(0, 25),
    checkedAt: new Date().toISOString(),
  });
}
