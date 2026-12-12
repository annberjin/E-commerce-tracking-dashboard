// Charts on the shadcn chart component (Recharts), following the data-visualization rules used across
// this app: thin marks with a rounded data end, a recessive grid, one accent hue or the fixed
// categorical order, selective labels, a tooltip on every mark, and a table view for every chart so no
// value depends on hovering or on color alone.
import { cn } from "cn"
import { useState } from "react"
import { Link } from "react-router"
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, Rectangle, XAxis, YAxis } from "recharts"
import type { BarShapeProps } from "recharts"

import { SimpleTable, type SimpleColumn } from "~/components/simple-table"
import { Button } from "~/components/ui/button"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "~/components/ui/chart"

// The chart and, on request, the same numbers as a table.
function WithTable({ columns, rows, children }: { columns: SimpleColumn[]; rows: React.ReactNode[][]; children: React.ReactNode }) {
  const [table, setTable] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      {children}
      <Button variant="link" size="xs" className="w-fit px-0" onClick={() => setTable(!table)}>
        {table ? "Hide table" : "Show table"}
      </Button>
      {table ? <SimpleTable columns={columns} rows={rows} className="max-h-64" /> : null}
    </div>
  )
}

export function ChartEmpty({ children }: { children: React.ReactNode }) {
  return <p className="py-10 text-center text-xs text-muted-foreground">{children}</p>
}

// --- Columns over time: the selected day in the accent, the rest de-emphasized ---------------------------

export interface DayPoint {
  day: string
  orders: number
  value: number
}

export function DailyColumns({
  data,
  selected,
  hrefFor,
  format,
  money,
}: {
  data: DayPoint[]
  selected: string
  hrefFor: (day: string) => string
  format: (n: number) => string
  money: (n: number) => string
}) {
  const config = { orders: { label: "Orders placed" } } satisfies ChartConfig
  // A tick every seventh day, counted back from the last one so the latest day is always labelled.
  const ticks = data.filter((_, i) => i % 7 === (data.length - 1) % 7).map((d) => d.day)
  return (
    <WithTable
      columns={[{ label: "Day" }, { label: "Orders placed", numeric: true }, { label: "Value placed", numeric: true }]}
      rows={data.map((d) => [d.day, format(d.orders), money(d.value)])}
    >
      <ChartContainer config={config} className="aspect-auto h-56 w-full">
        <BarChart data={data} margin={{ top: 20, right: 4, left: 4, bottom: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="day" ticks={ticks} tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(day: string) => day.slice(5)} />
          <YAxis width={40} tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={(n: number) => format(n)} />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                hideIndicator
                labelFormatter={(_, payload) => {
                  const point = payload?.[0]?.payload as DayPoint | undefined
                  return point ? `${point.day} · ${money(point.value)} placed` : ""
                }}
                formatter={(value) => (
                  <span className="flex w-full justify-between gap-4">
                    <span className="text-muted-foreground">Orders placed</span>
                    <span className="font-mono tabular-nums">{format(Number(value))}</span>
                  </span>
                )}
              />
            }
          />
          <Bar
            dataKey="orders"
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
            // Each column is a link to its day, so it also opens in a new tab with Ctrl or Cmd.
            shape={(props: BarShapeProps) => {
              const day = (props.payload as DayPoint).day
              return (
                <Link to={hrefFor(day)} preventScrollReset aria-label={day}>
                  <Rectangle {...props} fill={day === selected ? "var(--chart-1)" : "var(--chart-muted)"} />
                </Link>
              )
            }}
          >
            <LabelList
              dataKey="orders"
              position="top"
              className="fill-foreground"
              content={({ x, y, width, value, index }) =>
                data[index ?? -1]?.day === selected ? (
                  <text x={Number(x) + Number(width) / 2} y={Number(y) - 6} textAnchor="middle" className="fill-foreground text-[11px] tabular-nums">
                    {format(Number(value))}
                  </text>
                ) : null
              }
            />
          </Bar>
        </BarChart>
      </ChartContainer>
    </WithTable>
  )
}

// --- Ranked horizontal bars in one hue -------------------------------------------------------------------

export interface RankedPoint {
  key: string
  label: string
  value: number
  detail: string
}

export function RankedBars({
  data,
  format,
  valueName,
  hrefFor,
  empty,
}: {
  data: RankedPoint[]
  format: (n: number) => string
  valueName: string
  hrefFor: (point: RankedPoint) => string
  empty: string
}) {
  if (!data.length) return <ChartEmpty>{empty}</ChartEmpty>
  const config = { value: { label: valueName } } satisfies ChartConfig
  return (
    <WithTable columns={[{ label: "Name" }, { label: valueName, numeric: true }]} rows={data.map((d) => [d.label, format(d.value)])}>
      <ChartContainer config={config} className="aspect-auto w-full" style={{ height: data.length * 30 + 8 }}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 80, left: 0, bottom: 0 }} accessibilityLayer>
          <YAxis
            type="category"
            dataKey="label"
            width={150}
            tickLine={false}
            axisLine={false}
            tickFormatter={(label: string) => (label.length > 22 ? `${label.slice(0, 21)}…` : label)}
          />
          <XAxis type="number" hide />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                hideIndicator
                labelFormatter={(_, payload) => {
                  const point = payload?.[0]?.payload as RankedPoint | undefined
                  return point ? `${point.label} · ${point.detail}` : ""
                }}
                formatter={(value) => (
                  <span className="flex w-full justify-between gap-4">
                    <span className="text-muted-foreground">{valueName}</span>
                    <span className="font-mono tabular-nums">{format(Number(value))}</span>
                  </span>
                )}
              />
            }
          />
          <Bar
            dataKey="value"
            fill="var(--chart-1)"
            isAnimationActive={false}
            radius={[0, 4, 4, 0]}
            barSize={16}
            shape={(props: BarShapeProps) => (
              <Link to={hrefFor(props.payload as RankedPoint)} aria-label={(props.payload as RankedPoint).label}>
                <Rectangle {...props} />
              </Link>
            )}
          >
            <LabelList dataKey="value" position="right" offset={6} className="fill-foreground text-[11px] tabular-nums" formatter={(v) => format(Number(v))} />
          </Bar>
        </BarChart>
      </ChartContainer>
    </WithTable>
  )
}

// --- One whole split into parts: a segmented bar, shares printed where they fit, a legend in order ---------

export interface SplitPart {
  key: string
  label: string
  value: number
  color: string
  // The share printed inside the block: white, or text ink on a light fill such as the light-mode yellow.
  ink?: string
}

export function SplitBar({ parts, format, hrefFor, empty }: { parts: SplitPart[]; format: (n: number) => string; hrefFor: (part: SplitPart) => string; empty: string }) {
  const visible = parts.filter((p) => p.value > 0)
  const total = visible.reduce((sum, p) => sum + p.value, 0)
  if (!total) return <ChartEmpty>{empty}</ChartEmpty>
  const share = (value: number) => `${Math.round((value / total) * 100)}%`
  const config = Object.fromEntries(visible.map((p) => [p.key, { label: p.label, color: undefined }])) satisfies ChartConfig
  const row = Object.fromEntries(visible.map((p) => [p.key, p.value]))
  return (
    <WithTable
      columns={[{ label: "Status" }, { label: "Orders", numeric: true }, { label: "Share", numeric: true }]}
      rows={visible.map((p) => [p.label, format(p.value), share(p.value)])}
    >
      <ChartContainer config={config} className="aspect-auto h-20 w-full">
        <BarChart data={[row]} layout="vertical" margin={{ top: 0, right: 0, left: 0, bottom: 0 }} barSize={32} accessibilityLayer>
          <XAxis type="number" hide domain={[0, total]} />
          <YAxis type="category" hide />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                hideLabel
                formatter={(value, name) => (
                  <span className="flex w-full justify-between gap-4">
                    <span className="text-muted-foreground">{config[String(name)]?.label ?? name}</span>
                    <span className="font-mono tabular-nums">
                      {format(Number(value))} ({share(Number(value))})
                    </span>
                  </span>
                )}
              />
            }
          />
          <ChartLegend itemSorter={null} content={<ChartLegendContent />} />
          {visible.map((part, index) => (
            <Bar
              key={part.key}
              dataKey={part.key}
              name={part.label}
              stackId="split"
              isAnimationActive={false}
              fill={part.color}
              stroke="var(--card)"
              strokeWidth={2}
              radius={index === visible.length - 1 ? [0, 4, 4, 0] : 0}
              shape={(props: BarShapeProps) => (
                <Link to={hrefFor(part)} aria-label={part.label}>
                  <Rectangle {...props} />
                </Link>
              )}
            >
              <LabelList
                dataKey={part.key}
                content={({ x, y, width, height, value }) =>
                  Number(width) > 44 ? (
                    <text x={Number(x) + 8} y={Number(y) + Number(height) / 2 + 4} className={cn("text-xs font-semibold", part.ink ?? "fill-white")}>
                      {share(Number(value))}
                    </text>
                  ) : null
                }
              />
            </Bar>
          ))}
        </BarChart>
      </ChartContainer>
    </WithTable>
  )
}

// --- Several series over the same periods: 2px lines, end labels, a legend, a shared tooltip ----------------

export interface Series {
  key: string
  name: string
  color: string
  values: number[]
}

// A round axis maximum (1, 2, 2.5 or 5 times a power of ten) a little above the largest value.
function niceMax(value: number) {
  if (value <= 0) return 1
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const step = ([1, 2, 2.5, 5, 10].find((s) => s * magnitude >= value / 4) ?? 10) * magnitude
  return Math.ceil(value / step) * step
}

// End labels that would overlap are pushed apart (14px at least) and, if that runs past the baseline,
// the whole column moves up, so every series keeps its name. Returns each series' shift in pixels.
function labelShifts(ends: { key: string; value: number }[], max: number, plotHeight: number) {
  const placed = ends.map((end) => ({ key: end.key, raw: plotHeight * (1 - end.value / max), y: 0 })).sort((a, b) => a.raw - b.raw)
  placed.forEach((end, i) => {
    end.y = i ? Math.max(end.raw, placed[i - 1].y + 14) : end.raw
  })
  const overflow = placed.length ? placed[placed.length - 1].y - plotHeight : 0
  if (overflow > 0) placed.forEach((end) => (end.y -= overflow))
  return new Map(placed.map((end) => [end.key, end.y - end.raw]))
}

export function SeriesLines({
  periods,
  series,
  format,
  tickFormat,
}: {
  periods: string[]
  series: Series[]
  format: (n: number) => string
  tickFormat: (n: number) => string
}) {
  if (!periods.length) return <ChartEmpty>No data yet.</ChartEmpty>
  const config = Object.fromEntries(series.map((s) => [s.key, { label: s.name }])) satisfies ChartConfig
  const data = periods.map((period, i) => ({ period, ...Object.fromEntries(series.map((s) => [s.key, s.values[i] ?? 0])) }))
  const last = periods.length - 1
  const max = niceMax(Math.max(...series.flatMap((s) => s.values)))
  // h-64 (256px) less the top margin and the axis row: the height the lines are drawn in.
  const shifts = labelShifts(series.map((s) => ({ key: s.key, value: s.values[last] ?? 0 })), max, 256 - 12 - 30)
  return (
    <WithTable
      columns={[{ label: "Period" }, ...series.map((s) => ({ label: s.name, numeric: true }))]}
      rows={periods.map((period, i) => [period, ...series.map((s) => format(s.values[i] ?? 0))])}
    >
      <ChartContainer config={config} className="aspect-auto h-64 w-full">
        <LineChart data={data} margin={{ top: 12, right: 72, left: 4, bottom: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="period" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis width={56} domain={[0, max]} tickLine={false} axisLine={false} tickFormatter={(n: number) => tickFormat(n)} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                indicator="line"
                formatter={(value, name, item) => (
                  <span className="flex w-full items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <span className="h-0.5 w-3" style={{ background: item.color }} />
                      {config[String(name)]?.label ?? name}
                    </span>
                    <span className="font-mono tabular-nums">{format(Number(value))}</span>
                  </span>
                )}
              />
            }
          />
          <ChartLegend itemSorter={null} content={<ChartLegendContent />} />
          {series.map((s) => (
            <Line
              key={s.key}
              dataKey={s.key}
              stroke={s.color}
              strokeWidth={2}
              dot={(props: { cx?: number; cy?: number; index?: number }) =>
                props.index === last ? <circle key={s.key} cx={props.cx} cy={props.cy} r={4} fill={s.color} stroke="var(--card)" strokeWidth={2} /> : <g key={`${s.key}-${props.index}`} />
              }
              isAnimationActive={false}
            >
              <LabelList
                dataKey={s.key}
                content={({ x, y, index }) =>
                  index === last ? (
                    <text x={Number(x) + 10} y={Number(y) + 4 + (shifts.get(s.key) ?? 0)} className="fill-foreground text-xs">
                      {s.name}
                    </text>
                  ) : null
                }
              />
            </Line>
          ))}
        </LineChart>
      </ChartContainer>
    </WithTable>
  )
}
