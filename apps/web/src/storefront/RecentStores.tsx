import { recentStores } from "./recentStores.mjs";
export default function RecentStores({ language }: { language: "en" | "fr" }) {
  const stores = recentStores();
  if (!stores.length) return null;
  return (
    <section
      className="mx-auto w-full max-w-[1600px] px-5 py-5 sm:px-8 lg:px-12"
      aria-labelledby="recent-stores-title"
    >
      <h2 id="recent-stores-title" className="text-sm font-semibold">
        {language === "fr" ? "Vos boutiques récentes" : "Your recent stores"}
      </h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {stores.map((store: { path: string; name: string }) => (
          <li key={store.path}>
            <a
              className="inline-flex min-h-11 max-w-full items-center rounded-lg border bg-card px-3 py-2 text-sm text-primary underline underline-offset-4 [overflow-wrap:anywhere]"
              href={store.path}
            >
              {store.name}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
