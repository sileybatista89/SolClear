"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";

function formatHoverPrice(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "$0.00";
  if (n >= 1000) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (n >= 1) return `$${n.toFixed(3)}`;
  if (n >= 0.0001) return `$${n.toFixed(5)}`;
  return `$${n.toExponential(2)}`;
}

export function Sparkline({
  data,
  positive = true,
  height = 176,
}: {
  data: number[];
  positive?: boolean;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data || data.length < 2) {
    return (
      <div
        className="flex items-center justify-center rounded-lg bg-[#181a1f] text-xs text-[#8a8f98]"
        style={{ height }}
      >
        7-day chart unavailable
      </div>
    );
  }

  const width = 560;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const padX = 4;
  const padY = 14;

  const coords = data.map((val, i) => {
    const x = (i / (data.length - 1)) * (width - padX * 2) + padX;
    const y = height - padY - ((val - min) / range) * (height - padY * 2);
    return { x, y, val };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${(width - padX).toFixed(1)} ${height} L ${padX} ${height} Z`;
  const strokeColor = positive ? "#22c55e" : "#ef4444";
  const gradId = positive ? "veroAreaUp" : "veroAreaDown";

  const activePoint = hoverIdx !== null ? coords[hoverIdx] : null;
  const lastPoint = coords[coords.length - 1];
  const firstVal = data[0];
  const deltaPct =
    activePoint && firstVal > 0
      ? ((activePoint.val - firstVal) / firstVal) * 100
      : null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const idx = Math.max(0, Math.min(data.length - 1, Math.round(relX * (data.length - 1))));
    setHoverIdx(idx);
  };

  return (
    <div className="relative select-none">
      <div className="mb-2 flex items-center justify-between font-mono text-[11px] tabular-nums text-[#727782]">
        <span>7D Low {formatHoverPrice(min)}</span>
        {activePoint && deltaPct !== null ? (
          <span className="rounded bg-[#22252b] px-2 py-0.5 text-[#f5f6f8] font-medium">
            {formatHoverPrice(activePoint.val)}{" "}
            <span className={deltaPct >= 0 ? "text-[#22c55e]" : "text-[#ef4444]"}>
              ({deltaPct >= 0 ? "+" : ""}
              {deltaPct.toFixed(1)}%)
            </span>
          </span>
        ) : (
          <span>7D High {formatHoverPrice(max)}</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full cursor-crosshair overflow-visible"
        style={{ height }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
        aria-label="Interactive 7 day price chart"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.16" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        <line
          x1={padX}
          y1={padY}
          x2={width - padX}
          y2={padY}
          stroke="#23262c"
          strokeDasharray="2 4"
        />
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="#23262c"
          strokeDasharray="2 4"
        />

        <motion.path
          d={areaPath}
          fill={`url(#${gradId})`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45 }}
        />

        <motion.path
          d={linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        />

        {!activePoint && lastPoint && (
          <circle cx={lastPoint.x} cy={lastPoint.y} r="3" fill={strokeColor} />
        )}

        {activePoint && (
          <g>
            <line
              x1={activePoint.x}
              y1={0}
              x2={activePoint.x}
              y2={height}
              stroke="#484e5a"
              strokeWidth="1"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="4"
              fill="#0b0c0e"
              stroke={strokeColor}
              strokeWidth="2"
            />
          </g>
        )}
      </svg>
    </div>
  );
}
