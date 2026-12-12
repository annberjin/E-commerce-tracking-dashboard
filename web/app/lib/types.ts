// Shapes of the Flask API's answers. Money and other decimals arrive as strings, times as
// "YYYY-MM-DD HH:MM:SS[.ffffff]" (UTC), dates as "YYYY-MM-DD".
import type { ErrorInfo } from "~/lib/api"

export interface MenuItem {
  label: string
  url: string
}

export interface Me {
  account_id: number
  login: string
  name: string
  role: string
  role_name: string
  is_customer: boolean
  entitlements: string[]
  navigation: MenuItem[]
  home: string | null
  csrf_token: string
}

export interface LookupValue {
  code: string
  description: string
  active: number
}

export type InputType = "TEXT" | "TEXTAREA" | "SELECT" | "INTEGER" | "MONEY" | "EMAIL" | "PASSWORD"

export interface FormField {
  name: string
  label: string
  type: InputType
  lookup: string | null
  required: boolean
  read_only: boolean
  max_length: number | null
  min: string | null
  max: string | null
  show_when: { field: string; value: string } | null
  help: string | null
}

// The result row a public procedure returns, plus the warning some of them add.
export interface WriteResult<R = Record<string, unknown>> {
  result: R
  reference: string
  warning?: ErrorInfo
}

// --- Grids ------------------------------------------------------------------------------------------

export type ColumnKind = "text" | "int" | "money" | "datetime" | "link" | "status" | "flag" | "value" | "error_class" | "hidden" | `lookup:${string}`
export type FilterKind = "select" | "text_prefix" | "int" | "date_from" | "date_to" | "flag" | "record"

export interface GridColumn {
  key: string
  label: string
  kind: ColumnKind
  link: string | null
}

export interface GridFilter {
  key: string
  label: string
  kind: FilterKind
  lookup: string | null
}

export interface GridDefinition {
  key: string
  title: string
  paging: "keyset" | "offset"
  page_size: number
  columns: GridColumn[]
  filters: GridFilter[]
  // Column keys the user may sort by; the server refuses any other sort.
  sortable: string[]
}

export type GridRow = Record<string, string | number | null>

export interface GridPage {
  rows: GridRow[]
  has_more: boolean
  elapsed_ms: number
  next?: string | null
  page?: number
  // Keyset grids: the sort in effect, as "key" or "-key" (descending).
  sort?: string
}

export interface GridCount {
  count: number
  capped: boolean
  cached: boolean
}

// --- Dashboard ----------------------------------------------------------------------------------------

export interface Dashboard {
  day: string
  as_of: string
  compare_day: string
  placed: { orders: number; value: string; units: string }
  placed_last_week: { orders: number; value: string; units: string }
  shipped: { orders: number; value: string; profit: string }
  shipped_last_week: { orders: number; value: string; profit: string }
  cancelled: { orders: number }
  cancelled_last_week: { orders: number }
  open_orders: { status: string; name: string; orders: number }[]
  low_stock: number
  by_status: { status: string; name: string; orders: number }[]
  trend: { day: string; orders: number; value: string }[]
  categories: { code: string; name: string; value: string; units: string }[]
  regions: { code: string; name: string; orders: number; value: string }[]
}

// --- Orders -------------------------------------------------------------------------------------------

export interface WorkflowAction {
  action: string
  label: string
  form: string | null
  to_status: string
}

export interface OrderDetail {
  order: {
    OrderID: number
    CustomerID: number
    CustomerName: string
    SubmissionReference: string
    SubmittedAt: string
    StatusCode: string
    StatusName: string
    RecipientName: string
    StreetAddress: string
    City: string
    Region: string | null
    PostalCode: string
    Country: string
    CancellationReason: string | null
    CancelledAt: string | null
  }
  lines: {
    LineNumber: number
    ProductID: number
    ProductCode: string
    ProductName: string
    Quantity: number
    AcceptedUnitPrice: string
    AcceptedUnitCost?: string
    LineValue: string
  }[]
  shipment: { Carrier: string; CarrierName: string; TrackingNumber: string; DispatchedAt: string } | null
  timeline: { ChangedAt: string; StatusCode: string; StatusName: string }[]
  events: {
    EventTime: string
    TableName: string
    RecordKey: string
    Attribute: string
    OldValue: string | null
    NewValue: string | null
    ChangedBy: string
    ActingSystem: string
    ChangeSource: string
    ChangeReason: string | null
  }[]
  actions: WorkflowAction[]
  totals: { value: string; cost?: string; profit?: string }
  can_audit: boolean
}

// --- Products and accounts ------------------------------------------------------------------------------

export interface ProductDetail {
  product: {
    ProductID: number
    ProductCode: string
    ProductName: string
    CategoryCode: string
    CurrentUnitPrice: string
    CurrentUnitCost: string
    IsActive: number
    AvailableQuantity: number
    LowStockThreshold: number
  }
  adjustments: {
    AdjustedAt: string
    QuantityChange: number
    BeforeQuantity: number
    AfterQuantity: number
    Reason: string
    AdjustmentReference: string
    LoginName: string
  }[]
  can_edit: boolean
  can_adjust: boolean
}

export interface AccountDetail {
  account: {
    AccountID: number
    LoginName: string
    DisplayName: string
    ContactEmail: string
    RoleCode: string
    IsActive: number
    CustomerName: string | null
  }
  can_edit: boolean
}

// --- Audit trail ------------------------------------------------------------------------------------------

export interface AuditEvent {
  EventTime: string
  HistoryID: number
  TableName: string
  RecordKey: string
  Attribute: string
  OldValue: string | null
  NewValue: string | null
  ChangeType: string
  ChangedBy: string
  ActingSystem: string
  ChangeSource: string
  CorrelationID: string | null
  ChangeReason: string | null
}

export type SnapshotRow = Record<string, string | number | null>

export interface Snapshot {
  entity: string
  id: string
  as_of: string
  tables: Record<string, { key: string[]; rows: SnapshotRow[] }>
}

// --- Metadata -----------------------------------------------------------------------------------------------

export type MetadataRow = Record<string, string | number | null>

export interface MetadataTables {
  indicators: MetadataRow[]
  workflow: MetadataRow[]
  forms: MetadataRow[]
  entitlements: MetadataRow[]
  errors: MetadataRow[]
  audited: MetadataRow[]
  version: MetadataRow[]
}

// --- Reports and the warehouse ---------------------------------------------------------------------------------

export type Cell = string | number | null

export interface Refresh {
  sweep_id: number
  refreshed_at: string
  data_as_of: string
  fact_rows: number
}

export interface WarehouseStatus {
  ready: boolean
  message?: string
  watermarks?: Cell[][]
  sweep_columns?: string[]
  sweeps?: Cell[][]
  core?: { orders: number; order_lines: number; shipments: number; staged_order_versions: number }
  refresh?: Refresh | null
  storage?: Cell[][]
}

export interface Report {
  name: string
  title: string
  ready: boolean
  columns: string[]
  rows: Cell[][]
  refresh?: Refresh | null
}

export interface SweepResult {
  sweep: {
    sweep_id: number
    extracted: Record<string, number>
    reconciliation: string
    seconds: number
  }
}

export interface MonthlySales {
  start: string
  end: string
  months: { month: string; orders: number; sales: string; profit: string }[]
  total: { orders: number; sales: string; profit: string }
}

// --- Control page -----------------------------------------------------------------------------------------------

export interface ControlSummary {
  plans: { key: string; title: string; index: string; analyze: boolean }[]
  writes: { label: string; sql: string }[]
  pending_order: number | null
}

export interface PlanResult {
  plan: string
  title: string
  index: string
  analyzed: boolean
  sql: string
  params: string[]
  tree: string
  elapsed_ms: number
}

export interface DirectWrites {
  product_id: number
  attempts: { label: string; sql: string; params: number[]; refused: boolean; errno: number | null; message: string | null }[]
  price_before: string
  price_after: string
  versions_before: number
  versions_after: number
}

export interface UnentitledAction {
  order_id: number
  action: string
  role: string
  refused: boolean
  code: string | null
  error: ErrorInfo | null
  status_before: string
  status_after: string
  rejection: { OccurredAt: string; OperationName: string; ErrorCode: string; ContextReference: string } | null
  reference: string
}
