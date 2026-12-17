import React, { useMemo, useState } from "react";
import { Pencil, Plus, Search, ShoppingBag, Trash2, Users, X } from "lucide-react";
import {
  CUSTOMER_CATEGORIES,
  formatRupiah,
  type Customer,
  type Order,
} from "../lib/googleSheets";

type CustomersViewProps = {
  customers: Customer[];
  orders: Order[];
  hasCustomersTab: boolean;
  onAddCustomer: (input: {
    name: string;
    phone: string;
    address: string;
    category: string;
    note: string;
  }) => void;
  onEditCustomer: (customer: Customer) => void;
  onDeleteCustomer: (customer: Customer) => void;
  onQuickOrder: (customer: Customer) => void;
  onSetupMissingTabs: () => void;
};

export function CustomersView({
  customers,
  orders,
  hasCustomersTab,
  onAddCustomer,
  onEditCustomer,
  onDeleteCustomer,
  onQuickOrder,
  onSetupMissingTabs,
}: CustomersViewProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("Semua");
  const [modalMode, setModalMode] = useState<"closed" | "add" | "edit">("closed");
  const [editingTarget, setEditingTarget] = useState<Customer | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [category, setCategory] = useState<string>(CUSTOMER_CATEGORIES[0]);
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");

  const statsByCustomer = useMemo(() => {
    const normalizePhone = (p: string) => p.replace(/[^0-9]/g, "");
    const map = new Map<number, { count: number; totalSpent: number }>();
    for (const c of customers) {
      const cPhone = normalizePhone(c.phone);
      const cName = c.name.trim().toLowerCase();
      let count = 0;
      let totalSpent = 0;
      for (const o of orders) {
        const oPhone = normalizePhone(o.phone);
        const matchPhone = cPhone.length >= 6 && oPhone === cPhone;
        const matchName = o.name.trim().toLowerCase() === cName;
        if (matchPhone || matchName) {
          count += 1;
          totalSpent += o.total;
        }
      }
      map.set(c.id, { count, totalSpent });
    }
    return map;
  }, [customers, orders]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (categoryFilter !== "Semua" && c.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
      );
    });
  }, [customers, search, categoryFilter]);

  function openAddModal() {
    setEditingTarget(null);
    setName("");
    setPhone("");
    setAddress("");
    setCategory(CUSTOMER_CATEGORIES[0]);
    setNote("");
    setFormError("");
    setModalMode("add");
  }

  function openEditModal(c: Customer) {
    setEditingTarget(c);
    setName(c.name);
    setPhone(c.phone);
    setAddress(c.address);
    setCategory(c.category || CUSTOMER_CATEGORIES[0]);
    setNote(c.note);
    setFormError("");
    setModalMode("edit");
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (name.trim().length < 2) {
      setFormError("Nama pelanggan minimal 2 karakter.");
      return;
    }
    if (phone.trim().length < 8) {
      setFormError("Masukkan nomor HP pelanggan yang valid.");
      return;
    }
    if (address.trim().length < 4) {
      setFormError("Alamat pelanggan belum lengkap.");
      return;
    }

    if (modalMode === "add") {
      onAddCustomer({
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        category,
        note: note.trim(),
      });
    } else if (modalMode === "edit" && editingTarget) {
      onEditCustomer({
        ...editingTarget,
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        category,
        note: note.trim(),
      });
    }
    setModalMode("closed");
  }

  return (
    <div className="space-y-6">
      {!hasCustomersTab && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
          <div>
            <p className="font-semibold text-amber-950">Tab "Pelanggan" belum ada di Google Sheet Anda</p>
            <p className="text-xs text-amber-800">
              Tambahkan tab Pelanggan ke spreadsheet saat ini agar data pelanggan tersimpan permanen.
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
            Data Pelanggan
          </h1>
          <p className="mt-1 text-sm text-slate-500 tabular-nums">
            {customers.length} pelanggan terdaftar · Tersimpan di tab Pelanggan Google Sheet
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
        >
          <Plus size={16} /> Tambah Pelanggan
        </button>
      </div>

      {/* Table Card */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1">
            {["Semua", ...CUSTOMER_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  categoryFilter === cat
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, HP, alamat..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3.5 text-xs outline-none focus:border-sky-600 sm:w-64"
            />
          </div>
        </div>

        {filteredCustomers.length === 0 ? (
          <div className="p-10 text-center">
            <Users size={26} className="mx-auto text-slate-400" />
            <p className="mt-2.5 text-sm font-semibold text-slate-900">
              {customers.length === 0 ? "Belum ada data pelanggan" : "Pelanggan tidak ditemukan"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {customers.length === 0
                ? "Catat pelanggan langganan Depo Air EMKA agar pemesanan berikutnya lebih cepat."
                : "Coba ubah kata kunci pencarian atau filter kategori."}
            </p>
            {customers.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus size={14} /> Tambah Pelanggan Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/40 text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3">Nama Pelanggan</th>
                  <th className="px-4 py-3">Nomor HP</th>
                  <th className="px-4 py-3">Alamat</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3 text-right">Riwayat Order</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredCustomers.map((c) => {
                  const st = statsByCustomer.get(c.id) ?? { count: 0, totalSpent: 0 };
                  const initial = c.name.trim().charAt(0).toUpperCase() || "P";
                  return (
                    <tr key={`${c.id}-${c.rowNumber}`} className="hover:bg-slate-50/80">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-50 text-xs font-bold text-sky-700">
                            {initial}
                          </span>
                          <div>
                            <p className="font-semibold text-slate-900">{c.name}</p>
                            {c.note && <p className="text-xs text-slate-500">{c.note}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-medium tabular-nums text-slate-700">
                        {c.phone}
                      </td>
                      <td className="max-w-xs px-4 py-3.5 text-xs text-slate-600">{c.address}</td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {c.category}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <p className="text-xs font-semibold text-slate-900">{st.count}× order</p>
                        <p className="text-[11px] text-slate-500">{formatRupiah(st.totalSpent)}</p>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onQuickOrder(c)}
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 whitespace-nowrap"
                          >
                            <ShoppingBag size={13} /> Pesan
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            aria-label={`Edit ${c.name}`}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCustomer(c)}
                            aria-label={`Hapus ${c.name}`}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit Customer Modal */}
      {modalMode !== "closed" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {modalMode === "add" ? "Tambah Pelanggan Baru" : "Ubah Data Pelanggan"}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode("closed")}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">Nama pelanggan</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Bu Siti / Warung Berkah"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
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
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-slate-700">Kategori</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
                  >
                    {CUSTOMER_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">Alamat lengkap</span>
                <textarea
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  rows={2}
                  placeholder="Nama jalan, blok/nomor rumah, patokan"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Catatan langganan <span className="font-normal text-slate-400">(opsional)</span>
                </span>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Contoh: Langganan 3 galon tiap Senin"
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
                  onClick={() => setModalMode("closed")}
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
