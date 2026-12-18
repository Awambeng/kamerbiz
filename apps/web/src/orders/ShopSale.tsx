import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError, Feedback, json, read, selectClass, useResource } from "@/network/data";
import { displayAmount, minorUnits } from "@/storefront/checkoutAmounts.mjs";
import type { Language } from "@/lib/language";

type Product = {
  id: string;
  name: string;
  code: string;
  price: string | number;
  stockQuantity: number;
};
type Picked = Product & { quantity: number };
type Sale = {
  items: { productId: string; quantity: number }[];
  paymentMethod: string;
  paymentReference: string;
  customerName: string;
  phone: string;
  note: string;
  agentCode: string;
};
type Quote = {
  lines: {
    productId: string;
    name: string;
    unitPrice: string | number;
    quantity: number;
    total: string | number;
    commission: string | number;
    kind: string | null;
    conditions: string;
  }[];
  total: string | number;
  commission: string | number;
  agentName: string | null;
  agentCode: string | null;
  quoteKey: string;
};
type Request = { sale: Sale; requestKey: string; quoteKey: string; paymentReceived: boolean };
type Pending = { request: Request; quote: Quote };
export type ShopReceipt = {
  orderId: string;
  reference: string;
  paymentMethod: string;
  paymentReference: string;
  agentCode: string | null;
  recordedBy: string;
  recordedAt: string;
  commission: string | number;
};

const money = (value: string | number) => displayAmount(minorUnits(value));
const methodLabel = (method: string, fr: boolean) =>
  method === "CASH"
    ? fr
      ? "Espèces"
      : "Cash"
    : method === "MTN_MOMO"
      ? "MTN MoMo"
      : "Orange Money";
function pendingSale(key: string): Pending | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null") as Pending | null;
    return value?.request?.requestKey &&
      value.quote?.quoteKey &&
      Array.isArray(value.request.sale?.items)
      ? value
      : null;
  } catch {
    return null;
  }
}
export function ShopSaleReceipt({
  businessId,
  orderId,
  language,
}: {
  businessId: string;
  orderId: string;
  language: Language;
}) {
  const [revision, setRevision] = useState(0);
  const result = useResource<ShopReceipt>(
    `/businesses/${businessId}/shop-sales/${orderId}`,
    revision,
  );
  const fr = language === "fr";
  return (
    <div className="space-y-2 rounded-xl border border-border p-3 text-xs [overflow-wrap:anywhere]">
      <p className="font-semibold">{fr ? "Vente en boutique" : "Shop sale"}</p>
      <Feedback
        language={language}
        loading={!result}
        status={result?.status}
        retry={() => setRevision((v) => v + 1)}
      />
      {result?.value && (
        <>
          <p>
            {fr ? "Paiement" : "Payment"}: {methodLabel(result.value.paymentMethod, fr)}
            {result.value.paymentReference ? ` · ${result.value.paymentReference}` : ""}
          </p>
          <p>
            {fr ? "Enregistrée par" : "Recorded by"}: {result.value.recordedBy}
          </p>
          {result.value.agentCode && (
            <p>
              {fr ? "Code agent" : "Agent code"}: {result.value.agentCode} ·{" "}
              {fr ? "Commission initiale" : "Original commission"}: {money(result.value.commission)}
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default function ShopSale({
  businessId,
  language,
  onClose,
  onRecorded,
}: {
  businessId: string;
  language: Language;
  onClose: () => void;
  onRecorded: (orderId: string) => void;
}) {
  const fr = language === "fr";
  const api = useApi();
  const storageKey = "kb-shop-sale:" + businessId;
  const [pending, setPending] = useState<Pending | null>(() => pendingSale(storageKey));
  const [selected, setSelected] = useState<Picked[]>(
    () =>
      pending?.quote.lines.map((line) => ({
        id: line.productId,
        name: line.name,
        code: "",
        price: line.unitPrice,
        stockQuantity: 100,
        quantity: line.quantity,
      })) ?? [],
  );
  const [paymentMethod, setPaymentMethod] = useState(pending?.request.sale.paymentMethod ?? "CASH");
  const [paymentReference, setPaymentReference] = useState(
    pending?.request.sale.paymentReference ?? "",
  );
  const [customerName, setCustomerName] = useState(pending?.request.sale.customerName ?? "");
  const [phone, setPhone] = useState(pending?.request.sale.phone ?? "");
  const [note, setNote] = useState(pending?.request.sale.note ?? "");
  const [agentCode, setAgentCode] = useState(pending?.request.sale.agentCode ?? "");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [quote, setQuote] = useState<Quote | null>(pending?.quote ?? null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const products = useResource<{ entries: Product[]; hasNext: boolean }>(
    quote
      ? null
      : `/businesses/${businessId}/shop-sales/products?search=${encodeURIComponent(search)}&page=${page}`,
    revision,
  );
  const sale: Sale = {
    items: selected.map((p) => ({ productId: p.id, quantity: p.quantity })),
    paymentMethod,
    paymentReference,
    customerName,
    phone,
    note,
    agentCode,
  };
  const total = selected.reduce((sum, p) => sum + minorUnits(p.price) * BigInt(p.quantity), 0n);
  function savePending(value: Pending | null) {
    try {
      if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
      else sessionStorage.removeItem(storageKey);
    } catch {
      /* In-memory retry remains available when browser storage is disabled. */
    }
    setPending(value);
  }
  async function review(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await read<Quote>(
        api,
        `/businesses/${businessId}/shop-sales/preview`,
        json("POST", sale),
      );
      setConfirmed(false);
      setQuote(result);
    } catch (reason) {
      setError(
        reason instanceof ApiError && reason.status === 422
          ? fr
            ? "Vérifiez le code agent et les produits admissibles. Un agent ne peut pas toucher de commission sur son propre achat."
            : "Check the agent code and eligible products. Agents cannot earn on their own purchase."
          : fr
            ? "Impossible de préparer la vente. Vérifiez les produits et leur stock, puis réessayez."
            : "Could not prepare the sale. Check the products and stock, then try again.",
      );
      setRevision((v) => v + 1);
    } finally {
      setBusy(false);
    }
  }
  async function record(event: FormEvent) {
    event.preventDefault();
    if (!quote || (!pending && !confirmed) || busy) return;
    const attempt = pending ?? {
      request: {
        sale,
        requestKey: crypto.randomUUID(),
        quoteKey: quote.quoteKey,
        paymentReceived: true,
      },
      quote,
    };
    savePending(attempt);
    setBusy(true);
    setError("");
    try {
      const receipt = await read<ShopReceipt>(
        api,
        `/businesses/${businessId}/shop-sales`,
        json("POST", attempt.request),
      );
      savePending(null);
      onRecorded(receipt.orderId);
    } catch (reason) {
      if (reason instanceof ApiError && [400, 403, 404, 409, 422].includes(reason.status)) {
        savePending(null);
        setQuote(null);
        setConfirmed(false);
        setRevision((v) => v + 1);
        setError(
          fr
            ? "La vente n’a pas été enregistrée. Vérifiez le stock, les prix, les commissions et la référence de paiement, puis revoyez la vente."
            : "The sale was not recorded. Check stock, prices, commissions and the payment reference, then review again.",
        );
      } else {
        setError(
          fr
            ? "La confirmation n’est pas arrivée. Réessayez pour vérifier et terminer cette même vente."
            : "Confirmation did not arrive. Retry to check and finish this same sale.",
        );
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        className="max-w-3xl [overflow-wrap:anywhere]"
        onInteractOutside={(event) => {
          if (busy) event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {quote
              ? fr
                ? "Vérifier la vente"
                : "Review sale"
              : fr
                ? "Enregistrer une vente"
                : "Record a sale"}
          </DialogTitle>
          <DialogDescription>
            {fr
              ? "Pour un achat payé et remis au client en boutique."
              : "For a paid purchase handed to the customer at your shop."}
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {quote ? (
          <form onSubmit={record} className="space-y-4">
            {pending && (
              <p role="status" className="rounded-xl bg-secondary p-3 text-sm">
                {fr
                  ? "Cette vente attend une confirmation. Réessayez avec le même enregistrement."
                  : "This sale is awaiting confirmation. Retry the same record."}
              </p>
            )}
            <ul className="divide-y divide-border rounded-xl border border-border px-4">
              {quote.lines.map((line) => (
                <li key={line.productId} className="space-y-1 py-3">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words">
                      {line.quantity} × {line.name}
                    </span>
                    <strong className="shrink-0">{money(line.total)}</strong>
                  </div>
                  {quote.agentCode && (
                    <p className="text-xs text-muted-foreground">
                      {line.kind
                        ? `Commission: ${money(line.commission)}`
                        : fr
                          ? "Sans commission agent"
                          : "No agent commission"}
                      {line.conditions ? ` · ${line.conditions}` : ""}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            <div className="flex justify-between gap-3 text-lg font-semibold">
              <span>Total</span>
              <span>{money(quote.total)}</span>
            </div>
            <p className="text-sm">
              {methodLabel(paymentMethod, fr)}
              {paymentReference ? ` · ${paymentReference}` : ""}
            </p>
            {quote.agentCode && (
              <div className="rounded-xl bg-secondary/60 p-3 text-sm [overflow-wrap:anywhere]">
                <p>
                  {quote.agentName} · <span className="font-mono">{quote.agentCode}</span>
                </p>
                <p className="mt-1 font-medium">
                  {fr ? "Commission agent" : "Agent commission"}: {money(quote.commission)}
                </p>
              </div>
            )}
            {(customerName || phone) && (
              <p className="text-sm text-muted-foreground">
                {[customerName, phone].filter(Boolean).join(" · ")}
              </p>
            )}
            {!pending && (
              <label className="flex items-start gap-3 rounded-xl border border-border p-3 text-sm">
                <input
                  type="checkbox"
                  required
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-1 accent-primary"
                />
                {fr
                  ? "Paiement reçu et articles remis au client"
                  : "Payment received and items handed over"}
              </label>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              {!pending && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setQuote(null);
                    setError("");
                  }}
                >
                  {fr ? "Retour" : "Back"}
                </Button>
              )}
              <Button type="submit" disabled={busy || (!pending && !confirmed)}>
                {busy
                  ? fr
                    ? "Enregistrement…"
                    : "Recording…"
                  : pending
                    ? fr
                      ? "Réessayer l’enregistrement"
                      : "Retry recording"
                    : fr
                      ? "Enregistrer la vente"
                      : "Record sale"}
              </Button>
            </div>
          </form>
        ) : (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(0);
                setSearch(query);
                setRevision((v) => v + 1);
              }}
              className="flex flex-wrap items-end gap-2"
            >
              <Label className="min-w-0 flex-1">
                {fr ? "Rechercher un produit" : "Find a product"}
                <Input
                  value={query}
                  maxLength={160}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={fr ? "Nom, code ou catégorie" : "Name, code or category"}
                />
              </Label>
              <Button type="submit" variant="outline">
                {fr ? "Rechercher" : "Search"}
              </Button>
            </form>
            <Feedback
              language={language}
              loading={!products}
              status={products?.status}
              retry={() => setRevision((v) => v + 1)}
            />
            {products?.value && (
              <div className="max-h-52 overflow-y-auto rounded-xl border border-border">
                {!products.value.entries.length && (
                  <p className="p-4 text-sm text-muted-foreground">
                    {fr
                      ? "Aucun produit en stock ne correspond à la recherche."
                      : "No in-stock products match this search."}
                  </p>
                )}
                <ul className="divide-y divide-border">
                  {products.value.entries.map((product) => (
                    <li key={product.id} className="flex items-center gap-3 p-3">
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-medium">{product.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {money(product.price)} · {product.stockQuantity}{" "}
                          {fr ? "en stock" : "in stock"}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={
                          selected.some((p) => p.id === product.id) || selected.length >= 50
                        }
                        onClick={() =>
                          setSelected((rows) => [...rows, { ...product, quantity: 1 }])
                        }
                        aria-label={(fr ? "Ajouter " : "Add ") + product.name}
                      >
                        <Plus className="size-4" aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(page > 0 || products?.value?.hasNext) && (
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!page}
                  onClick={() => setPage((v) => v - 1)}
                >
                  {fr ? "Précédent" : "Previous"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!products?.value?.hasNext}
                  onClick={() => setPage((v) => v + 1)}
                >
                  {fr ? "Suivant" : "Next"}
                </Button>
              </div>
            )}
            <form onSubmit={review} className="space-y-4">
              {!!selected.length && (
                <ul className="divide-y divide-border">
                  {selected.map((product) => (
                    <li key={product.id} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-medium">{product.name}</p>
                        <p className="text-xs text-muted-foreground">{money(product.price)}</p>
                      </div>
                      <Label className="w-20 shrink-0">
                        <span className="sr-only">
                          {fr ? "Quantité pour " : "Quantity for "}
                          {product.name}
                        </span>
                        <Input
                          type="number"
                          min={1}
                          max={Math.min(100, product.stockQuantity)}
                          step={1}
                          required
                          value={product.quantity || ""}
                          onChange={(e) =>
                            setSelected((rows) =>
                              rows.map((p) =>
                                p.id === product.id
                                  ? {
                                      ...p,
                                      quantity: Math.max(
                                        0,
                                        Math.min(100, Math.trunc(Number(e.target.value) || 0)),
                                      ),
                                    }
                                  : p,
                              ),
                            )
                          }
                        />
                      </Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={(fr ? "Retirer " : "Remove ") + product.name}
                        onClick={() =>
                          setSelected((rows) => rows.filter((p) => p.id !== product.id))
                        }
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex justify-between gap-3 text-base font-semibold">
                <span>Total</span>
                <span>{displayAmount(total)}</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="shop-sale-payment-method">
                    {fr ? "Moyen de paiement" : "Payment method"}
                  </Label>
                  <select
                    id="shop-sale-payment-method"
                    className={selectClass}
                    value={paymentMethod}
                    onChange={(e) => {
                      setPaymentMethod(e.target.value);
                      setPaymentReference("");
                    }}
                  >
                    <option value="CASH">{fr ? "Espèces" : "Cash"}</option>
                    <option value="MTN_MOMO">MTN MoMo</option>
                    <option value="ORANGE_MONEY">Orange Money</option>
                  </select>
                </div>
                {paymentMethod !== "CASH" && (
                  <Label>
                    {fr ? "Référence de transaction" : "Transaction reference"}
                    <Input
                      value={paymentReference}
                      required
                      maxLength={120}
                      onChange={(e) => setPaymentReference(e.target.value)}
                    />
                  </Label>
                )}
                <Label>
                  {fr ? "Code agent (facultatif)" : "Agent code (optional)"}
                  <Input
                    value={agentCode}
                    maxLength={15}
                    autoCapitalize="characters"
                    spellCheck={false}
                    onChange={(e) => setAgentCode(e.target.value)}
                  />
                </Label>
              </div>
              <details className="rounded-xl border border-border p-3">
                <summary className="cursor-pointer text-sm font-medium">
                  {fr ? "Client et note (facultatif)" : "Customer and note (optional)"}
                </summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Label>
                    {fr ? "Nom du client" : "Customer name"}
                    <Input
                      value={customerName}
                      maxLength={160}
                      onChange={(e) => setCustomerName(e.target.value)}
                    />
                  </Label>
                  <Label>
                    {fr ? "Téléphone du client" : "Customer phone"}
                    <Input
                      type="tel"
                      value={phone}
                      maxLength={32}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </Label>
                  <Label className="sm:col-span-2">
                    {fr ? "Note" : "Note"}
                    <Textarea
                      rows={2}
                      value={note}
                      maxLength={500}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </Label>
                </div>
              </details>
              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
                  {fr ? "Annuler" : "Cancel"}
                </Button>
                <Button type="submit" disabled={busy || !selected.length}>
                  {busy
                    ? fr
                      ? "Préparation…"
                      : "Preparing…"
                    : fr
                      ? "Vérifier la vente"
                      : "Review sale"}
                </Button>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
