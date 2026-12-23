import { useState } from "react";
import type { Language } from "@/lib/language";
import { Feedback, useResource } from "./data";

type Day = { day: string; clicks: number | null };
export default function PromotionTraffic({
  productId,
  language,
  revision,
}: {
  productId: string;
  language: Language;
  revision: number;
}) {
  const [retry, setRetry] = useState(0);
  const data = useResource<Day[]>(`/agent/performance/${productId}/traffic`, revision + retry);
  const french = language === "fr";
  const title = french
    ? "Trafic quotidien · 14 jours complets"
    : "Daily traffic · 14 complete days";
  const missing = french ? "Mesure incomplète" : "Not fully measured";
  const date = (value: string) =>
    new Intl.DateTimeFormat(language, {
      day: "numeric",
      month: "short",
      timeZone: "Africa/Douala",
    }).format(new Date(value + "T12:00:00Z"));
  const measured = data?.value?.some((day) => day.clicks !== null);
  const max = Math.max(1, ...(data?.value ?? []).map((day) => day.clicks ?? 0));
  return (
    <figure className="min-w-0 space-y-2 rounded-xl border p-3">
      <figcaption className="text-sm font-semibold">{title}</figcaption>
      <Feedback
        language={language}
        loading={!data}
        status={data?.status}
        retry={() => setRetry((n) => n + 1)}
      />
      {data?.value && !measured && (
        <p className="text-sm text-muted-foreground">
          {french
            ? "Le trafic apparaîtra après une journée complète."
            : "Traffic appears after your first complete day."}
        </p>
      )}
      {data?.value && measured && (
        <>
          <svg viewBox="0 0 420 130" className="w-full text-primary" role="img" aria-label={title}>
            <title>{title}</title>
            {data.value.map((day, index) => (
              <g key={day.day}>
                <title>
                  {date(day.day)}: {day.clicks === null ? missing : day.clicks}
                </title>
                {day.clicks === null ? (
                  <path
                    d={`M${index * 30 + 4} 115h22`}
                    stroke="currentColor"
                    strokeDasharray="3 3"
                  />
                ) : (
                  <rect
                    x={index * 30 + 4}
                    y={115 - Math.max(1, (day.clicks / max) * 100)}
                    width="22"
                    height={Math.max(1, (day.clicks / max) * 100)}
                    rx="3"
                    fill="currentColor"
                  />
                )}
              </g>
            ))}
          </svg>
          {data.value.length > 0 && (
            <div className="flex justify-between text-xs text-muted-foreground" aria-hidden="true">
              <span>{date(data.value[0].day)}</span>
              <span>{date(data.value[data.value.length - 1].day)}</span>
            </div>
          )}
          {data.value.some((day) => day.clicks === null) && (
            <p className="text-xs text-muted-foreground">
              {french ? "Pointillés : mesure incomplète." : "Dashed: not fully measured."}
            </p>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer">
              {french ? "Voir les valeurs quotidiennes" : "View daily values"}
            </summary>
            <table className="mt-2 w-full text-left">
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">{french ? "Clics" : "Clicks"}</th>
                </tr>
              </thead>
              <tbody>
                {data.value.map((day) => (
                  <tr key={day.day}>
                    <th scope="row" className="font-normal">
                      {date(day.day)}
                    </th>
                    <td>{day.clicks === null ? missing : day.clicks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </figure>
  );
}
