import { useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Feedback, useResource } from "@/network/data";
import { displayAmount, minorUnits } from "@/storefront/checkoutAmounts.mjs";
import type { Language } from "@/lib/language";
type Summary = {
  from: string;
  to: string;
  current: { orders: number; completed: number; netSales: string };
  previous: { orders: number; completed: number; netSales: string };
  pendingPayments: number;
  lowStock: number;
  outOfStock: number;
  payable: string;
  overdue: string;
};
const money = (v: string) => displayAmount(minorUnits(v));
const date = (v: string, language: Language) =>
  new Intl.DateTimeFormat(language === "fr" ? "fr-CM" : "en-CM", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Douala",
  }).format(new Date(v + "T12:00:00+01:00"));
function shift(value: string, days: number) {
  const d = new Date(value + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export default function WeeklySummary({
  businessId,
  language,
}: {
  businessId: string;
  language: Language;
}) {
  const fr = language === "fr";
  const [week, setWeek] = useState(
    () => new URLSearchParams(window.location.search).get("summaryWeek") ?? "",
  );
  const [open, setOpen] = useState(Boolean(week));
  const [revision, setRevision] = useState(0);
  const resource = useResource<Summary>(
    `/businesses/${businessId}/weekly-summary` + (week ? "?week=" + encodeURIComponent(week) : ""),
    revision,
  );
  const latest = useResource<Summary>(
    week ? `/businesses/${businessId}/weekly-summary` : null,
    revision,
  );
  const value = resource?.value;
  function choose(next: string) {
    setWeek(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("summaryWeek", next);
    else url.searchParams.delete("summaryWeek");
    window.history.replaceState({}, "", url);
  }
  const action = (section: string) => `/workspace/${section}?business=${businessId}`;
  return (
    <details
      key={businessId}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="rounded-2xl border bg-card p-5"
    >
      <summary className="cursor-pointer text-lg font-semibold">
        <span className="inline-flex items-center gap-2">
          <CalendarDays className="size-5" aria-hidden="true" />
          {fr ? "Votre semaine en bref" : "Your week in review"}
        </span>
      </summary>
      <div className="mt-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium">
            {value
              ? date(value.from, language) + " – " + date(value.to, language)
              : fr
                ? "Semaine complète précédente"
                : "Last complete week"}
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              aria-label={fr ? "Semaine précédente" : "Previous summary week"}
              disabled={!value || value.from < "1970-01-12"}
              onClick={() => value && choose(shift(value.from, -7))}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              aria-label={fr ? "Semaine suivante" : "Next summary week"}
              disabled={
                !value || !(latest?.value ?? value) || value.from >= (latest?.value ?? value).from
              }
              onClick={() => value && choose(shift(value.from, 7))}
            >
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
            {week && (
              <Button size="sm" variant="outline" onClick={() => choose("")}>
                {fr ? "Dernière semaine" : "Latest week"}
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setRevision((v) => v + 1)}>
              {fr ? "Actualiser le résumé" : "Refresh summary"}
            </Button>
          </div>
        </div>
        <Feedback
          language={language}
          loading={!resource}
          status={resource?.status}
          retry={() => setRevision((v) => v + 1)}
        />
        {value && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                [
                  fr ? "Ventes nettes" : "Net sales",
                  money(value.current.netSales),
                  fr ? "Semaine précédente : " : "Previous week: ",
                  money(value.previous.netSales),
                ],
                [
                  fr ? "Commandes" : "Orders",
                  String(value.current.orders),
                  fr ? "Semaine précédente : " : "Previous week: ",
                  String(value.previous.orders),
                ],
                [
                  fr ? "Commandes terminées" : "Completed orders",
                  String(value.current.completed),
                  fr ? "Semaine précédente : " : "Previous week: ",
                  String(value.previous.completed),
                ],
              ].map(([label, total, comparison, prior]) => (
                <div key={label} className="rounded-xl bg-secondary/60 p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="mt-2 break-words text-xl font-bold tabular-nums">{total}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {comparison}
                    {prior}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {fr
                ? "Ventes vérifiées, livraison comprise, après remboursements. Les remboursements ultérieurs actualisent la semaine de la commande."
                : "Verified sales, including delivery, after refunds. Later refunds update the original order week."}
            </p>
            <div>
              <h3 className="mb-3 font-semibold">
                {fr ? "À suivre maintenant" : "Needs attention now"}
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  [
                    action("payments"),
                    fr ? "Paiements à vérifier" : "Payments to review",
                    String(value.pendingPayments),
                  ],
                  [
                    action("products"),
                    fr ? "Stock faible / ruptures" : "Low stock / out of stock",
                    value.lowStock + " / " + value.outOfStock,
                  ],
                  [
                    action("commissions"),
                    fr ? "Commissions à payer" : "Payable commissions",
                    money(value.payable),
                  ],
                  [
                    action("commissions"),
                    fr ? "Dont en retard" : "Of which overdue",
                    money(value.overdue),
                  ],
                ].map(([href, label, total]) => (
                  <a
                    key={label}
                    href={href}
                    className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm hover:bg-secondary/60"
                  >
                    <span>{label}</span>
                    <span className="text-right font-semibold tabular-nums">{total}</span>
                  </a>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </details>
  );
}
