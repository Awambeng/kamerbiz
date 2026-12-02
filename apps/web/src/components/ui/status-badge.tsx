import { Badge } from "@/components/ui/badge";

const successStates = ["VERIFIED", "COMPLETED", "DELIVERED", "PAID", "ACCEPTED"];
const warningStates = ["SUBMITTED", "PREPARING", "DISPATCHED", "READY_FOR_PICKUP", "PENDING"];
const dangerStates = ["REJECTED", "FAILED", "REVERSED", "REFUNDED"];
const neutralStates = ["NEW", "UNPAID", "NOT_ARRANGED", "DRAFT", "ARCHIVED"];

export function statusTone(
  value: string,
): "success" | "warning" | "destructive" | "muted" | "accent" {
  const state = value.toUpperCase();
  if (successStates.includes(state)) return "success";
  if (warningStates.includes(state)) return "warning";
  if (dangerStates.includes(state)) return "destructive";
  if (neutralStates.includes(state)) return "muted";
  return "accent";
}

export function StatusBadge({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  return (
    <Badge variant={statusTone(value)} className={className}>
      <span className="size-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />
      {label}
    </Badge>
  );
}
