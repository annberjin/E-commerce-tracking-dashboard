// One order: its facts, lines, shipment, status timeline, audit events, and the workflow actions that
// WorkflowTransition allows for its current status and the signed-in role.
import { useMutation, useQueries, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Link, useRouteError } from "react-router"

import type { Route } from "./+types/order"
import { ErrorState } from "~/components/error-state"
import { Facts } from "~/components/facts"
import { MetaFormDialog } from "~/components/meta-form"
import { notifyDone, notifyError } from "~/components/notify"
import { PageHeader, PageHeading } from "~/components/page"
import { SimpleTable } from "~/components/simple-table"
import { StatusBadge } from "~/components/status-badge"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog"
import { Button } from "~/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { post } from "~/lib/api"
import { fmt } from "~/lib/format"
import { lookupQuery, orderQuery } from "~/lib/queries"
import { queryClient } from "~/lib/query-client"
import { requireAsset } from "~/lib/session"
import type { WorkflowAction, WriteResult } from "~/lib/types"

export async function clientLoader({ request, params }: Route.ClientLoaderArgs) {
  await requireAsset(request, "SCREEN:ORDER_DETAIL")
  const order = await queryClient.query(orderQuery(Number(params.orderId)))
  // The address is decoded through the same lists as everywhere else.
  await Promise.all([
    queryClient.query(lookupQuery("COUNTRY", true)),
    order.order.Region ? queryClient.query(lookupQuery(`REGION_${order.order.Country}`, true)) : null,
  ])
  return null
}

// An order that is not found (or another customer's, which looks the same) is said in place of the page.
export function ErrorBoundary() {
  const error = useRouteError()
  return (
    <div className="mx-auto w-full max-w-lg py-10">
      <title>Order · Order Tracking</title>
      <ErrorState error={error} backTo="/orders" backLabel="Back to orders" />
    </div>
  )
}

export default function Order({ params }: Route.ComponentProps) {
  const id = Number(params.orderId)
  const { data: d } = useSuspenseQuery(orderQuery(id))
  const client = useQueryClient()
  const o = d.order
  const [country, region] = useQueries({
    queries: [lookupQuery("COUNTRY", true), lookupQuery(`REGION_${o.Country}`, true)],
  })
  const decode = (values: { code: string; description: string }[] | undefined, code: string | null) =>
    code ? (values?.find((v) => v.code === code)?.description ?? code) : ""
  const [formAction, setFormAction] = useState<WorkflowAction | null>(null)
  const [confirmAction, setConfirmAction] = useState<WorkflowAction | null>(null)

  const act = useMutation({
    mutationFn: ({ action, inputs }: { action: WorkflowAction; inputs: Record<string, string> }) =>
      post<WriteResult<{ StatusCode: string }>>(`/api/orders/${id}/actions/${action.action}`, { inputs }),
    onSuccess: (result, { action }) => {
      notifyDone(`${action.label}: order ${id} is now ${result.result.StatusCode.replaceAll("_", " ").toLowerCase()}.`, result.warning)
      setFormAction(null)
      setConfirmAction(null)
      // The order, every grid and figure that counts it, and its history all changed.
      void client.invalidateQueries({ queryKey: ["order", id] })
      void client.invalidateQueries({ queryKey: ["grid"] })
      void client.invalidateQueries({ queryKey: ["dashboard"] })
      void client.invalidateQueries({ queryKey: ["audit"] })
    },
    onError: (error) => {
      // Field messages show under their fields in the form; a refused confirmation is a message.
      if (!formAction) notifyError(error)
      setConfirmAction(null)
      // A refusal often means the page was stale (someone else moved the order), so show its status now.
      void client.invalidateQueries({ queryKey: ["order", id] })
    },
  })

  const showCost = d.lines.some((l) => l.AcceptedUnitCost !== undefined)
  const s = d.shipment

  return (
    <>
      <PageHeader>
        <PageHeading title={`Order ${o.OrderID}`}>
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge code={o.StatusCode} name={o.StatusName} />
            submitted {fmt.datetime(o.SubmittedAt)} UTC
          </span>
        </PageHeading>
      </PageHeader>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Order {o.OrderID}</CardTitle>
            </CardHeader>
            <CardContent>
              <Facts
                items={[
                  ["Status", <StatusBadge key="status" code={o.StatusCode} name={o.StatusName} />],
                  ["Customer", o.CustomerName],
                  ["Submission reference", <span key="ref" className="font-mono" translate="no">{o.SubmissionReference}</span>],
                  ["Deliver to", [o.RecipientName, o.StreetAddress, `${o.City}, ${decode(region?.data, o.Region)} ${o.PostalCode}`, decode(country?.data, o.Country)].join(" · ")],
                  ["Merchandise value", fmt.money(d.totals.value)],
                  ["Cost", d.totals.cost !== undefined ? fmt.money(d.totals.cost) : null],
                  ["Profit", d.totals.profit !== undefined ? fmt.money(d.totals.profit) : null],
                  ["Cancelled", o.CancelledAt ? `${fmt.datetime(o.CancelledAt)} UTC · ${o.CancellationReason ?? ""}` : null],
                ]}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Lines</CardTitle>
            </CardHeader>
            <CardContent>
              <SimpleTable
                columns={[
                  { label: "#" },
                  { label: "Product" },
                  { label: "Qty", numeric: true },
                  { label: "Accepted price", numeric: true },
                  ...(showCost ? [{ label: "Accepted cost", numeric: true }] : []),
                  { label: "Line value", numeric: true },
                ]}
                rows={d.lines.map((l) => [
                  l.LineNumber,
                  <span key="product">
                    <span className="font-mono" translate="no">{l.ProductCode}</span> {l.ProductName}
                  </span>,
                  fmt.int(l.Quantity),
                  fmt.money(l.AcceptedUnitPrice),
                  ...(showCost ? [fmt.money(l.AcceptedUnitCost)] : []),
                  fmt.money(l.LineValue),
                ])}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Shipment</CardTitle>
            </CardHeader>
            <CardContent>
              {s ? (
                <Facts
                  items={[
                    ["Carrier", s.CarrierName],
                    ["Tracking number", <span key="tracking" className="font-mono" translate="no">{s.TrackingNumber}</span>],
                    ["Dispatched", `${fmt.datetime(s.DispatchedAt)} UTC`],
                  ]}
                />
              ) : (
                <p className="text-muted-foreground">{o.StatusCode === "CANCELLED" ? "Not dispatched. The order was cancelled." : "Not dispatched yet."}</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Actions</CardTitle>
              <CardDescription>
                The actions offered here are the workflow transitions allowed for this status and your role. Each form is generated from its field metadata.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {d.actions.map((action) => (
                <Button
                  key={action.action}
                  // Cancelling is not the usual next step, so it does not get the main button style.
                  variant={action.to_status === "CANCELLED" ? "outline" : "default"}
                  onClick={() => (action.form ? setFormAction(action) : setConfirmAction(action))}
                >
                  {action.label}
                </Button>
              ))}
              {!d.actions.length ? <p className="text-muted-foreground">No actions are available for this status and role.</p> : null}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Status timeline</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="flex flex-col gap-3">
              {d.timeline.map((t, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-muted-foreground">{fmt.datetime(t.ChangedAt)} UTC</span>
                  <StatusBadge code={t.StatusCode} name={t.StatusName} />
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>

      {d.events.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Audit events</CardTitle>
            {d.can_audit ? (
              <CardAction>
                <Button variant="link" size="sm" render={<Link to={`/audit?entity=Order&record_id=${id}`} />} nativeButton={false}>
                  Open in audit trail
                </Button>
              </CardAction>
            ) : null}
          </CardHeader>
          <CardContent>
            <SimpleTable
              className="max-h-[32rem]"
              columns={[{ label: "When (UTC)" }, { label: "Change", wrap: true }, { label: "By" }, { label: "Source" }, { label: "Reason", wrap: true }]}
              rows={d.events.map((e) => [
                fmt.datetime(e.EventTime),
                <span key="change">
                  <span className="font-medium">
                    {e.TableName}.{e.Attribute}
                  </span>
                  <span className="block text-muted-foreground">
                    {e.OldValue ?? "(new)"} → {e.NewValue ?? "(none)"}
                  </span>
                </span>,
                <span key="by">
                  {e.ChangedBy}
                  <span className="block text-muted-foreground">{e.ActingSystem}</span>
                </span>,
                e.ChangeSource,
                e.ChangeReason ?? "",
              ])}
            />
          </CardContent>
        </Card>
      ) : null}

      {formAction?.form ? (
        <MetaFormDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setFormAction(null)
              act.reset()
            }
          }}
          title={`${formAction.label} · order ${id}`}
          code={formAction.form}
          submitLabel={formAction.label}
          pending={act.isPending}
          error={act.error}
          onSubmit={(inputs) => act.mutate({ action: formAction, inputs })}
        />
      ) : null}

      <AlertDialog open={confirmAction !== null} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.label} for order {id}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The order moves to {confirmAction?.to_status.replaceAll("_", " ").toLowerCase()}. The database checks the transition again before it changes anything.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Close</AlertDialogCancel>
            <AlertDialogAction disabled={act.isPending} onClick={() => confirmAction && act.mutate({ action: confirmAction, inputs: {} })}>
              {confirmAction?.label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
