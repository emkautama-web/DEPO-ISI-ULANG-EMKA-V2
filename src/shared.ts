export const PRODUCTS = [
  "Galon 19L — Isi Ulang",
  "Galon 19L — Galon Baru + Isi",
  "Gelas 220ml — Dus isi 48",
  "Botol 600ml — Dus isi 24",
  "Botol 1500ml — Dus isi 12",
] as const;

export type ProductName = (typeof PRODUCTS)[number];
