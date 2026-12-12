// A generic server-paged grid. The filter bar and the columns come from the grid definition the server
// sends, and combo boxes from the generic lookup endpoint. Rows arrive one page at a time: keyset grids
// fetch the next page as the user scrolls near the bottom, numbered grids page by number. The row count
// is a separate request, so the rows never wait for it. Column headers the server lists as sortable sort
// the grid; the sort lives in the address with the filters.
import { ArrowDownIcon, ArrowUpIcon, CaretUpDownIcon, WarningCircleIcon } from "@phosphor-icons/react"
import { keepPreviousData, useInfiniteQuery, useQueries, useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { useVirtualizer } from "@tanstack/react-virtual"
import { cn } from "cn"
import { useCallback, useEffect, useRef, useState } from "react"
import { Link } from "react-router"

import { DatePicker } from "~/components/date-picker"
import { StatusBadge } from "~/components/status-badge"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Field, FieldGroup, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from "~/components/ui/pagination"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select"
import { Spinner } from "~/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table"
import { errorDetail, isApiError } from "~/lib/api"
import { fmt } from "~/lib/format"
import { type Filters, gridCountQuery, gridPageQuery, gridQuery, gridRowsQuery, lookupQuery } from "~/lib/queries"
import { queryClient } from "~/lib/query-client"
import type { GridColumn, GridCount, GridDefinition, GridRow } from "~/lib/types"

type Decoders = Map<string, Map<string, string>>

function decodedLists(grid: GridDefinition) {
  return [...new Set(grid.columns.filter((c) => c.kind.startsWith("lookup:")).map((c) => c.kind.slice("lookup:".length)))]
}

function filterLists(grid: GridDefinition) {
  return grid.filters.flatMap((f) => (f.kind === "select" && f.lookup ? [f.lookup] : []))
}

// A grid page keeps its filters in the address, next to one key of its own: the row whose details are
// open ("selected"). That key is never sent to the grid.
export function gridFilters(params: URLSearchParams): Filters {
  const filters = Object.fromEntries(params)
  delete filters.selected
  return filters
}

// Opening a row's details changes only the page's own key, so the grid's data need not be read again.
export function sameGridFilters(a: URL, b: URL) {
  const key = (url: URL) => JSON.stringify(Object.entries(gridFilters(url.searchParams)).sort())
  return a.pathname === b.pathname && key(a) === key(b)
}

// Only filled-in values are sent, trimmed, so an empty box never narrows the grid.
export function cleanFilters(filters: Filters) {
  return Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v !== ""))
}

// The same filters in any key order give the same text.
function filtersKey(filters: Filters) {
  return JSON.stringify(Object.entries(filters).sort())
}

// For route loaders: the definition, the first page, and the lists the filter bar and the cells need.
// The count is started but not awaited. A refused definition fails the page; rows that cannot load
// (a malformed filter in the address, say) are shown as the grid's own error, under the filters.
export async function loadGrid(key: string, filters: Filters) {
  const grid = await queryClient.query(gridQuery(key))
  const quietly = (promise: Promise<unknown>) => promise.catch(() => undefined)
  void quietly(queryClient.query(gridCountQuery(key, filters)))
  await Promise.all([
    quietly(grid.paging === "keyset" ? queryClient.infiniteQuery(gridRowsQuery(key, filters)) : queryClient.query(gridPageQuery(key, filters, 1))),
    ...decodedLists(grid).map((name) => quietly(queryClient.query(lookupQuery(name, true)))),
    ...filterLists(grid).map((name) => quietly(queryClient.query(lookupQuery(name)))),
  ])
  return grid
}

interface DataGridProps {
  gridKey: string
  filters: Filters
  onFiltersChange: (filters: Filters) => void
  onRowSelect?: (row: GridRow) => void
  isSelected?: (row: GridRow) => boolean
  emptyText?: string
}

export function DataGrid({ gridKey, filters, onFiltersChange, onRowSelect, isSelected, emptyText = "No rows match these filters." }: DataGridProps) {
  const { data: grid } = useSuspenseQuery(gridQuery(gridKey))
  // Decoding stored codes includes retired values; only new entries are limited to active ones.
  const lists = decodedLists(grid)
  const decoded = useQueries({ queries: lists.map((name) => lookupQuery(name, true)) })
  const decoders: Decoders = new Map(lists.map((name, i) => [name, new Map((decoded[i]?.data ?? []).map((v) => [v.code, v.description]))]))
  const filterKey = JSON.stringify(filters)
  const table = { grid, decoders, onRowSelect, isSelected, emptyText }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <GridFilters grid={grid} filters={filters} onApply={(next) => onFiltersChange(cleanFilters(next))} />
      {grid.paging === "keyset" ? (
        <KeysetRows {...table} filters={filters} onSort={(sort) => onFiltersChange({ ...filters, sort })} />
      ) : (
        <NumberedRows key={filterKey} {...table} filters={filters} />
      )}
    </div>
  )
}

// --- Filter bar --------------------------------------------------------------------------------------

// Typed values apply once typing pauses this long (or at once with Enter); lists, check boxes and dates
// apply as soon as they change.
const TYPING_PAUSE_MS = 400

function GridFilters({ grid, filters, onApply }: { grid: GridDefinition; filters: Filters; onApply: (filters: Filters) => void }) {
  const [draft, setDraft] = useState<Filters>(filters)
  // The filters this bar last sent, and how many times the address changed to something else (a menu
  // link, Back, a column header). Such a change shows its filters in the boxes and drops a typed value
  // still waiting to be sent; the bar's own change leaves alone whatever is being typed.
  const [sent, setSent] = useState(() => filtersKey(filters))
  const [resets, setResets] = useState(0)
  if (filtersKey(filters) !== sent) {
    setSent(filtersKey(filters))
    setDraft(filters)
    setResets(resets + 1)
  }
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    const pending = timer
    return () => window.clearTimeout(pending.current)
  }, [resets])
  const apply = (next: Filters, wait = 0) => {
    setDraft(next)
    window.clearTimeout(timer.current)
    const send = () => {
      const key = filtersKey(cleanFilters(next))
      if (key === sent) return
      setSent(key)
      onApply(next)
    }
    if (wait) timer.current = window.setTimeout(send, wait)
    else send()
  }
  const selects = grid.filters.filter((f) => f.kind === "select" && f.lookup)
  const lists = useQueries({ queries: selects.map((f) => lookupQuery(f.lookup ?? "")) })
  // A sort is not a filter, so clearing the filters keeps it.
  const filtered = Object.entries(draft).some(([name, value]) => name !== "sort" && value.trim() !== "")

  return (
    <search>
      <FieldGroup className="flex-row flex-wrap items-end gap-3">
        {grid.filters.map((filter) => {
          const id = `filter-${grid.key}-${filter.key}`
          const value = draft[filter.key] ?? ""
          if (filter.kind === "flag") {
            return (
              <Field key={filter.key} orientation="horizontal" className="h-8 w-auto">
                <Checkbox id={id} checked={value === "1"} onCheckedChange={(checked) => apply({ ...draft, [filter.key]: checked ? "1" : "" })} />
                <FieldLabel htmlFor={id} className="font-normal">
                  {filter.label}
                </FieldLabel>
              </Field>
            )
          }
          let control: React.ReactNode
          if (filter.kind === "select" && filter.lookup) {
            const values = lists[selects.indexOf(filter)]?.data ?? []
            const items = [{ value: null, label: "Any" }, ...values.map((v) => ({ value: v.code, label: v.description }))]
            control = (
              <Select items={items} value={value || null} onValueChange={(next) => apply({ ...draft, [filter.key]: (next as string | null) ?? "" })}>
                <SelectTrigger id={id}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {items.map((item) => (
                      <SelectItem key={item.value ?? ""} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            )
          } else if (filter.kind === "date_from" || filter.kind === "date_to") {
            control = <DatePicker id={id} value={value} onChange={(day) => apply({ ...draft, [filter.key]: day })} className="w-full" />
          } else {
            control = (
              <Input
                id={id}
                name={filter.key}
                autoComplete="off"
                spellCheck={false}
                type={filter.kind === "int" ? "number" : "text"}
                maxLength={100}
                placeholder={filter.kind === "text_prefix" ? "Starts with…" : ""}
                value={value}
                onChange={(event) => apply({ ...draft, [filter.key]: event.target.value }, TYPING_PAUSE_MS)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") apply(draft)
                }}
              />
            )
          }
          // A field's controls fill it, so the width is set here.
          const width = filter.kind === "date_from" || filter.kind === "date_to" ? "w-36" : filter.kind === "text_prefix" ? "w-48" : "w-40"
          return (
            <Field key={filter.key} className={cn("gap-1", width)}>
              <FieldLabel htmlFor={id} className="text-muted-foreground">
                {filter.label}
              </FieldLabel>
              {control}
            </Field>
          )
        })}
        <Button variant="outline" disabled={!filtered} onClick={() => apply(draft.sort ? { sort: draft.sort } : {})}>
          Clear filters
        </Button>
      </FieldGroup>
    </search>
  )
}

// --- Rows ---------------------------------------------------------------------------------------------

interface TableProps {
  grid: GridDefinition
  decoders: Decoders
  onRowSelect?: (row: GridRow) => void
  isSelected?: (row: GridRow) => boolean
  emptyText: string
}

function KeysetRows({ filters, onSort, ...table }: TableProps & { filters: Filters; onSort: (sort: string) => void }) {
  const { grid } = table
  const rows = useInfiniteQuery({ ...gridRowsQuery(grid.key, filters), placeholderData: keepPreviousData })
  const count = useQuery(gridCountQuery(grid.key, filters))
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = rows
  // The next page is fetched while the rows already loaded still fill the view, so scrolling never waits.
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  const pages = rows.data?.pages ?? []
  const all = pages.flatMap((page) => page.rows)
  const last = pages.at(-1)
  // The header shows the sort asked for, or else the one the server used (the default, or the low-stock order).
  const sort = filters.sort ?? pages[0]?.sort
  return (
    <GridFrame
      meta={<GridMeta loaded={all.length} count={count.data} mode="keyset paging, loads as you scroll" />}
      timing={last ? `page ${pages.length}: ${last.rows.length} rows in ${last.elapsed_ms}\u00a0ms` : null}
      dimmed={rows.isPlaceholderData}
      footer={
        rows.isError ? (
          <GridError error={rows.error} retry={() => void rows.refetch()} />
        ) : hasNextPage ? (
          <span className="flex items-center justify-center gap-2">
            <Button variant="outline" size="sm" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
              {isFetchingNextPage ? <Spinner data-icon="inline-start" /> : null}
              Load more
            </Button>
            or keep scrolling
          </span>
        ) : all.length ? (
          "End of results."
        ) : null
      }
    >
      <GridTable {...table} rows={all} loading={rows.isPending} onNearEnd={loadMore} sort={sort} onSort={onSort} resetKey={filtersKey(filters)} />
    </GridFrame>
  )
}

function NumberedRows({ filters, ...table }: TableProps & { filters: Filters }) {
  const { grid } = table
  const [page, setPage] = useState(1)
  const rows = useQuery({ ...gridPageQuery(grid.key, filters, page), placeholderData: keepPreviousData })
  const count = useQuery(gridCountQuery(grid.key, filters))
  const pages = count.data ? Math.max(1, Math.ceil(count.data.count / grid.page_size)) : null
  return (
    <GridFrame
      meta={<GridMeta loaded={rows.data?.rows.length ?? 0} count={count.data} mode="numbered pages" />}
      timing={rows.data ? `page ${page}: ${rows.data.rows.length} rows in ${rows.data.elapsed_ms}\u00a0ms` : null}
      dimmed={rows.isPlaceholderData}
      footer={
        rows.isError ? (
          <GridError error={rows.error} retry={() => void rows.refetch()} />
        ) : (
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  aria-disabled={page <= 1}
                  className={cn(page <= 1 && "pointer-events-none opacity-50")}
                  onClick={() => setPage(page - 1)}
                />
              </PaginationItem>
              <PaginationItem className="px-3 text-xs text-muted-foreground">
                Page {fmt.int(page)}
                {pages ? ` of ${fmt.int(pages)}${count.data?.capped ? "+" : ""}` : ""}
              </PaginationItem>
              <PaginationItem>
                <PaginationNext
                  aria-disabled={!rows.data?.has_more}
                  className={cn(!rows.data?.has_more && "pointer-events-none opacity-50")}
                  onClick={() => setPage(page + 1)}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        )
      }
    >
      <GridTable {...table} rows={rows.data?.rows ?? []} loading={rows.isPending} />
    </GridFrame>
  )
}

function GridMeta({ loaded, count, mode }: { loaded: number; count: GridCount | undefined; mode: string }) {
  const total = count ? `${count.capped ? "more than " : ""}${fmt.int(count.count)}` : "…"
  return (
    <span>
      Loaded {fmt.int(loaded)} of {total} · {mode}
    </span>
  )
}

function GridFrame({
  meta,
  timing,
  dimmed,
  footer,
  children,
}: {
  meta: React.ReactNode
  timing: string | null
  dimmed: boolean
  footer: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className={cn("min-w-0 border bg-card transition-opacity", dimmed && "opacity-60")}>
      <div className="flex flex-wrap justify-between gap-3 border-b px-3 py-2 text-xs text-muted-foreground">
        {meta}
        <span>{timing ? `Last request: ${timing}` : null}</span>
      </div>
      {children}
      {footer ? <div className="border-t px-3 py-2 text-center text-xs text-muted-foreground">{footer}</div> : null}
    </div>
  )
}

function GridError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <Alert variant="destructive" className="text-left">
      <WarningCircleIcon />
      <AlertTitle>Could not load rows. {isApiError(error) ? error.payload.message : ""}</AlertTitle>
      <AlertDescription>
        {errorDetail(error)}
        <Button variant="outline" size="sm" className="mt-2 w-fit" onClick={retry}>
          Try again
        </Button>
      </AlertDescription>
    </Alert>
  )
}

// The height of the sticky header row (h-10 plus its border): the rows start this far down the scroll box.
const HEADER_HEIGHT = 41
// Every loaded row stays in memory, but only the rows in view (and a few on each side) are drawn, so a
// long scroll keeps the page as light as the first screen. The next page is asked for when the last
// drawn row comes within this many rows of the end of what is loaded.
const PREFETCH_ROWS = 20

function GridTable({
  grid,
  decoders,
  rows,
  loading,
  onNearEnd,
  onRowSelect,
  isSelected,
  emptyText,
  sort,
  onSort,
  resetKey,
}: TableProps & {
  rows: GridRow[]
  loading: boolean
  onNearEnd?: () => void
  sort?: string
  onSort?: (sort: string) => void
  resetKey?: string
}) {
  const columns = grid.columns.filter((c) => c.kind !== "hidden")
  const sortedBy = sort?.replace(/^-/, "")
  const descending = sort?.startsWith("-") ?? false
  // The scroll box belongs to this component, so it is attached before the virtualizer first measures it.
  const scrollRef = useRef<HTMLDivElement>(null)
  // New filters or a new sort start again from the first row.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [resetKey])
  // TanStack Virtual hands back functions the React Compiler cannot memoize. This project does not run
  // the compiler, and the table is meant to redraw as it scrolls, so the warning does not apply.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 37,
    overscan: 10,
    scrollMargin: HEADER_HEIGHT,
  })
  const items = virtualizer.getVirtualItems()
  const first = items[0]
  const last = items.at(-1)
  const before = first ? first.start - HEADER_HEIGHT : 0
  const after = last ? virtualizer.getTotalSize() - (last.end - HEADER_HEIGHT) : 0
  const lastIndex = last?.index ?? -1

  useEffect(() => {
    if (onNearEnd && rows.length && lastIndex >= rows.length - PREFETCH_ROWS) onNearEnd()
  }, [onNearEnd, lastIndex, rows.length])

  return (
    // The grid scrolls inside itself, so its header row stays in view and the page never jumps.
    <div ref={scrollRef} className="max-h-[calc(100svh-18rem)] min-h-60 overflow-auto [&>[data-slot=table-container]]:overflow-visible">
      <Table>
        <TableHeader className="sticky top-0 z-10 bg-card">
          <TableRow>
            {columns.map((column) => (
              <TableHead
                key={column.key}
                className={cn(numeric(column) && "text-right")}
                aria-sort={sortedBy === column.key ? (descending ? "descending" : "ascending") : undefined}
              >
                {onSort && grid.sortable.includes(column.key) ? (
                  <SortButton column={column} active={sortedBy === column.key} descending={descending} onSort={onSort} />
                ) : (
                  column.label
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {before > 0 ? <Spacer height={before} columns={columns.length} /> : null}
          {items.map((item) => {
            const row = rows[item.index]
            if (!row) return null
            return (
              <TableRow
                key={item.key}
                ref={virtualizer.measureElement}
                data-index={item.index}
                data-state={isSelected?.(row) ? "selected" : undefined}
                className={cn(onRowSelect && "cursor-pointer")}
                onClick={onRowSelect ? () => onRowSelect(row) : undefined}
              >
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    className={cn(numeric(column) && "text-right tabular-nums", column.kind === "value" && "max-w-64 min-w-52 whitespace-normal break-words")}
                  >
                    <Cell column={column} row={row} decoders={decoders} />
                  </TableCell>
                ))}
              </TableRow>
            )
          })}
          {after > 0 ? <Spacer height={after} columns={columns.length} /> : null}
          {!rows.length ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="py-10 text-center text-muted-foreground">
                {loading ? <Spinner className="mx-auto" /> : emptyText}
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </div>
  )
}

// Stands in for the rows that are not drawn, so the scroll bar keeps the size of the whole list.
function Spacer({ height, columns }: { height: number; columns: number }) {
  return (
    <tr aria-hidden>
      <td colSpan={columns} className="p-0" style={{ height }} />
    </tr>
  )
}

function numeric(column: GridColumn) {
  return column.kind === "money" || column.kind === "int"
}

// A sortable header. The first press sorts dates newest first and everything else from the lowest or
// from A; pressing the sorted column again reverses it.
function SortButton({ column, active, descending, onSort }: { column: GridColumn; active: boolean; descending: boolean; onSort: (sort: string) => void }) {
  const next = active ? (descending ? column.key : `-${column.key}`) : column.kind === "datetime" ? `-${column.key}` : column.key
  const Icon = !active ? CaretUpDownIcon : descending ? ArrowDownIcon : ArrowUpIcon
  // Right-aligned headers put the arrow first, so the label lines up with the numbers below it.
  const end = numeric(column)
  return (
    <Button variant="ghost" size="xs" className={cn("font-medium", end ? "-mr-2 flex-row-reverse" : "-ml-2")} onClick={() => onSort(next)}>
      {column.label}
      <Icon data-icon={end ? "inline-start" : "inline-end"} className={cn(!active && "text-muted-foreground")} />
    </Button>
  )
}

function Cell({ column, row, decoders }: { column: GridColumn; row: GridRow; decoders: Decoders }) {
  const value = row[column.key]
  if (value === null || value === undefined || value === "") return null
  switch (column.kind) {
    case "link":
      // The row may open the record as well; the link keeps its own click, including opening a new tab.
      return (
        <Link
          to={(column.link ?? "{}").replace("{}", encodeURIComponent(String(value)))}
          className="font-medium underline-offset-4 hover:underline"
          onClick={(event) => event.stopPropagation()}
        >
          {value}
        </Link>
      )
    case "datetime":
      return fmt.datetime(value)
    case "money":
      return fmt.money(value)
    case "int":
      return fmt.int(value)
    case "status":
      return <StatusBadge code={String(value)} name={row.status_name != null ? String(row.status_name) : undefined} />
    case "flag":
      return Number(value) ? "Yes" : null
    case "error_class":
      return <Badge variant="outline">{value}</Badge>
    default:
      if (column.kind.startsWith("lookup:")) return decoders.get(column.kind.slice("lookup:".length))?.get(String(value)) ?? value
      return value
  }
}
