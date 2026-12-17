import type { Customer, Order } from "./googleSheets";
import { addDays, getCurrentMonthKey, getTodayDateKey, toLocalDateKey } from "./financeReport";

export type CustomerLoyaltySummary = {
  customerKey: string;
  name: string;
  phone: string;
  address: string;
  category: string;
  isRegistered: boolean;
  registeredCustomer?: Customer;
  paidGalonsAllTime: number;
  freeGalonsClaimed: number;
  freeGalonsEarned: number;
  availableFreeGalons: number;
  cycleProgress: number; // 0..10 (10 when reward is unclaimed at exact multiple of 10)
  remainingToNextFree: number; // 1..10
  galonsWeek: number; // last 7 days
  galonsMonth: number; // current calendar month
  galonsYear: number; // current calendar year
  totalOrders: number;
  totalSpentAllTime: number;
};

export type GalonPeriodStats = {
  week: { paid: number; free: number; revenue: number };
  month: { paid: number; free: number; revenue: number };
  year: { paid: number; free: number; revenue: number };
  allTime: { paid: number; free: number; revenue: number };
};

export function isGalonProduct(productName: string): boolean {
  return productName.toLowerCase().includes("galon");
}

export function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, "");
  if (digits.startsWith("62") && digits.length >= 10) {
    return "0" + digits.slice(2);
  }
  return digits;
}

export function getCustomerIdentityKey(name: string, phone: string): string {
  const digits = normalizePhoneDigits(phone);
  if (digits.length >= 6) {
    return `phone:${digits}`;
  }
  return `name:${name.trim().toLowerCase()}`;
}

function buildLoyaltyBucket(
  paidGalonsAllTime: number,
  freeGalonsClaimed: number,
): {
  freeGalonsEarned: number;
  availableFreeGalons: number;
  cycleProgress: number;
  remainingToNextFree: number;
} {
  const freeGalonsEarned = Math.floor(paidGalonsAllTime / 10);
  const availableFreeGalons = Math.max(0, freeGalonsEarned - freeGalonsClaimed);
  const mod = paidGalonsAllTime % 10;
  const cycleProgress =
    paidGalonsAllTime > 0 && mod === 0 && availableFreeGalons > 0 ? 10 : mod;
  const remainingToNextFree = cycleProgress === 10 ? 0 : 10 - mod;

  return {
    freeGalonsEarned,
    availableFreeGalons,
    cycleProgress,
    remainingToNextFree,
  };
}

export function computeCustomerLoyalty(
  orders: Order[],
  name: string,
  phone: string,
): {
  paidGalonsAllTime: number;
  freeGalonsClaimed: number;
  freeGalonsEarned: number;
  availableFreeGalons: number;
  cycleProgress: number;
  remainingToNextFree: number;
  galonsWeek: number;
  galonsMonth: number;
  galonsYear: number;
} {
  const targetKey = getCustomerIdentityKey(name, phone);
  const today = getTodayDateKey();
  const weekStart = addDays(today, -6);
  const currentMonth = getCurrentMonthKey();
  const currentYear = today.slice(0, 4);

  let paidGalonsAllTime = 0;
  let freeGalonsClaimed = 0;
  let galonsWeek = 0;
  let galonsMonth = 0;
  let galonsYear = 0;

  for (const order of orders) {
    if (getCustomerIdentityKey(order.name, order.phone) !== targetKey) continue;
    const isGalon = isGalonProduct(order.product);
    const freeQty = Math.max(0, order.freeGalons ?? 0);
    if (!isGalon && freeQty === 0) continue;

    const paidQty = isGalon ? Math.max(0, order.quantity) : 0;
    paidGalonsAllTime += paidQty;
    freeGalonsClaimed += freeQty;

    const dateKey = toLocalDateKey(order.createdAt);
    if (dateKey >= weekStart && dateKey <= today) galonsWeek += paidQty;
    if (dateKey.startsWith(currentMonth)) galonsMonth += paidQty;
    if (dateKey.startsWith(currentYear)) galonsYear += paidQty;
  }

  return {
    paidGalonsAllTime,
    freeGalonsClaimed,
    ...buildLoyaltyBucket(paidGalonsAllTime, freeGalonsClaimed),
    galonsWeek,
    galonsMonth,
    galonsYear,
  };
}

export function computeAllCustomersLoyalty(
  orders: Order[],
  registeredCustomers: Customer[],
): CustomerLoyaltySummary[] {
  const today = getTodayDateKey();
  const weekStart = addDays(today, -6);
  const currentMonth = getCurrentMonthKey();
  const currentYear = today.slice(0, 4);

  const map = new Map<
    string,
    {
      customerKey: string;
      name: string;
      phone: string;
      address: string;
      category: string;
      isRegistered: boolean;
      registeredCustomer?: Customer;
      paidGalonsAllTime: number;
      freeGalonsClaimed: number;
      galonsWeek: number;
      galonsMonth: number;
      galonsYear: number;
      totalOrders: number;
      totalSpentAllTime: number;
    }
  >();

  for (const c of registeredCustomers) {
    const key = getCustomerIdentityKey(c.name, c.phone);
    if (!map.has(key)) {
      map.set(key, {
        customerKey: key,
        name: c.name,
        phone: c.phone,
        address: c.address,
        category: c.category || "Rumah Tangga",
        isRegistered: true,
        registeredCustomer: c,
        paidGalonsAllTime: 0,
        freeGalonsClaimed: 0,
        galonsWeek: 0,
        galonsMonth: 0,
        galonsYear: 0,
        totalOrders: 0,
        totalSpentAllTime: 0,
      });
    }
  }

  for (const o of orders) {
    const key = getCustomerIdentityKey(o.name, o.phone);
    let entry = map.get(key);
    if (!entry) {
      entry = {
        customerKey: key,
        name: o.name,
        phone: o.phone,
        address: o.address,
        category: "Umum",
        isRegistered: false,
        paidGalonsAllTime: 0,
        freeGalonsClaimed: 0,
        galonsWeek: 0,
        galonsMonth: 0,
        galonsYear: 0,
        totalOrders: 0,
        totalSpentAllTime: 0,
      };
      map.set(key, entry);
    }

    entry.totalOrders += 1;
    entry.totalSpentAllTime += o.total;

    const isGalon = isGalonProduct(o.product);
    const paidQty = isGalon ? Math.max(0, o.quantity) : 0;
    const freeQty = Math.max(0, o.freeGalons ?? 0);

    entry.paidGalonsAllTime += paidQty;
    entry.freeGalonsClaimed += freeQty;

    const dateKey = toLocalDateKey(o.createdAt);
    if (dateKey >= weekStart && dateKey <= today) entry.galonsWeek += paidQty;
    if (dateKey.startsWith(currentMonth)) entry.galonsMonth += paidQty;
    if (dateKey.startsWith(currentYear)) entry.galonsYear += paidQty;
  }

  const summaries: CustomerLoyaltySummary[] = [];
  for (const entry of map.values()) {
    summaries.push({
      ...entry,
      ...buildLoyaltyBucket(entry.paidGalonsAllTime, entry.freeGalonsClaimed),
    });
  }

  summaries.sort((a, b) => {
    if (b.availableFreeGalons !== a.availableFreeGalons) {
      return b.availableFreeGalons - a.availableFreeGalons;
    }
    return b.paidGalonsAllTime - a.paidGalonsAllTime;
  });

  return summaries;
}

export function computeGlobalGalonStats(orders: Order[]): GalonPeriodStats {
  const today = getTodayDateKey();
  const weekStart = addDays(today, -6);
  const currentMonth = getCurrentMonthKey();
  const currentYear = today.slice(0, 4);

  const stats: GalonPeriodStats = {
    week: { paid: 0, free: 0, revenue: 0 },
    month: { paid: 0, free: 0, revenue: 0 },
    year: { paid: 0, free: 0, revenue: 0 },
    allTime: { paid: 0, free: 0, revenue: 0 },
  };

  for (const o of orders) {
    const isGalon = isGalonProduct(o.product);
    const freeQty = Math.max(0, o.freeGalons ?? 0);
    if (!isGalon && freeQty === 0) continue;

    const paidQty = isGalon ? Math.max(0, o.quantity) : 0;
    const rev = isGalon ? o.total : 0;
    const dateKey = toLocalDateKey(o.createdAt);

    stats.allTime.paid += paidQty;
    stats.allTime.free += freeQty;
    stats.allTime.revenue += rev;

    if (dateKey >= weekStart && dateKey <= today) {
      stats.week.paid += paidQty;
      stats.week.free += freeQty;
      stats.week.revenue += rev;
    }
    if (dateKey.startsWith(currentMonth)) {
      stats.month.paid += paidQty;
      stats.month.free += freeQty;
      stats.month.revenue += rev;
    }
    if (dateKey.startsWith(currentYear)) {
      stats.year.paid += paidQty;
      stats.year.free += freeQty;
      stats.year.revenue += rev;
    }
  }

  return stats;
}
