import React, { useState } from "react";
import { CheckCircle2, ExternalLink, FileSpreadsheet, RefreshCw } from "lucide-react";
import {
  CUSTOMERS_TAB_NAME,
  extractSpreadsheetId,
  FINANCE_TAB_NAME,
  ORDERS_TAB_NAME,
  PRODUCTS_TAB_NAME,
  type SheetDatabaseInfo,
} from "../lib/googleSheets";

type SettingsViewProps = {
  dbInfo: SheetDatabaseInfo;
  userEmail: string | null;
  onSyncTabs: () => void;
  onConnectExisting: (spreadsheetId: string) => void;
  onCreateNewDb: () => void;
  onReload: () => void;
};

export function SettingsView({
  dbInfo,
  userEmail,
  onSyncTabs,
  onConnectExisting,
  onCreateNewDb,
  onReload,
}: SettingsViewProps) {
  const [urlInput, setUrlInput] = useState("");
  const [err, setErr] = useState("");

  const requiredTabs = [
    { name: ORDERS_TAB_NAME, desc: "Menyimpan seluruh pesanan dan status antrean depot" },
    { name: PRODUCTS_TAB_NAME, desc: "Menyimpan katalog produk, harga, satuan, dan deskripsi" },
    { name: CUSTOMERS_TAB_NAME, desc: "Menyimpan database pelanggan langganan Depo Air EMKA" },
    { name: FINANCE_TAB_NAME, desc: "Menyimpan catatan pengeluaran operasional & pemasukan tambahan" },
  ];

  function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const parsed = extractSpreadsheetId(urlInput);
    if (!parsed) {
      setErr("Masukkan link Google Sheets atau Spreadsheet ID yang valid.");
      return;
    }
    onConnectExisting(parsed);
    setUrlInput("");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
            Pengaturan Database Google Sheets
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Terhubung sebagai {userEmail ?? "Pengguna Google"} · File aktif: {dbInfo.title}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onReload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={14} /> Sinkronkan
          </button>
          <a
            href={dbInfo.spreadsheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <FileSpreadsheet size={14} /> Buka Spreadsheet <ExternalLink size={12} />
          </a>
        </div>
      </div>

      {/* Tab Status */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Struktur Tab Database (4 Tab)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              ID Spreadsheet: <span className="font-mono text-slate-700">{dbInfo.spreadsheetId}</span>
            </p>
          </div>
          {dbInfo.missingTabs.length > 0 && (
            <button
              type="button"
              onClick={onSyncTabs}
              className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              Tambahkan {dbInfo.missingTabs.length} Tab yang Kurang
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-200 px-5 sm:px-6">
          {requiredTabs.map((tab) => {
            const exists = !dbInfo.missingTabs.includes(tab.name);
            return (
              <div key={tab.name} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{tab.name}</p>
                  <p className="text-xs text-slate-500">{tab.desc}</p>
                </div>
                {exists ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 size={15} /> Tersedia
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-amber-700">Belum dibuat</span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Switch or Create */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="font-display text-base font-bold text-slate-900">
            Hubungkan Spreadsheet Lain
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Tempel link atau ID Google Sheets yang ingin dipakai sebagai database.
          </p>
          <form onSubmit={handleConnect} className="mt-4 space-y-3">
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
            />
            {err && (
              <p role="alert" className="text-xs font-semibold text-rose-600">
                {err}
              </p>
            )}
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Gunakan Spreadsheet Ini
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="font-display text-base font-bold text-slate-900">
            Buat File Database Baru
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Membuat spreadsheet baru bernama "Database DEPO AIR EMKA" lengkap dengan 4 tab dan header siap pakai.
          </p>
          <button
            type="button"
            onClick={onCreateNewDb}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <FileSpreadsheet size={15} /> Buat Spreadsheet Baru
          </button>
        </div>
      </section>
    </div>
  );
}
