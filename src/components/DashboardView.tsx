import React, { useMemo } from "react";
import { ArrowRight, Check, Clock, Droplets, Gift, Package, Plus, TrendingUp, Users, Wallet } from "lucide-react";
import {
  addDays,
  buildUnifiedLedger,
  formatShortDay,
  getCurrentMonthKey,
  getTodayDateKey,
  toLocalDateKey,
} from "../lib/financeReport";
import {
  formatRupiah,
  formatShortRupiah,
  type Customer,
  type FinanceEntry,
  type Order,
  type OrderStatus,
  type ProductItem,
} from "../lib/googleSheets";
import { computeAllCustomersLoyalty, computeGlobalGalonStats } from "../lib/loyalty";
import { CashflowChart } from "./CashflowChart";

export type AppPage = "dashboard" | "orders" | "customers" | "products" | "finance" | "settings";

type DashboardViewProps = {
  orders: Order[];
  products: ProductItem[];
  customers: Customer[];
  financeEntries: FinanceEntry[];
  onNavigate: (page: AppPage) => void;
  onUpdateStatus: (order: Order, next: OrderStatus) => void;
};

const statusConfig: Record<OrderStatus, { label: string; badgeClass: string }> = {
  baru: { label: "Baru masuk", badgeClass: "bg-rose-50 text-rose-700 border border-rose-200" },
  diproses: { label: "Diproses", badgeClass: "bg-amber-50 text-amber-700 border border-amber-200" },
  selesai: { label: "Selesai", badgeClass: "bg-emerald-50 text-emerald-700 border border-emerald-200" },
};

function formatTime(iso: string) {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function DashboardView({
  orders,
  products,
  customers,
  financeEntries,
  onNavigate,
  onUpdateStatus,
}: DashboardViewProps) {
  const today = getTodayDateKey();
  const currentMonth = getCurrentMonthKey();

  const metrics = useMemo(() => {
    const ledger = buildUnifiedLedger(orders, financeEntries, false);
    let todayIncome = 0;
    let monthIncome = 0;
    let monthExpense = 0;

    for (const row of ledger) {
      if (row.date === today && row.type === "Pemasukan") {
        todayIncome += row.amount;
      }
      if (row.date.startsWith(currentMonth)) {
        if (row.type === "Pemasukan") monthIncome += row.amount;
        else monthExpense += row.amount;
      }
    }

    const activeQueue = orders.filter((o) => o.status !== "selesai").length;
    const todayOrders = orders.filter((o) => toLocalDateKey(o.createdAt) === today).length;
    const totalItemsToday = orders
      .filter((o) => toLocalDateKey(o.createdAt) === today)
      .reduce((sum, o) => sum + o.quantity, 0);

    return {
      todayIncome,
      monthIncome,
      monthExpense,
      monthNet: monthIncome - monthExpense,
      activeQueue,
      todayOrders,
      totalItemsToday,
    };
  }, [orders, financeEntries, today, currentMonth]);

  const sevenDaySeries = useMemo(() => {
    const ledger = buildUnifiedLedger(orders, financeEntries, false);
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const k = addDays(today, -i);
      days.push({ key: k, label: formatShortDay(k), income: 0, expense: 0 });
    }
    const byKey = new Map(days.map((d) => [d.key, d]));
    for (const row of ledger) {
      const target = byKey.get(row.date);
      if (!target) continue;
      if (row.type === "Pemasukan") target.income += row.amount;
      else target.expense += row.amount;
    }
    return days;
  }, [orders, financeEntries, today]);

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== "selesai").slice(0, 5),
    [orders],
  );

  const productPerf = useMemo(() => {
    const counts = new Map<string, { qty: number; revenue: number }>();
    for (const o of orders) {
      const cur = counts.get(o.product) ?? { qty: 0, revenue: 0 };
      cur.qty += o.quantity;
      cur.revenue += o.total;
      counts.set(o.product, cur);
    }
    const list = products.slice(0, 5).map((p) => ({
      ...p,
      soldQty: counts.get(p.name)?.qty ?? 0,
      soldRevenue: counts.get(p.name)?.revenue ?? 0,
    }));
    const maxRev = Math.max(1, ...list.map((i) => i.soldRevenue));
    return { list, maxRev };
  }, [orders, products]);

  const galonStats = useMemo(() => computeGlobalGalonStats(orders), [orders]);

  const promoSummary = useMemo(() => {
    const all = computeAllCustomersLoyalty(orders, customers);
    let customerCount = 0;
    let totalFree = 0;
    for (const item of all) {
      if (item.availableFreeGalons > 0) {
        customerCount += 1;
        totalFree += item.availableFreeGalons;
      }
    }
    return { customerCount, totalFree, totalTrackedCustomers: all.length };
  }, [orders, customers]);

  return (
    <div className="space-y-6">
      {/* Page Title & Quick Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
            Ringkasan Operasional
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Pantau penjualan, antrean pengisian galon, pelanggan, dan kas Depo Air EMKA secara real-time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate("finance")}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <TrendingUp size={15} /> Laporan Keuangan
          </button>
          <button
            type="button"
            onClick={() => onNavigate("orders")}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <Plus size={16} /> Buat Pesanan
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pemasukan Hari Ini</span>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-50 text-sky-600">
              <TrendingUp size={16} />
            </span>
          </div>
          <p className="font-display mt-3 text-2xl font-extrabold tracking-tight tabular-nums text-slate-900">
            {formatRupiah(metrics.todayIncome)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.todayOrders} pesanan · {metrics.totalItemsToday} unit
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Laba Bersih Bulan Ini</span>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
              <Wallet size={16} />
            </span>
          </div>
          <p className="font-display mt-3 text-2xl font-extrabold tracking-tight tabular-nums text-slate-900">
            {formatRupiah(metrics.monthNet)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Masuk {formatShortRupiah(metrics.monthIncome)} · Keluar {formatShortRupiah(metrics.monthExpense)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Antrean Berjalan</span>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-600">
              <Clock size={16} />
            </span>
          </div>
          <p className="font-display mt-3 text-2xl font-extrabold tracking-tight tabular-nums text-slate-900">
            {metrics.activeQueue} pesanan
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Total {orders.length} pesanan tersimpan
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pelanggan Terdaftar</span>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-700">
              <Users size={16} />
            </span>
          </div>
          <p className="font-display mt-3 text-2xl font-extrabold tracking-tight tabular-nums text-slate-900">
            {customers.length} pelanggan
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => onNavigate("customers")}
              className="font-semibold text-sky-600 hover:text-sky-700 hover:underline"
            >
              Lihat database pelanggan →
            </button>
          </p>
        </div>
      </div>

      {/* 1W / 1M / 1Y Galon Volume & Promo 10+1 */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Droplets size={17} className="text-sky-600" />
            <h2 className="font-display text-sm font-bold text-slate-900">
              Statistik Galon & Promo 10 Galon Gratis 1
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("customers")}
            className="text-xs font-semibold text-sky-600 hover:text-sky-700 hover:underline whitespace-nowrap"
          >
            Pantau akumulasi pelanggan →
          </button>
        </div>
        <div className="mt-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
            <p className="text-[11px] font-semibold text-slate-500">1 Minggu Terakhir</p>
            <p className="font-display mt-1 text-lg font-extrabold tabular-nums text-slate-900">
              {galonStats.week.paid + galonStats.week.free} galon
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {galonStats.week.paid} beli · {galonStats.week.free} gratis
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
            <p className="text-[11px] font-semibold text-slate-500">1 Bulan Ini</p>
            <p className="font-display mt-1 text-lg font-extrabold tabular-nums text-slate-900">
              {galonStats.month.paid + galonStats.month.free} galon
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {galonStats.month.paid} beli · {galonStats.month.free} gratis
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
            <p className="text-[11px] font-semibold text-slate-500">1 Tahun Ini</p>
            <p className="font-display mt-1 text-lg font-extrabold tabular-nums text-sky-700">
              {galonStats.year.paid + galonStats.year.free} galon
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {galonStats.year.paid} beli · {galonStats.year.free} gratis
            </p>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
              <Gift size={12} /> Siap Klaim Gratis
            </p>
            <p className="font-display mt-1 text-lg font-extrabold tabular-nums text-emerald-900">
              {promoSummary.totalFree} galon gratis
            </p>
            <p className="text-[11px] text-emerald-700 tabular-nums">
              {promoSummary.customerCount} dari {promoSummary.totalTrackedCustomers} pelanggan
            </p>
          </div>
        </div>
      </section>

      {/* Main Analytics Split */}
      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Arus Kas 7 Hari Terakhir
              </h2>
              <p className="text-xs text-slate-500">
                Arahkan kursor pada grafik untuk melihat rincian pemasukan dan pengeluaran harian
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-sky-600" /> Pemasukan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" /> Pengeluaran
              </span>
            </div>
          </div>

          <CashflowChart data={sevenDaySeries} height={225} />
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-900">Performa Produk</h2>
            <button
              type="button"
              onClick={() => onNavigate("products")}
              className="text-xs font-semibold text-sky-600 hover:text-sky-700 hover:underline whitespace-nowrap"
            >
              Kelola harga →
            </button>
          </div>
          <div className="mt-5 space-y-4">
            {productPerf.list.map((p) => {
              const widthPct = p.soldRevenue > 0 ? Math.max(6, Math.round((p.soldRevenue / productPerf.maxRev) * 100)) : 0;
              return (
                <div key={p.name}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-xs font-semibold text-slate-800">{p.name}</p>
                    <span className="text-xs font-bold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatShortRupiah(p.soldRevenue)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-sky-600 transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    {p.soldQty} terjual · {formatRupiah(p.price)} / {p.unit.replace(/^per\s+/i, "")}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Active Queue Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Antrean Pesanan Aktif
            </h2>
            <p className="text-xs text-slate-500">
              Pesanan terbaru yang perlu segera disiapkan atau diantar
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("orders")}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 hover:text-sky-700 hover:underline whitespace-nowrap"
          >
            Lihat semua pesanan <ArrowRight size={14} />
          </button>
        </div>

        {activeOrders.length === 0 ? (
          <div className="p-10 text-center">
            <Package size={24} className="mx-auto text-slate-400" />
            <p className="mt-2.5 text-sm font-semibold text-slate-900">Semua antrean sudah selesai</p>
            <p className="mt-1 text-xs text-slate-500">
              Belum ada pesanan baru masuk saat ini.
            </p>
            <button
              type="button"
              onClick={() => onNavigate("orders")}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus size={14} /> Input Pesanan Baru
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3 sm:px-6">Pelanggan</th>
                  <th className="px-4 py-3">Pesanan & Alamat</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right sm:px-6">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {activeOrders.map((o) => {
                  const st = statusConfig[o.status];
                  return (
                    <tr key={`${o.id}-${o.rowNumber}`} className="hover:bg-slate-50/80">
                      <td className="px-5 py-3.5 sm:px-6">
                        <p className="font-semibold text-slate-900">{o.name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatTime(o.createdAt)} · {o.phone}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-900">
                          {o.quantity > 0 ? (
                            <>
                              {o.product} × <span className="tabular-nums font-semibold">{o.quantity}</span>
                            </>
                          ) : (
                            <span>Klaim Promo Galon</span>
                          )}
                          {o.freeGalons > 0 && (
                            <span className="ml-2 inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                              +{o.freeGalons} Gratis
                            </span>
                          )}
                        </p>
                        <p className="max-w-xs truncate text-xs text-slate-500">{o.address}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                        {formatRupiah(o.total)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${st.badgeClass}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right sm:px-6">
                        {o.status === "baru" ? (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(o, "diproses")}
                            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                          >
                            Mulai proses
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(o, "selesai")}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                          >
                            <Check size={13} /> Selesai
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
