import { useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Language } from "@/lib/language";
import { Feedback, json, read, selectClass, useMutation, useResource, Pager } from "./data";
export const dueDate = (date: string, language: Language) =>
  new Intl.DateTimeFormat(language === "fr" ? "fr-CM" : "en-CM", {
    dateStyle: "medium",
    timeZone: "Africa/Douala",
  }).format(new Date(date + "T12:00:00+01:00"));
export const wholeMoney = (value: string = "0") =>
  new Intl.NumberFormat("fr-CM").format(BigInt(value)).replace(/[\u202f\u00a0]/g, " ") + " FCFA";
const modes = {
  en: { ON_REQUEST: "On request", DAILY: "Daily", WEEKLY: "Weekly", MONTHLY: "Monthly" },
  fr: {
    ON_REQUEST: "Sur demande",
    DAILY: "Chaque jour",
    WEEKLY: "Chaque semaine",
    MONTHLY: "Chaque mois",
  },
};
const days = {
  en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  fr: ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"],
};
type Schedule = {
  mode: keyof typeof modes.en;
  weekday: number;
  monthday: number;
  revision: number;
  nextPaymentOn: string | null;
};
export function SettlementSettings({
  businessId,
  language,
}: {
  businessId: string;
  language: Language;
}) {
  const api = useApi();
  const mutation = useMutation();
  const fr = language === "fr";
  const result = useResource<Schedule>(`/businesses/${businessId}/settlement`, mutation.revision);
  const [mode, setMode] = useState<Schedule["mode"]>();
  const [saved, setSaved] = useState(false);
  const current = mode ?? result?.value?.mode ?? "ON_REQUEST";
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!result?.value) return;
    const form = new FormData(event.currentTarget);
    setSaved(false);
    await mutation.run(async () => {
      await read(
        api,
        `/businesses/${businessId}/settlement`,
        json("PUT", {
          mode: current,
          weekday: Number(form.get("weekday") ?? result.value!.weekday),
          monthday: Number(form.get("monthday") ?? result.value!.monthday),
          expectedRevision: result.value!.revision,
        }),
      );
      setMode(undefined);
      setSaved(true);
    });
  }
  return (
    <details className="rounded-xl border border-border bg-card p-4">
      <summary className="cursor-pointer font-semibold">
        {fr ? "Calendrier des versements" : "Payment schedule"}
      </summary>
      <div className="mt-4 space-y-3">
        <Feedback
          language={language}
          loading={!result}
          status={result?.status ?? mutation.status}
          retry={mutation.refresh}
        />
        {result?.value && (
          <form key={result.value.revision} onSubmit={save} className="grid max-w-xl gap-3">
            <Label htmlFor="settlement-mode">{fr ? "Fréquence" : "Frequency"}</Label>
            <select
              id="settlement-mode"
              className={selectClass}
              value={current}
              onChange={(e) => {
                setMode(e.target.value as Schedule["mode"]);
                setSaved(false);
              }}
            >
              {Object.entries(modes[language]).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            {current === "WEEKLY" && (
              <>
                <Label htmlFor="settlement-weekday">
                  {fr ? "Jour de versement" : "Payment weekday"}
                </Label>
                <select
                  id="settlement-weekday"
                  name="weekday"
                  className={selectClass}
                  defaultValue={result.value.weekday}
                >
                  {days[language].map((day, index) => (
                    <option key={day} value={index + 1}>
                      {day}
                    </option>
                  ))}
                </select>
              </>
            )}
            {current === "MONTHLY" && (
              <Label>
                {fr ? "Jour du mois" : "Day of month"}
                <Input
                  type="number"
                  name="monthday"
                  min={1}
                  max={31}
                  required
                  defaultValue={result.value.monthday}
                />
              </Label>
            )}
            {current === "MONTHLY" && (
              <p className="text-xs text-muted-foreground">
                {fr
                  ? "Si le jour n’existe pas, le versement est dû le dernier jour du mois."
                  : "For shorter months, payment is due on the last day of the month."}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {fr
                ? "Les dates déjà promises sont conservées. Les commissions à verser sans date prennent le prochain jour prévu. Vous pouvez toujours payer plus tôt."
                : "Existing payment dates stay in place. Undated payable commissions get the next scheduled date. You can always pay earlier."}
            </p>
            {result.value.nextPaymentOn && (
              <p className="text-sm">
                {fr ? "Prochaine date enregistrée" : "Current scheduled date"}:{" "}
                {dueDate(result.value.nextPaymentOn, language)}
              </p>
            )}
            <Button disabled={mutation.busy}>
              {fr ? "Enregistrer le calendrier" : "Save schedule"}
            </Button>
          </form>
        )}
        {saved && (
          <p role="status" className="text-sm">
            {fr ? "Calendrier enregistré." : "Payment schedule saved."}
          </p>
        )}
      </div>
    </details>
  );
}

type BusinessBalance = {
  id: string;
  name: string;
  mode: keyof typeof modes.en;
  weekday: number;
  monthday: number;
  payable: string;
  overdue: string;
  dueOn: string | null;
};
export function AgentSettlements({ language, revision }: { language: Language; revision: number }) {
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const fr = language === "fr";
  const result = useResource<BusinessBalance[]>(
    `/agent/settlements?page=${page}`,
    revision + refresh,
  );
  return (
    <section className="space-y-3">
      <h2 className="font-semibold">{fr ? "Versements par entreprise" : "Payments by business"}</h2>
      <Feedback
        language={language}
        loading={!result}
        status={result?.status}
        retry={() => setRefresh((v) => v + 1)}
      />
      {result?.value && !result.value.length && (
        <p className="text-sm text-muted-foreground">
          {fr ? "Vos commissions apparaîtront ici." : "Your commissions will appear here."}
        </p>
      )}
      {!!result?.value?.length && (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table aria-label={fr ? "Versements par entreprise" : "Payments by business"}>
            <TableHeader>
              <TableRow>
                <TableHead>{fr ? "Entreprise" : "Business"}</TableHead>
                <TableHead>{fr ? "À verser" : "Payable"}</TableHead>
                <TableHead className="text-right">
                  {fr ? "Date de versement" : "Payment due"}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.value.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="max-w-48 break-words">
                    <p className="font-medium">{row.name}</p>
                    <p className="text-xs text-muted-foreground">{modes[language][row.mode]}</p>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {wholeMoney(row.payable)}
                    {BigInt(row.overdue) > 0n && (
                      <p className="text-xs font-medium text-destructive">
                        {fr ? "En retard" : "Overdue"}: {wholeMoney(row.overdue)}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    {row.dueOn ? dueDate(row.dueOn, language) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {result?.value && (
        <Pager language={language} count={result.value.length} page={page} setPage={setPage} />
      )}
    </section>
  );
}
