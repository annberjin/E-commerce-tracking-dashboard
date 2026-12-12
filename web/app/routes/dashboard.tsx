// The dashboard: one day filter scopes every tile and chart, and every figure opens the records behind it.
import { ArrowClockwiseIcon, CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react"
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { cn } from "cn"
import { Link, useSearchParams } from "react-router"

import type { Route } from "./+types/dashboard"
import { DailyColumns, RankedBars, SplitBar } from "~/components/charts"
import { DatePicker } from "~/components/date-picker"
import { PageActions, PageHeader, PageHeading } from "~/components/page"
import { statusColor } from "~/components/status-badge"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "~/components/ui/card"
import { fmt, prettyDay, shiftDay, utcToday } from "~/lib/format"
import { dashboardQuery } from "~/lib/queries"
import { queryClient } from "~/lib/query-client"
import { requireAsset } from "~/lib/session"

export { PageErrorBoundary as ErrorBoundary } from "~/components/page"

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await requireAsset(request, "SCREEN:DASHBOARD")
  await queryClient.query(dashboardQuery(new URL(request.url).searchParams.get("date")))
  return null
}

function ordersLink(filters: Record<string, string>) {
  return `/orders?${new URLSearchParams(filters).toString()}`
}

// The change from the same weekday a week earlier. Only a change for the better is colored.
function Delta({ now, before, upIsGood, format }: { now: number; before: number; upIsGood: boolean; format: (n: number) => string }) {
  if (!now && !before) return <span>No change from a week earlier</span>
  const change = now - before
  if (change === 0) return <span>Same as a week earlier</span>
  const pct = before ? Math.round((change / before) * 100) : null
  const good = upIsGood ? change > 0 : change < 0
  return (
    <span className={cn(good && "text-positive")}>
      {change > 0 ? "▲ +" : "▼ "}
      {format(change)}
      {pct !== null ? ` (${pct > 0 ? "+" : ""}${pct}%)` : ""} vs a week earlier
    </span>
  )
}

function Tile({ label, value, to, children }: { label: string; value: string; to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="group">
      <Card size="sm" className="h-full transition-shadow group-hover:ring-foreground/30">
        <CardHeader>
          <CardDescription>{label}</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums">{value}</CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground">{children}</CardContent>
        <CardFooter className="text-muted-foreground group-hover:text-foreground">View records →</CardFooter>
      </Card>
    </Link>
  )
}

export default function Dashboard() {
  const [searchParams, setSearchParams] = useSearchParams()
  const client = useQueryClient()
  const { data: d, isFetching } = useSuspenseQuery(dashboardQuery(searchParams.get("date")))
  const day = d.day
  const today = utcToday()
  const pretty = prettyDay(day)
  const setDay = (next: string) => setSearchParams(next === today ? {} : { date: next })

  const on = { submitted_from: day, submitted_to: day }
  const shipped = { dispatched_from: day, dispatched_to: day }
  const avg = d.placed.orders ? Number(d.placed.value) / d.placed.orders : 0
  const avgBefore = d.placed_last_week.orders ? Number(d.placed_last_week.value) / d.placed_last_week.orders : 0

  return (
    <>
      <PageHeader>
        <PageHeading title="Dashboard">Daily operational metrics, live from the operational database. Every number links to the records behind it.</PageHeading>
        <PageActions>
          <DatePicker value={day} onChange={(next) => setDay(next || today)} max={today} />
          <Button variant="outline" onClick={() => setDay(today)} disabled={day === today}>
            Today
          </Button>
          <Button variant="outline" size="icon" aria-label="Previous day" onClick={() => setDay(shiftDay(day, -1))}>
            <CaretLeftIcon />
          </Button>
          {/* Days after today (UTC) have no orders yet. */}
          <Button variant="outline" size="icon" aria-label="Next day" onClick={() => setDay(shiftDay(day, 1))} disabled={day >= today}>
            <CaretRightIcon />
          </Button>
          <Button variant="outline" onClick={() => void client.invalidateQueries({ queryKey: ["dashboard"] })} disabled={isFetching}>
            <ArrowClockwiseIcon data-icon="inline-start" className={cn(isFetching && "animate-spin")} />
            Refresh
          </Button>
        </PageActions>
      </PageHeader>
      <p className="-mt-2 text-xs text-muted-foreground">Live data as of {fmt.datetime(d.as_of)} UTC</p>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
        <Tile label="Orders placed" value={fmt.int(d.placed.orders)} to={ordersLink(on)}>
          <Delta now={d.placed.orders} before={d.placed_last_week.orders} upIsGood format={fmt.int} />
        </Tile>
        <Tile label="Order value placed" value={fmt.compactMoney(d.placed.value)} to={ordersLink(on)}>
          <Delta now={Number(d.placed.value)} before={Number(d.placed_last_week.value)} upIsGood format={fmt.compactMoney} />
        </Tile>
        <Tile label="Average order value" value={fmt.money(avg)} to={ordersLink(on)}>
          <Delta now={avg} before={avgBefore} upIsGood format={fmt.money} />
        </Tile>
        <Tile label="Orders shipped" value={fmt.int(d.shipped.orders)} to={ordersLink(shipped)}>
          <Delta now={d.shipped.orders} before={d.shipped_last_week.orders} upIsGood format={fmt.int} />
        </Tile>
        <Tile label="Shipped revenue" value={fmt.compactMoney(d.shipped.value)} to={ordersLink(shipped)}>
          Profit {fmt.compactMoney(d.shipped.profit)}
        </Tile>
        <Tile label="Orders cancelled" value={fmt.int(d.cancelled.orders)} to={ordersLink({ status: "CANCELLED", cancelled_from: day, cancelled_to: day })}>
          <Delta now={d.cancelled.orders} before={d.cancelled_last_week.orders} upIsGood={false} format={fmt.int} />
        </Tile>
        {d.open_orders.map((o) => (
          <Tile key={o.status} label={`${o.name} now`} value={fmt.int(o.orders)} to={ordersLink({ status: o.status })}>
            Open orders waiting on staff
          </Tile>
        ))}
        <Tile label="Low-stock products" value={fmt.int(d.low_stock)} to="/products?low_stock=1">
          At or below their threshold now
        </Tile>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Orders per day, last 30 days</CardTitle>
          <CardDescription>Select a column to see that day.</CardDescription>
        </CardHeader>
        <CardContent>
          <DailyColumns
            data={d.trend.map((t) => ({ day: t.day, orders: t.orders, value: Number(t.value) }))}
            selected={day}
            hrefFor={(next) => (next === today ? "/dashboard" : `/dashboard?date=${next}`)}
            format={fmt.int}
            money={fmt.money}
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Order value by category, {pretty}</CardTitle>
          </CardHeader>
          <CardContent>
            <RankedBars
              data={d.categories.map((c) => ({ key: c.code, label: c.name, value: Number(c.value), detail: `${fmt.int(c.units)} units` }))}
              format={fmt.money}
              valueName="Order value"
              hrefFor={(c) => ordersLink({ ...on, category: c.key })}
              empty="No orders on this day."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Top states by order value, {pretty}</CardTitle>
          </CardHeader>
          <CardContent>
            <RankedBars
              data={d.regions.map((r) => ({ key: r.code, label: r.name, value: Number(r.value), detail: `${fmt.int(r.orders)} orders` }))}
              format={fmt.money}
              valueName="Order value"
              hrefFor={(r) => ordersLink({ ...on, region: r.key })}
              empty="No orders on this day."
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Orders placed on {pretty} by current status</CardTitle>
        </CardHeader>
        <CardContent>
          <SplitBar
            parts={d.by_status.map((s) => ({
              key: s.status,
              label: s.name,
              value: s.orders,
              color: statusColor(s.status),
              ink: s.status === "CANCELLED" ? "fill-foreground" : undefined,
            }))}
            format={fmt.int}
            hrefFor={(s) => ordersLink({ ...on, status: s.key })}
            empty="No orders on this day."
          />
        </CardContent>
      </Card>
    </>
  )
}
