import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { transformWithOxc } from "vite";
const require = createRequire(import.meta.url);
const source = await readFile(new URL("./receiptPdf.ts", import.meta.url), "utf8");
const compiled = await transformWithOxc(source, "receiptPdf.ts");
const code = compiled.code.replace(
  '"jspdf"',
  JSON.stringify(pathToFileURL(require.resolve("jspdf")).href),
);
const { createReceiptPdf } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);
const fonts = Object.fromEntries(
  await Promise.all(
    [
      ["regular", "Regular"],
      ["bold", "Bold"],
    ].map(async ([key, style]) => {
      const data = await readFile(
        new URL(`../assets/receipt/LiberationSans-${style}.ttf`, import.meta.url),
      );
      return [key, data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)];
    }),
  ),
);
const order = {
  reference: "KB-PDF-TEST",
  createdAt: "2026-12-22T09:00:00Z",
  customerName: "Élodie Nguémé",
  total: 2850.74,
  deliveryFee: 250,
  withdrawalFee: 100,
  statusUrl: "/order-status/synthetic",
  items: [{ name: "Café torréfié · édition spéciale", quantity: 2, unitPrice: 1250.37 }],
};
const directory = new URL("../../../../target/receipt-review/", import.meta.url);
await mkdir(directory, { recursive: true });
test("PDF receipts contain embedded fonts, a private tracking link and local metadata in both languages", async () => {
  for (const language of ["en", "fr"]) {
    const pdf = await createReceiptPdf(
      order,
      "Boutique de Douala",
      language,
      "https://kamerbiz.test",
      fonts,
    );
    const content = pdf.output();
    assert.match(content, /^%PDF-/);
    assert.match(content, /\/FontFile2/);
    assert.match(content, /\/URI \(https:\/\/kamerbiz.test\/order-status\/synthetic\)/);
    assert.equal(pdf.getNumberOfPages(), 1);
    // Retain local review artifacts outside the source tree.
    await writeFile(
      new URL(`receipt-${language}.pdf`, directory),
      Buffer.from(pdf.output("arraybuffer")),
    );
  }
});
test("long receipts paginate and unsafe external tracking URLs are excluded", async () => {
  const long = {
    ...order,
    statusUrl: "https://external.invalid/private",
    items: Array.from({ length: 90 }, (_, i) => ({
      name: `${i + 1}. Café de qualité · ` + "Description longue ".repeat(12),
      quantity: 2,
      unitPrice: 1250.37,
    })),
  };
  const pdf = await createReceiptPdf(
    long,
    "Boutique de Douala",
    "fr",
    "https://kamerbiz.test",
    fonts,
  );
  assert.ok(pdf.getNumberOfPages() > 3);
  assert.doesNotMatch(pdf.output(), /\/URI/);
  await writeFile(
    new URL("../../../../target/receipt-review/receipt-long.pdf", import.meta.url),
    Buffer.from(pdf.output("arraybuffer")),
  );
});
