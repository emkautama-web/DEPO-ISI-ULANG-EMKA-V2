import { PRODUCTS, type ProductName } from "../shared";

export type OrderStatus = "baru" | "diproses" | "selesai";
export type CustomerCategory = "Rumah Tangga" | "Warung" | "Kantor" | "Acara";
export type FinanceType = "Pemasukan" | "Pengeluaran";

export type Order = {
  id: number;
  rowNumber: number;
  name: string;
  phone: string;
  address: string;
  product: string;
  quantity: number;
  freeGalons: number;
  total: number;
  note: string;
  status: OrderStatus;
  createdAt: string;
};

export type ProductItem = {
  rowNumber: number;
  name: ProductName | string;
  price: number;
  unit: string;
  desc: string;
};

export type Customer = {
  id: number;
  rowNumber: number;
  name: string;
  phone: string;
  address: string;
  category: CustomerCategory | string;
  note: string;
  createdAt: string;
};

export type FinanceEntry = {
  id: number;
  rowNumber: number;
  date: string; // YYYY-MM-DD
  type: FinanceType;
  category: string;
  description: string;
  amount: number;
  createdAt: string;
};

export type SheetDatabaseInfo = {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  ordersSheetTitle: string;
  productsSheetTitle: string;
  customersSheetTitle: string;
  financeSheetTitle: string;
  missingTabs: string[];
  orders: Order[];
  products: ProductItem[];
  customers: Customer[];
  financeEntries: FinanceEntry[];
};

export const DEFAULT_DATABASE_TITLE = "Database DEPO AIR EMKA";
export const ORDERS_TAB_NAME = "Pesanan";
export const PRODUCTS_TAB_NAME = "Produk_Harga";
export const CUSTOMERS_TAB_NAME = "Pelanggan";
export const FINANCE_TAB_NAME = "Keuangan";

export const CUSTOMER_CATEGORIES: CustomerCategory[] = [
  "Rumah Tangga",
  "Warung",
  "Kantor",
  "Acara",
];

export const EXPENSE_CATEGORIES = [
  "Tutup & Segel Galon",
  "Galon Kosong Baru",
  "Listrik & Filter Air",
  "BBM & Antar Galon",
  "Gaji Karyawan",
  "Operasional Lainnya",
];

export const INCOME_CATEGORIES = [
  "Penjualan Langsung",
  "Setoran Agen",
  "Pemasukan Lainnya",
];

export const DEFAULT_PRODUCTS: Array<Omit<ProductItem, "rowNumber">> = [
  {
    name: PRODUCTS[0],
    price: 6000,
    unit: "per galon",
    desc: "Tukar galon kosongmu, pulang bawa yang penuh.",
  },
  {
    name: PRODUCTS[1],
    price: 55000,
    unit: "per galon",
    desc: "Untuk pelanggan baru yang belum punya galon.",
  },
  {
    name: PRODUCTS[2],
    price: 22000,
    unit: "per dus",
    desc: "Pas untuk acara, rapat, dan pengajian.",
  },
  {
    name: PRODUCTS[3],
    price: 38000,
    unit: "per dus",
    desc: "Praktis dibawa, dinginnya awet.",
  },
  {
    name: PRODUCTS[4],
    price: 42000,
    unit: "per dus",
    desc: "Stok kulkas rumah dan kantor.",
  },
];

export class SheetsAuthError extends Error {
  constructor(message = "Sesi akses Google berakhir. Silakan masuk ulang dengan Google.") {
    super(message);
    this.name = "SheetsAuthError";
  }
}

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "SheetsApiError";
    this.status = status;
  }
}

async function googleFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new SheetsAuthError();
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const apiMessage =
      data && typeof data === "object" && "error" in data && data.error && typeof data.error.message === "string"
        ? data.error.message
        : `Permintaan Google API gagal (${res.status}).`;
    throw new SheetsApiError(apiMessage, res.status);
  }
  return data as T;
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match?.[1]) return match[1];
  if (/^[a-zA-Z0-9-_]{15,}$/.test(trimmed)) return trimmed;
  return null;
}

export function formatRupiah(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}Rp ${Math.abs(Math.round(amount)).toLocaleString("id-ID")}`;
}

export function formatShortRupiah(amount: number): string {
  if (amount >= 1_000_000) {
    const jt = (amount / 1_000_000).toFixed(1).replace(/\.0$/, "");
    return `Rp ${jt} jt`;
  }
  if (amount >= 1000 && amount % 1000 === 0) {
    return `Rp ${amount / 1000} rb`;
  }
  return formatRupiah(amount);
}

type DriveFilesResponse = {
  files?: Array<{ id: string; name: string }>;
};

export async function findExistingDatabaseSpreadsheet(
  token: string,
): Promise<{ id: string; name: string } | null> {
  const q = encodeURIComponent(
    `name = '${DEFAULT_DATABASE_TITLE}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`,
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&orderBy=modifiedTime%20desc&pageSize=5`;
  const data = await googleFetch<DriveFilesResponse>(url, token);
  const first = data.files?.[0];
  return first ? { id: first.id, name: first.name } : null;
}

type SpreadsheetMetadata = {
  spreadsheetId: string;
  spreadsheetUrl: string;
  properties?: { title?: string };
  sheets?: Array<{
    properties?: { sheetId?: number; title?: string };
  }>;
};

async function styleHeaderRows(token: string, spreadsheetId: string, sheetIds: number[]) {
  if (sheetIds.length === 0) return;
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
    token,
    {
      method: "POST",
      body: JSON.stringify({
        requests: sheetIds.map((sheetId) => ({
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.024, green: 0.165, blue: 0.302 },
                textFormat: {
                  foregroundColor: { red: 1, green: 1, blue: 1 },
                  bold: true,
                },
              },
            },
            fields: "userEnteredFormat(backgroundColor,textFormat)",
          },
        })),
      }),
    },
  ).catch(() => {});
}

export async function createDatabaseSpreadsheet(token: string): Promise<SheetDatabaseInfo> {
  const created = await googleFetch<SpreadsheetMetadata>(
    "https://sheets.googleapis.com/v4/spreadsheets",
    token,
    {
      method: "POST",
      body: JSON.stringify({
        properties: {
          title: DEFAULT_DATABASE_TITLE,
          locale: "id_ID",
        },
        sheets: [
          { properties: { title: ORDERS_TAB_NAME, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: PRODUCTS_TAB_NAME, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: CUSTOMERS_TAB_NAME, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: FINANCE_TAB_NAME, gridProperties: { frozenRowCount: 1 } } },
        ],
      }),
    },
  );

  const spreadsheetId = created.spreadsheetId;
  const sheetIds = (created.sheets ?? [])
    .map((s) => s.properties?.sheetId)
    .filter((id): id is number => typeof id === "number");

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    token,
    {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "USER_ENTERED",
        data: [
          {
            range: `${ORDERS_TAB_NAME}!A1:K1`,
            values: [["ID", "Waktu", "Nama", "Nomor HP", "Produk", "Jumlah", "Total", "Alamat", "Catatan", "Status", "Galon Gratis"]],
          },
          {
            range: `${PRODUCTS_TAB_NAME}!A1:D6`,
            values: [
              ["Produk", "Harga", "Satuan", "Deskripsi"],
              ...DEFAULT_PRODUCTS.map((p) => [p.name, p.price, p.unit, p.desc]),
            ],
          },
          {
            range: `${CUSTOMERS_TAB_NAME}!A1:G1`,
            values: [["ID", "Nama", "Nomor HP", "Alamat", "Kategori", "Catatan", "Terdaftar"]],
          },
          {
            range: `${FINANCE_TAB_NAME}!A1:G1`,
            values: [["ID", "Tanggal", "Tipe", "Kategori", "Keterangan", "Nominal", "Dicatat Pada"]],
          },
        ],
      }),
    },
  );

  await styleHeaderRows(token, spreadsheetId, sheetIds);
  return loadSpreadsheetDatabase(token, spreadsheetId);
}

export async function ensureDatabaseTabs(
  token: string,
  spreadsheetId: string,
): Promise<SheetDatabaseInfo> {
  const meta = await googleFetch<SpreadsheetMetadata>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties`,
    token,
  );

  const existingTitles = new Set((meta.sheets ?? []).map((s) => s.properties?.title ?? ""));
  const tabsToCreate = [
    ORDERS_TAB_NAME,
    PRODUCTS_TAB_NAME,
    CUSTOMERS_TAB_NAME,
    FINANCE_TAB_NAME,
  ].filter((t) => !existingTitles.has(t));

  let createdIds: number[] = [];
  if (tabsToCreate.length > 0) {
    const batchRes = await googleFetch<{
      replies?: Array<{ addSheet?: { properties?: { sheetId?: number } } }>;
    }>(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, token, {
      method: "POST",
      body: JSON.stringify({
        requests: tabsToCreate.map((title) => ({
          addSheet: {
            properties: { title, gridProperties: { frozenRowCount: 1 } },
          },
        })),
      }),
    });
    createdIds = (batchRes.replies ?? [])
      .map((r) => r.addSheet?.properties?.sheetId)
      .filter((id): id is number => typeof id === "number");
  }

  const batchData: Array<{ range: string; values: unknown[][] }> = [];
  if (!existingTitles.has(ORDERS_TAB_NAME)) {
    batchData.push({
      range: `${ORDERS_TAB_NAME}!A1:K1`,
      values: [["ID", "Waktu", "Nama", "Nomor HP", "Produk", "Jumlah", "Total", "Alamat", "Catatan", "Status", "Galon Gratis"]],
    });
  } else {
    const kHeaderRes = await googleFetch<{ values?: string[][] }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(quoteSheetRange(ORDERS_TAB_NAME, "K1"))}`,
      token,
    ).catch(() => null);
    if (!kHeaderRes?.values?.[0]?.[0]?.trim()) {
      batchData.push({
        range: `${ORDERS_TAB_NAME}!K1`,
        values: [["Galon Gratis"]],
      });
    }
  }
  if (!existingTitles.has(PRODUCTS_TAB_NAME)) {
    batchData.push({
      range: `${PRODUCTS_TAB_NAME}!A1:D6`,
      values: [
        ["Produk", "Harga", "Satuan", "Deskripsi"],
        ...DEFAULT_PRODUCTS.map((p) => [p.name, p.price, p.unit, p.desc]),
      ],
    });
  }
  if (!existingTitles.has(CUSTOMERS_TAB_NAME)) {
    batchData.push({
      range: `${CUSTOMERS_TAB_NAME}!A1:G1`,
      values: [["ID", "Nama", "Nomor HP", "Alamat", "Kategori", "Catatan", "Terdaftar"]],
    });
  }
  if (!existingTitles.has(FINANCE_TAB_NAME)) {
    batchData.push({
      range: `${FINANCE_TAB_NAME}!A1:G1`,
      values: [["ID", "Tanggal", "Tipe", "Kategori", "Keterangan", "Nominal", "Dicatat Pada"]],
    });
  }

  if (batchData.length > 0) {
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
      token,
      {
        method: "POST",
        body: JSON.stringify({
          valueInputOption: "USER_ENTERED",
          data: batchData,
        }),
      },
    );
    await styleHeaderRows(token, spreadsheetId, createdIds);
  }

  return loadSpreadsheetDatabase(token, spreadsheetId);
}

type BatchGetResponse = {
  valueRanges?: Array<{
    range?: string;
    values?: string[][];
  }>;
};

function parseNumber(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const cleaned = Number(val.replace(/[^0-9.-]/g, ""));
    if (Number.isFinite(cleaned)) return cleaned;
  }
  return fallback;
}

function normalizeStatus(val: unknown): OrderStatus {
  const s = typeof val === "string" ? val.trim().toLowerCase() : "";
  if (s === "diproses") return "diproses";
  if (s === "selesai") return "selesai";
  return "baru";
}

function normalizeFinanceType(val: unknown): FinanceType {
  const s = typeof val === "string" ? val.trim().toLowerCase() : "";
  return s === "pemasukan" ? "Pemasukan" : "Pengeluaran";
}

function quoteSheetRange(sheetTitle: string, range: string): string {
  const escaped = sheetTitle.replace(/'/g, "''");
  return `'${escaped}'!${range}`;
}

export async function loadSpreadsheetDatabase(
  token: string,
  spreadsheetId: string,
): Promise<SheetDatabaseInfo> {
  const meta = await googleFetch<SpreadsheetMetadata>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties`,
    token,
  );

  const sheetTitles = (meta.sheets ?? [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  const ordersSheetTitle = sheetTitles.find((t) => t === ORDERS_TAB_NAME) ?? sheetTitles[0];
  const productsSheetTitle = sheetTitles.find((t) => t === PRODUCTS_TAB_NAME);
  const customersSheetTitle = sheetTitles.find((t) => t === CUSTOMERS_TAB_NAME);
  const financeSheetTitle = sheetTitles.find((t) => t === FINANCE_TAB_NAME);

  if (!ordersSheetTitle) {
    throw new SheetsApiError("Spreadsheet tidak memiliki tab sheet yang dapat dibaca.");
  }

  const missingTabs = [
    ORDERS_TAB_NAME,
    PRODUCTS_TAB_NAME,
    CUSTOMERS_TAB_NAME,
    FINANCE_TAB_NAME,
  ].filter((tab) => !sheetTitles.includes(tab));

  const rangeSpecs: Array<{ key: "orders" | "products" | "customers" | "finance"; range: string }> = [
    { key: "orders", range: quoteSheetRange(ordersSheetTitle, "A2:K") },
  ];
  if (productsSheetTitle) {
    rangeSpecs.push({ key: "products", range: quoteSheetRange(productsSheetTitle, "A2:D") });
  }
  if (customersSheetTitle) {
    rangeSpecs.push({ key: "customers", range: quoteSheetRange(customersSheetTitle, "A2:G") });
  }
  if (financeSheetTitle) {
    rangeSpecs.push({ key: "finance", range: quoteSheetRange(financeSheetTitle, "A2:G") });
  }

  const params = rangeSpecs.map((r) => `ranges=${encodeURIComponent(r.range)}`).join("&");
  const valuesRes = await googleFetch<BatchGetResponse>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${params}`,
    token,
  );

  const byKey: Record<string, string[][]> = {};
  rangeSpecs.forEach((spec, idx) => {
    byKey[spec.key] = valuesRes.valueRanges?.[idx]?.values ?? [];
  });

  const orders: Order[] = [];
  (byKey.orders ?? []).forEach((row, index) => {
    const name = (row[2] ?? "").trim();
    const phone = (row[3] ?? "").trim();
    const product = (row[4] ?? "").trim();
    const address = (row[7] ?? "").trim();
    if (!name && !phone && !product && !address) return;

    const freeGalons = Math.max(0, parseNumber(row[10], 0));
    const parsedQty = parseNumber(row[5], freeGalons > 0 ? 0 : 1);

    orders.push({
      id: parseNumber(row[0], index + 1),
      rowNumber: index + 2,
      createdAt: (row[1] ?? "").trim() || new Date().toISOString(),
      name,
      phone,
      product,
      quantity: Math.max(0, parsedQty),
      freeGalons,
      total: Math.max(0, parseNumber(row[6], 0)),
      address,
      note: (row[8] ?? "").trim(),
      status: normalizeStatus(row[9]),
    });
  });
  orders.sort((a, b) => b.rowNumber - a.rowNumber);

  const products: ProductItem[] = [];
  (byKey.products ?? []).forEach((row, index) => {
    const name = (row[0] ?? "").trim();
    if (!name) return;
    products.push({
      rowNumber: index + 2,
      name,
      price: Math.max(0, parseNumber(row[1], 0)),
      unit: (row[2] ?? "").trim() || "per item",
      desc: (row[3] ?? "").trim(),
    });
  });

  const customers: Customer[] = [];
  (byKey.customers ?? []).forEach((row, index) => {
    const name = (row[1] ?? "").trim();
    const phone = (row[2] ?? "").trim();
    if (!name && !phone) return;
    customers.push({
      id: parseNumber(row[0], index + 1),
      rowNumber: index + 2,
      name,
      phone,
      address: (row[3] ?? "").trim(),
      category: (row[4] ?? "").trim() || "Rumah Tangga",
      note: (row[5] ?? "").trim(),
      createdAt: (row[6] ?? "").trim() || new Date().toISOString(),
    });
  });
  customers.sort((a, b) => b.rowNumber - a.rowNumber);

  const financeEntries: FinanceEntry[] = [];
  (byKey.finance ?? []).forEach((row, index) => {
    const date = (row[1] ?? "").trim();
    const description = (row[4] ?? "").trim();
    const amount = Math.max(0, parseNumber(row[5], 0));
    if (!date && !description && amount === 0) return;
    financeEntries.push({
      id: parseNumber(row[0], index + 1),
      rowNumber: index + 2,
      date: date || new Date().toISOString().slice(0, 10),
      type: normalizeFinanceType(row[2]),
      category: (row[3] ?? "").trim() || "Operasional Lainnya",
      description,
      amount,
      createdAt: (row[6] ?? "").trim() || new Date().toISOString(),
    });
  });
  financeEntries.sort((a, b) => (a.date === b.date ? b.rowNumber - a.rowNumber : b.date < a.date ? 1 : -1));

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.properties?.title ?? DEFAULT_DATABASE_TITLE,
    spreadsheetUrl:
      meta.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${meta.spreadsheetId}/edit`,
    ordersSheetTitle,
    productsSheetTitle: productsSheetTitle ?? PRODUCTS_TAB_NAME,
    customersSheetTitle: customersSheetTitle ?? CUSTOMERS_TAB_NAME,
    financeSheetTitle: financeSheetTitle ?? FINANCE_TAB_NAME,
    missingTabs,
    orders,
    products:
      products.length > 0
        ? products
        : DEFAULT_PRODUCTS.map((p, idx) => ({ ...p, rowNumber: idx + 2 })),
    customers,
    financeEntries,
  };
}

type AppendResponse = {
  updates?: {
    updatedRange?: string;
  };
};

function parseRowNumberFromRange(range?: string): number | null {
  if (!range) return null;
  const match = range.match(/![A-Z]+(\d+)(?::[A-Z]+\d+)?$/);
  return match?.[1] ? Number(match[1]) : null;
}

export async function appendOrderToSheet(
  token: string,
  spreadsheetId: string,
  ordersSheetTitle: string,
  existingOrders: Order[],
  input: {
    name: string;
    phone: string;
    address: string;
    product: string;
    quantity: number;
    freeGalons?: number;
    unitPrice: number;
    note: string;
  },
): Promise<Order> {
  const nextId = existingOrders.reduce((max, o) => Math.max(max, o.id), 0) + 1;
  const createdAt = new Date().toISOString();
  const freeGalons = Math.max(0, input.freeGalons ?? 0);
  const total = input.unitPrice * input.quantity;

  const range = encodeURIComponent(quoteSheetRange(ordersSheetTitle, "A:K"));
  const res = await googleFetch<AppendResponse>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: "POST",
      body: JSON.stringify({
        values: [
          [
            nextId,
            createdAt,
            input.name,
            input.phone,
            input.product,
            input.quantity,
            total,
            input.address,
            input.note,
            "baru",
            freeGalons,
          ],
        ],
      }),
    },
  );

  const rowNumber =
    parseRowNumberFromRange(res.updates?.updatedRange) ??
    existingOrders.reduce((max, o) => Math.max(max, o.rowNumber), 1) + 1;

  return {
    id: nextId,
    rowNumber,
    name: input.name,
    phone: input.phone,
    address: input.address,
    product: input.product,
    quantity: input.quantity,
    freeGalons,
    total,
    note: input.note,
    status: "baru",
    createdAt,
  };
}

export async function updateOrderStatusInSheet(
  token: string,
  spreadsheetId: string,
  ordersSheetTitle: string,
  rowNumber: number,
  status: OrderStatus,
): Promise<void> {
  const range = encodeURIComponent(quoteSheetRange(ordersSheetTitle, `J${rowNumber}`));
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`,
    token,
    {
      method: "PUT",
      body: JSON.stringify({
        values: [[status]],
      }),
    },
  );
}

export async function updateProductPriceInSheet(
  token: string,
  spreadsheetId: string,
  productsSheetTitle: string,
  item: ProductItem,
): Promise<void> {
  const range = encodeURIComponent(quoteSheetRange(productsSheetTitle, `A${item.rowNumber}:D${item.rowNumber}`));
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`,
    token,
    {
      method: "PUT",
      body: JSON.stringify({
        values: [[item.name, item.price, item.unit, item.desc]],
      }),
    },
  );
}

export async function appendProductToSheet(
  token: string,
  spreadsheetId: string,
  productsSheetTitle: string,
  existingProducts: ProductItem[],
  input: Omit<ProductItem, "rowNumber">,
): Promise<ProductItem> {
  const range = encodeURIComponent(quoteSheetRange(productsSheetTitle, "A:D"));
  const res = await googleFetch<AppendResponse>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: "POST",
      body: JSON.stringify({
        values: [[input.name, input.price, input.unit, input.desc]],
      }),
    },
  );
  const rowNumber =
    parseRowNumberFromRange(res.updates?.updatedRange) ??
    existingProducts.reduce((max, p) => Math.max(max, p.rowNumber), 1) + 1;
  return { ...input, rowNumber };
}

export async function appendCustomerToSheet(
  token: string,
  spreadsheetId: string,
  customersSheetTitle: string,
  existingCustomers: Customer[],
  input: {
    name: string;
    phone: string;
    address: string;
    category: string;
    note: string;
  },
): Promise<Customer> {
  const nextId = existingCustomers.reduce((max, c) => Math.max(max, c.id), 0) + 1;
  const createdAt = new Date().toISOString();
  const range = encodeURIComponent(quoteSheetRange(customersSheetTitle, "A:G"));
  const res = await googleFetch<AppendResponse>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: "POST",
      body: JSON.stringify({
        values: [
          [nextId, input.name, input.phone, input.address, input.category, input.note, createdAt],
        ],
      }),
    },
  );
  const rowNumber =
    parseRowNumberFromRange(res.updates?.updatedRange) ??
    existingCustomers.reduce((max, c) => Math.max(max, c.rowNumber), 1) + 1;

  return {
    id: nextId,
    rowNumber,
    ...input,
    createdAt,
  };
}

export async function updateCustomerInSheet(
  token: string,
  spreadsheetId: string,
  customersSheetTitle: string,
  customer: Customer,
): Promise<void> {
  const range = encodeURIComponent(
    quoteSheetRange(customersSheetTitle, `A${customer.rowNumber}:G${customer.rowNumber}`),
  );
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`,
    token,
    {
      method: "PUT",
      body: JSON.stringify({
        values: [
          [
            customer.id,
            customer.name,
            customer.phone,
            customer.address,
            customer.category,
            customer.note,
            customer.createdAt,
          ],
        ],
      }),
    },
  );
}

export async function appendFinanceToSheet(
  token: string,
  spreadsheetId: string,
  financeSheetTitle: string,
  existingEntries: FinanceEntry[],
  input: {
    date: string;
    type: FinanceType;
    category: string;
    description: string;
    amount: number;
  },
): Promise<FinanceEntry> {
  const nextId = existingEntries.reduce((max, f) => Math.max(max, f.id), 0) + 1;
  const createdAt = new Date().toISOString();
  const range = encodeURIComponent(quoteSheetRange(financeSheetTitle, "A:G"));
  const res = await googleFetch<AppendResponse>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: "POST",
      body: JSON.stringify({
        values: [
          [nextId, input.date, input.type, input.category, input.description, input.amount, createdAt],
        ],
      }),
    },
  );
  const rowNumber =
    parseRowNumberFromRange(res.updates?.updatedRange) ??
    existingEntries.reduce((max, f) => Math.max(max, f.rowNumber), 1) + 1;

  return {
    id: nextId,
    rowNumber,
    ...input,
    createdAt,
  };
}

export async function deleteRowFromSheet(
  token: string,
  spreadsheetId: string,
  sheetTitle: string,
  rowNumber: number,
): Promise<void> {
  const meta = await googleFetch<SpreadsheetMetadata>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`,
    token,
  );
  const target = (meta.sheets ?? []).find((s) => s.properties?.title === sheetTitle);
  const sheetId = target?.properties?.sheetId;
  if (typeof sheetId !== "number") {
    throw new SheetsApiError(`Tab "${sheetTitle}" tidak ditemukan di Google Sheet.`);
  }

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
    token,
    {
      method: "POST",
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId,
                dimension: "ROWS",
                startIndex: rowNumber - 1,
                endIndex: rowNumber,
              },
            },
          },
        ],
      }),
    },
  );
}
