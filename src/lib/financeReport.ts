import type { FinanceEntry, Order } from "./googleSheets";

export type ReportPeriod = "harian" | "mingguan" | "bulanan" | "tahunan";

export type UnifiedLedgerRow = {
  key: string;
  date: string; // YYYY-MM-DD
  timestamp: string;
  source: "Pesanan" | "Manual";
  type: "Pemasukan" | "Pengeluaran";
  category: string;
  description: string;
  amount: number;
  statusLabel?: string;
  manualEntry?: FinanceEntry;
};

export type BucketSummary = {
  bucketKey: string;
  label: string;
  orderIncome: number;
  otherIncome: number;
  expense: number;
  net: number;
  orderCount: number;
};

export function toLocalDateKey(isoOrDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getTodayDateKey(): string {
  return toLocalDateKey(new Date().toISOString());
}

export function getCurrentMonthKey(): string {
  return getTodayDateKey().slice(0, 7);
}

export function getCurrentYearKey(): string {
  return getTodayDateKey().slice(0, 4);
}

export function getStartOfIsoWeek(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const dayOfWeek = dt.getDay();
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  dt.setDate(dt.getDate() + diffToMon);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export function formatDateId(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dt);
}

export function formatShortDay(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
  }).format(dt);
}

export function formatMonthId(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, 1);
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(dt);
}

const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export function buildUnifiedLedger(
  orders: Order[],
  financeEntries: FinanceEntry[],
  onlyCompletedOrders: boolean,
): UnifiedLedgerRow[] {
  const rows: UnifiedLedgerRow[] = [];

  for (const order of orders) {
    if (onlyCompletedOrders && order.status !== "selesai") continue;
    const date = toLocalDateKey(order.createdAt);
    const freeTag = order.freeGalons > 0 ? ` + ${order.freeGalons} Gratis` : "";
    rows.push({
      key: `order-${order.id}-${order.rowNumber}`,
      date,
      timestamp: order.createdAt,
      source: "Pesanan",
      type: "Pemasukan",
      category: order.product,
      description: `${order.name} (${order.quantity}× ${order.product}${freeTag})`,
      amount: order.total,
      statusLabel:
        order.status === "baru"
          ? "Baru masuk"
          : order.status === "diproses"
            ? "Diproses"
            : "Selesai",
    });
  }

  for (const entry of financeEntries) {
    rows.push({
      key: `fin-${entry.id}-${entry.rowNumber}`,
      date: toLocalDateKey(entry.date),
      timestamp: entry.createdAt,
      source: "Manual",
      type: entry.type,
      category: entry.category,
      description: entry.description || entry.category,
      amount: entry.amount,
      manualEntry: entry,
    });
  }

  rows.sort((a, b) => (a.date === b.date ? (a.timestamp < b.timestamp ? 1 : -1) : a.date < b.date ? 1 : -1));
  return rows;
}

export function computePeriodBreakdown(
  ledger: UnifiedLedgerRow[],
  period: ReportPeriod,
  selectedDate: string,
  selectedMonth: string,
  selectedYear: string = getCurrentYearKey(),
): {
  periodLabel: string;
  filteredRows: UnifiedLedgerRow[];
  buckets: BucketSummary[];
  orderIncome: number;
  otherIncome: number;
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
  orderCount: number;
} {
  let filteredRows: UnifiedLedgerRow[] = [];
  let periodLabel = "";
  const bucketsMap = new Map<string, BucketSummary>();

  if (period === "harian") {
    periodLabel = `Laporan Harian · ${formatDateId(selectedDate)}`;
    filteredRows = ledger.filter((r) => r.date === selectedDate);
    for (let i = 6; i >= 0; i--) {
      const k = addDays(selectedDate, -i);
      bucketsMap.set(k, {
        bucketKey: k,
        label: formatShortDay(k),
        orderIncome: 0,
        otherIncome: 0,
        expense: 0,
        net: 0,
        orderCount: 0,
      });
    }
    for (const row of ledger) {
      const b = bucketsMap.get(row.date);
      if (!b) continue;
      if (row.type === "Pemasukan") {
        if (row.source === "Pesanan") {
          b.orderIncome += row.amount;
          b.orderCount += 1;
        } else {
          b.otherIncome += row.amount;
        }
      } else {
        b.expense += row.amount;
      }
      b.net = b.orderIncome + b.otherIncome - b.expense;
    }
  } else if (period === "mingguan") {
    const weekStart = getStartOfIsoWeek(selectedDate);
    const weekEnd = addDays(weekStart, 6);
    periodLabel = `Laporan Mingguan · ${formatShortDay(weekStart)} – ${formatDateId(weekEnd)}`;
    filteredRows = ledger.filter((r) => r.date >= weekStart && r.date <= weekEnd);

    for (let i = 0; i < 7; i++) {
      const k = addDays(weekStart, i);
      bucketsMap.set(k, {
        bucketKey: k,
        label: formatShortDay(k),
        orderIncome: 0,
        otherIncome: 0,
        expense: 0,
        net: 0,
        orderCount: 0,
      });
    }
    for (const row of filteredRows) {
      const b = bucketsMap.get(row.date);
      if (!b) continue;
      if (row.type === "Pemasukan") {
        if (row.source === "Pesanan") {
          b.orderIncome += row.amount;
          b.orderCount += 1;
        } else {
          b.otherIncome += row.amount;
        }
      } else {
        b.expense += row.amount;
      }
      b.net = b.orderIncome + b.otherIncome - b.expense;
    }
  } else if (period === "bulanan") {
    periodLabel = `Laporan Bulanan · ${formatMonthId(selectedMonth)}`;
    filteredRows = ledger.filter((r) => r.date.startsWith(selectedMonth));

    for (let w = 1; w <= 5; w++) {
      const k = `W${w}`;
      bucketsMap.set(k, {
        bucketKey: k,
        label: `Minggu ${w}`,
        orderIncome: 0,
        otherIncome: 0,
        expense: 0,
        net: 0,
        orderCount: 0,
      });
    }
    for (const row of filteredRows) {
      const dayNum = Number(row.date.slice(8, 10)) || 1;
      const weekIdx = Math.min(5, Math.ceil(dayNum / 7));
      const b = bucketsMap.get(`W${weekIdx}`)!;
      if (row.type === "Pemasukan") {
        if (row.source === "Pesanan") {
          b.orderIncome += row.amount;
          b.orderCount += 1;
        } else {
          b.otherIncome += row.amount;
        }
      } else {
        b.expense += row.amount;
      }
      b.net = b.orderIncome + b.otherIncome - b.expense;
    }
  } else {
    periodLabel = `Laporan Tahunan · Tahun ${selectedYear}`;
    filteredRows = ledger.filter((r) => r.date.startsWith(selectedYear));

    for (let m = 1; m <= 12; m++) {
      const mm = String(m).padStart(2, "0");
      bucketsMap.set(mm, {
        bucketKey: mm,
        label: MONTH_SHORT_NAMES[m - 1]!,
        orderIncome: 0,
        otherIncome: 0,
        expense: 0,
        net: 0,
        orderCount: 0,
      });
    }
    for (const row of filteredRows) {
      const mm = row.date.slice(5, 7);
      const b = bucketsMap.get(mm);
      if (!b) continue;
      if (row.type === "Pemasukan") {
        if (row.source === "Pesanan") {
          b.orderIncome += row.amount;
          b.orderCount += 1;
        } else {
          b.otherIncome += row.amount;
        }
      } else {
        b.expense += row.amount;
      }
      b.net = b.orderIncome + b.otherIncome - b.expense;
    }
  }

  let orderIncome = 0;
  let otherIncome = 0;
  let totalExpense = 0;
  let orderCount = 0;

  for (const row of filteredRows) {
    if (row.type === "Pemasukan") {
      if (row.source === "Pesanan") {
        orderIncome += row.amount;
        orderCount += 1;
      } else {
        otherIncome += row.amount;
      }
    } else {
      totalExpense += row.amount;
    }
  }

  const totalIncome = orderIncome + otherIncome;
  return {
    periodLabel,
    filteredRows,
    buckets: Array.from(bucketsMap.values()),
    orderIncome,
    otherIncome,
    totalIncome,
    totalExpense,
    netProfit: totalIncome - totalExpense,
    orderCount,
  };
}

export function downloadCsvReport(filename: string, rows: UnifiedLedgerRow[]) {
  const header = ["Tanggal", "Sumber", "Tipe", "Kategori", "Keterangan", "Nominal (Rp)", "Status"];
  const escapeCell = (val: string | number) => {
    const str = String(val ?? "").replace(/"/g, '""');
    return `"${str}"`;
  };
  const lines = [
    header.map(escapeCell).join(","),
    ...rows.map((r) =>
      [
        r.date,
        r.source,
        r.type,
        r.category,
        r.description,
        r.type === "Pengeluaran" ? -r.amount : r.amount,
        r.statusLabel ?? "Tercatat",
      ]
        .map(escapeCell)
        .join(","),
    ),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
