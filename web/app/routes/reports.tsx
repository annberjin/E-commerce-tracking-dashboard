// Warehouse status, the intraday sweep button, Power BI style reports from the reporting database, and
// RQ-03 (monthly shipped sales) straight from the operational database.
import { ArrowsClockwiseIcon } from "@phosphor-icons/react"
import { keepPreviousData, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, useState } from "react"

import type { Route } from "./+types/reports"
import { SeriesLines } from "~/components/charts"
import { DatePicker } from "~/components/date-picker"
import { notifyDone, notifyError, notifyProblem } from "~/components/notify"
import { PageHeader, PageHeading } from "~/components/page"
import { SimpleTable } from "~/components/simple-table"
import { Button } from "~/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { Field, FieldLabel } from "~/components/ui/field"
import { Skeleton } from "~/components/ui/skeleton"
import { Spinner } from "~/components/ui/spinner"
import { post } from "~/lib/api"
import { fmt, utcToday } from "~/lib/format"
import { monthlySalesQuery, reportQuery, warehouseStatusQuery } from "~/lib/queries"
import { queryClient } from "~/lib/query-client"
import { requireAsset } from "~/lib/session"
import type { Cell, Report, SweepResult } from "~/lib/types"

export { PageErrorBoundary as ErrorBoundary } from "~/components/page"

function yearStart() {
  return `${new Date().getUTCFullYear()}-01-01`
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await requireAsset(request, "REPORT:WAREHOUSE", "REPORT:MONTHLY_SALES")
  const status = await queryClient.query(warehouseStatusQuery)
  await Promise.all([
    queryClient.query(monthlySalesQuery(yearStart(), utcToday())),
    status.ready ? queryClient.query(reportQuery("quarterly_region")) : null,
    status.ready ? queryClient.query(reportQuery("top_products_last_quarter")) : null,
  ])
  return null
}

const text = (value: Cell) => (value === null ? "" : String(value))

export default function Reports() {
  const { data: status } = useSuspenseQuery(warehouseStatusQuery)
  const client = useQueryClient()
  const sweep = useMutation({
    mutationFn: () => post<SweepResult>("/api/warehouse/sweep"),
    onSuccess: ({ sweep: s }) => {
      const rows = Object.values(s.extracted).reduce((sum, n) => sum + n, 0)
      const message = `Sweep ${s.sweep_id} loaded ${fmt.int(rows)} changed rows in ${s.seconds}\u00a0s.`
      const detail = `Reconciliation with the operational database: ${s.reconciliation}`
      if (s.reconciliation === "MATCH") notifyDone(`${message} ${detail}`)
      else notifyProblem(message, detail, "WARNING")
    },
    onError: notifyError,
    // A failed sweep is listed with its reason, so the status is read again either way.
    onSettled: () => client.invalidateQueries({ queryKey: ["warehouse"] }),
  })

  const sweeps = (
    <div className="flex min-w-0 flex-col gap-2">
      <h3 className="font-medium">Recent sweeps</h3>
      <SimpleTable
        columns={[
          { label: "Sweep", numeric: true },
          { label: "Started (UTC)" },
          { label: "Status" },
          { label: "By" },
          { label: "Rows", numeric: true },
          { label: "Reconciliation" },
          { label: "Seconds", numeric: true },
        ]}
        rows={(status.sweeps ?? []).map((r) => [
          text(r[0]),
          fmt.datetime(r[1]),
          text(r[2]),
          text(r[3]),
          fmt.int(r[4]),
          r[2] === "FAILED" ? `Failed: ${text(r[7]) || "see the sweep log"}` : text(r[5]),
          text(r[6]),
        ])}
        empty="No sweep has run yet."
      />
    </div>
  )

  return (
    <>
      <PageHeader>
        <PageHeading title="Reports">
          The warehouse is loaded from the operational database by intraday sweeps. The reports below read the reporting database that Power BI would import; the monthly sales
          report reads the operational database directly.
        </PageHeading>
      </PageHeader>

      <Card>
        <CardHeader>
          <CardTitle>{status.ready ? "Warehouse and intraday sweeps" : "Warehouse"}</CardTitle>
          <CardDescription>
            {status.ready && status.core ? (
              <>
                Reporting data as of {fmt.datetime(status.refresh?.data_as_of)} UTC (sweep {status.refresh?.sweep_id}). Core: {fmt.int(status.core.orders)} orders,{" "}
                {fmt.int(status.core.order_lines)} lines, {fmt.int(status.core.shipments)} shipments. Numbers for the current quarter are provisional until it closes.
              </>
            ) : (
              status.message
            )}
          </CardDescription>
          <CardAction>
            <Button onClick={() => sweep.mutate()} disabled={sweep.isPending}>
              {sweep.isPending ? <Spinner data-icon="inline-start" /> : <ArrowsClockwiseIcon data-icon="inline-start" />}
              {sweep.isPending ? "Sweeping…" : "Run intraday sweep now"}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {status.ready ? (
            <div className="grid gap-4 xl:grid-cols-2">
              {sweeps}
              <div className="flex min-w-0 flex-col gap-2">
                <h3 className="font-medium">Watermarks (newest change already swept)</h3>
                <SimpleTable columns={[{ label: "Source table" }, { label: "Watermark (UTC)" }]} rows={(status.watermarks ?? []).map((r) => [text(r[0]), text(r[1])])} />
              </div>
            </div>
          ) : status.sweeps ? (
            sweeps
          ) : null}
        </CardContent>
      </Card>

      {status.ready ? (
        // Right after the first sweep these reports are not loaded yet; they appear when they are.
        <Suspense fallback={<Skeleton className="h-72 w-full" />}>
          <WarehouseReports storage={status.storage ?? []} />
        </Suspense>
      ) : null}

      <MonthlySales />
    </>
  )
}

// Region colors follow the region, never its rank: the named regions take the categorical slots in a
// fixed (alphabetical) order, and orders without a region stay gray.
function regionColors(regions: string[]) {
  const named = regions.filter((r) => r !== "Unassigned")
  return (region: string) => {
    const slot = named.indexOf(region)
    return slot >= 0 && slot < 4 ? `var(--chart-${slot + 1})` : "var(--chart-muted)"
  }
}

function WarehouseReports({ storage }: { storage: Cell[][] }) {
  const { data: quarterly } = useSuspenseQuery(reportQuery("quarterly_region"))
  const { data: top } = useSuspenseQuery(reportQuery("top_products_last_quarter"))
  const quarters = [...new Set(quarterly.rows.map((r) => text(r[0])))]
  const regions = [...new Set(quarterly.rows.map((r) => text(r[1])))].sort((a, b) => (a === "Unassigned" ? 1 : b === "Unassigned" ? -1 : a.localeCompare(b)))
  const color = regionColors(regions)
  const series = (metric: number) =>
    regions.map((region, i) => ({
      key: `r${i}`,
      name: region,
      color: color(region),
      values: quarters.map((q) => Number(quarterly.rows.find((r) => r[0] === q && r[1] === region)?.[metric] ?? 0)),
    }))
  const asOf = (report: Report) => (report.refresh ? `Data as of ${fmt.datetime(report.refresh.data_as_of)} UTC` : "")

  return (
    <>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Revenue by region, per quarter</CardTitle>
          </CardHeader>
          <CardContent>
            <SeriesLines periods={quarters} series={series(4)} format={fmt.money} tickFormat={fmt.compactMoney} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Profit by region, per quarter</CardTitle>
          </CardHeader>
          <CardContent>
            <SeriesLines periods={quarters} series={series(6)} format={fmt.money} tickFormat={fmt.compactMoney} />
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Quarterly revenue and profit by region</CardTitle>
          <CardDescription>{asOf(quarterly)}</CardDescription>
        </CardHeader>
        <CardContent>
          <SimpleTable
            className="max-h-[28rem]"
            columns={[
              { label: "Quarter" },
              { label: "Region" },
              { label: "Orders", numeric: true },
              { label: "Units", numeric: true },
              { label: "Revenue", numeric: true },
              { label: "Cost", numeric: true },
              { label: "Profit", numeric: true },
              { label: "Margin %", numeric: true },
            ]}
            rows={quarterly.rows.map((r) => [text(r[0]), text(r[1]), fmt.int(r[2]), fmt.int(r[3]), fmt.money(r[4]), fmt.money(r[5]), fmt.money(r[6]), text(r[7])])}
          />
        </CardContent>
      </Card>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{top.rows.length ? `Top products by profit, ${text(top.rows[0]?.[0] ?? "")}` : "Top products in the latest complete quarter"}</CardTitle>
          </CardHeader>
          <CardContent>
            <SimpleTable
              columns={[{ label: "Code" }, { label: "Product" }, { label: "Units", numeric: true }, { label: "Revenue", numeric: true }, { label: "Profit", numeric: true }]}
              rows={top.rows.map((r) => [text(r[1]), text(r[2]), fmt.int(r[4]), fmt.money(r[5]), fmt.money(r[6])])}
              empty="No complete quarter yet."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>How the fact table is stored</CardTitle>
            <CardDescription>DuckDB stores each column separately and compresses it, which is why scans of a few columns stay fast.</CardDescription>
          </CardHeader>
          <CardContent>
            <SimpleTable columns={[{ label: "Column" }, { label: "Compression" }, { label: "Segments", numeric: true }]} rows={storage.map((r) => [text(r[0]), text(r[1]), text(r[2])])} />
          </CardContent>
        </Card>
      </div>
    </>
  )
}

function MonthlySales() {
  const today = utcToday()
  const [start, setStart] = useState(yearStart())
  const [end, setEnd] = useState(today)
  const [applied, setApplied] = useState({ start: yearStart(), end: today })
  const report = useQuery({ ...monthlySalesQuery(applied.start, applied.end), placeholderData: keepPreviousData })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Monthly shipped sales from the operational database (RQ-03)</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            setApplied({ start, end })
          }}
        >
          <Field className="w-36 gap-1">
            <FieldLabel htmlFor="monthly-start" className="text-muted-foreground">
              From
            </FieldLabel>
            <DatePicker id="monthly-start" value={start} onChange={setStart} max={today} className="w-full" />
          </Field>
          <Field className="w-36 gap-1">
            <FieldLabel htmlFor="monthly-end" className="text-muted-foreground">
              To
            </FieldLabel>
            <DatePicker id="monthly-end" value={end} onChange={setEnd} max={today} className="w-full" />
          </Field>
          <Button type="submit" disabled={report.isFetching}>
            {report.isFetching ? <Spinner data-icon="inline-start" /> : null}
            Run report
          </Button>
        </form>
        {report.isError ? (
          <p className="text-destructive">{report.error.message}</p>
        ) : report.data ? (
          <SimpleTable
            columns={[{ label: "Month" }, { label: "Orders", numeric: true }, { label: "Sales", numeric: true }, { label: "Profit", numeric: true }]}
            rows={[
              ...report.data.months.map((m) => [m.month, fmt.int(m.orders), fmt.money(m.sales), fmt.money(m.profit)]),
              ...(report.data.months.length
                ? [[<strong key="t">Total</strong>, fmt.int(report.data.total.orders), fmt.money(report.data.total.sales), fmt.money(report.data.total.profit)]]
                : []),
            ]}
            empty="No orders were shipped between these dates."
          />
        ) : null}
      </CardContent>
    </Card>
  )
}
