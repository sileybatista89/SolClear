export interface CoinGeckoPoolInfo {
  address: string;
  name: string;
  dex: string;
  liquidityUsd: number;
  volume24hUsd: number;
  priceUsd: number;
  priceChange24h: number;
  buys24h: number;
  sells24h: number;
  poolCreatedAt: string | null;
}

export interface CoinGeckoTokenMarket {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number;
  priceChange24h: number;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  totalReserveUsd: number;
  volume24hUsd: number;
  coingeckoCoinId: string | null;
  topPools: CoinGeckoPoolInfo[];
  sparkline7d: number[];
  dataTier: "analyst" | "demo" | "public";
}

export interface TrendingSolanaToken {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number;
  priceChange24h: number;
  volume24hUsd: number;
  liquidityUsd: number;
  dex: string;
  poolAddress: string;
}

function getApiConfig(): {
  tier: "analyst" | "demo" | "public";
  onchainBase: string;
  v3Base: string;
  headers: Record<string, string>;
} {
  const proKey = process.env.COINGECKO_PRO_API_KEY?.trim();
  const demoKey = process.env.COINGECKO_DEMO_API_KEY?.trim();

  if (proKey) {
    return {
      tier: "analyst" as const,
      onchainBase: "https://pro-api.coingecko.com/api/v3/onchain",
      v3Base: "https://pro-api.coingecko.com/api/v3",
      headers: {
        "x-cg-pro-api-key": proKey,
        Accept: "application/json",
      },
    };
  }

  if (demoKey) {
    return {
      tier: "demo" as const,
      onchainBase: "https://api.coingecko.com/api/v3/onchain",
      v3Base: "https://api.coingecko.com/api/v3",
      headers: {
        "x-cg-demo-api-key": demoKey,
        Accept: "application/json",
      },
    };
  }

  return {
    tier: "public" as const,
    onchainBase: "https://api.geckoterminal.com/api/v2",
    v3Base: "https://api.coingecko.com/api/v3",
    headers: {
      Accept: "application/json",
    },
  };
}

async function fetchJson<T>(url: string, headers: Record<string, string>, revalidate = 45): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers,
      next: { revalidate },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function getSolPriceUsd(): Promise<{ priceUsd: number; change24h: number }> {
  const cfg = getApiConfig();
  const data = await fetchJson<Record<string, { usd?: number; usd_24h_change?: number }>>(
    `${cfg.v3Base}/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true`,
    cfg.headers,
    60
  );
  if (data?.solana?.usd) {
    return {
      priceUsd: data.solana.usd,
      change24h: data.solana.usd_24h_change ?? 0,
    };
  }
  return { priceUsd: 0, change24h: 0 };
}

export async function getSolanaTokenMarket(mintAddress: string): Promise<CoinGeckoTokenMarket | null> {
  const cfg = getApiConfig();
  const encoded = encodeURIComponent(mintAddress.trim());

  const tokenResp = await fetchJson<any>(
    `${cfg.onchainBase}/networks/solana/tokens/${encoded}?include=top_pools`,
    cfg.headers,
    30
  );

  if (!tokenResp?.data?.attributes) {
    return null;
  }

  const attr = tokenResp.data.attributes;
  const included: any[] = Array.isArray(tokenResp.included) ? tokenResp.included : [];

  const topPools: CoinGeckoPoolInfo[] = included
    .filter((item) => item.type === "pool" && item.attributes)
    .map((pool) => {
      const pa = pool.attributes;
      const dexId = pool.relationships?.dex?.data?.id || "Solana DEX";
      const tx24 = pa.transactions?.h24 || {};
      return {
        address: pa.address || "",
        name: pa.name || "Pool",
        dex: formatDexName(dexId),
        liquidityUsd: toNum(pa.reserve_in_usd),
        volume24hUsd: toNum(pa.volume_usd?.h24),
        priceUsd: toNum(pa.base_token_price_usd),
        priceChange24h: toNum(pa.price_change_percentage?.h24),
        buys24h: Number(tx24.buys || 0),
        sells24h: Number(tx24.sells || 0),
        poolCreatedAt: pa.pool_created_at || null,
      };
    })
    .sort((a, b) => b.liquidityUsd - a.liquidityUsd)
    .slice(0, 5);

  const primaryPool = topPools[0];
  let sparkline7d: number[] = [];

  if (primaryPool?.address) {
    const ohlcv = await fetchJson<any>(
      `${cfg.onchainBase}/networks/solana/pools/${encodeURIComponent(primaryPool.address)}/ohlcv/hour?aggregate=4&limit=42`,
      cfg.headers,
      120
    );
    const list = ohlcv?.data?.attributes?.ohlcv_list;
    if (Array.isArray(list) && list.length > 1) {
      sparkline7d = list
        .slice()
        .reverse()
        .map((candle: number[]) => Number(candle[4]))
        .filter((v: number) => Number.isFinite(v) && v > 0);
    }
  }

  const priceUsd = toNum(attr.price_usd) || primaryPool?.priceUsd || 0;
  const priceChange24h =
    primaryPool?.priceChange24h !== undefined ? primaryPool.priceChange24h : 0;

  return {
    address: attr.address || mintAddress,
    name: attr.name || "Unknown Token",
    symbol: attr.symbol || "TOKEN",
    imageUrl: attr.image_url && attr.image_url !== "missing.png" ? attr.image_url : null,
    priceUsd,
    priceChange24h,
    marketCapUsd: attr.market_cap_usd ? toNum(attr.market_cap_usd) : null,
    fdvUsd: attr.fdv_usd ? toNum(attr.fdv_usd) : null,
    totalReserveUsd: toNum(attr.total_reserve_in_usd) || primaryPool?.liquidityUsd || 0,
    volume24hUsd: toNum(attr.volume_usd?.h24) || primaryPool?.volume24hUsd || 0,
    coingeckoCoinId: attr.coingecko_coin_id || null,
    topPools,
    sparkline7d,
    dataTier: cfg.tier,
  };
}

export async function getTrendingSolanaTokens(): Promise<{
  tokens: TrendingSolanaToken[];
  dataTier: "analyst" | "demo" | "public";
}> {
  const cfg = getApiConfig();
  const resp = await fetchJson<any>(
    `${cfg.onchainBase}/networks/solana/trending_pools?include=base_token&page=1`,
    cfg.headers,
    60
  );

  if (!resp?.data || !Array.isArray(resp.data)) {
    return { tokens: [], dataTier: cfg.tier };
  }

  const tokenMap = new Map<string, any>();
  if (Array.isArray(resp.included)) {
    for (const item of resp.included) {
      if (item.type === "token") {
        tokenMap.set(item.id, item.attributes);
      }
    }
  }

  const seenMints = new Set<string>();
  const tokens: TrendingSolanaToken[] = [];

  for (const pool of resp.data) {
    const pa = pool.attributes;
    const baseTokenId = pool.relationships?.base_token?.data?.id;
    const tokenAttr = baseTokenId ? tokenMap.get(baseTokenId) : null;
    const address = tokenAttr?.address || (baseTokenId ? baseTokenId.replace("solana_", "") : "");
    if (!address || seenMints.has(address)) continue;
    seenMints.add(address);

    const dexId = pool.relationships?.dex?.data?.id || "Solana DEX";
    tokens.push({
      address,
      name: tokenAttr?.name || pa?.name?.split("/")?.[0]?.trim() || "Solana Token",
      symbol: tokenAttr?.symbol || pa?.name?.split("/")?.[0]?.trim() || "SPL",
      imageUrl: tokenAttr?.image_url && tokenAttr.image_url !== "missing.png" ? tokenAttr.image_url : null,
      priceUsd: toNum(pa?.base_token_price_usd),
      priceChange24h: toNum(pa?.price_change_percentage?.h24),
      volume24hUsd: toNum(pa?.volume_usd?.h24),
      liquidityUsd: toNum(pa?.reserve_in_usd),
      dex: formatDexName(dexId),
      poolAddress: pa?.address || "",
    });

    if (tokens.length >= 10) break;
  }

  return { tokens, dataTier: cfg.tier };
}

export async function getMultiTokenMarkets(mints: string[]): Promise<Map<string, any>> {
  const result = new Map<string, any>();
  if (mints.length === 0) return result;

  const cfg = getApiConfig();
  const batch = mints.slice(0, 30).join(",");
  const resp = await fetchJson<any>(
    `${cfg.onchainBase}/networks/solana/tokens/multi/${encodeURIComponent(batch)}`,
    cfg.headers,
    45
  );

  if (Array.isArray(resp?.data)) {
    for (const item of resp.data) {
      const a = item.attributes;
      if (a?.address) {
        result.set(a.address, {
          name: a.name || "Unknown Token",
          symbol: a.symbol || "SPL",
          imageUrl: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
          priceUsd: toNum(a.price_usd),
          volume24hUsd: toNum(a.volume_usd?.h24),
          liquidityUsd: toNum(a.total_reserve_in_usd),
          coingeckoCoinId: a.coingecko_coin_id || null,
        });
      }
    }
  }

  return result;
}

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function formatDexName(dexId: string): string {
  const map: Record<string, string> = {
    raydium: "Raydium",
    "raydium-clmm": "Raydium CLMM",
    orca: "Orca",
    meteora: "Meteora",
    "meteora-dlmm": "Meteora DLMM",
    pumpswap: "PumpSwap",
    "pump-fun": "Pump.fun",
    jupiter: "Jupiter",
  };
  return map[dexId.toLowerCase()] || dexId.replace(/[-_]/g, " ");
}
