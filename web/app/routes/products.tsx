// Products and stock. Buttons appear only when the role holds the matching procedure entitlement, and
// every form is generated from its field metadata.
import { PlusIcon, WarningIcon } from "@phosphor-icons/react"
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { type ShouldRevalidateFunctionArgs, useSearchParams } from "react-router"

import type { Route } from "./+types/products"
import { DataGrid, gridFilters, loadGrid, sameGridFilters } from "~/components/data-grid"
import { Facts } from "~/components/facts"
import { MetaFormDialog } from "~/components/meta-form"
import { notifyDone } from "~/components/notify"
import { PageActions, PageHeader, PageHeading } from "~/components/page"
import { SimpleTable } from "~/components/simple-table"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "~/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { post } from "~/lib/api"
import { fmt, newReference } from "~/lib/format"
import { scrollBehavior } from "~/lib/motion"
import { lookupQuery, meQuery, productQuery } from "~/lib/queries"
import { can, requireAsset } from "~/lib/session"
import type { WriteResult } from "~/lib/types"

export { PageErrorBoundary as ErrorBoundary } from "~/components/page"

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await requireAsset(request, "SCREEN:PRODUCTS", "SCREEN:LOW_STOCK")
  await loadGrid("products", gridFilters(new URL(request.url).searchParams))
  return null
}

export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  return sameGridFilters(currentUrl, nextUrl) ? false : defaultShouldRevalidate
}

type Dialog = "create" | "edit" | "adjust" | null

export default function Products() {
  const { data: me } = useSuspenseQuery(meQuery)
  const [searchParams, setSearchParams] = useSearchParams()
  // The open row is part of the address, so a link can open it directly.
  const filters = gridFilters(searchParams)
  const selected = Number(searchParams.get("selected")) || null
  const select = (id: number) => setSearchParams({ ...filters, selected: String(id) }, { replace: true })
  const panelRef = useRef<HTMLDivElement>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const client = useQueryClient()
  const lowStock = searchParams.get("low_stock") === "1"

  // Every change touches the product's own panel, the grids that list it, and the low-stock figure.
  const changed = (productId: number) => {
    void client.invalidateQueries({ queryKey: ["product", productId] })
    void client.invalidateQueries({ queryKey: ["grid", "products"] })
    void client.invalidateQueries({ queryKey: ["dashboard"] })
  }
  const create = useMutation({
    mutationFn: (values: Record<string, string>) => post<WriteResult<{ ProductID: number }>>("/api/products", values),
    onSuccess: (result, values) => {
      notifyDone(`Product ${values.product_code} created with zero stock.`, result.warning)
      changed(result.result.ProductID)
      select(result.result.ProductID)
      setDialog(null)
    },
  })

  return (
    <>
      <PageHeader>
        {/* The Low stock menu entry opens this page filtered; its heading matches the menu entry. */}
        <PageHeading title={lowStock ? "Low stock" : "Products"}>
          Select a product to see its stock and recent adjustments. Forms are generated from their field metadata.
        </PageHeading>
        {can(me, "PROCEDURE:sp_create_product") ? (
          <PageActions>
            <Button onClick={() => setDialog("create")}>
              <PlusIcon data-icon="inline-start" />
              New product
            </Button>
          </PageActions>
        ) : null}
      </PageHeader>
      <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_26rem]">
        <DataGrid
          gridKey="products"
          filters={filters}
          onFiltersChange={(next) => setSearchParams(selected ? { ...next, selected: String(selected) } : next, { replace: true })}
          onRowSelect={(row) => {
            select(Number(row.product_id))
            // On narrower screens the panel sits under the grid, so bring it into view.
            requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() }))
          }}
          isSelected={(row) => Number(row.product_id) === selected}
        />
        <div ref={panelRef} className="min-w-0">
          {selected === null ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>No product selected</EmptyTitle>
                <EmptyDescription>Select a product in the list to see its stock and recent adjustments.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ProductPanel key={selected} productId={selected} dialog={dialog} setDialog={setDialog} onChanged={changed} />
          )}
        </div>
      </div>
      <MetaFormDialog
        open={dialog === "create"}
        onOpenChange={(open) => {
          if (!open) {
            setDialog(null)
            create.reset()
          }
        }}
        title="New product"
        code="PRODUCT_CREATE"
        submitLabel="Create product"
        pending={create.isPending}
        error={create.error}
        onSubmit={(values) => create.mutate(values)}
      />
    </>
  )
}

function ProductPanel({
  productId,
  dialog,
  setDialog,
  onChanged,
}: {
  productId: number
  dialog: Dialog
  setDialog: (dialog: Dialog) => void
  onChanged: (productId: number) => void
}) {
  const product = useQuery(productQuery(productId))
  const categories = useQuery(lookupQuery("PRODUCT_CATEGORY", true))
  // Each adjustment gets its own reference when its form opens, so a retried submission is recognised.
  const [adjustment, setAdjustment] = useState("")
  const edit = useMutation({
    mutationFn: (values: Record<string, string>) => post<WriteResult>(`/api/products/${productId}`, values),
    onSuccess: (result) => {
      notifyDone("Product saved.", result.warning)
      onChanged(productId)
      setDialog(null)
    },
  })
  const adjust = useMutation({
    mutationFn: (values: Record<string, string>) =>
      post<WriteResult<{ BeforeQuantity: number; AfterQuantity: number }>>(`/api/products/${productId}/stock-adjustments`, values),
    onSuccess: (result) => {
      notifyDone(`Stock changed from ${result.result.BeforeQuantity} to ${result.result.AfterQuantity}.`, result.warning)
      onChanged(productId)
      setDialog(null)
    },
  })

  if (product.isPending) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    )
  }
  if (product.isError) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Could not load this product</EmptyTitle>
          <EmptyDescription>{product.error.message}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const { product: p, adjustments, can_edit: canEdit, can_adjust: canAdjust } = product.data
  const low = Boolean(p.IsActive) && p.AvailableQuantity <= p.LowStockThreshold
  const closeWith = (reset: () => void) => (open: boolean) => {
    if (!open) {
      setDialog(null)
      reset()
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{p.ProductName}</CardTitle>
        <CardDescription className="font-mono" translate="no">{p.ProductCode}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Facts
          items={[
            ["Category", categories.data?.find((c) => c.code === p.CategoryCode)?.description ?? p.CategoryCode],
            ["Price", fmt.money(p.CurrentUnitPrice)],
            ["Cost", fmt.money(p.CurrentUnitCost)],
            [
              "Available",
              <span key="available" className="flex items-center gap-2">
                {fmt.int(p.AvailableQuantity)}
                {low ? (
                  <Badge variant="outline">
                    <WarningIcon data-icon="inline-start" />
                    Low stock
                  </Badge>
                ) : null}
              </span>,
            ],
            ["Low-stock threshold", fmt.int(p.LowStockThreshold)],
            ["Status", p.IsActive ? "Active" : "Inactive"],
          ]}
        />
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">Recent stock adjustments</h3>
          <SimpleTable
            columns={[{ label: "When (UTC)" }, { label: "Change", numeric: true }, { label: "After", numeric: true }, { label: "Reason", wrap: true }, { label: "By" }]}
            rows={adjustments.map((a) => [fmt.datetime(a.AdjustedAt), `${a.QuantityChange > 0 ? "+" : ""}${a.QuantityChange}`, a.AfterQuantity, a.Reason, a.LoginName])}
            empty="No adjustments yet."
          />
        </div>
      </CardContent>
      {canEdit || canAdjust ? (
        <CardFooter className="gap-2">
          {canAdjust ? (
            <Button
              onClick={() => {
                setAdjustment(newReference("adj"))
                setDialog("adjust")
              }}
            >
              Adjust stock
            </Button>
          ) : null}
          {canEdit ? (
            <Button variant="outline" onClick={() => setDialog("edit")}>
              Edit product
            </Button>
          ) : null}
        </CardFooter>
      ) : null}
      <MetaFormDialog
        open={dialog === "edit"}
        onOpenChange={closeWith(edit.reset)}
        title={`Edit ${p.ProductCode}`}
        code="PRODUCT_EDIT"
        initialValues={{
          product_name: p.ProductName,
          category: p.CategoryCode,
          unit_price: p.CurrentUnitPrice,
          unit_cost: p.CurrentUnitCost,
          low_stock_threshold: p.LowStockThreshold,
          is_active: String(p.IsActive),
        }}
        submitLabel="Save product"
        pending={edit.isPending}
        error={edit.error}
        onSubmit={(values) => edit.mutate(values)}
      />
      <MetaFormDialog
        open={dialog === "adjust"}
        onOpenChange={closeWith(adjust.reset)}
        title={`Adjust stock · ${p.ProductCode}`}
        code="STOCK_ADJUST"
        initialValues={{ adjustment_reference: adjustment }}
        submitLabel="Adjust stock"
        pending={adjust.isPending}
        error={adjust.error}
        onSubmit={(values) => adjust.mutate(values)}
      />
    </Card>
  )
}
