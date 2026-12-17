import React, { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, Gift, MapPin, Minus, Package, Plus, RefreshCw, Search, Trash2, UserCheck } from "lucide-react";
import {
  formatRupiah,
  type Customer,
  type Order,
  type OrderStatus,
  type ProductItem,
} from "../lib/googleSheets";
import { computeCustomerLoyalty, isGalonProduct } from "../lib/loyalty";

export type OrderPrefill = {
  id?: number;
  name: string;
  phone: string;
  address: string;
  note?: string;
  claimFreeOnly?: boolean;
};

type OrdersViewProps = {
  orders: Order[];
  products: ProductItem[];
  customers: Customer[];
  prefillCustomer?: OrderPrefill | null;
  onClearPrefill?: () => void;
  loading: boolean;
  saving: boolean;
  updatingId: number | null;
  formError: string;
  formSuccess: string;
  onSubmitOrder: (input: {
    name: string;
    phone: string;
    address: string;
    product: string;
    quantity: number;
    freeGalons: number;
    unitPrice: number;
    note: string;
  }) => void;
  onUpdateStatus: (order: Order, next: OrderStatus) => void;
  onDeleteOrder: (order: Order) => void;
  onReload: () => void;
};

const statusConfig: Record<OrderStatus, { label: string; badgeClass: string }> = {
  baru: { label: "Baru masuk", badgeClass: "bg-rose-50 text-rose-700 border border-rose-200" },
  diproses: { label: "Diproses", badgeClass: "bg-amber-50 text-amber-700 border border-amber-200" },
  selesai: { label: "Selesai", badgeClass: "bg-emerald-50 text-emerald-700 border border-emerald-200" },
};

const filters: Array<{ key: "semua" | OrderStatus; label: string }> = [
  { key: "semua", label: "Semua" },
  { key: "baru", label: "Baru masuk" },
  { key: "diproses", label: "Diproses" },
  { key: "selesai", label: "Selesai" },
];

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

export function OrdersView({
  orders,
  products,
  customers,
  prefillCustomer,
  onClearPrefill,
  loading,
  saving,
  updatingId,
  formError,
  formSuccess,
  onSubmitOrder,
  onUpdateStatus,
  onDeleteOrder,
  onReload,
}: OrdersViewProps) {
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(products[0]?.name ?? "");
  const [quantity, setQuantity] = useState(1);
  const [freeGalons, setFreeGalons] = useState(0);
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState("");

  const [filter, setFilter] = useState<"semua" | OrderStatus>("semua");
  const [search, setSearch] = useState("");
  const [expandedOrderKeys, setExpandedOrderKeys] = useState<Record<string, boolean>>({});

  function toggleOrderExpand(key: string) {
    setExpandedOrderKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  useEffect(() => {
    if (!selectedProduct && products[0]?.name) {
      setSelectedProduct(products[0].name);
    }
  }, [products, selectedProduct]);

  useEffect(() => {
    if (prefillCustomer) {
      setSelectedCustomerId(prefillCustomer.id ? String(prefillCustomer.id) : "");
      setName(prefillCustomer.name);
      setPhone(prefillCustomer.phone);
      setAddress(prefillCustomer.address);
      setNote(prefillCustomer.note ?? "");
      if (prefillCustomer.claimFreeOnly) {
        const galonProduct = products.find((p) => isGalonProduct(p.name)) ?? products[0];
        if (galonProduct) setSelectedProduct(galonProduct.name);
        setQuantity(0);
        setFreeGalons(1);
      } else {
        setQuantity(1);
        setFreeGalons(0);
      }
      onClearPrefill?.();
    }
  }, [prefillCustomer, onClearPrefill, products]);

  useEffect(() => {
    if (formSuccess) {
      setSelectedCustomerId("");
      setName("");
      setPhone("");
      setAddress("");
      setNote("");
      setQuantity(1);
      setFreeGalons(0);
      setSelectedProduct(products[0]?.name ?? "");
    }
  }, [formSuccess, products]);

  const activeProduct = useMemo(
    () => products.find((p) => p.name === selectedProduct) ?? products[0] ?? null,
    [products, selectedProduct],
  );

  const hasCustomerIdentifier = name.trim().length > 0 || phone.trim().length >= 6;
  const customerLoyalty = useMemo(
    () =>
      hasCustomerIdentifier
        ? computeCustomerLoyalty(orders, name, phone)
        : null,
    [hasCustomerIdentifier, orders, name, phone],
  );

  const currentPaidGalonQty =
    activeProduct && isGalonProduct(activeProduct.name) ? quantity : 0;

  const projectedPaidTotal = (customerLoyalty?.paidGalonsAllTime ?? 0) + currentPaidGalonQty;
  const projectedFreeEarned = Math.floor(projectedPaidTotal / 10);
  const projectedAvailableFree = Math.max(
    0,
    projectedFreeEarned - (customerLoyalty?.freeGalonsClaimed ?? 0),
  );

  useEffect(() => {
    if (freeGalons > projectedAvailableFree) {
      setFreeGalons(projectedAvailableFree);
      if (projectedAvailableFree === 0 && quantity === 0) {
        setQuantity(1);
      }
    }
  }, [freeGalons, projectedAvailableFree, quantity]);

  const projectedCycleMod = projectedPaidTotal % 10;
  const projectedCycleBar =
    projectedPaidTotal > 0 && projectedCycleMod === 0 && projectedAvailableFree > freeGalons
      ? 10
      : projectedCycleMod;

  const counts = useMemo(
    () => ({
      baru: orders.filter((o) => o.status === "baru").length,
      diproses: orders.filter((o) => o.status === "diproses").length,
      selesai: orders.filter((o) => o.status === "selesai").length,
    }),
    [orders],
  );

  const visibleOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter !== "semua" && o.status !== filter) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q) ||
        o.address.toLowerCase().includes(q) ||
        o.product.toLowerCase().includes(q)
      );
    });
  }, [orders, filter, search]);

  function handlePickCustomer(idStr: string) {
    setSelectedCustomerId(idStr);
    if (!idStr) return;
    const found = customers.find((c) => String(c.id) === idStr);
    if (found) {
      setName(found.name);
      setPhone(found.phone);
      setAddress(found.address);
      if (found.note) setNote(found.note);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError("");
    if (!name.trim() || !phone.trim() || !address.trim()) {
      setLocalError("Lengkapi nama, nomor HP, dan alamat antar dulu ya, Bro.");
      return;
    }
    if (!activeProduct) {
      setLocalError("Produk belum tersedia.");
      return;
    }
    if (quantity === 0 && freeGalons === 0) {
      setLocalError("Jumlah pesanan atau klaim galon gratis minimal 1.");
      return;
    }
    onSubmitOrder({
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
      product: activeProduct.name,
      quantity,
      freeGalons,
      unitPrice: activeProduct.price,
      note: note.trim(),
    });
  }

  const displayedError = localError || formError;
  const minQty = freeGalons > 0 ? 0 : 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
          Pesanan & Antrean Depot
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Catat pesanan baru, pantau akumulasi promo 10 Galon Gratis 1, dan kelola pengantaran.
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[410px_1fr]">
        {/* Order Composer */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="font-display text-base font-bold text-slate-900">Input Pesanan Baru</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Data tersimpan ke tab Pesanan Google Sheet
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {customers.length > 0 && (
              <label className="block">
                <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-sky-700">
                  <UserCheck size={14} /> Pelanggan Terdaftar (opsional)
                </span>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => handlePickCustomer(e.target.value)}
                  className="w-full rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-sky-600 focus:bg-white"
                >
                  <option value="">-- Ketik manual / Pelanggan baru --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} · {c.phone} ({c.category})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">Nama pemesan</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Budi"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">Nomor HP</span>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="tel"
                  placeholder="08xxxxxxxxxx"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-sky-600 focus:bg-white"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Produk</span>
              <select
                value={activeProduct?.name ?? ""}
                onChange={(e) => setSelectedProduct(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
              >
                {products.map((p) => (
                  <option key={`${p.name}-${p.rowNumber}`} value={p.name}>
                    {p.name} — {formatRupiah(p.price)}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Jumlah Beli & Total</span>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Kurangi jumlah"
                    onClick={() => setQuantity((q) => Math.max(minQty, q - 1))}
                    className="grid h-8 w-8 place-items-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="font-mono w-9 text-center text-base font-bold tabular-nums text-slate-900">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Tambah jumlah"
                    onClick={() => setQuantity((q) => Math.min(100, q + 1))}
                    className="grid h-8 w-8 place-items-center rounded-md bg-slate-900 text-white hover:bg-slate-800"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <span className="text-sm font-bold tabular-nums text-sky-700">
                  {activeProduct ? formatRupiah(activeProduct.price * quantity) : ""}
                </span>
              </div>
            </div>

            {/* Live Loyalty 10+1 Card */}
            {customerLoyalty && (
              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Gift size={14} className="text-sky-600" />
                    Akumulasi 10 Galon Gratis 1
                  </span>
                  <span className="font-mono text-xs font-bold tabular-nums text-sky-700">
                    {projectedCycleBar}/10
                  </span>
                </div>

                {/* 10-step visual progress */}
                <div className="mt-2 grid grid-cols-10 gap-1" aria-label={`Progres ${projectedCycleBar} dari 10 galon`}>
                  {Array.from({ length: 10 }, (_, idx) => {
                    const filled = idx < projectedCycleBar;
                    return (
                      <span
                        key={idx}
                        className={`h-2 rounded-xs transition-colors ${
                          filled ? "bg-sky-600" : "bg-sky-200/70"
                        }`}
                      />
                    );
                  })}
                </div>

                <p className="mt-2 text-[11px] leading-relaxed text-slate-600 tabular-nums">
                  Riwayat beli: <strong className="text-slate-900">{customerLoyalty.paidGalonsAllTime}</strong> galon
                  {customerLoyalty.freeGalonsClaimed > 0 && ` · Sudah gratis ${customerLoyalty.freeGalonsClaimed}×`}
                  {" · "}
                  1M: <strong>{customerLoyalty.galonsWeek}</strong> · 1B: <strong>{customerLoyalty.galonsMonth}</strong> · 1T: <strong>{customerLoyalty.galonsYear}</strong>
                </p>

                {projectedAvailableFree > 0 ? (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                    <div>
                      <p className="text-xs font-bold text-emerald-900 tabular-nums">
                        Siap klaim {projectedAvailableFree} Galon Gratis
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        Setelah diklaim, hitungan ulang dari 1 lagi tanpa menghapus riwayat.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Kurangi galon gratis"
                        onClick={() => setFreeGalons((f) => Math.max(0, f - 1))}
                        className="grid h-7 w-7 place-items-center rounded-md border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="font-mono w-7 text-center text-xs font-bold tabular-nums text-emerald-950">
                        +{freeGalons}
                      </span>
                      <button
                        type="button"
                        aria-label="Tambah galon gratis"
                        onClick={() => setFreeGalons((f) => Math.min(projectedAvailableFree, f + 1))}
                        className="grid h-7 w-7 place-items-center rounded-md bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 text-[11px] font-medium text-slate-600 tabular-nums">
                    Kurang <strong className="text-slate-900">{10 - (projectedPaidTotal % 10)}</strong> galon lagi untuk dapat 1 galon gratis.
                  </p>
                )}
              </div>
            )}

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Alamat antar</span>
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={2}
                placeholder="Nama jalan, nomor rumah, patokan"
                className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">
                Catatan <span className="font-normal text-slate-400">(opsional)</span>
              </span>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Titip di teras, ketuk 2x"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
              />
            </label>

            {displayedError && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {displayedError}
              </p>
            )}
            {formSuccess && (
              <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
                {formSuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
            >
              {saving ? "Menyimpan pesanan…" : freeGalons > 0 ? `Simpan Pesanan (+${freeGalons} Gratis)` : "Simpan Pesanan"}
            </button>
          </form>
        </section>

        {/* Queue Workspace */}
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">Antrean Pesanan</h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {counts.baru} baru · {counts.diproses} diproses · {counts.selesai} selesai
              </p>
            </div>
            <button
              type="button"
              onClick={onReload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RefreshCw size={13} /> Muat ulang
            </button>
          </div>

          <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1">
              {filters.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                    filter === f.key
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, HP, alamat..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs outline-none focus:border-sky-600 sm:w-56"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {loading && <p className="p-6 text-sm text-slate-500">Memuat antrean dari Google Sheets…</p>}
            {!loading && visibleOrders.length === 0 && (
              <div className="p-10 text-center">
                <Package size={24} className="mx-auto text-slate-400" />
                <p className="mt-2 text-sm font-semibold text-slate-900">Tidak ada pesanan ditemukan</p>
                <p className="mt-1 text-xs text-slate-500">
                  Ubah filter status atau catat pesanan baru di formulir sebelah kiri.
                </p>
              </div>
            )}
            {!loading &&
              visibleOrders.map((o) => {
                const orderKey = `${o.id}-${o.rowNumber}`;
                const isExpanded = Boolean(expandedOrderKeys[orderKey]);
                const st = statusConfig[o.status];
                return (
                  <article key={orderKey} className="transition-colors">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleOrderExpand(orderKey)}
                      className={`flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50 ${
                        isExpanded ? "bg-slate-50/80" : ""
                      }`}
                    >
                      <span className="font-semibold text-slate-900 [overflow-wrap:anywhere]">
                        {o.name}
                      </span>
                      <span className="shrink-0 text-slate-400">
                        {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-slate-100 bg-slate-50/40 px-5 pt-3.5 pb-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                            <span className="font-mono font-semibold text-slate-500">#{o.id}</span>
                            <span>·</span>
                            <span>{formatTime(o.createdAt)}</span>
                            <span>·</span>
                            <span>{o.phone}</span>
                          </div>
                          <span className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${st.badgeClass}`}>
                            {st.label}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                          <div className="flex flex-wrap items-center gap-2 font-medium text-slate-800">
                            <Package size={15} className="shrink-0 text-sky-600" />
                            <span>
                              {o.quantity > 0 ? (
                                <>
                                  {o.product} × <strong className="tabular-nums">{o.quantity}</strong>
                                </>
                              ) : (
                                <span>Klaim Promo Galon</span>
                              )}
                            </span>
                            {o.freeGalons > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                                <Gift size={12} /> +{o.freeGalons} Gratis
                              </span>
                            )}
                          </div>
                          <span className="font-semibold tabular-nums text-slate-900">
                            {o.total > 0 ? formatRupiah(o.total) : "Rp 0 (Gratis)"}
                          </span>
                        </div>

                        <p className="mt-1.5 flex items-start gap-2 text-xs text-slate-500">
                          <MapPin size={14} className="mt-0.5 shrink-0 text-slate-400" />
                          <span className="[overflow-wrap:anywhere]">{o.address}</span>
                        </p>
                        {o.note && (
                          <p className="mt-1 text-xs text-slate-500">
                            Catatan: <span className="text-slate-700 [overflow-wrap:anywhere]">{o.note}</span>
                          </p>
                        )}

                        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap gap-2">
                            {o.status === "baru" && (
                              <button
                                type="button"
                                disabled={updatingId === o.id}
                                onClick={() => onUpdateStatus(o, "diproses")}
                                className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                              >
                                Mulai proses
                              </button>
                            )}
                            {o.status === "diproses" && (
                              <button
                                type="button"
                                disabled={updatingId === o.id}
                                onClick={() => onUpdateStatus(o, "selesai")}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                              >
                                <Check size={14} /> Tandai selesai
                              </button>
                            )}
                            {o.status === "selesai" && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                <Check size={14} /> Selesai diantar
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteOrder(o)}
                            title="Hapus pesanan dari Google Sheet"
                            aria-label={`Hapus pesanan ${o.name}`}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
          </div>
        </section>
      </div>
    </div>
  );
}
