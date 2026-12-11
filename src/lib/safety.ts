import type { CoinGeckoTokenMarket } from "./coingecko";
import type { OnChainTokenSecurity } from "./solana";

export type TrafficLight = "SAFE" | "CAUTION" | "HIGH_RISK";

export interface SafetyCheckItem {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  plainEnglish: string;
  metric: string;
}

export interface TokenSafetyReport {
  trafficLight: TrafficLight;
  score: number;
  headline: string;
  summary: string;
  checks: SafetyCheckItem[];
  estimatedImpactFor1000Usd: string;
}

export function evaluateTokenSafety(
  market: CoinGeckoTokenMarket | null,
  security: OnChainTokenSecurity
): TokenSafetyReport {
  let score = 100;
  const checks: SafetyCheckItem[] = [];

  // 1. Mint Authority
  if (security.validMint) {
    if (security.mintAuthority === null) {
      checks.push({
        id: "mint",
        label: "Fixed supply (Mint locked)",
        status: "pass",
        plainEnglish: "Nobody can print new tokens to dilute your balance.",
        metric: "Revoked",
      });
    } else {
      score -= 28;
      checks.push({
        id: "mint",
        label: "Creator can print more tokens",
        status: "fail",
        plainEnglish: "Mint authority is still active. The owner could inflate supply at any time.",
        metric: "Active",
      });
    }

    // 2. Freeze Authority
    if (security.freezeAuthority === null) {
      checks.push({
        id: "freeze",
        label: "Cannot freeze your wallet",
        status: "pass",
        plainEnglish: "Freeze authority is disabled. You stay in control of selling or transferring.",
        metric: "Disabled",
      });
    } else {
      score -= 32;
      checks.push({
        id: "freeze",
        label: "Creator can freeze transfers",
        status: "fail",
        plainEnglish: "Freeze authority is enabled. Your tokens could be locked from selling.",
        metric: "Enabled",
      });
    }

    // 3. Top Holders Concentration
    if (security.top5HolderPct !== null) {
      const pct = security.top5HolderPct;
      if (pct <= 25) {
        checks.push({
          id: "holders",
          label: "Healthy holder spread",
          status: "pass",
          plainEnglish: `Top 5 accounts hold ${pct.toFixed(1)}% of total supply.`,
          metric: `${pct.toFixed(1)}% top 5`,
        });
      } else if (pct <= 55) {
        score -= 12;
        checks.push({
          id: "holders",
          label: "Moderate whale concentration",
          status: "warn",
          plainEnglish: `Top 5 accounts hold ${pct.toFixed(1)}% of supply (may include exchange or liquidity pools).`,
          metric: `${pct.toFixed(1)}% top 5`,
        });
      } else {
        score -= 22;
        checks.push({
          id: "holders",
          label: "Heavy top-wallet concentration",
          status: "fail",
          plainEnglish: `Top 5 accounts hold ${pct.toFixed(1)}% of supply. Large sells could move price sharply.`,
          metric: `${pct.toFixed(1)}% top 5`,
        });
      }
    }
  }

  // 4. Liquidity Depth (CoinGecko Onchain)
  const liq = market?.totalReserveUsd ?? 0;
  if (liq >= 250_000) {
    checks.push({
      id: "liquidity",
      label: "Deep trading liquidity",
      status: "pass",
      plainEnglish: "Plenty of liquidity on Solana DEX pools to enter and exit cleanly.",
      metric: formatUsdCompact(liq),
    });
  } else if (liq >= 25_000) {
    score -= 14;
    checks.push({
      id: "liquidity",
      label: "Moderate liquidity",
      status: "warn",
      plainEnglish: "Small trades are fine, but larger swaps may experience noticeable slippage.",
      metric: formatUsdCompact(liq),
    });
  } else {
    score -= 30;
    checks.push({
      id: "liquidity",
      label: "Very thin liquidity",
      status: "fail",
      plainEnglish: "Very little money in trading pools. You may lose a large share on slippage or fail to sell.",
      metric: formatUsdCompact(liq),
    });
  }

  // 5. Pool Age
  const createdAt = market?.topPools?.[0]?.poolCreatedAt;
  if (createdAt) {
    const ageDays = Math.max(0, (Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24));
    if (ageDays >= 30) {
      checks.push({
        id: "age",
        label: "Established trading pool",
        status: "pass",
        plainEnglish: `Main pool has been live for ${Math.floor(ageDays)} days.`,
        metric: `${Math.floor(ageDays)}d old`,
      });
    } else if (ageDays >= 3) {
      score -= 10;
      checks.push({
        id: "age",
        label: "Relatively new token pool",
        status: "warn",
        plainEnglish: `Main pool is only ${Math.floor(ageDays)} days old. Newer tokens carry higher volatility.`,
        metric: `${Math.floor(ageDays)}d old`,
      });
    } else {
      score -= 22;
      checks.push({
        id: "age",
        label: "Brand-new pool (under 72h)",
        status: "fail",
        plainEnglish: "Newly launched pool. High chance of sharp swings or sudden liquidity removal.",
        metric: `${Math.max(1, Math.floor(ageDays * 24))}h old`,
      });
    }
  }

  // 6. CoinGecko Listing Verification
  if (market?.coingeckoCoinId) {
    checks.push({
      id: "coingecko",
      label: "Verified on CoinGecko",
      status: "pass",
      plainEnglish: "Tracked in the main CoinGecko directory with verified market data.",
      metric: "Listed",
    });
  } else {
    score -= 8;
    checks.push({
      id: "coingecko",
      label: "DEX-only token (not in main index)",
      status: "warn",
      plainEnglish: "Tracked via Solana DEX pools only. Always double-check the contract address.",
      metric: "DEX only",
    });
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const hasCriticalFail =
    security.freezeAuthority !== null ||
    (security.mintAuthority !== null && !market?.coingeckoCoinId) ||
    liq < 10_000;

  let trafficLight: TrafficLight = "SAFE";
  let headline = "Looks healthy to trade";
  let summary =
    "On-chain permissions are clean and CoinGecko pool liquidity looks solid for everyday swaps.";

  if (clampedScore < 55 || hasCriticalFail) {
    trafficLight = "HIGH_RISK";
    headline = "High risk: pause before swapping";
    summary =
      "One or more major red flags were detected on Solana or in pool liquidity. Review the warnings below before risking money.";
  } else if (clampedScore < 80) {
    trafficLight = "CAUTION";
    headline = "Proceed with caution";
    summary =
      "Tradeable, but there are moderate risks around liquidity, concentration, or token age. Keep position sizes small.";
  }

  // Simple constant-product price impact estimate for a $1,000 swap
  const impactPct = liq > 0 ? Math.min(99, (1000 / (liq * 0.5)) * 100) : 99;
  const estimatedImpactFor1000Usd =
    impactPct < 0.1
      ? "< 0.1% slippage"
      : impactPct < 1
      ? `~${impactPct.toFixed(2)}% slippage`
      : `~${impactPct.toFixed(1)}% slippage`;

  return {
    trafficLight,
    score: clampedScore,
    headline,
    summary,
    checks,
    estimatedImpactFor1000Usd,
  };
}

export function formatUsdCompact(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "$0";
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(2)}`;
}
