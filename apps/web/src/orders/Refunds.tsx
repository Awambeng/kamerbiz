import { useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Language } from "@/lib/language";
import { formatMoney } from "@/lib/utils";
import { Feedback, json, read, selectClass, useResource, useMutation } from "@/network/data";
type Item = { id: string; name: string; quantity: number; total: number };
type Refund = {
  id: string;
  orderItemId: string | null;
  amount: number;
  reference: string;
  reason: string;
  returnedQuantity: number;
  recordedAt: string;
};
const words = {
  en: {
    title: "Refunds and returns",
    empty: "No refunds recorded.",
    help: "Record the amount refunded and any units received back into stock. Enter zero for a stock-only return.",
    item: "Refunded item",
    delivery: "Delivery fee",
    amount: "Amount refunded (FCFA)",
    quantity: "Units returned to inventory",
    reference: "Refund or return reference",
    reason: "Reason",
    save: "Record refund or return",
    units: "Units returned",
  },
  fr: {
    title: "Remboursements et retours",
    empty: "Aucun remboursement enregistré.",
    help: "Saisissez la somme remboursée et les unités remises en stock. Saisissez zéro pour un retour sans remboursement.",
    item: "Article remboursé",
    delivery: "Frais de livraison",
    amount: "Montant remboursé (FCFA)",
    quantity: "Quantité retournée en stock",
    reference: "Référence du remboursement ou du retour",
    reason: "Motif",
    save: "Enregistrer le remboursement ou le retour",
    units: "Quantité retournée",
  },
};
export default function Refunds({
  language,
  businessId,
  orderId,
  items,
  total,
  onChange,
}: {
  language: Language;
  businessId: string;
  orderId: string;
  items: Item[];
  total: number;
  onChange: () => void;
}) {
  const t = words[language];
  const api = useApi();
  const mutation = useMutation();
  const [open, setOpen] = useState(false);
  const [itemId, setItemId] = useState(items[0]?.id ?? "");
  const [key, setKey] = useState(() => crypto.randomUUID());
  const path = "/businesses/" + businessId + "/orders/" + orderId + "/refunds";
  const refunds = useResource<Refund[]>(open ? path : null, mutation.revision);
  const item = items.find((i) => i.id === itemId);
  const shipping = total - items.reduce((n, i) => n + i.total, 0);
  const prior = (refunds?.value ?? []).filter((r) => r.orderItemId === (itemId || null));
  const remaining = (item?.total ?? shipping) - prior.reduce((n, r) => n + r.amount, 0);
  const remainingQty = (item?.quantity ?? 0) - prior.reduce((n, r) => n + r.returnedQuantity, 0);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    await mutation.run(async () => {
      await read(
        api,
        path,
        json("POST", {
          requestKey: key,
          orderItemId: itemId || null,
          amount: Number(data.get("amount")),
          reference: data.get("reference"),
          reason: data.get("reason"),
          returnedQuantity: Number(data.get("returnedQuantity") ?? 0),
        }),
      );
      setKey(crypto.randomUUID());
      form.reset();
      onChange();
    });
  }
  return (
    <div className="space-y-3 border-t px-5 py-3">
      <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {t.title}
      </Button>
      {open && (
        <div className="space-y-3">
          <Feedback
            language={language}
            loading={!refunds}
            status={refunds?.status ?? mutation.status}
            retry={mutation.refresh}
          />
          {refunds?.value && (
            <>
              {!refunds.value.length && <p className="text-sm">{t.empty}</p>}
              {refunds.value.map((r) => (
                <div key={r.id} className="rounded-xl bg-secondary p-3 text-sm">
                  <strong>
                    {formatMoney(r.amount)} ·{" "}
                    {r.orderItemId ? items.find((i) => i.id === r.orderItemId)?.name : t.delivery}
                  </strong>
                  <p>
                    {r.reference} · {r.reason}
                  </p>
                  <p>
                    {t.units} · {r.returnedQuantity}
                  </p>
                </div>
              ))}
              <form className="grid max-w-md gap-3" onSubmit={submit}>
                <p className="text-sm">{t.help}</p>
                <Label>
                  {t.item}
                  <select
                    value={itemId}
                    onChange={(e) => setItemId(e.target.value)}
                    className={selectClass}
                  >
                    {items.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                    {shipping > 0 && <option value="">{t.delivery}</option>}
                  </select>
                </Label>
                <Label>
                  {t.amount}
                  <Input
                    required
                    type="number"
                    name="amount"
                    step="0.01"
                    min={item && remainingQty > 0 ? 0 : 0.01}
                    max={remaining}
                  />
                </Label>
                {item && (
                  <Label>
                    {t.quantity}
                    <Input
                      type="number"
                      name="returnedQuantity"
                      step="1"
                      min="0"
                      max={remainingQty}
                      defaultValue="0"
                    />
                  </Label>
                )}
                <Label>
                  {t.reference}
                  <Input name="reference" maxLength={100} required />
                </Label>
                <Label>
                  {t.reason}
                  <Input name="reason" maxLength={300} required />
                </Label>
                <Button disabled={(remaining <= 0 && remainingQty <= 0) || mutation.busy}>
                  {t.save}
                </Button>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  );
}
