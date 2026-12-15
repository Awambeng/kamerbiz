import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function QueueFilters({
  language,
  label,
  hint,
  statuses,
  status,
  onStatus,
  onSearch,
}: {
  language: "en" | "fr";
  label: string;
  hint: string;
  statuses: { value: string; label: string }[];
  status: string;
  onStatus: (value: string) => void;
  onSearch: (value: string) => void;
}) {
  const fr = language === "fr";
  return (
    <form
      role="search"
      className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-end gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_auto_auto] lg:gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(String(new FormData(event.currentTarget).get("search")).trim());
      }}
      onReset={() => {
        onSearch("");
        onStatus("");
      }}
    >
      <Label className="col-span-3 min-w-0 space-y-1.5 lg:col-span-1">
        <span>{label}</span>
        <Input className="h-10" name="search" type="search" placeholder={hint} maxLength={100} />
      </Label>
      <Label className="min-w-0 space-y-1.5">
        <span>{fr ? "Statut" : "Status"}</span>
        <select
          value={status}
          onChange={(event) => onStatus(event.target.value)}
          className="h-10 w-full rounded-lg border border-input bg-card px-2 text-sm"
        >
          <option value="">{fr ? "Tous les statuts" : "All statuses"}</option>
          {statuses.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Label>
      <Button size="sm" className="h-10" type="submit">
        {fr ? "Rechercher" : "Search"}
      </Button>
      <Button
        size="sm"
        className="h-10"
        type="reset"
        variant="outline"
        aria-label={fr ? "Réinitialiser les filtres" : "Clear filters"}
      >
        {fr ? "Effacer" : "Clear"}
      </Button>
    </form>
  );
}
