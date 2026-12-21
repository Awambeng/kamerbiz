import { useState } from "react";
import { useApi } from "@/auth/api";
import { Feedback, json, read, useMutation, useResource } from "@/network/data";
import type { Language } from "@/lib/language";
type Preferences = {
  paymentReminders: boolean;
  weeklySummaries: boolean;
  revision: number;
  owner: boolean;
};
function Switch({
  checked,
  disabled,
  onCheckedChange,
  ...props
}: {
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (value: boolean) => void;
  "aria-label": string;
}) {
  return (
    <button
      {...props}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={
        "relative h-7 w-12 shrink-0 rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 " +
        (checked ? "border-primary bg-primary" : "border-border bg-input")
      }
    >
      <span
        aria-hidden="true"
        className={
          "absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform " +
          (checked ? "translate-x-5" : "translate-x-0")
        }
      />
    </button>
  );
}
export default function AttentionPreferences({ language }: { language: Language }) {
  const api = useApi(),
    mutation = useMutation(),
    fr = language === "fr";
  const resource = useResource<Preferences>("/account/attention-preferences", mutation.revision);
  const [saved, setSaved] = useState(false);
  async function change(key: "paymentReminders" | "weeklySummaries", value: boolean) {
    if (!resource?.value) return;
    setSaved(false);
    const current = resource.value;
    await mutation.run(async () => {
      await read(
        api,
        "/account/attention-preferences",
        json("PUT", {
          paymentReminders: current.paymentReminders,
          weeklySummaries: current.weeklySummaries,
          [key]: value,
          expectedRevision: current.revision,
        }),
      );
      setSaved(true);
    });
  }
  return (
    <details className="rounded-xl border bg-card p-4">
      <summary className="cursor-pointer text-sm font-semibold">
        {fr ? "Rappels et résumés" : "Reminders and summaries"}
      </summary>
      <div className="mt-4 space-y-4">
        <Feedback
          language={language}
          loading={!resource}
          status={resource?.status ?? mutation.status}
          retry={mutation.refresh}
        />
        {resource?.value && (
          <>
            <label className="flex items-start justify-between gap-4">
              <span>
                <span className="block text-sm font-medium">
                  {fr ? "Rappels de commissions" : "Commission payment reminders"}
                </span>
                <span className="mt-1 block max-w-xl text-xs text-muted-foreground">
                  {fr
                    ? "Les échéances à venir et les retards sont regroupés par boutique. Les retards persistants sont rappelés chaque semaine."
                    : "Upcoming and overdue payments are grouped by shop. Continuing overdue balances are reminded weekly."}
                </span>
              </span>
              <Switch
                aria-label={fr ? "Rappels de commissions" : "Commission payment reminders"}
                checked={resource.value.paymentReminders}
                disabled={mutation.busy}
                onCheckedChange={(value) => void change("paymentReminders", value)}
              />
            </label>
            {resource.value.owner && (
              <label className="flex items-start justify-between gap-4">
                <span>
                  <span className="block text-sm font-medium">
                    {fr ? "Résumé hebdomadaire" : "Weekly business summaries"}
                  </span>
                  <span className="mt-1 block max-w-xl text-xs text-muted-foreground">
                    {fr
                      ? "Un résumé par boutique et par semaine complète, dans vos notifications."
                      : "One summary per shop and completed week, in your notifications."}
                  </span>
                </span>
                <Switch
                  aria-label={fr ? "Résumé hebdomadaire" : "Weekly business summaries"}
                  checked={resource.value.weeklySummaries}
                  disabled={mutation.busy}
                  onCheckedChange={(value) => void change("weeklySummaries", value)}
                />
              </label>
            )}
            <p className="text-xs text-muted-foreground">
              {fr
                ? "Ces mises à jour restent dans KamerBiz. Aucun paiement n’est envoyé automatiquement."
                : "These updates stay in KamerBiz. No payment is sent automatically."}
            </p>
            {saved && (
              <p role="status" className="text-xs">
                {fr ? "Préférences enregistrées." : "Preferences saved."}
              </p>
            )}
          </>
        )}
      </div>
    </details>
  );
}
