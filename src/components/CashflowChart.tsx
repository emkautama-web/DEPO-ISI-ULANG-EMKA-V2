import React, { useState } from "react";
import { formatRupiah, formatShortRupiah } from "../lib/googleSheets";

export type CashflowDatum = {
  key: string;
  label: string;
  income: number;
  expense: number;
};

type CashflowChartProps = {
  data: CashflowDatum[];
  height?: number;
};

export function CashflowChart({ data, height = 220 }: CashflowChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const maxVal = Math.max(
    10_000,
    ...data.map((d) => Math.max(d.income, d.expense)),
  );

  // Nice rounded ceiling for Y-axis gridlines
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const niceMax = Math.ceil(maxVal / magnitude) * magnitude;

  const gridTicks = [1, 0.66, 0.33, 0];
  const chartHeight = height - 34;

  return (
    <div className="relative select-none">
      {/* Hover Tooltip */}
      {hoveredIndex !== null && data[hoveredIndex] && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
          <span className="font-semibold text-slate-900">{data[hoveredIndex].label}</span>
          <div className="flex items-center gap-4 tabular-nums">
            <span className="font-semibold text-sky-700">
              Masuk: {formatRupiah(data[hoveredIndex].income)}
            </span>
            <span className="font-semibold text-rose-600">
              Keluar: {formatRupiah(data[hoveredIndex].expense)}
            </span>
          </div>
        </div>
      )}

      <div className="flex gap-3">
        {/* Y-Axis Labels */}
        <div
          className="flex flex-col justify-between text-right text-[11px] font-medium tabular-nums text-slate-400"
          style={{ height: chartHeight }}
        >
          {gridTicks.map((t, idx) => (
            <span key={idx} className="leading-none whitespace-nowrap">
              {t === 0 ? "0" : formatShortRupiah(Math.round(niceMax * t))}
            </span>
          ))}
        </div>

        {/* Plot Area */}
        <div className="relative flex-1">
          {/* Horizontal Dashed Gridlines */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 flex flex-col justify-between"
            style={{ height: chartHeight }}
          >
            {gridTicks.map((t, idx) => (
              <div
                key={idx}
                className={`w-full border-t ${
                  t === 0 ? "border-slate-200" : "border-dashed border-slate-200/80"
                }`}
              />
            ))}
          </div>

          {/* Bars */}
          <div
            className="relative grid items-end gap-1.5 sm:gap-3"
            style={{
              gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
              height: chartHeight,
            }}
          >
            {data.map((d, idx) => {
              const incH = Math.round((d.income / niceMax) * (chartHeight - 6));
              const expH = Math.round((d.expense / niceMax) * (chartHeight - 6));
              const isHovered = hoveredIndex === idx;
              return (
                <div
                  key={d.key}
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  className={`flex h-full items-end justify-center gap-1 rounded-t-lg px-1 transition-colors ${
                    isHovered ? "bg-slate-100/70" : ""
                  }`}
                >
                  <div
                    className="w-3 rounded-t-sm bg-sky-600 transition-all duration-200 sm:w-4"
                    style={{ height: Math.max(d.income > 0 ? 4 : 2, incH) }}
                    title={`Pemasukan ${d.label}: ${formatRupiah(d.income)}`}
                  />
                  <div
                    className="w-3 rounded-t-sm bg-rose-500 transition-all duration-200 sm:w-4"
                    style={{ height: Math.max(d.expense > 0 ? 4 : 2, expH) }}
                    title={`Pengeluaran ${d.label}: ${formatRupiah(d.expense)}`}
                  />
                </div>
              );
            })}
          </div>

          {/* X-Axis Labels */}
          <div
            className="mt-2.5 grid gap-1.5 text-center sm:gap-3"
            style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}
          >
            {data.map((d, idx) => (
              <span
                key={d.key}
                className={`truncate text-[11px] font-medium tabular-nums ${
                  hoveredIndex === idx ? "font-semibold text-slate-900" : "text-slate-500"
                }`}
              >
                {d.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
