import React, { useMemo, useState } from "react";
import { Download, Droplets, Plus, Receipt, Trash2, TrendingDown, TrendingUp, Wallet, X } from "lucide-react";
import {
  buildUnifiedLedger,
  computePeriodBreakdown,
  downloadCsvReport,
  formatDateId,
  getCurrentMonthKey,
  getCurrentYearKey,
  getTodayDateKey,
  toLocalDateKey,
  type ReportPeriod,
} from "../lib/financeReport";
import {
  EXPENSE_CATEGORIES,
  formatRupiah,
  formatShortRupiah,
  INCOME_CATEGORIES,
  type FinanceEntry,
  type FinanceType,
  type Order,
} from "../lib/googleSheets";
import { computeGlobalGalonStats } from "../lib/loyalty";
import { CashflowChart } from "./CashflowChart";

type FinanceViewProps = {
  orders: Order[];
  financeEntries: FinanceEntry[];
  hasFinanceTab: boolean;
  onAddFinanceEntry: (input: {
    date: string;
    type: FinanceType;
    category: string;
    description: string;
    amount: number;
  }) => void;
  onDeleteFinanceEntry: (entry: FinanceEntry) => void;
  onSetupMissingTabs: () => void;
};

export function FinanceView({
  orders,
  financeEntries,
  hasFinanceTab,
  onAddFinanceEntry,
  onDeleteFinanceEntry,
  onSetupMissingTabs,
}: FinanceViewProps) {
  const [period, setPeriod] = useState<ReportPeriod>("harian");
  const [selectedDate, setSelectedDate] = useState(getTodayDateKey);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey);
  const [selectedYear, setSelectedYear] = useState(getCurrentYearKey);
  const [onlyCompletedOrders, setOnlyCompletedOrders] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [entryType, setEntryType] = useState<FinanceType>("Pengeluaran");
  const [entryDate, setEntryDate] = useState(getTodayDateKey);
  const [entryCategory, setEntryCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [entryDesc, setEntryDesc] = useState("");
  const [entryAmount, setEntryAmount] = useState("");
  const [formError, setFormError] = useState("");

  const availableYears = useMemo(() => {
    const years = new Set<string>([getCurrentYearKey()]);
    for (const o of orders) {
      years.add(toLocalDateKey(o.createdAt).slice(0, 4));
    }
    for (const f of financeEntries) {
      years.add(toLocalDateKey(f.date).slice(0, 4));
    }
    return Array.from(years).sort((a, b) => (b > a ? 1 : -1));
  }, [orders, financeEntries]);

  const globalGalon = useMemo(() => computeGlobalGalonStats(orders), [orders]);

  const ledger = useMemo(
    () => buildUnifiedLedger(orders, financeEntries, onlyCompletedOrders),
    [orders, financeEntries, onlyCompletedOrders],
  );

  const report = useMemo(
    () => computePeriodBreakdown(ledger, period, selectedDate, selectedMonth, selectedYear),
    [ledger, period, selectedDate, selectedMonth, selectedYear],
  );

  const chartSeries = useMemo(
    () =>
      report.buckets.map((b) => ({
        key: b.bucketKey,
        label: b.label,
        income: b.orderIncome + b.otherIncome,
        expense: b.expense,
      })),
    [report.buckets],
  );

  function openAddModal(defaultType: FinanceType) {
    setEntryType(defaultType);
    setEntryDate(selectedDate);
    setEntryCategory(defaultType === "Pengeluaran" ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]);
    setEntryDesc("");
    setEntryAmount("");
    setFormError("");
    setShowAddModal(true);
  }

  function handleSaveEntry(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const numericAmount = Number(entryAmount.replace(/[^0-9]/g, ""));
    if (!entryDate) {
      setFormError("Pilih tanggal transaksi.");
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 100) {
      setFormError("Masukkan nominal yang valid (minimal Rp 100).");
      return;
    }
    if (!entryDesc.trim()) {
      setFormError("Isi keterangan singkat transaksi.");
      return;
    }
    onAddFinanceEntry({
      date: entryDate,
      type: entryType,
      category: entryCategory,
      description: entryDesc.trim(),
      amount: numericAmount,
    });
    setShowAddModal(false);
  }

  function handleExportCsv() {
    const suffix =
      period === "tahunan"
        ? selectedYear
        : period === "bulanan"
          ? selectedMonth
          : selectedDate;
    downloadCsvReport(`laporan-keuangan-${period}-${suffix}.csv`, report.filteredRows);
  }

  return (
    <div className="space-y-6">
      {!hasFinanceTab && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
          <div>
            <p className="font-semibold text-amber-950">Tab "Keuangan" belum ada di Google Sheet Anda</p>
            <p className="text-xs text-amber-800">
              Tambahkan tab Keuangan ke spreadsheet agar catatan pengeluaran dan pemasukan lain tersimpan.
            </p>
          </div>
          <button
            type="button"
            onClick={onSetupMissingTabs}
            className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap"
          >
            Tambahkan Tab Sekarang
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
            Laporan Keuangan
          </h1>
          <p className="mt-1 text-sm text-slate-500">{report.periodLabel}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download size={15} /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => openAddModal("Pengeluaran")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 whitespace-nowrap"
          >
            <Plus size={16} /> Catat Kas
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1">
            {(
              [
                { key: "harian", label: "Harian" },
                { key: "mingguan", label: "Mingguan" },
                { key: "bulanan", label: "Bulanan" },
                { key: "tahunan", label: "Tahunan" },
              ] as Array<{ key: ReportPeriod; label: string }>
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPeriod(tab.key)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  period === tab.key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {period === "tahunan" ? (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold tabular-nums outline-none focus:border-sky-600 focus:bg-white"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>
          ) : period === "bulanan" ? (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold tabular-nums outline-none focus:border-sky-600 focus:bg-white"
            />
          ) : (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold tabular-nums outline-none focus:border-sky-600 focus:bg-white"
            />
          )}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={onlyCompletedOrders}
            onChange={(e) => setOnlyCompletedOrders(e.target.checked)}
            className="h-4 w-4 rounded-sm accent-sky-600"
          />
          Hitung pesanan berstatus "Selesai" saja
        </label>
      </div>

      {/* 4 Financial KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Pemasukan</span>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
              <TrendingUp size={16} />
            </span>
          </div>
          <p className="font-display mt-3 text-2xl font-extrabold tabular-nums text-emerald-700">
            {formatRupiah(report.totalIncome)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Pesanan {formatShortRupiah(report.orderIncome)} · Lain {formatShortRupiah(report.otherIncome)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Pengeluaran</span>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-rose-50 text-rose-600">
              <TrendingDown size={16} />
            </span>
          </div>
          <p className="font-display mt-3 text-2xl font-extrabold tabular-nums text-rose-600">
            {formatRupiah(report.totalExpense)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Operasional & belanja stok
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Laba Bersih</span>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-50 text-sky-600">
              <Wallet size={16} />
            </span>
          </div>
          <p
            className={`font-display mt-3 text-2xl font-extrabold tabular-nums ${
              report.netProfit >= 0 ? "text-slate-900" : "text-rose-700"
            }`}
          >
            {formatRupiah(report.netProfit)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Selisih pemasukan & pengeluaran
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Transaksi</span>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-700">
              <Receipt size={16} />
            </span>
          </div>
          <p className="font-display mt-3 text-2xl font-extrabold tabular-nums text-slate-900">
            {report.filteredRows.length} catatan
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {report.orderCount} pesanan air tercatat
          </p>
        </div>
      </div>

      {/* Chart + Breakdown Table */}
      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Grafik Pemasukan vs Pengeluaran
              </h2>
              <p className="text-xs text-slate-500">
                {period === "harian"
                  ? "Perbandingan 7 hari hingga tanggal dipilih"
                  : period === "mingguan"
                    ? "Rekap Senin sampai Minggu"
                    : period === "bulanan"
                      ? "Rekap Minggu 1 sampai Minggu 5 bulan ini"
                      : `Rekap Jan sampai Des tahun ${selectedYear}`}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-sky-600" /> Masuk
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" /> Keluar
              </span>
            </div>
          </div>

          <CashflowChart data={chartSeries} height={225} />
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-base font-bold text-slate-900">Rekap per Rentang</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 font-semibold text-slate-500">
                  <th className="px-4 py-2.5">Periode</th>
                  <th className="px-3 py-2.5 text-right">Masuk</th>
                  <th className="px-3 py-2.5 text-right">Keluar</th>
                  <th className="px-4 py-2.5 text-right">Bersih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.buckets.map((b) => {
                  const inc = b.orderIncome + b.otherIncome;
                  return (
                    <tr key={b.bucketKey} className="hover:bg-slate-50/80">
                      <td className="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                        {b.label}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium tabular-nums text-emerald-700">
                        {formatShortRupiah(inc)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium tabular-nums text-rose-600">
                        {formatShortRupiah(b.expense)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">
                        {formatShortRupiah(b.net)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Global Galon Volume & Promo 10+1 Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Rekap Pembelian & Penggunaan Galon (Semua Pelanggan)
            </h2>
            <p className="text-xs text-slate-500">
              Riwayat galon terjual dan promo 10+1 gratis tersimpan permanen tanpa terhapus saat siklus promo berulang
            </p>
          </div>
          <Droplets size={18} className="text-sky-600" />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(
            [
              { label: "1 Minggu Terakhir", data: globalGalon.week },
              { label: "1 Bulan Ini", data: globalGalon.month },
              { label: "1 Tahun Ini", data: globalGalon.year },
              { label: "Total Keseluruhan", data: globalGalon.allTime },
            ] as const
          ).map((item) => (
            <div key={item.label} className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-semibold text-slate-500">{item.label}</p>
              <p className="font-display mt-1.5 text-xl font-extrabold tabular-nums text-slate-900">
                {item.data.paid + item.data.free} galon
              </p>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                Beli <strong className="text-slate-900">{item.data.paid}</strong> · Gratis{" "}
                <strong className="text-emerald-700">{item.data.free}</strong>
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
                Omzet galon: {formatRupiah(item.data.revenue)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Transaction Ledger */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
          <h2 className="font-display text-base font-bold text-slate-900">
            Rincian Transaksi Periode Ini
          </h2>
          <p className="text-xs text-slate-500">
            Gabungan pemasukan pesanan dan catatan kas manual dari Google Sheet
          </p>
        </div>

        {report.filteredRows.length === 0 ? (
          <div className="p-10 text-center">
            <Wallet size={24} className="mx-auto text-slate-400" />
            <p className="mt-2.5 text-sm font-semibold text-slate-900">Belum ada transaksi di periode ini</p>
            <p className="mt-1 text-xs text-slate-500">
              Catat pengeluaran atau pemasukan, atau pilih tanggal/bulan lain.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3 sm:px-6">Tanggal</th>
                  <th className="px-4 py-3">Kategori & Sumber</th>
                  <th className="px-4 py-3">Keterangan</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                  <th className="px-5 py-3 text-right sm:px-6">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.filteredRows.map((row) => (
                  <tr key={row.key} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 text-xs font-medium tabular-nums text-slate-500 whitespace-nowrap sm:px-6">
                      {formatDateId(row.date)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-slate-900">{row.category}</p>
                      <p className="text-[11px] text-slate-500">
                        {row.source}
                        {row.statusLabel ? ` · ${row.statusLabel}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-800">{row.description}</td>
                    <td
                      className={`px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                        row.type === "Pemasukan" ? "text-emerald-700" : "text-rose-600"
                      }`}
                    >
                      {row.type === "Pemasukan" ? "+" : "-"}
                      {formatRupiah(row.amount)}
                    </td>
                    <td className="px-5 py-3 text-right sm:px-6">
                      {row.manualEntry ? (
                        <button
                          type="button"
                          onClick={() => onDeleteFinanceEntry(row.manualEntry!)}
                          title="Hapus catatan kas"
                          aria-label="Hapus catatan kas"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add Cash Entry Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Catat Pemasukan / Pengeluaran
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {(["Pengeluaran", "Pemasukan"] as FinanceType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setEntryType(t);
                      setEntryCategory(
                        t === "Pengeluaran" ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0],
                      );
                    }}
                    className={`rounded-lg border px-4 py-2 text-sm font-semibold ${
                      entryType === t
                        ? t === "Pengeluaran"
                          ? "border-rose-300 bg-rose-50 text-rose-700"
                          : "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-slate-700">Tanggal</span>
                  <input
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums outline-none focus:border-sky-600 focus:bg-white"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-slate-700">Nominal (Rp)</span>
                  <input
                    type="number"
                    min={100}
                    step={500}
                    value={entryAmount}
                    onChange={(e) => setEntryAmount(e.target.value)}
                    placeholder="Contoh: 50000"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums outline-none focus:border-sky-600 focus:bg-white"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">Kategori</span>
                <select
                  value={entryCategory}
                  onChange={(e) => setEntryCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
                >
                  {(entryType === "Pengeluaran" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">Keterangan</span>
                <input
                  value={entryDesc}
                  onChange={(e) => setEntryDesc(e.target.value)}
                  placeholder="Contoh: Beli 1000 tutup galon + segel"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
                />
              </label>

              {formError && (
                <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Lanjutkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
