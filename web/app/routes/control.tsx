// The Control page: query plans, refused direct writes, and a refused workflow action, each shown with
// the database's own answer through the application's own MySQL account.
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { useState } from "react"

import type { Route } from "./+types/control"
import { notifyError } from "~/components/notify"
import { PageHeader, PageHeading } from "~/components/page"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible"
import { Field, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select"
import { Spinner } from "~/components/ui/spinner"
import { post } from "~/lib/api"
import { controlQuery } from "~/lib/queries"
import { queryClient } from "~/lib/query-client"
import { requireAsset } from "~/lib/session"
import type { DirectWrites, PlanResult, UnentitledAction } from "~/lib/types"

export { PageErrorBoundary as ErrorBoundary } from "~/components/page"

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await requireAsset(request, "SCREEN:CONTROL")
  await queryClient.query(controlQuery)
  return null
}

// The audit view plans repeat a long CASE expression; the access paths are the lines that read a table
// (by an index or a scan) or window it, each with its estimated and, after EXPLAIN ANALYZE, actual rows.
function accessLine(line: string) {
  const estimated = /\(cost=[^)]*rows=([\d.e+]+)\)/.exec(line)
  const actual = /\(actual time=[^)]*rows=([\d.e+]+) loops=(\d+)\)/.exec(line)
  let step = line.replace(/\s+\(cost=.*$/, "").replace(/^-> /, "")
  if (step.length > 150) step = `${step.slice(0, 150)} …`
  const rows = [
    estimated ? `estimated rows ${estimated[1]}` : null,
    actual ? `actual rows ${actual[1]}${actual[2] === "1" ? "" : ` per loop, ${actual[2]} loops`}` : null,
  ].filter(Boolean)
  return rows.length ? `${step}   [${rows.join(", ")}]` : step
}

const accessPaths = (tree: string) => [
  ...new Set(
    tree
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => /\b(using|scan on|Window aggregate)\b/.test(l))
      .map(accessLine)
  ),
]
const shorten = (tree: string) =>
  tree
    .split("\n")
    .map((l) => (l.length > 220 ? `${l.slice(0, 220)} …` : l))
    .join("\n")

function Code({ children }: { children: React.ReactNode }) {
  return <pre translate="no" className="overflow-x-auto border bg-muted/50 p-3 font-mono text-[11px] leading-relaxed whitespace-pre">{children}</pre>
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <p>
      <span className="font-medium">{label}: </span>
      {children}
    </p>
  )
}

export default function Control() {
  const { data: summary } = useSuspenseQuery(controlQuery)
  return (
    <>
      <PageHeader>
        <PageHeading title="Control">Checks that run against the live database through the application’s own MySQL account, and show what the database answers.</PageHeading>
      </PageHeader>
      <QueryPlans plans={summary.plans} />
      <DirectWritesCheck />
      <UnentitledActionCheck pendingOrder={summary.pending_order} />
    </>
  )
}

function QueryPlans({ plans }: { plans: { key: string; title: string }[] }) {
  const items = plans.map((p) => ({ value: p.key, label: p.title }))
  const [plan, setPlan] = useState(items[0]?.value ?? "")
  const explain = useMutation({ mutationFn: (key: string) => post<PlanResult>("/api/control/plan", { plan: key }), onError: notifyError })
  const r = explain.data
  return (
    <Card>
      <CardHeader>
        <CardTitle>Query plans</CardTitle>
        <CardDescription>
          The main queries, exactly as the application runs them, through EXPLAIN ANALYZE: how MySQL reads each table, which index it uses, and the estimated and actual
          rows and time of each step.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            explain.mutate(plan)
          }}
        >
          <Field className="w-[28rem] max-w-full gap-1">
            <FieldLabel htmlFor="plan" className="text-muted-foreground">
              Query
            </FieldLabel>
            <Select items={items} value={plan} onValueChange={(value) => setPlan(String(value))}>
              <SelectTrigger id="plan">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {items.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          <Button type="submit" disabled={explain.isPending}>
            {explain.isPending ? <Spinner data-icon="inline-start" /> : null}
            Show plan
          </Button>
        </form>
        {r ? (
          <div className="flex flex-col gap-2">
            <Line label="Index the design expects">{r.index}</Line>
            <Line label={r.analyzed ? "Ran with EXPLAIN ANALYZE in" : "Planned with EXPLAIN, not run, in"}>{r.elapsed_ms} ms</Line>
            <p className="font-medium">Access paths in the plan</p>
            <Code>{accessPaths(r.tree).join("\n")}</Code>
            <Collapsible defaultOpen>
              <CollapsibleTrigger render={<Button variant="link" size="xs" className="px-0" />}>Full plan, with estimated and actual rows and times</CollapsibleTrigger>
              <CollapsibleContent>
                <Code>{shorten(r.tree)}</Code>
              </CollapsibleContent>
            </Collapsible>
            <Collapsible>
              <CollapsibleTrigger render={<Button variant="link" size="xs" className="px-0" />}>Statement and parameters</CollapsibleTrigger>
              <CollapsibleContent className="flex flex-col gap-2">
                <Code>{r.sql}</Code>
                <Line label="Parameters">{r.params.join(", ") || "none"}</Line>
              </CollapsibleContent>
            </Collapsible>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

function DirectWritesCheck() {
  const attempt = useMutation({ mutationFn: () => post<DirectWrites>("/api/control/direct-writes"), onError: notifyError })
  const r = attempt.data
  return (
    <Card>
      <CardHeader>
        <CardTitle>Direct table writes by the application account</CardTitle>
        <CardDescription>
          The application changes data only through procedures, so its MySQL account is not allowed to write to any table. These statements try to change data directly.
          Each one runs in a transaction that is always rolled back.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Button className="w-fit" onClick={() => attempt.mutate()} disabled={attempt.isPending}>
          {attempt.isPending ? <Spinner data-icon="inline-start" /> : null}
          Try the writes
        </Button>
        {r ? (
          <div className="flex flex-col gap-4">
            {r.attempts.map((a) => (
              <div key={a.label} className="flex flex-col gap-1">
                <p className="font-medium">{a.label}</p>
                <Code>{a.sql.replace("%s", String(a.params[0]))}</Code>
                <Line label={a.refused ? `Refused by MySQL, error ${a.errno}` : "NOT refused (rolled back)"}>{a.message}</Line>
              </div>
            ))}
            <Line label={`Product ${r.product_id} price before and after`}>
              {r.price_before} and {r.price_after}
            </Line>
            <Line label="Its history versions before and after">
              {r.versions_before} and {r.versions_after}
            </Line>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

function UnentitledActionCheck({ pendingOrder }: { pendingOrder: number | null }) {
  const [order, setOrder] = useState(pendingOrder ? String(pendingOrder) : "")
  const client = useQueryClient()
  const call = useMutation({
    mutationFn: (orderId: number) => post<UnentitledAction>("/api/control/unentitled-action", { order_id: orderId }),
    onError: notifyError,
    // The refusal is saved in the rejected operations.
    onSuccess: () => client.invalidateQueries({ queryKey: ["grid", "rejected"] }),
  })
  const r = call.data
  return (
    <Card>
      <CardHeader>
        <CardTitle>A workflow action for a role that may not take it</CardTitle>
        <CardDescription>
          Asks the order workflow procedure, as the signed-in administrator, to mark an order ready. This skips the web application’s own check, so the refusal comes from
          the database. The attempt is saved in the rejected operations.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            call.mutate(Number(order))
          }}
        >
          <Field className="w-40 gap-1">
            <FieldLabel htmlFor="action-order" className="text-muted-foreground">
              Order number
            </FieldLabel>
            <Input id="action-order" name="order_id" type="number" autoComplete="off" min={1} required value={order} onChange={(event) => setOrder(event.target.value)} />
          </Field>
          <Button type="submit" disabled={call.isPending}>
            {call.isPending ? <Spinner data-icon="inline-start" /> : null}
            Call the procedure
          </Button>
        </form>
        {r ? (
          <div className="flex flex-col gap-1">
            <Line label="Called">
              sp_order_action for order {r.order_id}, action {r.action}, as role {r.role}
            </Line>
            <Line label="Database answer">{r.refused ? `refused with ${r.code}: ${r.error?.message ?? ""}` : "NOT refused"}</Line>
            <Line label="Order status before and after">
              {r.status_before} and {r.status_after}
            </Line>
            <Line label="Recorded in rejected operations">
              {r.rejection ? `${r.rejection.OperationName}, ${r.rejection.ErrorCode}, reference ${r.rejection.ContextReference}` : "no"}
            </Line>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
