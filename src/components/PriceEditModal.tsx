import React, { useEffect, useState } from "react";
import { Pencil, X } from "lucide-react";
import { formatRupiah, type ProductItem } from "../lib/googleSheets";

type PriceEditModalProps = {
  item: ProductItem | null;
  onClose: () => void;
  onProceedConfirm: (updated: ProductItem) => void;
};

export function PriceEditModal({ item, onClose, onProceedConfirm }: PriceEditModalProps) {
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("");
  const [desc, setDesc] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (item) {
      setPrice(String(item.price));
      setUnit(item.unit);
      setDesc(item.desc);
      setError("");
    }
  }, [item]);

  if (!item) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numericPrice = Number(price.replace(/[^0-9]/g, ""));
    if (!Number.isFinite(numericPrice) || numericPrice < 500) {
      setError("Masukkan harga yang valid (minimal Rp 500).");
      return;
    }
    if (!unit.trim()) {
      setError("Satuan produk tidak boleh kosong.");
      return;
    }
    onProceedConfirm({
      ...item!,
      price: numericPrice,
      unit: unit.trim(),
      desc: desc.trim(),
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="price-edit-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700">
              <Pencil size={18} />
            </span>
            <div>
              <h3 id="price-edit-title" className="font-display text-lg font-bold text-slate-900">
                Ubah Harga Produk
              </h3>
              <p className="text-xs font-medium text-slate-500">{item.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Harga baru (Rp)</span>
            <input
              type="number"
              min={500}
              step={500}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-sky-600 focus:bg-white"
            />
            <span className="mt-1 block text-xs text-slate-500 tabular-nums">
              Harga saat ini: {formatRupiah(item.price)}
            </span>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Satuan</span>
            <input
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="Contoh: per galon"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-600 focus:bg-white"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Keterangan</span>
            <input
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-600 focus:bg-white"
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
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Simpan ke Sheet
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
