import { useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Language } from "@/lib/language";
import { formatMoney } from "@/lib/utils";
import { Feedback, json, read, selectClass, useResource, useMutation } from "./data";
import PerformanceReport from "./Performance";
import Ledger from "./Ledger";
const words = {
  en: {
    title: "Agent commissions",
    terms: "Promotion settings",
    product: "Product",
    pick: "Choose a product",
    enabled: "Allow agents to promote this product",
    kind: "Commission type",
    fixed: "Fixed FCFA per unit",
    percent: "Percentage of item value",
    value: "Commission value",
    conditions: "Promotion conditions",
    save: "Save terms",
    saved: "Commission terms saved.",
  },
  fr: {
    title: "Commissions des agents",
    terms: "Conditions de promotion",
    product: "Produit",
    pick: "Choisir un produit",
    enabled: "Autoriser les agents à promouvoir ce produit",
    kind: "Type de commission",
    fixed: "Montant fixe en FCFA par unité",
    percent: "Pourcentage de la valeur de l’article",
    value: "Valeur de la commission",
    conditions: "Conditions de promotion",
    save: "Enregistrer les conditions",
    saved: "Conditions enregistrées.",
  },
};
type Product = { id: string; name: string; price: number; archived: boolean };
type Terms = {
  enabled: boolean;
  kind: "FIXED" | "PERCENT";
  value: number;
  conditions: string | null;
};
function TermsForm({
  product,
  language,
  path,
}: {
  product: Product;
  language: Language;
  path: string;
}) {
  const api = useApi();
  const t = words[language];
  const mutation = useMutation();
  const terms = useResource<Terms>(path, mutation.revision);
  const [kind, setKind] = useState<string>();
  const [saved, setSaved] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaved(false);
    await mutation.run(async () => {
      await read(
        api,
        path,
        json("PUT", {
          enabled: form.has("enabled"),
          kind: form.get("kind"),
          value: Number(form.get("value")),
          conditions: form.get("conditions"),
        }),
      );
      setSaved(true);
    });
  }
  const current = kind ?? terms?.value?.kind ?? "FIXED";
  return (
    <>
      <Feedback
        language={language}
        loading={!terms}
        status={terms?.status ?? mutation.status}
        retry={mutation.refresh}
      />
      {terms?.value && (
        <form onSubmit={save} className="grid max-w-xl gap-3">
          <Label className="flex items-center gap-2">
            <input type="checkbox" name="enabled" defaultChecked={terms.value.enabled} />
            {t.enabled}
          </Label>
          <Label>
            {t.kind}
            <select
              name="kind"
              className={selectClass}
              value={current}
              onChange={(e) => setKind(e.target.value)}
            >
              <option value="FIXED">{t.fixed}</option>
              <option value="PERCENT">{t.percent}</option>
            </select>
          </Label>
          <Label>
            {t.value}
            <Input
              required
              name="value"
              type="number"
              min="0"
              step={current === "PERCENT" ? "0.01" : "1"}
              max={current === "PERCENT" ? 100 : product.price}
              defaultValue={terms.value.value}
            />
          </Label>
          <Label>
            {t.conditions}
            <Input name="conditions" maxLength={500} defaultValue={terms.value.conditions ?? ""} />
          </Label>
          <Button disabled={mutation.busy}>{t.save}</Button>
        </form>
      )}
      {saved && <p role="status">{t.saved}</p>}
    </>
  );
}
export default function VendorCommissions({
  businessId,
  language,
  manage,
}: {
  businessId: string;
  language: Language;
  manage: boolean;
}) {
  const base = "/businesses/" + businessId;
  const t = words[language];
  const [id, setId] = useState("");
  const [revision, setRevision] = useState(0);
  const list = useResource<Product[]>(manage ? base + "/products" : null, revision);
  const product = list?.value?.find((p) => p.id === id);
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-bold sm:text-3xl">{t.title}</h1>
      {manage && (
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">{t.terms}</h2>
          <Feedback
            language={language}
            loading={!list}
            status={list?.status}
            retry={() => setRevision((v) => v + 1)}
          />
          <Label>
            {t.product}
            <select className={selectClass} value={id} onChange={(e) => setId(e.target.value)}>
              <option value="">{t.pick}</option>
              {list?.value
                ?.filter((p) => !p.archived)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {formatMoney(p.price)}
                  </option>
                ))}
            </select>
          </Label>
          {product && (
            <TermsForm
              key={id}
              path={base + "/products/" + id + "/promotion"}
              product={product}
              language={language}
            />
          )}
        </Card>
      )}
      <Ledger
        language={language}
        businessId={businessId}
        manage={manage}
        onChanged={() => setRevision((v) => v + 1)}
      />
      <PerformanceReport language={language} businessId={businessId} revision={revision} />
    </section>
  );
}
