import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, ChevronsUpDown, LogOut, Plus, Settings2, Store, X } from "lucide-react";
import type { Language } from "@/lib/language";
import { BrandMark, Logo } from "@/components/brand/logo";

type Business = { id: string; name: string; slug: string };
export type WorkspaceNavItem<T extends string> = { id: T; label: string; icon: LucideIcon };
const words = {
  en: {
    businesses: "Your businesses",
    add: "Add business",
    close: "Close menu",
    settings: "Settings",
    signOut: "Sign out",
    store: "View store",
    switch: "Switch business",
    user: "KamerBiz user",
  },
  fr: {
    businesses: "Vos entreprises",
    add: "Ajouter une entreprise",
    close: "Fermer le menu",
    settings: "Paramètres",
    signOut: "Se déconnecter",
    store: "Voir la boutique",
    switch: "Changer d’entreprise",
    user: "Utilisateur KamerBiz",
  },
};
export default function WorkspaceSidebar<T extends string>({
  language,
  collapsed,
  mobile = false,
  groups,
  active,
  counts,
  businesses,
  selected,
  agent,
  name,
  role,
  onNavigate,
  onSelectBusiness,
  onAddBusiness,
  onClose,
  onSignOut,
  onSettings,
}: {
  language: Language;
  collapsed: boolean;
  mobile?: boolean;
  groups: { label: string; items: WorkspaceNavItem<T>[] }[];
  active: string;
  counts: Partial<Record<T, number>>;
  businesses: Business[];
  selected: Business | null;
  agent: boolean;
  name?: string;
  role: string;
  onNavigate: (id: T) => void;
  onSelectBusiness: (id: string) => void;
  onAddBusiness: () => void;
  onClose: () => void;
  onSignOut: () => void;
  onSettings: () => void;
}) {
  const t = words[language];
  return (
    <div
      className="workspace-sidebar on-forest flex h-full w-full min-h-0 min-w-0 flex-col overflow-hidden text-primary-foreground"
      data-collapsed={collapsed}
    >
      <div
        className={`flex h-16 shrink-0 items-center border-b border-white/10 ${collapsed ? "justify-center px-2" : "justify-between px-5"}`}
      >
        <a
          href="/"
          className="rounded-md focus-visible:ring-2 focus-visible:ring-accent"
          aria-label="KamerBiz"
        >
          {collapsed ? <BrandMark inverted className="h-8" /> : <Logo inverted compact />}
        </a>
        {mobile && (
          <button type="button" className="sidebar-icon" aria-label={t.close} onClick={onClose}>
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {!agent && (
        <div className={`shrink-0 border-b border-white/10 ${collapsed ? "p-2" : "p-3"}`}>
          {collapsed ? (
            <button
              type="button"
              className="sidebar-icon mx-auto"
              onClick={() => onNavigate(groups[0].items[0].id)}
              title={selected?.name ?? t.businesses}
              aria-label={selected?.name ?? t.businesses}
            >
              <Store className="size-5" aria-hidden="true" />
            </button>
          ) : (
            <details className="sidebar-business group relative">
              <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.06] p-2.5 [&::-webkit-details-marker]:hidden">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-xs font-semibold">
                  {selected?.name.slice(0, 1).toUpperCase() ?? <Store className="size-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">
                    {selected?.name ?? t.businesses}
                  </span>
                  <span className="block text-[11px] text-primary-foreground/60">
                    {role || t.switch}
                  </span>
                </span>
                <ChevronsUpDown
                  className="size-3.5 shrink-0 text-primary-foreground/60"
                  aria-hidden="true"
                />
              </summary>
              <div className="sidebar-business-options absolute inset-x-0 top-full z-40 mt-2 max-h-52 space-y-1 overflow-y-auto rounded-lg border border-white/15 p-1.5 shadow-float">
                {businesses.map((business) => (
                  <button
                    key={business.id}
                    type="button"
                    className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-left text-xs hover:bg-white/10"
                    aria-current={selected?.id === business.id ? "true" : undefined}
                    onClick={(event) => {
                      event.currentTarget.closest("details")?.removeAttribute("open");
                      onSelectBusiness(business.id);
                    }}
                  >
                    <span className="min-w-0 flex-1 truncate">{business.name}</span>
                  </button>
                ))}
              </div>
            </details>
          )}
          {!collapsed && (
            <button
              type="button"
              className="mt-2 flex min-h-8 w-full items-center gap-2 px-2.5 text-xs text-primary-foreground/70 hover:text-primary-foreground"
              onClick={onAddBusiness}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              {t.add}
            </button>
          )}
        </div>
      )}
      <nav
        aria-label={language === "fr" ? "Navigation principale" : "Main navigation"}
        className={`no-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-y-contain py-4 ${collapsed ? "px-2" : "px-3"}`}
      >
        {groups
          .filter((group) => group.items.length)
          .map((group) => (
            <div key={group.label} className="space-y-1">
              {!collapsed && (
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary-foreground/60">
                  {group.label}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const count = counts[item.id] ?? 0;
                const current = active === item.id;
                return (
                  <div key={item.id} className="relative">
                    <button
                      type="button"
                      title={collapsed ? item.label : undefined}
                      aria-label={item.label}
                      aria-current={current ? "page" : undefined}
                      aria-description={count > 0 ? String(count) : undefined}
                      disabled={!selected && !["agent", "notifications", "admin"].includes(item.id)}
                      onClick={() => onNavigate(item.id)}
                      className={`sidebar-nav-item relative flex min-h-10 w-full items-center gap-3 rounded-lg text-[13px] font-medium disabled:opacity-40 ${collapsed ? "justify-center px-2" : count > 0 ? "px-3 pr-10" : "px-3"} ${current ? "sidebar-nav-active" : "text-primary-foreground/70 hover:bg-white/[0.06] hover:text-primary-foreground"}`}
                    >
                      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                      {!collapsed && (
                        <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
                      )}
                    </button>
                    {count > 0 &&
                      (collapsed ? (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-2 top-2 size-1.5 rounded-full bg-accent"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
                        >
                          {count > 99 ? "99+" : count}
                        </span>
                      ))}
                  </div>
                );
              })}
            </div>
          ))}
        {selected && !agent && (
          <a
            href={`/store/${selected.slug}`}
            target="_blank"
            rel="noreferrer"
            aria-label={t.store}
            title={collapsed ? t.store : undefined}
            className={`flex min-h-10 items-center gap-3 rounded-lg text-[13px] text-primary-foreground/70 hover:bg-white/[0.06] hover:text-primary-foreground ${collapsed ? "justify-center px-2" : "px-3"}`}
          >
            <Store className="size-[18px] shrink-0" aria-hidden="true" />
            {!collapsed && (
              <>
                <span className="flex-1">{t.store}</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </>
            )}
          </a>
        )}
        {agent && businesses.length > 0 && (
          <a
            href="/workspace/overview"
            className="block px-3 py-2 text-xs text-primary-foreground/70 underline"
          >
            {language === "fr" ? "Espace entreprise" : "Business workspace"}
          </a>
        )}
      </nav>
      <div
        className={`shrink-0 border-t border-white/10 ${collapsed ? "space-y-1 p-2" : "space-y-2 p-3"}`}
      >
        <div
          className={`flex min-h-11 items-center gap-2.5 ${collapsed ? "justify-center" : "pl-2"}`}
        >
          {!collapsed && (
            <>
              <span
                className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-xs font-semibold"
                aria-hidden="true"
              >
                {(name ?? "K").slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold">{name ?? t.user}</span>
                <span className="text-[11px] text-primary-foreground/60">{t.settings}</span>
              </span>
            </>
          )}
          <button
            type="button"
            onClick={onSettings}
            aria-label={t.settings}
            title={t.settings}
            aria-current={active === "settings" ? "page" : undefined}
            className="sidebar-icon"
          >
            <Settings2 className="size-4" aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          title={collapsed ? t.signOut : undefined}
          aria-label={t.signOut}
          className={`flex min-h-9 w-full items-center gap-3 rounded-lg text-xs text-primary-foreground/65 hover:bg-white/[0.06] hover:text-primary-foreground ${collapsed ? "justify-center" : "px-3"}`}
        >
          <LogOut className="size-4" aria-hidden="true" />
          {!collapsed && t.signOut}
        </button>
      </div>
    </div>
  );
}
