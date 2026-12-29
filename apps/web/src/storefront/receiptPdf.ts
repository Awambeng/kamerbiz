import { jsPDF } from "jspdf";
import type { ShareableOrder } from "@/orders/ShareOrder";

type Fonts = { regular: ArrayBuffer; bold: ArrayBuffer };
const words = {
  en: {
    title: "ORDER RECEIPT",
    reference: "Reference",
    date: "Date · Cameroon time",
    customer: "Customer",
    item: "Item",
    quantity: "Qty",
    unit: "Unit price",
    amount: "Amount",
    subtotal: "Items subtotal",
    delivery: "Delivery",
    withdrawal: "Withdrawal charge",
    total: "TOTAL",
    track: "Track order",
    note: "Order confirmation. Payment remains subject to the seller’s verification. Keep this receipt and your payment confirmation for delivery or refund enquiries.",
    page: "Page",
    continued: "continued",
  },
  fr: {
    title: "REÇU DE COMMANDE",
    reference: "Référence",
    date: "Date · heure du Cameroun",
    customer: "Client",
    item: "Article",
    quantity: "Qté",
    unit: "Prix unitaire",
    amount: "Montant",
    subtotal: "Sous-total articles",
    delivery: "Livraison",
    withdrawal: "Frais de retrait",
    total: "TOTAL",
    track: "Suivre la commande",
    note: "Confirmation de commande. Le paiement reste soumis à la vérification du vendeur. Conservez ce reçu et votre preuve de paiement pour toute question de livraison ou de remboursement.",
    page: "Page",
    continued: "suite",
  },
};
async function loadFonts(): Promise<Fonts> {
  const urls = [
    new URL("../assets/receipt/LiberationSans-Regular.ttf", import.meta.url),
    new URL("../assets/receipt/LiberationSans-Bold.ttf", import.meta.url),
  ];
  const [regular, bold] = await Promise.all(
    urls.map(async (url) => {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error("Receipt font unavailable");
      return response.arrayBuffer();
    }),
  );
  return { regular, bold };
}
function base64(data: ArrayBuffer) {
  let binary = "";
  const bytes = new Uint8Array(data);
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
export async function createReceiptPdf(
  order: ShareableOrder,
  storeName: string,
  language: "en" | "fr",
  origin: string,
  fonts?: Fonts,
) {
  const t = words[language];
  const font = fonts ?? (await loadFonts());
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true, putOnlyUsedFonts: true });
  for (const [style, data] of [
    ["normal", font.regular],
    ["bold", font.bold],
  ] as const) {
    const name = `LiberationSans-${style}.ttf`;
    doc.addFileToVFS(name, base64(data));
    doc.addFont(name, "Receipt", style);
  }
  doc.setProperties({ title: `${t.title} · ${order.reference}`, author: "KamerBiz" });
  doc.setLanguage(language);
  const left = 16,
    right = 194,
    bottom = 270;
  let y = 0;
  const text = (
    value: string,
    x: number,
    at: number,
    size = 10,
    bold = false,
    align: "left" | "right" = "left",
  ) => {
    doc.setFont("Receipt", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(31, 31, 31);
    doc.text(value, x, at, { align });
  };
  const wrap = (value: string, width: number, size = 10) => {
    doc.setFont("Receipt", "normal");
    doc.setFontSize(size);
    return doc.splitTextToSize(value, width) as string[];
  };
  const rule = () => {
    doc.setDrawColor(225, 219, 203);
    doc.line(left, y, right, y);
  };
  const money = (value: number) =>
    new Intl.NumberFormat("fr-CM", { maximumFractionDigits: 2 })
      .format(value)
      .replace(/[\u00a0\u202f]/g, " ") + " FCFA";
  function header(continued = false) {
    doc.setFillColor(36, 82, 61);
    doc.rect(0, 0, 210, 5, "F");
    text("KamerBiz", left, 18, 17, true);
    text(t.title, right, 18, 11, true, "right");
    y = 28;
    for (const line of wrap(storeName, 175, 13)) {
      text(line, left, y, 13, true);
      y += 6;
    }
    text(order.reference + (continued ? ` · ${t.continued}` : ""), left, y + 2, 10);
    y += 10;
    rule();
    y += 9;
  }
  function nextPage() {
    doc.addPage();
    header(true);
  }
  function need(height: number) {
    if (y + height > bottom) nextPage();
  }
  function tableHeader() {
    doc.setFillColor(245, 241, 232);
    doc.rect(left, y - 5, right - left, 9, "F");
    text(t.item, left + 2, y, 9, true);
    text(t.quantity, 126, y, 9, true, "right");
    text(t.unit, 158, y, 9, true, "right");
    text(t.amount, right - 2, y, 9, true, "right");
    y += 11;
  }
  header();
  const metadata = [
    [t.reference, order.reference],
    [
      t.date,
      order.createdAt
        ? new Date(order.createdAt).toLocaleString(language + "-CM", { timeZone: "Africa/Douala" })
        : "—",
    ],
    ...(order.customerName ? [[t.customer, order.customerName]] : []),
  ];
  for (const [label, value] of metadata) {
    const lines = wrap(value, 115);
    for (let index = 0; index < lines.length; index++) {
      need(7);
      if (index === 0) text(label, left, y, 9, true);
      text(lines[index], 76, y);
      y += 6;
    }
  }
  y += 7;
  need(20);
  tableHeader();
  for (const item of order.items) {
    const lines = wrap(item.name, 94);
    if (y + Math.min(lines.length, 6) * 5 + 5 > bottom) {
      nextPage();
      tableHeader();
    }
    let first = true;
    for (const line of lines) {
      if (y + 6 > bottom) {
        nextPage();
        tableHeader();
      }
      text(line, left + 2, y);
      if (first) {
        text(String(item.quantity), 126, y, 9, false, "right");
        text(item.unitPrice === undefined ? "—" : money(item.unitPrice), 158, y, 9, false, "right");
        text(
          item.unitPrice === undefined
            ? "—"
            : money(Math.round(item.unitPrice * item.quantity * 100) / 100),
          right - 2,
          y,
          9,
          false,
          "right",
        );
        first = false;
      }
      y += 5;
    }
    y += 4;
    rule();
    y += 6;
  }
  const note = wrap(t.note, 176, 9);
  need(62 + note.length * 4);
  y += 2;
  const delivery = order.deliveryFee ?? 0,
    withdrawal = order.withdrawalFee ?? 0;
  for (const [label, value] of [
    [t.subtotal, Math.round((order.total - delivery - withdrawal) * 100) / 100],
    [t.delivery, delivery],
    [t.withdrawal, withdrawal],
  ] as const) {
    text(label, 105, y, 10);
    text(money(value), right, y, 10, false, "right");
    y += 7;
  }
  doc.setFillColor(245, 241, 232);
  doc.rect(101, y - 4, 93, 13, "F");
  text(t.total, 105, y + 4, 12, true);
  text(money(order.total), right - 2, y + 4, 13, true, "right");
  y += 20;
  for (const line of note) {
    text(line, left, y, 9);
    y += 4;
  }
  y += 7;
  const tracking = new URL(order.statusUrl, origin);
  if (tracking.origin === new URL(origin).origin && /^https?:$/.test(tracking.protocol)) {
    doc.setFont("Receipt", "bold");
    doc.setFontSize(10);
    doc.setTextColor(36, 82, 61);
    doc.textWithLink(t.track, left, y, { url: tracking.href });
  }
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    y = 281;
    rule();
    text(order.reference, left, 287, 8);
    text(`${t.page} ${page} / ${pages}`, right, 287, 8, false, "right");
  }
  return doc;
}
