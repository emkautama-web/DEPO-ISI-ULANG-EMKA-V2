import React, { useState } from "react";
import { Pencil, Plus, ShoppingBag, X } from "lucide-react";
import { formatRupiah, type ProductItem } from "../lib/googleSheets";

type ProductsViewProps = {
  products: ProductItem[];
  onEditPrice: (item: ProductItem) => void;
  onAddProduct: (input: Omit<ProductItem, "rowNumber">) => void;
  onOrderProduct: (productName: string) => void;
};

export function ProductsView({
  products,
  onEditPrice,
  onAddProduct,
  onOrderProduct,
}: ProductsViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("6000");
  const [unit, setUnit] = useState("per galon");
  const [desc, setDesc] = useState("");
  const [error, setError] = useState("");

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const numPrice = Number(price.replace(/[^0-9]/g, ""));
    if (name.trim().length < 2) {
      setError("Nama produk minimal 2 karakter.");
      return;
    }
    if (!Number.isFinite(numPrice) || numPrice < 500) {
      setError("Masukkan harga yang valid (minimal Rp 500).");
      return;
    }
    if (!unit.trim()) {
      setError("Satuan produk harus diisi.");
      return;
    }
    onAddProduct({
      name: name.trim(),
      price: numPrice,
      unit: unit.trim(),
      desc: desc.trim(),
    });
    setShowAdd(false);
    setName("");
    setPrice("6000");
    setUnit("per galon");
    setDesc("");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
            Produk & Daftar Harga
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Seluruh katalog dan harga tersinkronisasi langsung dengan tab Produk_Harga di Google Sheet.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError("");
            setShowAdd(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
        >
          <Plus size={16} /> Tambah Produk
        </button>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <th className="px-5 py-3.5">Nama Produk</th>
                <th className="px-4 py-3.5">Satuan</th>
                <th className="px-4 py-3.5 text-right">Harga</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {products.map((p, idx) => (
                <tr key={`${p.name}-${p.rowNumber}`} className="hover:bg-slate-50/80">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2.5">
                      <span className="font-semibold text-slate-900">{p.name}</span>
                      {idx === 0 && (
                        <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          Utama
                        </span>
                      )}
                    </div>
                    {p.desc && <p className="mt-0.5 text-xs text-slate-500">{p.desc}</p>}
                  </td>
                  <td className="px-4 py-4 text-xs font-medium text-slate-600 whitespace-nowrap">
                    {p.unit}
                  </td>
                  <td className="px-4 py-4 text-right font-display text-base font-bold tabular-nums text-slate-900 whitespace-nowrap">
                    {formatRupiah(p.price)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEditPrice(p)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Pencil size={13} /> Ubah Harga
                      </button>
                      <button
                        type="button"
                        onClick={() => onOrderProduct(p.name)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 whitespace-nowrap"
                      >
                        <ShoppingBag size={13} /> Pesan
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-slate-900">Tambah Produk Baru</h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="mt-4 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">Nama produk</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Galon RO 19L — Isi Ulang"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-slate-700">Harga (Rp)</span>
                  <input
                    type="number"
                    min={500}
                    step={500}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-sky-600 focus:bg-white"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-slate-700">Satuan</span>
                  <input
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="per galon / per dus"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">Keterangan</span>
                <input
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Deskripsi singkat produk"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
                />
              </label>
              {error && (
                <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {error}
                </p>
              )}
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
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
