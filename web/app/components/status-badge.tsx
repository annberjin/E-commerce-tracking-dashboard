import { cn } from "cn"

import { Badge } from "~/components/ui/badge"

// Order statuses keep their categorical chart color in a fixed order, shown as a mark beside the name,
// so the color is never the only cue.
const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-chart-1",
  READY_TO_SHIP: "bg-chart-2",
  SHIPPED: "bg-chart-3",
  CANCELLED: "bg-chart-4",
}

export const STATUS_ORDER = Object.keys(STATUS_COLORS)

export function statusColor(code: string) {
  const slot = STATUS_ORDER.indexOf(code)
  return slot >= 0 ? `var(--chart-${slot + 1})` : "var(--chart-muted)"
}

export function StatusBadge({ code, name }: { code: string; name?: string | null }) {
  return (
    <Badge variant="outline" className="gap-1.5 font-normal">
      <span aria-hidden className={cn("size-2 shrink-0", STATUS_COLORS[code] ?? "bg-chart-muted")} />
      {name ?? code.replaceAll("_", " ").toLowerCase()}
    </Badge>
  )
}
