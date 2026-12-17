import React, { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
  BarChart3,
  ClipboardList,
  Droplets,
  ExternalLink,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings,
  Users,
  X,
} from "lucide-react";
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from "./lib/firebaseAuth";
import {
  appendCustomerToSheet,
  appendFinanceToSheet,
  appendOrderToSheet,
  appendProductToSheet,
  createDatabaseSpreadsheet,
  DEFAULT_DATABASE_TITLE,
  deleteRowFromSheet,
  ensureDatabaseTabs,
  extractSpreadsheetId,
  findExistingDatabaseSpreadsheet,
  formatRupiah,
  loadSpreadsheetDatabase,
  SheetsApiError,
  SheetsAuthError,
  updateCustomerInSheet,
  updateOrderStatusInSheet,
  updateProductPriceInSheet,
  type Customer,
  type FinanceEntry,
  type FinanceType,
  type Order,
  type OrderStatus,
  type ProductItem,
  type SheetDatabaseInfo,
} from "./lib/googleSheets";
import { ConfirmModal } from "./components/ConfirmModal";
import { PriceEditModal } from "./components/PriceEditModal";
import { DashboardView, type AppPage } from "./components/DashboardView";
import { OrdersView, type OrderPrefill } from "./components/OrdersView";
import { CustomersView } from "./components/CustomersView";
import { ProductsView } from "./components/ProductsView";
import { FinanceView } from "./components/FinanceView";
import { SettingsView } from "./components/SettingsView";

const SPREADSHEET_STORAGE_KEY = "emka_spreadsheet_id";
const HERO_STUDIO_IMAGE = "/src/assets/images/emka_water_studio_1797483791317.jpg";

const NAV_ITEMS: Array<{ key: AppPage; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "orders", label: "Pesanan & Antrean", icon: ClipboardList },
  { key: "customers", label: "Data Pelanggan", icon: Users },
  { key: "products", label: "Produk & Harga", icon: Package },
  { key: "finance", label: "Laporan Keuangan", icon: BarChart3 },
  { key: "settings", label: "Pengaturan Sheet", icon: Settings },
];

const statusLabel: Record<OrderStatus, string> = {
  baru: "Baru masuk",
  diproses: "Diproses",
  selesai: "Selesai",
};

type PendingAction =
  | { type: "create_db" }
  | { type: "connect_existing"; spreadsheetId: string }
  | { type: "sync_missing_tabs" }
  | {
      type: "create_order";
      input: {
        name: string;
        phone: string;
        address: string;
        product: string;
        quantity: number;
        freeGalons: number;
        unitPrice: number;
        note: string;
      };
    }
  | { type: "update_status"; order: Order; nextStatus: OrderStatus }
  | { type: "delete_order"; order: Order }
  | { type: "update_price"; item: ProductItem; oldPrice: number }
  | { type: "add_product"; input: Omit<ProductItem, "rowNumber"> }
  | {
      type: "add_customer";
      input: { name: string; phone: string; address: string; category: string; note: string };
    }
  | { type: "update_customer"; customer: Customer }
  | { type: "delete_customer"; customer: Customer }
  | {
      type: "add_finance";
      input: { date: string; type: FinanceType; category: string; description: string; amount: number };
    }
  | { type: "delete_finance"; entry: FinanceEntry };

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [currentPage, setCurrentPage] = useState<AppPage>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [prefillCustomer, setPrefillCustomer] = useState<OrderPrefill | null>(null);

  const [dbInfo, setDbInfo] = useState<SheetDatabaseInfo | null>(null);
  const [dbLoading, setDbLoading] = useState(false);
  const [dbError, setDbError] = useState("");
  const [needsDbSetup, setNeedsDbSetup] = useState(false);
  const [sheetUrlInput, setSheetUrlInput] = useState("");
  const [setupError, setSetupError] = useState("");

  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderFormError, setOrderFormError] = useState("");
  const [orderFormSuccess, setOrderFormSuccess] = useState("");

  const [editingPrice, setEditingPrice] = useState<ProductItem | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const handleAuthExpired = useCallback((message?: string) => {
    clearAccessToken();
    setToken(null);
    setNeedsAuth(true);
    setDbInfo(null);
    setAuthNotice(
      message ?? "Sesi Google Anda telah berakhir. Silakan masuk kembali dengan Google untuk melanjutkan.",
    );
  }, []);

  const connectAndLoadDatabase = useCallback(
    async (activeToken: string, explicitSpreadsheetId?: string) => {
      setDbLoading(true);
      setDbError("");
      setSetupError("");
      try {
        let targetId = explicitSpreadsheetId ?? localStorage.getItem(SPREADSHEET_STORAGE_KEY);
        if (!targetId) {
          const existing = await findExistingDatabaseSpreadsheet(activeToken);
          targetId = existing?.id ?? null;
        }

        if (!targetId) {
          setDbInfo(null);
          setNeedsDbSetup(true);
          return;
        }

        const loaded = await loadSpreadsheetDatabase(activeToken, targetId);
        localStorage.setItem(SPREADSHEET_STORAGE_KEY, loaded.spreadsheetId);
        setDbInfo(loaded);
        setNeedsDbSetup(false);
      } catch (err) {
        if (err instanceof SheetsAuthError) {
          handleAuthExpired(err.message);
          return;
        }
        if (err instanceof SheetsApiError && err.status === 404) {
          localStorage.removeItem(SPREADSHEET_STORAGE_KEY);
          setDbInfo(null);
          setNeedsDbSetup(true);
          setSetupError("Spreadsheet sebelumnya tidak ditemukan. Silakan buat database baru atau hubungkan ulang.");
          return;
        }
        setDbError(
          err instanceof Error
            ? err.message
            : "Belum bisa memuat database Google Sheets. Coba muat ulang.",
        );
      } finally {
        setDbLoading(false);
      }
    },
    [handleAuthExpired],
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        void connectAndLoadDatabase(accessToken);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      },
    );
    return unsubscribe;
  }, [connectAndLoadDatabase]);

  async function handleLogin() {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
      await connectAndLoadDatabase(result.accessToken);
    } catch (err) {
      setAuthNotice(
        err instanceof Error && err.message
          ? err.message
          : "Proses masuk Google dibatalkan atau diblokir pop-up. Izinkan pop-up dan coba lagi.",
      );
    } finally {
      setIsLoggingIn(false);
    }
  }

  async function handleLogout() {
    await logout();
    setUser(null);
    setToken(null);
    setDbInfo(null);
    setNeedsDbSetup(false);
    setNeedsAuth(true);
    setAuthNotice(null);
  }

  async function reloadAll() {
    const activeToken = token ?? getAccessToken();
    if (!activeToken || !dbInfo) return;
    await connectAndLoadDatabase(activeToken, dbInfo.spreadsheetId);
  }

  function handleNavigate(page: AppPage) {
    setCurrentPage(page);
    setMobileMenuOpen(false);
    setOrderFormError("");
    setOrderFormSuccess("");
  }

  function handleConnectExistingSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSetupError("");
    const parsedId = extractSpreadsheetId(sheetUrlInput);
    if (!parsedId) {
      setSetupError("Masukkan link Google Sheets atau Spreadsheet ID yang valid.");
      return;
    }
    setPendingAction({ type: "connect_existing", spreadsheetId: parsedId });
  }

  async function executePendingAction() {
    if (!pendingAction) return;
    const activeToken = token ?? getAccessToken();
    if (!activeToken) {
      setPendingAction(null);
      handleAuthExpired();
      return;
    }

    setConfirmBusy(true);
    try {
      if (pendingAction.type === "create_db") {
        const created = await createDatabaseSpreadsheet(activeToken);
        localStorage.setItem(SPREADSHEET_STORAGE_KEY, created.spreadsheetId);
        setDbInfo(created);
        setNeedsDbSetup(false);
      } else if (pendingAction.type === "connect_existing") {
        const connected = await ensureDatabaseTabs(activeToken, pendingAction.spreadsheetId);
        localStorage.setItem(SPREADSHEET_STORAGE_KEY, connected.spreadsheetId);
        setDbInfo(connected);
        setNeedsDbSetup(false);
        setSheetUrlInput("");
      } else if (pendingAction.type === "sync_missing_tabs" && dbInfo) {
        const synced = await ensureDatabaseTabs(activeToken, dbInfo.spreadsheetId);
        setDbInfo(synced);
      } else if (pendingAction.type === "create_order" && dbInfo) {
        setSavingOrder(true);
        setOrderFormError("");
        setOrderFormSuccess("");
        const createdOrder = await appendOrderToSheet(
          activeToken,
          dbInfo.spreadsheetId,
          dbInfo.ordersSheetTitle,
          dbInfo.orders,
          pendingAction.input,
        );
        setDbInfo((prev) =>
          prev ? { ...prev, orders: [createdOrder, ...prev.orders] } : prev,
        );
        setOrderFormSuccess(
          createdOrder.freeGalons > 0
            ? `Siap! Pesanan ${createdOrder.name} (${createdOrder.quantity}× ${createdOrder.product} + ${createdOrder.freeGalons} Galon Gratis) sudah tersimpan di Google Sheet.`
            : `Siap! Pesanan ${createdOrder.product} × ${createdOrder.quantity} atas nama ${createdOrder.name} sudah tersimpan di Google Sheet.`,
        );
      } else if (pendingAction.type === "update_status" && dbInfo) {
        const { order, nextStatus } = pendingAction;
        setUpdatingId(order.id);
        await updateOrderStatusInSheet(
          activeToken,
          dbInfo.spreadsheetId,
          dbInfo.ordersSheetTitle,
          order.rowNumber,
          nextStatus,
        );
        setDbInfo((prev) =>
          prev
            ? {
                ...prev,
                orders: prev.orders.map((o) =>
                  o.id === order.id ? { ...o, status: nextStatus } : o,
                ),
              }
            : prev,
        );
      } else if (pendingAction.type === "delete_order" && dbInfo) {
        await deleteRowFromSheet(
          activeToken,
          dbInfo.spreadsheetId,
          dbInfo.ordersSheetTitle,
          pendingAction.order.rowNumber,
        );
        await connectAndLoadDatabase(activeToken, dbInfo.spreadsheetId);
      } else if (pendingAction.type === "update_price" && dbInfo) {
        await updateProductPriceInSheet(
          activeToken,
          dbInfo.spreadsheetId,
          dbInfo.productsSheetTitle,
          pendingAction.item,
        );
        setDbInfo((prev) =>
          prev
            ? {
                ...prev,
                products: prev.products.map((p) =>
                  p.rowNumber === pendingAction.item.rowNumber ? pendingAction.item : p,
                ),
              }
            : prev,
        );
      } else if (pendingAction.type === "add_product" && dbInfo) {
        const createdProd = await appendProductToSheet(
          activeToken,
          dbInfo.spreadsheetId,
          dbInfo.productsSheetTitle,
          dbInfo.products,
          pendingAction.input,
        );
        setDbInfo((prev) =>
          prev ? { ...prev, products: [...prev.products, createdProd] } : prev,
        );
      } else if (pendingAction.type === "add_customer" && dbInfo) {
        const ensured = dbInfo.missingTabs.includes("Pelanggan")
          ? await ensureDatabaseTabs(activeToken, dbInfo.spreadsheetId)
          : dbInfo;
        const createdCust = await appendCustomerToSheet(
          activeToken,
          ensured.spreadsheetId,
          ensured.customersSheetTitle,
          ensured.customers,
          pendingAction.input,
        );
        setDbInfo({ ...ensured, customers: [createdCust, ...ensured.customers] });
      } else if (pendingAction.type === "update_customer" && dbInfo) {
        await updateCustomerInSheet(
          activeToken,
          dbInfo.spreadsheetId,
          dbInfo.customersSheetTitle,
          pendingAction.customer,
        );
        setDbInfo((prev) =>
          prev
            ? {
                ...prev,
                customers: prev.customers.map((c) =>
                  c.id === pendingAction.customer.id ? pendingAction.customer : c,
                ),
              }
            : prev,
        );
      } else if (pendingAction.type === "delete_customer" && dbInfo) {
        await deleteRowFromSheet(
          activeToken,
          dbInfo.spreadsheetId,
          dbInfo.customersSheetTitle,
          pendingAction.customer.rowNumber,
        );
        await connectAndLoadDatabase(activeToken, dbInfo.spreadsheetId);
      } else if (pendingAction.type === "add_finance" && dbInfo) {
        const ensured = dbInfo.missingTabs.includes("Keuangan")
          ? await ensureDatabaseTabs(activeToken, dbInfo.spreadsheetId)
          : dbInfo;
        const createdFin = await appendFinanceToSheet(
          activeToken,
          ensured.spreadsheetId,
          ensured.financeSheetTitle,
          ensured.financeEntries,
          pendingAction.input,
        );
        setDbInfo({
          ...ensured,
          financeEntries: [createdFin, ...ensured.financeEntries],
        });
      } else if (pendingAction.type === "delete_finance" && dbInfo) {
        await deleteRowFromSheet(
          activeToken,
          dbInfo.spreadsheetId,
          dbInfo.financeSheetTitle,
          pendingAction.entry.rowNumber,
        );
        await connectAndLoadDatabase(activeToken, dbInfo.spreadsheetId);
      }

      setPendingAction(null);
    } catch (err) {
      setPendingAction(null);
      if (err instanceof SheetsAuthError) {
        handleAuthExpired(err.message);
        return;
      }
      const msg =
        err instanceof Error ? err.message : "Operasi Google Sheets gagal. Coba lagi.";
      if (pendingAction.type === "create_order") {
        setOrderFormError(msg);
      } else if (pendingAction.type === "connect_existing" || pendingAction.type === "create_db") {
        setSetupError(msg);
      } else {
        setDbError(msg);
      }
    } finally {
      setConfirmBusy(false);
      setSavingOrder(false);
      setUpdatingId(null);
    }
  }

  function renderConfirmModal() {
    if (!pendingAction) return null;

    if (pendingAction.type === "create_db") {
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title="Buat Database Google Sheet?"
          description={`Aplikasi akan membuat spreadsheet baru bernama "${DEFAULT_DATABASE_TITLE}" di Google Drive Anda dengan 4 tab: Pesanan, Produk_Harga, Pelanggan, dan Keuangan.`}
          details={[
            { label: "Nama File", value: DEFAULT_DATABASE_TITLE },
            { label: "Tab Data", value: "Pesanan, Produk_Harga, Pelanggan, Keuangan" },
          ]}
          confirmLabel="Ya, Buat Database"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    if (pendingAction.type === "connect_existing") {
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title="Hubungkan ke Google Sheet?"
          description="Aplikasi akan menghubungkan spreadsheet ini dan menambahkan tab yang belum tersedia tanpa menghapus data lama."
          details={[{ label: "Spreadsheet ID", value: pendingAction.spreadsheetId }]}
          confirmLabel="Ya, Hubungkan"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    if (pendingAction.type === "sync_missing_tabs") {
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title="Tambahkan Tab yang Kurang?"
          description={`Tab baru (${dbInfo?.missingTabs.join(", ")}) akan ditambahkan ke spreadsheet "${dbInfo?.title}" tanpa mengubah data pesanan atau harga yang sudah ada.`}
          confirmLabel="Tambahkan Tab"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    if (pendingAction.type === "create_order") {
      const { input } = pendingAction;
      const details = [
        { label: "Nama", value: input.name },
        { label: "Nomor HP", value: input.phone },
        { label: "Produk", value: input.quantity > 0 ? `${input.product} × ${input.quantity}` : "Klaim Promo 10+1" },
        ...(input.freeGalons > 0
          ? [{ label: "Galon Gratis", value: `+${input.freeGalons} galon (Promo 10+1)` }]
          : []),
        { label: "Total Bayar", value: formatRupiah(input.unitPrice * input.quantity) },
        { label: "Alamat", value: input.address },
      ];
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title="Simpan Pesanan ke Google Sheet?"
          description={`Pesanan baru akan ditambahkan ke tab "${dbInfo?.ordersSheetTitle ?? "Pesanan"}".`}
          details={details}
          confirmLabel="Simpan Pesanan"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    if (pendingAction.type === "update_status") {
      const { order, nextStatus } = pendingAction;
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title="Ubah Status Pesanan?"
          description={`Status pesanan baris ${order.rowNumber} di tab Pesanan akan diperbarui.`}
          details={[
            { label: "Pelanggan", value: order.name },
            { label: "Produk", value: `${order.product} × ${order.quantity}` },
            { label: "Status Baru", value: statusLabel[nextStatus] },
          ]}
          confirmLabel="Ya, Ubah Status"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    if (pendingAction.type === "delete_order") {
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title="Hapus Pesanan dari Google Sheet?"
          description="Baris pesanan ini akan dihapus secara permanen dari tab Pesanan."
          details={[
            { label: "Pelanggan", value: pendingAction.order.name },
            { label: "Produk", value: `${pendingAction.order.product} × ${pendingAction.order.quantity}` },
          ]}
          confirmLabel="Ya, Hapus"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    if (pendingAction.type === "update_price") {
      const { item, oldPrice } = pendingAction;
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title="Perbarui Harga di Google Sheet?"
          description={`Data produk pada tab Produk_Harga (baris ${item.rowNumber}) akan diperbarui.`}
          details={[
            { label: "Produk", value: item.name },
            { label: "Harga Lama", value: formatRupiah(oldPrice) },
            { label: "Harga Baru", value: `${formatRupiah(item.price)} (${item.unit})` },
          ]}
          confirmLabel="Ya, Perbarui"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    if (pendingAction.type === "add_product") {
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title="Tambah Produk ke Google Sheet?"
          description="Produk baru akan ditambahkan ke tab Produk_Harga."
          details={[
            { label: "Nama Produk", value: pendingAction.input.name },
            { label: "Harga", value: `${formatRupiah(pendingAction.input.price)} (${pendingAction.input.unit})` },
          ]}
          confirmLabel="Tambah Produk"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    if (pendingAction.type === "add_customer") {
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title="Simpan Pelanggan ke Google Sheet?"
          description="Data pelanggan baru akan ditambahkan ke tab Pelanggan."
          details={[
            { label: "Nama", value: pendingAction.input.name },
            { label: "Nomor HP", value: pendingAction.input.phone },
            { label: "Kategori", value: pendingAction.input.category },
            { label: "Alamat", value: pendingAction.input.address },
          ]}
          confirmLabel="Simpan Pelanggan"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    if (pendingAction.type === "update_customer") {
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title="Perbarui Data Pelanggan?"
          description={`Baris ${pendingAction.customer.rowNumber} pada tab Pelanggan akan diperbarui.`}
          details={[
            { label: "Nama", value: pendingAction.customer.name },
            { label: "Nomor HP", value: pendingAction.customer.phone },
          ]}
          confirmLabel="Simpan Perubahan"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    if (pendingAction.type === "delete_customer") {
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title="Hapus Data Pelanggan?"
          description="Data pelanggan ini akan dihapus dari tab Pelanggan di Google Sheet."
          details={[
            { label: "Nama", value: pendingAction.customer.name },
            { label: "Nomor HP", value: pendingAction.customer.phone },
          ]}
          confirmLabel="Ya, Hapus"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    if (pendingAction.type === "add_finance") {
      const { input } = pendingAction;
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title={`Catat ${input.type} ke Google Sheet?`}
          description="Transaksi keuangan akan ditambahkan ke tab Keuangan."
          details={[
            { label: "Tanggal", value: input.date },
            { label: "Tipe", value: input.type },
            { label: "Kategori", value: input.category },
            { label: "Keterangan", value: input.description },
            { label: "Nominal", value: formatRupiah(input.amount) },
          ]}
          confirmLabel="Simpan Transaksi"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    if (pendingAction.type === "delete_finance") {
      return (
        <ConfirmModal
          open
          busy={confirmBusy}
          title="Hapus Catatan Kas?"
          description="Baris transaksi ini akan dihapus permanen dari tab Keuangan di Google Sheet."
          details={[
            { label: "Keterangan", value: pendingAction.entry.description },
            { label: "Nominal", value: formatRupiah(pendingAction.entry.amount) },
          ]}
          confirmLabel="Ya, Hapus"
          onCancel={() => setPendingAction(null)}
          onConfirm={executePendingAction}
        />
      );
    }

    return null;
  }

  // 1. Checking auth gate
  if (isCheckingAuth) {
    return (
      <div className="grid min-h-dvh place-items-center bg-slate-50 px-4">
        <div className="text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-slate-900 text-sky-400">
            <Droplets size={24} />
          </span>
          <p className="font-display mt-4 text-lg font-bold tracking-tight text-slate-900">DEPO AIR EMKA</p>
          <p className="mt-1 text-xs font-medium text-slate-500">Memeriksa sesi Google…</p>
        </div>
      </div>
    );
  }

  // 2. Modern Architectural Signed-Out Screen
  if (needsAuth) {
    return (
      <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              DEPO AIR EMKA
            </span>
            <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
              Operasional Depot & Pembukuan Google Sheets
            </span>
          </div>
        </header>

        <main className="mx-auto grid w-full max-w-7xl flex-1 items-stretch gap-8 px-6 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:py-16">
          <div className="flex flex-col justify-center">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-600">
              Sistem Manajemen Depo Air Isi Ulang
            </p>
            <h1 className="font-display mt-3 max-w-xl text-balance text-4xl font-extrabold leading-[1.08] tracking-tight text-slate-900 sm:text-5xl">
              Operasional depot rapi, laporan kas selalu akurat.
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600">
              Kelola antrean pesanan galon, database pelanggan langganan, katalog harga, dan laporan keuangan harian,
              mingguan, hingga bulanan yang tersimpan otomatis di <strong className="font-semibold text-slate-900">Google Sheets</strong>.
            </p>

            <div className="mt-8 max-w-md rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900">Masuk untuk Memulai</h2>
                <FileSpreadsheet size={18} className="text-sky-600" />
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                Hubungkan akun Google Anda untuk membuat atau membuka file spreadsheet{" "}
                <span className="font-semibold text-slate-700">{DEFAULT_DATABASE_TITLE}</span>.
              </p>

              {authNotice && (
                <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {authNotice}
                </p>
              )}

              <div className="mt-5">
                <button
                  type="button"
                  disabled={isLoggingIn}
                  onClick={handleLogin}
                  className="gsi-material-button w-full"
                >
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: "block" }}>
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isLoggingIn ? "Menghubungkan…" : "Sign in with Google"}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          </div>

          <div className="relative min-h-[320px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
            {!heroImgFailed ? (
              <img
                src={HERO_STUDIO_IMAGE}
                alt="Dispenser dan wadah air minum murni Depo Air EMKA"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-sky-950 to-slate-900 p-8 text-center text-white">
                <Droplets size={48} className="text-sky-400" />
                <p className="font-display mt-4 text-xl font-bold">DEPO AIR EMKA</p>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                Terintegrasi Google Sheets
              </p>
              <p className="font-display mt-1.5 text-xl font-bold leading-snug">
                Pesanan, Data Pelanggan, Daftar Harga & Laporan Keuangan dalam 4 Tab Tersusun.
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // 3. Initial database connection / setup screen
  if (!dbInfo) {
    return (
      <div className="min-h-dvh bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-6 py-4">
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              DEPO AIR EMKA
            </span>
            <div className="flex items-center gap-4">
              {user?.email && <span className="hidden text-xs font-medium text-slate-500 sm:inline">{user.email}</span>}
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <LogOut size={14} /> Keluar
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-2xl px-6 py-14">
          {dbLoading && !needsDbSetup ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8">
              <div className="flex items-center gap-3">
                <RefreshCw size={20} className="animate-spin text-sky-600" />
                <h2 className="font-display text-xl font-bold">Menyiapkan Google Sheets…</h2>
              </div>
              <p className="mt-2 text-sm text-slate-500">
                Memeriksa database spreadsheet "{DEFAULT_DATABASE_TITLE}" di Google Drive Anda.
              </p>
              <div className="mt-6 space-y-3">
                <div className="h-11 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-11 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-11 animate-pulse rounded-lg bg-slate-100" />
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
              <p className="text-xs font-bold uppercase tracking-wider text-sky-600">
                Setup Database Google Sheets
              </p>
              <h2 className="font-display mt-2 text-2xl font-extrabold text-slate-900">
                Siapkan Database DEPO AIR EMKA
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Buat spreadsheet baru bernama <strong className="text-slate-900">{DEFAULT_DATABASE_TITLE}</strong>{" "}
                dengan 4 tab terstruktur: Pesanan, Produk_Harga, Pelanggan, dan Keuangan.
              </p>

              {(dbError || setupError) && (
                <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                  {setupError || dbError}
                </p>
              )}

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setPendingAction({ type: "create_db" })}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700"
                >
                  <FileSpreadsheet size={17} /> Buat Database Google Sheet Baru
                </button>
                {dbError && (
                  <button
                    type="button"
                    onClick={() => token && void connectAndLoadDatabase(token)}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Coba Muat Ulang
                  </button>
                )}
              </div>

              <div className="mt-8 border-t border-slate-200 pt-6">
                <p className="text-sm font-semibold text-slate-900">Hubungkan Spreadsheet yang Sudah Ada</p>
                <p className="mt-1 text-xs text-slate-500">
                  Tempel link atau ID Google Spreadsheet untuk digunakan sebagai database.
                </p>
                <form onSubmit={handleConnectExistingSubmit} className="mt-3 flex flex-col gap-2.5 sm:flex-row">
                  <input
                    value={sheetUrlInput}
                    onChange={(e) => setSheetUrlInput(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-sky-600 focus:bg-white"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                  >
                    Hubungkan Sheet
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>

        {renderConfirmModal()}
      </div>
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.key === currentPage) ?? NAV_ITEMS[0];
  const activeOrdersCount = dbInfo.orders.filter((o) => o.status !== "selesai").length;

  return (
    <div className="flex min-h-dvh bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Obsidian Navy Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col bg-[#0B1324] text-slate-300 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-500 text-white">
              <Droplets size={17} />
            </span>
            <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
              DEPO AIR EMKA
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Tutup menu"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-4 pt-5 pb-2">
          <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Menu Utama
          </p>
        </div>

        <nav className="flex-1 space-y-1 px-3" aria-label="Menu utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentPage === item.key;
            const badgeCount =
              item.key === "orders"
                ? activeOrdersCount
                : item.key === "customers"
                  ? dbInfo.customers.length
                  : null;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavigate(item.key)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium whitespace-nowrap ${
                  active
                    ? "bg-sky-600 font-semibold text-white"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon size={17} />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof badgeCount === "number" && badgeCount > 0 && (
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      active ? "text-sky-100" : "text-slate-400"
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="mb-3 truncate text-xs font-medium text-slate-400" title={user?.email ?? ""}>
            {user?.email ?? "Akun Google"}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white"
          >
            <LogOut size={14} /> Keluar
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <Menu size={18} />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden font-medium text-slate-400 sm:inline whitespace-nowrap">
                DEPO AIR EMKA
              </span>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                {currentNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={reloadAll}
              disabled={dbLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw size={13} className={dbLoading ? "animate-spin" : ""} />
              <span className="hidden sm:inline">Sinkronkan</span>
            </button>
            <a
              href={dbInfo.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet size={13} />
              <span>Buka Sheet</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {dbError && (
            <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              <span>{dbError}</span>
              <button
                type="button"
                onClick={reloadAll}
                className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {dbInfo.missingTabs.length > 0 && currentPage === "dashboard" && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
              <div>
                <p className="font-semibold text-amber-950">
                  Spreadsheet "{dbInfo.title}" belum memiliki tab {dbInfo.missingTabs.join(" & ")}
                </p>
                <p className="text-xs text-amber-800">
                  Tambahkan tab tersebut otomatis agar fitur Data Pelanggan dan Laporan Keuangan tersimpan penuh.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingAction({ type: "sync_missing_tabs" })}
                className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap"
              >
                Lengkapi Tab Database
              </button>
            </div>
          )}

          {currentPage === "dashboard" && (
            <DashboardView
              orders={dbInfo.orders}
              products={dbInfo.products}
              customers={dbInfo.customers}
              financeEntries={dbInfo.financeEntries}
              onNavigate={handleNavigate}
              onUpdateStatus={(order, nextStatus) =>
                setPendingAction({ type: "update_status", order, nextStatus })
              }
            />
          )}

          {currentPage === "orders" && (
            <OrdersView
              orders={dbInfo.orders}
              products={dbInfo.products}
              customers={dbInfo.customers}
              prefillCustomer={prefillCustomer}
              onClearPrefill={() => setPrefillCustomer(null)}
              loading={dbLoading}
              saving={savingOrder}
              updatingId={updatingId}
              formError={orderFormError}
              formSuccess={orderFormSuccess}
              onSubmitOrder={(input) => setPendingAction({ type: "create_order", input })}
              onUpdateStatus={(order, nextStatus) =>
                setPendingAction({ type: "update_status", order, nextStatus })
              }
              onDeleteOrder={(order) => setPendingAction({ type: "delete_order", order })}
              onReload={reloadAll}
            />
          )}

          {currentPage === "customers" && (
            <CustomersView
              customers={dbInfo.customers}
              orders={dbInfo.orders}
              hasCustomersTab={!dbInfo.missingTabs.includes("Pelanggan")}
              onAddCustomer={(input) => setPendingAction({ type: "add_customer", input })}
              onEditCustomer={(customer) => setPendingAction({ type: "update_customer", customer })}
              onDeleteCustomer={(customer) => setPendingAction({ type: "delete_customer", customer })}
              onQuickOrder={(prefill) => {
                setPrefillCustomer(prefill);
                handleNavigate("orders");
              }}
              onSetupMissingTabs={() => setPendingAction({ type: "sync_missing_tabs" })}
            />
          )}

          {currentPage === "products" && (
            <ProductsView
              products={dbInfo.products}
              onEditPrice={(item) => setEditingPrice(item)}
              onAddProduct={(input) => setPendingAction({ type: "add_product", input })}
              onOrderProduct={() => handleNavigate("orders")}
            />
          )}

          {currentPage === "finance" && (
            <FinanceView
              orders={dbInfo.orders}
              financeEntries={dbInfo.financeEntries}
              hasFinanceTab={!dbInfo.missingTabs.includes("Keuangan")}
              onAddFinanceEntry={(input) => setPendingAction({ type: "add_finance", input })}
              onDeleteFinanceEntry={(entry) => setPendingAction({ type: "delete_finance", entry })}
              onSetupMissingTabs={() => setPendingAction({ type: "sync_missing_tabs" })}
            />
          )}

          {currentPage === "settings" && (
            <SettingsView
              dbInfo={dbInfo}
              userEmail={user?.email ?? null}
              onSyncTabs={() => setPendingAction({ type: "sync_missing_tabs" })}
              onConnectExisting={(spreadsheetId) =>
                setPendingAction({ type: "connect_existing", spreadsheetId })
              }
              onCreateNewDb={() => setPendingAction({ type: "create_db" })}
              onReload={reloadAll}
            />
          )}
        </main>
      </div>

      <PriceEditModal
        item={editingPrice}
        onClose={() => setEditingPrice(null)}
        onProceedConfirm={(updatedItem) => {
          const oldPrice = editingPrice?.price ?? updatedItem.price;
          setEditingPrice(null);
          setPendingAction({ type: "update_price", item: updatedItem, oldPrice });
        }}
      />
      {renderConfirmModal()}
    </div>
  );
}
