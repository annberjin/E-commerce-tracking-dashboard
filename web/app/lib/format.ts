// Number, money, and time formats used across the screens. Times from the API are UTC and shown as UTC.

type Value = string | number | null | undefined

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
const count = new Intl.NumberFormat("en-US")

function empty(value: Value): value is null | undefined | "" {
  return value === null || value === undefined || value === ""
}

export const fmt = {
  money: (value: Value) => (empty(value) ? "" : money.format(Number(value))),
  int: (value: Value) => (empty(value) ? "" : count.format(Number(value))),
  // The sign goes before the dollar sign (-$35.6K); below $1,000 whole dollars ($642, not $642.2).
  compactMoney: (value: Value) => {
    const n = Number(value ?? 0)
    const digits = Math.abs(n) < 1000 ? 0 : 1
    return (n < 0 ? "-$" : "$") + new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: digits }).format(Math.abs(n))
  },
  // "2026-12-04 21:47:08.007756" or "2026-12-04T21:47:08" -> "2026-12-04 21:47"
  datetime: (value: Value) => (empty(value) ? "" : String(value).replace("T", " ").slice(0, 16)),
  date: (value: Value) => (empty(value) ? "" : String(value).slice(0, 10)),
  percent: (value: number) => `${Math.round(value)}%`,
}

// Today's date in UTC as YYYY-MM-DD, the business day the dashboard and filters use.
export function utcToday() {
  return new Date().toISOString().slice(0, 10)
}

export function shiftDay(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function prettyDay(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" })
}

export function newReference(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`
}
