// Every read the screens make, as TanStack Query options. Route loaders await them with
// queryClient.query(); components read the same options with the query hooks.
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query"

import { get } from "~/lib/api"
import type {
  AccountDetail,
  AuditEvent,
  ControlSummary,
  Dashboard,
  FormField,
  GridCount,
  GridDefinition,
  GridPage,
  LookupValue,
  Me,
  MetadataTables,
  MonthlySales,
  OrderDetail,
  ProductDetail,
  Report,
  Snapshot,
  WarehouseStatus,
} from "~/lib/types"

export type Filters = Record<string, string>

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: () => get<Me>("/api/me"),
  meta: { signInRedirect: false },
})

// A coded domain from the one generic lookup endpoint. New entries choose from active values only;
// decoding stored data also needs retired ones (all).
export function lookupQuery(name: string, all = false) {
  return queryOptions({
    queryKey: ["lookup", name, all],
    queryFn: () => get<{ values: LookupValue[] }>(`/api/indicators/${encodeURIComponent(name)}`, all ? { all: "1" } : undefined),
    select: (data) => data.values,
  })
}

export function formQuery(code: string) {
  return queryOptions({
    queryKey: ["form", code],
    queryFn: () => get<{ fields: FormField[] }>(`/api/forms/${encodeURIComponent(code)}`),
    select: (data) => data.fields,
  })
}

// --- Grids ---------------------------------------------------------------------------------------------

export function gridQuery(key: string) {
  return queryOptions({
    queryKey: ["grid", key],
    queryFn: () => get<{ grid: GridDefinition }>(`/api/grids/${key}`),
    select: (data) => data.grid,
  })
}

// Keyset grids: each page asks for the rows after the last one it has.
export function gridRowsQuery(key: string, filters: Filters) {
  return infiniteQueryOptions({
    queryKey: ["grid", key, "rows", filters],
    queryFn: ({ pageParam }) => get<GridPage>(`/api/grids/${key}/rows`, pageParam ? { ...filters, after: pageParam } : filters),
    initialPageParam: "",
    getNextPageParam: (last) => (last.has_more && last.next ? last.next : undefined),
  })
}

// Numbered grids (the audit trail): one page at a time.
export function gridPageQuery(key: string, filters: Filters, page: number) {
  return queryOptions({
    queryKey: ["grid", key, "page", filters, page],
    queryFn: () => get<GridPage>(`/api/grids/${key}/rows`, { ...filters, page: String(page) }),
  })
}

// A new sort does not change the count, so it is left out and the count already shown stays.
export function gridCountQuery(key: string, filters: Filters) {
  const counted = Object.fromEntries(Object.entries(filters).filter(([name]) => name !== "sort"))
  return queryOptions({
    queryKey: ["grid", key, "count", counted],
    queryFn: () => get<GridCount>(`/api/grids/${key}/count`, counted),
  })
}

// --- Screens ------------------------------------------------------------------------------------------

export function dashboardQuery(day: string | null) {
  return queryOptions({
    queryKey: ["dashboard", day],
    queryFn: () => get<Dashboard>("/api/dashboard", day ? { date: day } : undefined),
  })
}

export function orderQuery(orderId: number) {
  return queryOptions({
    queryKey: ["order", orderId],
    queryFn: () => get<OrderDetail>(`/api/orders/${orderId}`),
  })
}

export function productQuery(productId: number) {
  return queryOptions({
    queryKey: ["product", productId],
    queryFn: () => get<ProductDetail>(`/api/products/${productId}`),
  })
}

export function accountQuery(accountId: number) {
  return queryOptions({
    queryKey: ["account", accountId],
    queryFn: () => get<AccountDetail>(`/api/accounts/${accountId}`),
  })
}

export function auditRecordQuery(entity: string, id: string) {
  return queryOptions({
    queryKey: ["audit", "record", entity, id],
    queryFn: () => get<{ events: AuditEvent[] }>("/api/audit/record", { entity, id }),
    select: (data) => data.events,
  })
}

export function snapshotQuery(entity: string, id: string, asOf: string) {
  return queryOptions({
    queryKey: ["audit", "snapshot", entity, id, asOf],
    queryFn: () => get<Snapshot>("/api/audit/snapshot", { entity, id, as_of: asOf }),
    select: (data) => data.tables,
  })
}

export const metadataQuery = queryOptions({
  queryKey: ["metadata"],
  queryFn: () => get<MetadataTables>("/api/metadata"),
})

export const warehouseStatusQuery = queryOptions({
  queryKey: ["warehouse", "status"],
  queryFn: () => get<WarehouseStatus>("/api/warehouse/status"),
})

export function reportQuery(name: string) {
  return queryOptions({
    queryKey: ["warehouse", "report", name],
    queryFn: () => get<Report>(`/api/warehouse/report/${name}`),
  })
}

export function monthlySalesQuery(start: string, end: string) {
  return queryOptions({
    queryKey: ["monthly-sales", start, end],
    queryFn: () => get<MonthlySales>("/api/reports/monthly-sales", { start, end }),
  })
}

export const controlQuery = queryOptions({
  queryKey: ["control"],
  queryFn: () => get<ControlSummary>("/api/control"),
})
