"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { Transaction } from "@solana/web3.js";
import {
  ShieldCheck,
  AlertTriangle,
  Search,
  Wallet,
  RefreshCw,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { Sparkline } from "./Sparkline";
import { SafetyPassCard } from "./SafetyPassCard";
import type { CoinGeckoTokenMarket, TrendingSolanaToken } from "@/lib/coingecko";
import type { OnChainTokenSecurity } from "@/lib/solana";
import type { TokenSafetyReport } from "@/lib/safety";

const WalletMultiButton = dynamic(
  () => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton),
  { ssr: false }
);

const QUICK_TOKENS = [
  { symbol: "JUP", name: "Jupiter", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
  { symbol: "BONK", name: "Bonk", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
  { symbol: "WIF", name: "dogwifhat", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm" },
  { symbol: "PYTH", name: "Pyth", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3" },
  { symbol: "USDC", name: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
];

const SWAP_PRESETS = [100, 500, 1000, 5000, 25000];
const SAMPLE_PUBLIC_WALLET = "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg";

interface TokenCheckResponse {
  mint: string;
  market: CoinGeckoTokenMarket | null;
  security: OnChainTokenSecurity;
  safety: TokenSafetyReport;
  checkedAt: string;
}

interface WalletResponse {
  address: string;
  solBalance: number;
  solPriceUsd: number;
  solChange24h: number;
  solValueUsd: number;
  totalValueUsd: number;
  healthPct: number;
  illiquidCount: number;
  holdingsCount: number;
  holdings: Array<{
    mint: string;
    name: string;
    symbol: string;
    imageUrl: string | null;
    amount: number;
    priceUsd: number;
    valueUsd: number;
    liquidityUsd: number;
    verified: boolean;
    riskTag: "verified" | "caution" | "illiquid";
  }>;
  checkedAt: string;
}

function fmtUsd(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "$0.00";
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n >= 0.0001) return `$${n.toFixed(5)}`;
  return `$${n.toExponential(2)}`;
}

function fmtPct(n: number): string {
  const sign = n >= 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}%`;
}

export function SolClearApp() {
  const { publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();

  const [activeTab, setActiveTab] = useState<"token" | "wallet">("token");
  const [mintInput, setMintInput] = useState(QUICK_TOKENS[0].mint);
  const [tokenData, setTokenData] = useState<TokenCheckResponse | null>(null);
  const [tokenLoading, setTokenLoading] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const [swapUsd, setSwapUsd] = useState<number>(1000);

  const [trending, setTrending] = useState<TrendingSolanaToken[]>([]);
  const [solPrice, setSolPrice] = useState<{ price: number; change: number }>({
    price: 0,
    change: 0,
  });
  const [dataTier, setDataTier] = useState<string>("public");

  const [walletInput, setWalletInput] = useState("");
  const [walletData, setWalletData] = useState<WalletResponse | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  const [copiedBlink, setCopiedBlink] = useState(false);
  const [copiedMint, setCopiedMint] = useState(false);
  const [stampState, setStampState] = useState<{
    status: "idle" | "signing" | "done" | "error";
    sig?: string;
    msg?: string;
  }>({ status: "idle" });

  const runTokenCheck = useCallback(async (mint: string) => {
    const clean = mint.trim();
    if (!clean) return;
    setMintInput(clean);
    setTokenLoading(true);
    setTokenError(null);
    setStampState({ status: "idle" });

    try {
      const res = await fetch(`/api/token/${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (!res.ok) {
        setTokenError(json.error || "Could not inspect this token.");
        setTokenData(null);
      } else {
        setTokenData(json);
      }
    } catch {
      setTokenError("Network error while checking token. Try again in a moment.");
    } finally {
      setTokenLoading(false);
    }
  }, []);

  const runWalletCheck = useCallback(async (address: string) => {
    const clean = address.trim();
    if (!clean) return;
    setWalletInput(clean);
    setWalletLoading(true);
    setWalletError(null);

    try {
      const res = await fetch(`/api/wallet/${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (!res.ok) {
        setWalletError(json.error || "Could not load wallet.");
        setWalletData(null);
      } else {
        setWalletData(json);
      }
    } catch {
      setWalletError("Network error while loading wallet.");
    } finally {
      setWalletLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/trending")
      .then((r) => r.json())
      .then((json) => {
        if (Array.isArray(json.tokens)) setTrending(json.tokens);
        if (json.solPriceUsd) {
          setSolPrice({ price: json.solPriceUsd, change: json.solChange24h || 0 });
        }
        if (json.dataTier) setDataTier(json.dataTier);
      })
      .catch(() => {});

    runTokenCheck(QUICK_TOKENS[0].mint);
  }, [runTokenCheck]);

  useEffect(() => {
    if (publicKey) {
      const addr = publicKey.toBase58();
      setWalletInput(addr);
      if (activeTab === "wallet") {
        runWalletCheck(addr);
      }
    }
  }, [publicKey, activeTab, runWalletCheck]);

  const handleCopyBlink = () => {
    if (!tokenData) return;
    const origin = window.location.origin;
    const actionUrl = `${origin}/api/actions/check/${tokenData.mint}`;
    const dialUrl = `https://dial.to/?action=solana-action:${encodeURIComponent(actionUrl)}`;
    navigator.clipboard.writeText(dialUrl);
    setCopiedBlink(true);
    setTimeout(() => setCopiedBlink(false), 2000);
  };

  const handleCopyMint = () => {
    if (!tokenData) return;
    navigator.clipboard.writeText(tokenData.mint);
    setCopiedMint(true);
    setTimeout(() => setCopiedMint(false), 1800);
  };

  const handleStampOnChain = async () => {
    if (!tokenData) return;
    if (!publicKey) {
      setStampState({
        status: "error",
        msg: "Connect Phantom or Solflare in the top right to stamp this check on Solana.",
      });
      return;
    }

    setStampState({ status: "signing", msg: "Waiting for wallet signature..." });
    try {
      const res = await fetch(`/api/actions/check/${tokenData.mint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: publicKey.toBase58() }),
      });
      const json = await res.json();
      if (!res.ok || !json.transaction) {
        throw new Error(json.message || "Could not prepare Solana transaction.");
      }

      const rawTx = Buffer.from(json.transaction, "base64");
      const tx = Transaction.from(rawTx);
      const sig = await sendTransaction(tx, connection);
      setStampState({
        status: "done",
        sig,
        msg: "Safety receipt stamped on Solana mainnet.",
      });
    } catch (err: any) {
      setStampState({
        status: "error",
        msg: err?.message || "Transaction cancelled.",
      });
    }
  };

  const poolLiq = tokenData?.market?.totalReserveUsd ?? 0;
  const tokenPrice = tokenData?.market?.priceUsd ?? 0;
  const estTokensOut = tokenPrice > 0 ? swapUsd / tokenPrice : 0;
  const swapImpactPct = poolLiq > 0 ? Math.min(99, (swapUsd / (poolLiq * 0.5)) * 100) : 99;
  const impactSeverity =
    swapImpactPct < 0.5 ? "low" : swapImpactPct < 2.5 ? "med" : "high";
  const impactGuidance =
    impactSeverity === "low"
      ? `Clean entry. A $${swapUsd.toLocaleString("en-US")} order uses a tiny slice of active DEX depth.`
      : impactSeverity === "med"
      ? `Noticeable price impact. Splitting a $${swapUsd.toLocaleString("en-US")} trade reduces slippage.`
      : `Thin pool depth for a $${swapUsd.toLocaleString("en-US")} order. Expect steep slippage.`;

  return (
    <div className="min-h-screen flex flex-col bg-[#0b0c0e] text-[#f5f6f8]">
      {/* Top App Bar (App-first: Integrated Search + Tabs + Wallet, Zero Marketing Fluff) */}
      <header className="sticky top-0 z-30 border-b border-[#1d2026] bg-[#0b0c0e]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-5">
            <div className="flex items-center gap-2.5">
              <img src="/icon.svg" alt="Vero" className="h-7 w-7 rounded-md" />
              <span className="text-[16px] font-bold tracking-[-0.03em] text-white">Vero</span>
            </div>

            <nav className="hidden sm:flex items-center rounded-lg border border-[#23262c] bg-[#131518] p-0.5">
              {(
                [
                  { id: "token", label: "Token check", Icon: ShieldCheck },
                  { id: "wallet", label: "Wallet health", Icon: Wallet },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveTab(tab.id);
                      if (tab.id === "wallet" && publicKey && !walletData) {
                        runWalletCheck(publicKey.toBase58());
                      }
                    }}
                    className={`relative flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      isActive ? "text-white" : "text-[#8a8f98] hover:text-[#d1d5db]"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="vero-nav-pill"
                        transition={{ type: "spring", stiffness: 480, damping: 36 }}
                        className="absolute inset-0 rounded-md bg-[#23262c]"
                      />
                    )}
                    <tab.Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-4">
            {solPrice.price > 0 && (
              <div className="hidden md:flex items-center gap-1.5 font-mono text-xs tabular-nums text-[#8a8f98]">
                <span>SOL</span>
                <span className="text-[#f5f6f8] font-medium">{fmtUsd(solPrice.price)}</span>
                <span className={solPrice.change >= 0 ? "text-[#22c55e]" : "text-[#ef4444]"}>
                  {fmtPct(solPrice.change)}
                </span>
              </div>
            )}
            <WalletMultiButton />
          </div>
        </div>

        {/* Live Market Tape Integrated Under Header */}
        {trending.length > 0 && (
          <div className="border-t border-[#181a1f] bg-[#0e1013] overflow-hidden">
            <div className="animate-marquee py-1.5">
              {[...trending, ...trending].map((t, idx) => (
                <button
                  key={`${t.address}-${idx}`}
                  type="button"
                  onClick={() => {
                    setActiveTab("token");
                    runTokenCheck(t.address);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="mx-3 inline-flex items-center gap-2 text-xs text-[#8a8f98] hover:text-white transition"
                >
                  <span className="font-semibold text-[#e5e7eb]">{t.symbol}</span>
                  <span className="font-mono text-[11px] tabular-nums">
                    {fmtUsd(t.priceUsd)}
                  </span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      t.priceChange24h >= 0 ? "text-[#22c55e]" : "text-[#ef4444]"
                    }`}
                  >
                    {fmtPct(t.priceChange24h)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Mobile Tab Switcher */}
        <div className="flex sm:hidden border-t border-[#1d2026] px-4 py-2 gap-2">
          <button
            onClick={() => setActiveTab("token")}
            className={`flex-1 rounded-md py-1.5 text-xs font-medium ${
              activeTab === "token" ? "bg-[#23262c] text-white" : "text-[#8a8f98]"
            }`}
          >
            Token check
          </button>
          <button
            onClick={() => setActiveTab("wallet")}
            className={`flex-1 rounded-md py-1.5 text-xs font-medium ${
              activeTab === "wallet" ? "bg-[#23262c] text-white" : "text-[#8a8f98]"
            }`}
          >
            Wallet health
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <AnimatePresence mode="wait">
          {activeTab === "token" ? (
            <motion.div
              key="view-token"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
              {/* Compact Command Search Bar + Quick Picks (Immediately Operational) */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runTokenCheck(mintInput);
                  }}
                  className="relative flex-1 overflow-hidden rounded-xl border border-[#23262c] bg-[#131518] focus-within:border-[#4b515e] transition"
                >
                  <div className="flex items-center">
                    <Search className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-[#727782]" />
                    <input
                      type="text"
                      value={mintInput}
                      onChange={(e) => setMintInput(e.target.value)}
                      placeholder="Paste any Solana token mint address..."
                      className="w-full bg-transparent py-2.5 pl-2.5 pr-3 font-mono text-xs text-[#f5f6f8] placeholder:text-[#5c616c] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={tokenLoading}
                      className="m-1 inline-flex items-center gap-1.5 rounded-lg bg-[#f5f6f8] px-4 py-1.5 text-xs font-semibold text-[#0b0c0e] hover:bg-white disabled:opacity-60 transition shrink-0"
                    >
                      {tokenLoading ? (
                        <>
                          <RefreshCw className="h-3 w-3 animate-spin" />
                          Checking
                        </>
                      ) : (
                        "Check"
                      )}
                    </button>
                  </div>
                  {tokenLoading && (
                    <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#1e2127] overflow-hidden">
                      <div className="h-full w-1/3 bg-white animate-scan-beam" />
                    </div>
                  )}
                </form>

                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_TOKENS.map((t) => {
                    const active = mintInput === t.mint;
                    return (
                      <button
                        key={t.mint}
                        type="button"
                        onClick={() => runTokenCheck(t.mint)}
                        className={`rounded-lg px-3 py-2 text-xs font-medium border transition ${
                          active
                            ? "bg-[#23262c] text-white border-[#383d47]"
                            : "bg-[#131518] text-[#8a8f98] border-[#23262c] hover:text-white"
                        }`}
                      >
                        {t.symbol}
                      </button>
                    );
                  })}
                </div>
              </div>

              {tokenError && (
                <div className="rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/10 px-4 py-3 text-xs text-[#fca5a5] flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#ef4444]" />
                  <span>{tokenError}</span>
                </div>
              )}

              {/* MAIN PRODUCT STAGE (Above the fold: Big Price + Chart on Left, Safety Verdict on Right) */}
              <AnimatePresence mode="wait">
                {tokenData && (
                  <motion.div
                    key={tokenData.mint}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-5"
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                      {/* Left 7 Cols: Apple Stocks Style Live Token Header + Interactive Chart */}
                      <div className="lg:col-span-7 rounded-xl border border-[#23262c] bg-[#131518] p-5 sm:p-6 flex flex-col justify-between gap-5">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="flex items-center gap-3.5">
                            {tokenData.market?.imageUrl ? (
                              <img
                                src={tokenData.market.imageUrl}
                                alt={tokenData.market.symbol}
                                className="h-11 w-11 rounded-full border border-[#2b2f37] bg-[#0b0c0e] object-cover"
                              />
                            ) : (
                              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1e2127] font-mono text-xs font-semibold text-white">
                                {tokenData.market?.symbol?.slice(0, 3) || "SPL"}
                              </div>
                            )}
                            <div>
                              <div className="flex items-baseline gap-2">
                                <h1 className="text-2xl font-bold tracking-[-0.025em] text-white">
                                  {tokenData.market?.name || "Solana Token"}
                                </h1>
                                <span className="font-mono text-sm text-[#8a8f98]">
                                  {tokenData.market?.symbol || "SPL"}
                                </span>
                              </div>
                              <div className="mt-0.5 flex items-baseline gap-2.5">
                                <span className="font-mono text-2xl font-semibold tabular-nums text-white">
                                  {fmtUsd(tokenData.market?.priceUsd ?? 0)}
                                </span>
                                <span
                                  className={`font-mono text-xs font-medium tabular-nums ${
                                    (tokenData.market?.priceChange24h ?? 0) >= 0
                                      ? "text-[#22c55e]"
                                      : "text-[#ef4444]"
                                  }`}
                                >
                                  {fmtPct(tokenData.market?.priceChange24h ?? 0)} today
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Compact Key Figures */}
                          <div className="flex items-center gap-5 text-right">
                            <div>
                              <div className="text-[11px] text-[#727782]">Liquidity</div>
                              <div className="font-mono text-sm font-medium tabular-nums text-[#f5f6f8]">
                                {fmtUsd(tokenData.market?.totalReserveUsd ?? 0)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[11px] text-[#727782]">24h Volume</div>
                              <div className="font-mono text-sm font-medium tabular-nums text-[#f5f6f8]">
                                {fmtUsd(tokenData.market?.volume24hUsd ?? 0)}
                              </div>
                            </div>
                            <div className="hidden sm:block">
                              <div className="text-[11px] text-[#727782]">Market Cap</div>
                              <div className="font-mono text-sm font-medium tabular-nums text-[#f5f6f8]">
                                {fmtUsd(
                                  tokenData.market?.marketCapUsd ||
                                    tokenData.market?.fdvUsd ||
                                    0
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        <Sparkline
                          data={tokenData.market?.sparkline7d || []}
                          positive={(tokenData.market?.priceChange24h ?? 0) >= 0}
                          height={176}
                        />
                      </div>

                      {/* Right 5 Cols: Matte Titanium Safety Pass */}
                      <div className="lg:col-span-5">
                        <SafetyPassCard
                          mint={tokenData.mint}
                          market={tokenData.market}
                          safety={tokenData.safety}
                          loading={tokenLoading}
                          copiedMint={copiedMint}
                          copiedBlink={copiedBlink}
                          stampState={stampState}
                          onCopyMint={handleCopyMint}
                          onCopyBlink={handleCopyBlink}
                          onStampOnChain={handleStampOnChain}
                        />
                      </div>
                    </div>

                    {/* Interactive Swap Impact Simulator */}
                    <section className="rounded-xl border border-[#23262c] bg-[#131518] p-5">
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                        <div className="lg:col-span-6 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-white">
                              Swap impact simulator
                            </span>
                            <span className="font-mono text-base font-semibold tabular-nums text-white">
                              ${swapUsd.toLocaleString("en-US")}
                            </span>
                          </div>

                          <input
                            type="range"
                            min={100}
                            max={50000}
                            step={100}
                            value={swapUsd}
                            onChange={(e) => setSwapUsd(Number(e.target.value))}
                            className="sol-slider"
                            aria-label="Simulated swap amount in USD"
                          />

                          <div className="flex flex-wrap items-center gap-1.5">
                            {SWAP_PRESETS.map((amt) => (
                              <button
                                key={amt}
                                type="button"
                                onClick={() => setSwapUsd(amt)}
                                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                                  swapUsd === amt
                                    ? "bg-[#f5f6f8] text-[#0b0c0e]"
                                    : "bg-[#191c21] text-[#8a8f98] border border-[#23262c] hover:text-white"
                                }`}
                              >
                                ${amt >= 1000 ? `${amt / 1000}K` : amt}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4 lg:border-l lg:border-[#23262c] lg:pl-6">
                          <div>
                            <div className="text-xs text-[#727782]">Estimated slippage</div>
                            <div className="mt-1 flex items-baseline gap-2.5">
                              <span
                                className={`font-mono text-2xl font-semibold tabular-nums ${
                                  impactSeverity === "low"
                                    ? "text-[#22c55e]"
                                    : impactSeverity === "med"
                                    ? "text-[#f59e0b]"
                                    : "text-[#ef4444]"
                                }`}
                              >
                                {swapImpactPct < 0.05
                                  ? "< 0.05%"
                                  : `${swapImpactPct.toFixed(2)}%`}
                              </span>
                              <span className="font-mono text-xs text-[#8a8f98] tabular-nums">
                                ~{estTokensOut > 1000
                                  ? estTokensOut.toLocaleString("en-US", { maximumFractionDigits: 0 })
                                  : estTokensOut.toLocaleString("en-US", { maximumFractionDigits: 3 })}{" "}
                                {tokenData.market?.symbol || "tokens"}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center">
                            <p className="text-xs text-[#a1a6b0] leading-relaxed">
                              {impactGuidance}
                            </p>
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Lower Split: Safety Checks (7 cols) + DEX Order Flow (5 cols) */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                      <div className="lg:col-span-7 rounded-xl border border-[#23262c] bg-[#131518] p-5 sm:p-6">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="text-sm font-semibold text-white">On-chain safety checks</h3>
                          <span className="text-xs text-[#727782]">
                            Solana Mainnet RPC and CoinGecko
                          </span>
                        </div>

                        <div className="divide-y divide-[#1e2127]">
                          {tokenData.safety.checks.map((item, idx) => (
                            <motion.div
                              key={item.id}
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: idx * 0.035, duration: 0.25 }}
                              className="py-3.5 first:pt-1 last:pb-0 flex items-start justify-between gap-4"
                            >
                              <div className="flex items-start gap-3">
                                {item.status === "pass" ? (
                                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#22c55e]" />
                                ) : item.status === "warn" ? (
                                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#f59e0b]" />
                                ) : (
                                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ef4444]" />
                                )}
                                <div>
                                  <div className="text-[13.5px] font-medium text-[#f5f6f8]">
                                    {item.label}
                                  </div>
                                  <p className="text-xs text-[#8a8f98] mt-0.5 leading-relaxed">
                                    {item.plainEnglish}
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 rounded bg-[#191c21] px-2.5 py-1 font-mono text-xs tabular-nums text-[#d1d5db]">
                                {item.metric}
                              </span>
                            </motion.div>
                          ))}
                        </div>
                      </div>

                      <div className="lg:col-span-5 rounded-xl border border-[#23262c] bg-[#131518] p-5 sm:p-6">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="text-sm font-semibold text-white">Active Solana pools</h3>
                          <span className="text-xs text-[#727782]">24h buys vs sells</span>
                        </div>

                        {tokenData.market?.topPools && tokenData.market.topPools.length > 0 ? (
                          <div className="space-y-4">
                            {tokenData.market.topPools.map((pool) => {
                              const totalTx = pool.buys24h + pool.sells24h;
                              const buyPct =
                                totalTx > 0 ? Math.round((pool.buys24h / totalTx) * 100) : 50;
                              return (
                                <div
                                  key={pool.address}
                                  className="pb-4 border-b border-[#1e2127] last:border-b-0 last:pb-0"
                                >
                                  <div className="flex items-baseline justify-between gap-2">
                                    <div>
                                      <span className="text-[13px] font-semibold text-white">
                                        {pool.name}
                                      </span>
                                      <span className="ml-2 text-xs text-[#727782]">
                                        {pool.dex}
                                      </span>
                                    </div>
                                    <span className="font-mono text-xs tabular-nums text-[#d1d5db]">
                                      {fmtUsd(pool.liquidityUsd)} liq
                                    </span>
                                  </div>

                                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#ef4444]/35 flex">
                                    <motion.div
                                      initial={{ width: 0 }}
                                      animate={{ width: `${buyPct}%` }}
                                      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                                      className="h-full bg-[#22c55e]"
                                    />
                                  </div>

                                  <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] tabular-nums">
                                    <span className="text-[#22c55e]">
                                      {pool.buys24h.toLocaleString("en-US")} buys ({buyPct}%)
                                    </span>
                                    <span className="text-[#727782]">
                                      Vol {fmtUsd(pool.volume24hUsd)}
                                    </span>
                                    <span className="text-[#ef4444]">
                                      {pool.sells24h.toLocaleString("en-US")} sells
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-[#8a8f98]">No active pools reported.</p>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Trending Solana Markets Table */}
              <section className="overflow-hidden rounded-xl border border-[#23262c] bg-[#131518]">
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1e2127]">
                  <h3 className="text-sm font-semibold text-white">Trending on Solana</h3>
                  <span className="font-mono text-[11px] text-[#727782]">
                    CoinGecko Onchain ({dataTier})
                  </span>
                </div>

                {trending.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:gap-px bg-[#1e2127]">
                    {trending.map((t) => (
                      <button
                        key={t.address}
                        type="button"
                        onClick={() => {
                          runTokenCheck(t.address);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="group bg-[#131518] p-3.5 text-left hover:bg-[#191c21] transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-white truncate">
                            {t.symbol}
                          </span>
                          <span
                            className={`font-mono text-[11px] font-medium tabular-nums ${
                              t.priceChange24h >= 0 ? "text-[#22c55e]" : "text-[#ef4444]"
                            }`}
                          >
                            {fmtPct(t.priceChange24h)}
                          </span>
                        </div>
                        <div className="text-xs text-[#727782] truncate mt-0.5">{t.name}</div>
                        <div className="mt-2.5 flex items-center justify-between font-mono text-[11px] tabular-nums text-[#8a8f98]">
                          <span>{fmtUsd(t.liquidityUsd)} liq</span>
                          <span className="font-sans text-[#f5f6f8] opacity-60 group-hover:opacity-100">
                            Open
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="px-5 py-5 text-xs text-[#727782]">
                    Loading live Solana pools from CoinGecko...
                  </div>
                )}
              </section>
            </motion.div>
          ) : (
            /* TAB 2: WALLET HEALTH */
            <motion.div
              key="view-wallet"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runWalletCheck(walletInput);
                  }}
                  className="relative flex-1 overflow-hidden rounded-xl border border-[#23262c] bg-[#131518] focus-within:border-[#4b515e] transition"
                >
                  <div className="flex items-center">
                    <Wallet className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-[#727782]" />
                    <input
                      type="text"
                      value={walletInput}
                      onChange={(e) => setWalletInput(e.target.value)}
                      placeholder="Paste any public Solana wallet address..."
                      className="w-full bg-transparent py-2.5 pl-2.5 pr-3 font-mono text-xs text-[#f5f6f8] placeholder:text-[#5c616c] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={walletLoading}
                      className="m-1 rounded-lg bg-[#f5f6f8] px-4 py-1.5 text-xs font-semibold text-[#0b0c0e] hover:bg-white disabled:opacity-60 transition shrink-0"
                    >
                      {walletLoading ? "Scanning..." : "Scan wallet"}
                    </button>
                  </div>
                  {walletLoading && (
                    <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#1e2127] overflow-hidden">
                      <div className="h-full w-1/3 bg-white animate-scan-beam" />
                    </div>
                  )}
                </form>

                <div className="flex flex-wrap items-center gap-2">
                  {publicKey && (
                    <button
                      type="button"
                      onClick={() => runWalletCheck(publicKey.toBase58())}
                      className="rounded-lg bg-[#23262c] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2d3139] transition"
                    >
                      My connected wallet
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => runWalletCheck(SAMPLE_PUBLIC_WALLET)}
                    className="rounded-lg border border-[#23262c] bg-[#131518] px-3.5 py-2 text-xs font-medium text-[#d1d5db] hover:text-white hover:bg-[#191c21] transition"
                  >
                    Try sample wallet
                  </button>
                </div>
              </div>

              {walletError && (
                <div className="rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/10 px-4 py-3 text-xs text-[#fca5a5]">
                  {walletError}
                </div>
              )}

              {walletData && (
                <section className="overflow-hidden rounded-xl border border-[#23262c] bg-[#131518]">
                  <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#23262c] border-b border-[#23262c]">
                    <div className="p-5 sm:p-6">
                      <div className="text-xs text-[#727782]">Total estimated value</div>
                      <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
                        {fmtUsd(walletData.totalValueUsd)}
                      </div>
                      <div className="mt-1 font-mono text-xs tabular-nums text-[#8a8f98]">
                        {walletData.solBalance.toFixed(3)} SOL ({fmtUsd(walletData.solValueUsd)})
                      </div>
                    </div>

                    <div className="p-5 sm:p-6">
                      <div className="text-xs text-[#727782]">Liquidity health</div>
                      <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#22c55e]">
                        {walletData.healthPct}%
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#22252b]">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${walletData.healthPct}%` }}
                          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                          className="h-full bg-[#22c55e]"
                        />
                      </div>
                    </div>

                    <div className="p-5 sm:p-6">
                      <div className="text-xs text-[#727782]">Illiquid or dust tokens</div>
                      <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
                        {walletData.illiquidCount}
                      </div>
                      <div className="mt-1 text-xs text-[#8a8f98]">
                        Across {walletData.holdingsCount} SPL token accounts
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#1e2127] text-xs text-[#727782]">
                        <tr>
                          <th className="px-6 py-3 font-medium">Token</th>
                          <th className="px-6 py-3 font-medium">Balance</th>
                          <th className="px-6 py-3 font-medium">Value (USD)</th>
                          <th className="px-6 py-3 font-medium">Status</th>
                          <th className="px-6 py-3 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1e2127]">
                        {walletData.holdings.map((h) => (
                          <tr key={h.mint} className="hover:bg-[#191c21] transition-colors">
                            <td className="px-6 py-3.5">
                              <div className="font-medium text-white">{h.symbol}</div>
                              <div className="text-xs text-[#727782]">{h.name}</div>
                            </td>
                            <td className="px-6 py-3.5 font-mono text-xs tabular-nums text-[#d1d5db]">
                              {h.amount.toLocaleString("en-US", { maximumFractionDigits: 4 })}
                            </td>
                            <td className="px-6 py-3.5 font-mono text-xs font-medium tabular-nums text-white">
                              {fmtUsd(h.valueUsd)}
                            </td>
                            <td className="px-6 py-3.5">
                              <span
                                className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ${
                                  h.riskTag === "verified"
                                    ? "bg-[#22c55e]/10 text-[#22c55e]"
                                    : h.riskTag === "caution"
                                    ? "bg-[#f59e0b]/10 text-[#f59e0b]"
                                    : "bg-[#ef4444]/10 text-[#ef4444]"
                                }`}
                              >
                                {h.riskTag === "verified"
                                  ? "Verified liquid"
                                  : h.riskTag === "caution"
                                  ? "Low liquidity"
                                  : "Illiquid / unverified"}
                              </span>
                            </td>
                            <td className="px-6 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab("token");
                                  runTokenCheck(h.mint);
                                }}
                                className="text-xs font-medium text-white hover:underline"
                              >
                                Inspect
                              </button>
                            </td>
                          </tr>
                        ))}
                        {walletData.holdings.length === 0 && (
                          <tr>
                            <td colSpan={5} className="px-6 py-8 text-center text-xs text-[#727782]">
                              No SPL tokens found in this wallet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="mt-10 border-t border-[#1d2026]">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-3 px-4 py-4 sm:px-6 text-xs text-[#727782]">
          <div>
            Market prices, DEX liquidity, and 7-day charts powered by{" "}
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="text-[#d1d5db] underline underline-offset-2 hover:text-white"
            >
              CoinGecko API
            </a>
            . On-chain authorities read directly from Solana Mainnet RPC.
          </div>
          <div>Vero</div>
        </div>
      </footer>
    </div>
  );
}
