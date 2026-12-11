"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Copy,
  Check,
  Lock,
  ArrowUpRight,
  ExternalLink,
} from "lucide-react";
import type { CoinGeckoTokenMarket } from "@/lib/coingecko";
import type { TokenSafetyReport } from "@/lib/safety";

function AnimatedScore({ target }: { target: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const duration = 560;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  return <span className="tabular-nums">{display}</span>;
}

export function SafetyPassCard({
  mint,
  market,
  safety,
  loading,
  copiedMint,
  copiedBlink,
  stampState,
  onCopyMint,
  onCopyBlink,
  onStampOnChain,
}: {
  mint: string;
  market: CoinGeckoTokenMarket | null;
  safety: TokenSafetyReport;
  loading: boolean;
  copiedMint: boolean;
  copiedBlink: boolean;
  stampState: { status: "idle" | "signing" | "done" | "error"; sig?: string; msg?: string };
  onCopyMint: () => void;
  onCopyBlink: () => void;
  onStampOnChain: () => void;
}) {
  const theme =
    safety.trafficLight === "SAFE"
      ? {
          ring: "#22c55e",
          dot: "bg-[#22c55e]",
          badge: "text-[#22c55e] bg-[#22c55e]/10 border-[#22c55e]/20",
          label: "Safe to trade",
          Icon: ShieldCheck,
        }
      : safety.trafficLight === "CAUTION"
      ? {
          ring: "#f59e0b",
          dot: "bg-[#f59e0b]",
          badge: "text-[#f59e0b] bg-[#f59e0b]/10 border-[#f59e0b]/20",
          label: "Proceed with caution",
          Icon: AlertTriangle,
        }
      : {
          ring: "#ef4444",
          dot: "bg-[#ef4444]",
          badge: "text-[#ef4444] bg-[#ef4444]/10 border-[#ef4444]/20",
          label: "High risk",
          Icon: ShieldAlert,
        };

  const radius = 36;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="h-full rounded-xl border border-[#23262c] bg-[#131518] p-5 sm:p-6 flex flex-col justify-between gap-5">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${theme.badge}`}
            >
              <theme.Icon className="h-3.5 w-3.5" />
              {theme.label}
            </span>
            <button
              type="button"
              onClick={onCopyMint}
              className="inline-flex items-center gap-1 rounded-md border border-[#23262c] bg-[#191c21] px-2 py-1 font-mono text-[11px] text-[#8a8f98] hover:text-white transition"
            >
              <span>
                {mint.slice(0, 6)}...{mint.slice(-4)}
              </span>
              {copiedMint ? (
                <Check className="h-3 w-3 text-[#22c55e]" />
              ) : (
                <Copy className="h-3 w-3 opacity-60" />
              )}
            </button>
          </div>

          <h2 className="text-lg font-semibold text-[#f5f6f8] tracking-[-0.015em]">
            {safety.headline}
          </h2>
          <p className="text-[13.5px] text-[#8a8f98] leading-relaxed">
            {safety.summary}
          </p>
        </div>

        {/* Clean Matte Score Ring */}
        <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
          <svg className="h-24 w-24 -rotate-90" viewBox="0 0 92 92">
            <circle
              cx="46"
              cy="46"
              r={radius}
              fill="none"
              stroke="#22252b"
              strokeWidth="5"
            />
            <motion.circle
              cx="46"
              cy="46"
              r={radius}
              fill="none"
              stroke={theme.ring}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              initial={{ strokeDashoffset: circumference }}
              animate={{
                strokeDashoffset: circumference * (1 - safety.score / 100),
              }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-xl font-semibold text-[#f5f6f8]">
              <AnimatedScore target={safety.score} />
            </span>
            <span className="text-[10px] text-[#727782]">/ 100</span>
          </div>
          {loading && (
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }}
              className="pointer-events-none absolute inset-0 rounded-full border-t-2 border-white/60"
            />
          )}
        </div>
      </div>

      {/* Action Controls: Crisp Solid White Primary + Matte Graphite Secondaries */}
      <div className="space-y-2.5 pt-2 border-t border-[#1e2127]">
        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={onStampOnChain}
            disabled={stampState.status === "signing"}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#f5f6f8] px-3.5 py-2 text-xs font-semibold text-[#0b0c0e] hover:bg-white disabled:opacity-50 transition"
          >
            <Lock className="h-3.5 w-3.5" />
            {stampState.status === "signing"
              ? "Confirm in wallet..."
              : "Stamp on Solana"}
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={onCopyBlink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2b2f37] bg-[#191c21] px-3.5 py-2 text-xs font-medium text-[#f5f6f8] hover:bg-[#22262d] transition"
          >
            {copiedBlink ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#22c55e]" />
                Blink copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#8a8f98]" />
                Share Blink
              </>
            )}
          </motion.button>

          <a
            href={`https://jup.ag/swap/SOL-${mint}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-[#2b2f37] bg-[#191c21] px-3.5 py-2 text-xs font-medium text-[#f5f6f8] hover:bg-[#22262d] transition"
          >
            Swap on Jupiter
            <ArrowUpRight className="h-3.5 w-3.5 text-[#8a8f98]" />
          </a>
        </div>

        {stampState.status !== "idle" && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
              stampState.status === "done"
                ? "border-[#22c55e]/25 bg-[#22c55e]/10 text-[#86efac]"
                : stampState.status === "error"
                ? "border-[#ef4444]/25 bg-[#ef4444]/10 text-[#fca5a5]"
                : "border-[#23262c] bg-[#191c21] text-[#d1d5db]"
            }`}
          >
            <span>{stampState.msg}</span>
            {stampState.sig && (
              <a
                href={`https://solscan.io/tx/${stampState.sig}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 underline font-medium text-white shrink-0"
              >
                Solscan
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}
