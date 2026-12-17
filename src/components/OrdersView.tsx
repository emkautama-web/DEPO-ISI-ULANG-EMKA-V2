import React, { useEffect, useMemo, useState } from "react";
import { Check, MapPin, Minus, Package, Plus, RefreshCw, Search, Trash2, UserCheck } from "lucide-react";
import {
  formatRupiah,
  type Customer,
  type Order,
  type OrderStatus,
  type ProductItem,
} from "../lib/googleSheets";

type OrdersViewProps = {
  orders: Order[];
  products: ProductItem[];
  customers: Customer[];
  prefillCustomer?: Customer | null;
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
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState("");

  const [filter, setFilter] = useState<"semua" | OrderStatus>("semua");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!selectedProduct && products[0]?.name) {
      setSelectedProduct(products[0].name);
    }
  }, [products, selectedProduct]);

  useEffect(() => {
    if (prefillCustomer) {
      setSelectedCustomerId(String(prefillCustomer.id));
      setName(prefillCustomer.name);
      setPhone(prefillCustomer.phone);
      setAddress(prefillCustomer.address);
      setNote(prefillCustomer.note);
      onClearPrefill?.();
    }
  }, [prefillCustomer, onClearPrefill]);

  useEffect(() => {
    if (formSuccess) {
      setSelectedCustomerId("");
      setName("");
      setPhone("");
      setAddress("");
      setNote("");
      setQuantity(1);
      setSelectedProduct(products[0]?.name ?? "");
    }
  }, [formSuccess, products]);

  const activeProduct = useMemo(
    () => products.find((p) => p.name === selectedProduct) ?? products[0] ?? null,
    [products, selectedProduct],
  );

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
    onSubmitOrder({
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
      product: activeProduct.name,
      quantity,
      unitPrice: activeProduct.price,
      note: note.trim(),
    });
  }

  const displayedError = localError || formError;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
          Pesanan & Antrean Depot
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Catat pesanan baru dan pantau progres pengisian hingga pengantaran ke pelanggan.
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[400px_1fr]">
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
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Jumlah & Total</span>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Kurangi jumlah"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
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
              {saving ? "Menyimpan pesanan…" : "Simpan Pesanan"}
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
                const st = statusConfig[o.status];
                return (
                  <article key={`${o.id}-${o.rowNumber}`} className="p-5 transition-colors hover:bg-slate-50/70">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-slate-900 [overflow-wrap:anywhere]">{o.name}</h3>
                          <span className="font-mono text-xs text-slate-400 tabular-nums">#{o.id}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {formatTime(o.createdAt)} · {o.phone}
                        </p>
                      </div>
                      <span className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${st.badgeClass}`}>
                        {st.label}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <p className="flex items-center gap-2 font-medium text-slate-800">
                        <Package size={15} className="shrink-0 text-sky-600" />
                        <span>
                          {o.product} × <strong className="tabular-nums">{o.quantity}</strong>
                        </span>
                      </p>
                      {o.total > 0 && (
                        <span className="font-semibold tabular-nums text-slate-900">
                          {formatRupiah(o.total)}
                        </span>
                      )}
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
                  </article>
                );
              })}
          </div>
        </section>
      </div>
    </div>
  );
}
