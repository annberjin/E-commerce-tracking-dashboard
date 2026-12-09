// The audit trail. The grid is a thin layer over v_audit_grid; the record panel shows the two views
// from the temporal-tables design: a timeline for people and an as-of snapshot for proof.
import { XIcon } from "@phosphor-icons/react"
import { useQueries, useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { cn } from "cn"
import { useState } from "react"
import { useSearchParams } from "react-router"

import type { Route } from "./+types/audit"
import { DataGrid, loadGrid } from "~/components/data-grid"
import { PageHeader, PageHeading } from "~/components/page"
import { SimpleTable } from "~/components/simple-table"
import { Button } from "~/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select"
import { Skeleton } from "~/components/ui/skeleton"
import { Table, TableBody, TableCell, TableRow } from "~/components/ui/table"
import { fmt, utcToday } from "~/lib/format"
import { auditRecordQuery, type Filters, lookupQuery, snapshotQuery } from "~/lib/queries"
import { queryClient } from "~/lib/query-client"
import { requireAsset } from "~/lib/session"
import type { AuditEvent, Snapshot } from "~/lib/types"

export { PageErrorBoundary as ErrorBoundary } from "~/components/page"

// Without filters in the address, start with today's changes made through the application, rather than
// the whole history (which also holds the bulk backfill and build rows).
function startingFilters(params: URLSearchParams): Filters {
  if ([...params.keys()].length) return Object.fromEntries(params)
  const today = utcToday()
  return { from: today, to: today, source: "UI" }
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await requireAsset(request, "SCREEN:AUDIT_TRAIL")
  const params = new URL(request.url).searchParams
  const entity = params.get("entity")
  const id = params.get("record_id")
  await Promise.all([
    loadGrid("audit", startingFilters(params)),
    queryClient.query(lookupQuery("AUDIT_ENTITY")),
    entity && id ? queryClient.query(auditRecordQuery(entity, id)).catch(() => undefined) : null,
  ])
  return null
}

interface RecordRef {
  entity: string
  id: string
  at?: string
}

export default function Audit() {
  const [searchParams] = useSearchParams()
  // The grid's filters stay on this page, so clearing them shows the whole history.
  const [filters, setFilters] = useState(() => startingFilters(searchParams))
  const [record, setRecord] = useState<RecordRef | null>(() => {
    const entity = searchParams.get("entity")
    const id = searchParams.get("record_id")
    return entity && id ? { entity, id } : null
  })
  const { data: entities } = useSuspenseQuery(lookupQuery("AUDIT_ENTITY"))
  const [lookupEntity, setLookupEntity] = useState(record?.entity ?? entities[0]?.code ?? "")
  const [lookupId, setLookupId] = useState(record?.id ?? "")
  const entityItems = entities.map((e) => ({ value: e.code, label: e.description }))

  return (
    <>
      <PageHeader>
        <PageHeading title="Audit trail">
          Every change to an important attribute, gathered from the per-table history tables into one denormalized grid (<code className="font-mono" translate="no">v_audit_grid</code>).
          Select a row, or look up a record, to see its full timeline and what it looked like at any moment.
        </PageHeading>
      </PageHeader>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Look up a record</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (lookupId.trim()) setRecord({ entity: lookupEntity, id: lookupId.trim() })
            }}
          >
            <FieldGroup className="flex-row flex-wrap items-end gap-3">
              <Field className="w-44 gap-1">
                <FieldLabel htmlFor="lookup-entity" className="text-muted-foreground">
                  Entity
                </FieldLabel>
                <Select items={entityItems} value={lookupEntity} onValueChange={(value) => setLookupEntity(String(value))}>
                  <SelectTrigger id="lookup-entity">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {entityItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field className="w-44 gap-1">
                <FieldLabel htmlFor="lookup-id" className="text-muted-foreground">
                  Record ID
                </FieldLabel>
                <Input
                  id="lookup-id"
                  name="record_id"
                  autoComplete="off"
                  spellCheck={false}
                  required
                  maxLength={100}
                  placeholder="For example 1042…"
                  value={lookupId}
                  onChange={(event) => setLookupId(event.target.value)}
                />
              </Field>
              <Button type="submit">Show history</Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>

      {record ? <RecordPanel key={`${record.entity}:${record.id}:${record.at ?? ""}`} record={record} onClose={() => setRecord(null)} /> : null}

      <DataGrid
        gridKey="audit"
        filters={filters}
        onFiltersChange={setFilters}
        onRowSelect={(row) => setRecord({ entity: String(row.root_entity), id: String(row.root_id), at: String(row.event_time) })}
        emptyText="No changes found for these filters. Widen the date range or clear a filter."
      />
    </>
  )
}

// --- One record: its timeline, a snapshot at any moment, and the differences between two moments --------

const METADATA = new Set(["HistoryID", "PrevHistoryID", "ValidFrom", "ValidTo", "ChangeType", "ChangedByAccountID", "ActingSystem", "ChangeSource", "CorrelationID", "ChangeReason"])

function sentence(e: AuditEvent) {
  const who = `${e.ChangedBy} through ${e.ActingSystem} (${e.ChangeSource})`
  if (e.ChangeType === "DELETE") return `${who} deleted ${e.TableName} ${e.RecordKey}`
  if (e.OldValue === null) return `${who} set ${e.Attribute} of ${e.TableName} ${e.RecordKey} to ${e.NewValue ?? "(none)"}`
  return `${who} changed ${e.Attribute} of ${e.TableName} ${e.RecordKey} from ${e.OldValue} to ${e.NewValue ?? "(none)"}`
}

// The field holds whole seconds ("2026-12-04T21:47:08"); the API takes either form.
const toInput = (time: string) => time.slice(0, 19).replace(" ", "T")

function plusOneSecond(time: string) {
  const date = new Date(`${toInput(time)}Z`)
  date.setUTCSeconds(date.getUTCSeconds() + 1)
  return date.toISOString().slice(0, 19)
}

function RecordPanel({ record, onClose }: { record: RecordRef; onClose: () => void }) {
  const events = useQuery(auditRecordQuery(record.entity, record.id))
  const title = `${record.entity} ${record.id}`

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {events.data?.length ? (
          <CardDescription>
            {events.data.length} attribute change{events.data.length === 1 ? "" : "s"} across {new Set(events.data.map((e) => e.TableName)).size} table
            {new Set(events.data.map((e) => e.TableName)).size === 1 ? "" : "s"}. Select a change to see the record right after it.
          </CardDescription>
        ) : null}
        <CardAction>
          <Button variant="ghost" size="icon-sm" aria-label="Close the record" onClick={onClose}>
            <XIcon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {events.isPending ? (
          <Skeleton className="h-40 w-full" />
        ) : events.isError ? (
          <p className="text-destructive">{events.error.message}</p>
        ) : !events.data.length ? (
          <p className="py-6 text-center text-muted-foreground">No changes found for {title}.</p>
        ) : (
          <RecordViews record={record} events={events.data} />
        )}
      </CardContent>
    </Card>
  )
}

function RecordViews({ record, events }: { record: RecordRef; events: AuditEvent[] }) {
  const latest = events[events.length - 1]?.EventTime ?? ""
  // A change picked from the timeline keeps its full microsecond time, which the field cannot hold.
  const [precise, setPrecise] = useState<string | null>(record.at ?? latest)
  const [asOf, setAsOf] = useState(toInput(record.at ?? latest))
  const [shown, setShown] = useState(record.at ?? latest)
  // By default the comparison starts at the record as it was created: its first change, one second later.
  const [earlier, setEarlier] = useState(plusOneSecond(events[0]?.EventTime ?? latest))
  const [compared, setCompared] = useState<string | null>(null)

  const snapshot = useQuery(snapshotQuery(record.entity, record.id, shown))
  const [before, after] = useQueries({
    queries: [
      { ...snapshotQuery(record.entity, record.id, compared ?? ""), enabled: compared !== null },
      { ...snapshotQuery(record.entity, record.id, shown), enabled: compared !== null },
    ],
  })

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="font-medium">Timeline: what happened</h3>
        <div className="max-h-[28rem] overflow-auto border">
          <Table>
            <TableBody>
              {events.map((e, i) => (
                <TableRow
                  key={i}
                  className={cn("cursor-pointer", e.EventTime === shown && "bg-muted")}
                  title="Show the snapshot right after this change"
                  onClick={() => {
                    setPrecise(e.EventTime)
                    setAsOf(toInput(e.EventTime))
                    setShown(e.EventTime)
                  }}
                >
                  <TableCell className="align-top text-muted-foreground">{fmt.datetime(e.EventTime)} UTC</TableCell>
                  <TableCell className="whitespace-normal">
                    {sentence(e)}
                    {e.ChangeReason ? <span className="block text-muted-foreground">Reason: {e.ChangeReason}</span> : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">Snapshot: what it looked like</h3>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              setShown(precise ?? asOf)
            }}
          >
            <Field className="w-56 gap-1">
              <FieldLabel htmlFor="as-of" className="text-muted-foreground">
                As of (UTC)
              </FieldLabel>
              <Input
                id="as-of"
                name="as_of"
                type="datetime-local"
                step={1}
                value={asOf}
                onChange={(event) => {
                  setAsOf(event.target.value)
                  setPrecise(null)
                }}
              />
            </Field>
            <Button type="submit">Show snapshot</Button>
          </form>
          {snapshot.isPending ? <Skeleton className="h-24 w-full" /> : snapshot.isError ? <p className="text-destructive">{snapshot.error.message}</p> : <SnapshotTables tables={snapshot.data} />}
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="font-medium">Compare two moments</h3>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              setCompared(earlier)
            }}
          >
            <Field className="w-56 gap-1">
              <FieldLabel htmlFor="earlier" className="text-muted-foreground">
                Earlier moment (UTC)
              </FieldLabel>
              <Input id="earlier" name="earlier" type="datetime-local" step={1} value={earlier} onChange={(event) => setEarlier(event.target.value)} />
            </Field>
            <Button type="submit" variant="outline">
              Show differences
            </Button>
          </form>
          {compared === null ? null : before?.data && after?.data ? (
            <Differences before={before.data} after={after.data} />
          ) : before?.isError || after?.isError ? (
            <p className="text-destructive">{(before?.error ?? after?.error)?.message}</p>
          ) : (
            <Skeleton className="h-16 w-full" />
          )}
        </div>
      </div>
    </div>
  )
}

function SnapshotTables({ tables }: { tables: Snapshot["tables"] }) {
  return (
    <div className="flex flex-col gap-3">
      {Object.entries(tables).map(([table, { rows }]) => {
        const fields = rows.length ? Object.keys(rows[0] ?? {}).filter((k) => !METADATA.has(k)) : []
        return (
          <div key={table} className="flex flex-col gap-1">
            <span className="text-muted-foreground">
              {table} ({rows.length} version{rows.length === 1 ? "" : "s"} valid at that moment)
            </span>
            {rows.length ? (
              <SimpleTable
                className="max-h-56"
                columns={[...fields.map((f) => ({ label: f })), { label: "Valid from" }, { label: "Valid to" }, { label: "By" }]}
                rows={rows.map((r) => [...fields.map((f) => r[f] ?? ""), fmt.datetime(r.ValidFrom), r.ValidTo ? fmt.datetime(r.ValidTo) : "current", r.ChangeSource ?? ""])}
              />
            ) : (
              <p className="text-muted-foreground">No version of this table was valid at that moment.</p>
            )}
          </div>
        )
      })}
    </div>
  )
}

// Rows are matched across the two moments by their table's primary key, which the snapshot returns.
function diff(before: Snapshot["tables"], after: Snapshot["tables"]) {
  const changes: string[][] = []
  for (const table of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const key = (after[table] ?? before[table])?.key ?? []
    const index = (part: Snapshot["tables"][string] | undefined) => new Map((part?.rows ?? []).map((r) => [`${table} ${key.map((k) => r[k]).join(":")}`, r]))
    const a = index(before[table])
    const b = index(after[table])
    for (const name of new Set([...a.keys(), ...b.keys()])) {
      const x = a.get(name)
      const y = b.get(name)
      if (!x) changes.push([name, "(record)", "(did not exist)", "created"])
      else if (!y) changes.push([name, "(record)", "existed", "(no longer exists)"])
      else
        for (const field of Object.keys(y))
          if (!METADATA.has(field) && String(x[field] ?? "") !== String(y[field] ?? "")) changes.push([name, field, String(x[field] ?? "(none)"), String(y[field] ?? "(none)")])
    }
  }
  return changes
}

function Differences({ before, after }: { before: Snapshot["tables"]; after: Snapshot["tables"] }) {
  const changes = diff(before, after)
  if (!changes.length) return <p className="text-muted-foreground">Nothing differs between those two moments.</p>
  return <SimpleTable className="max-h-64" columns={[{ label: "Record" }, { label: "Field" }, { label: "Before", wrap: true }, { label: "After", wrap: true }]} rows={changes} />
}
