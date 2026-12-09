// The shop: a paged product grid, a cart, and a delivery form generated from ORDER_SUBMIT metadata.
// One submission reference belongs to the cart until the order is confirmed, so retrying after a lost
// response returns the original order instead of creating a second one.
import { TrashIcon } from "@phosphor-icons/react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { useNavigate, useSearchParams } from "react-router"

import type { Route } from "./+types/catalog"
import { DataGrid, gridFilters, loadGrid } from "~/components/data-grid"
import { MetaForm } from "~/components/meta-form"
import { notifyDone, notifyError, notifyProblem } from "~/components/notify"
import { PageHeader, PageHeading } from "~/components/page"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "~/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty"
import { Input } from "~/components/ui/input"
import { Table, TableBody, TableCell, TableRow } from "~/components/ui/table"
import { isApiError, post } from "~/lib/api"
import { fmt, newReference } from "~/lib/format"
import { formQuery } from "~/lib/queries"
import { queryClient } from "~/lib/query-client"
import { requireAsset } from "~/lib/session"
import type { GridRow, WriteResult } from "~/lib/types"

export { PageErrorBoundary as ErrorBoundary } from "~/components/page"

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await requireAsset(request, "SCREEN:CATALOG")
  await Promise.all([loadGrid("products", gridFilters(new URL(request.url).searchParams)), queryClient.query(formQuery("ORDER_SUBMIT"))])
  return null
}

interface CartItem {
  id: number
  name: string
  code: string
  price: string
  available: number
  quantity: number
}

// The cart and its reference live in this tab's session storage, so a reload keeps them.
function storedCart(): CartItem[] {
  const text = window.sessionStorage.getItem("cart")
  return text ? (JSON.parse(text) as CartItem[]) : []
}

function save(cart: CartItem[], reference: string) {
  window.sessionStorage.setItem("cart", JSON.stringify(cart))
  window.sessionStorage.setItem("cart-reference", reference)
}

export default function Catalog() {
  const navigate = useNavigate()
  const client = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [cart, setCartState] = useState<CartItem[]>(storedCart)
  const [reference, setReference] = useState(() => window.sessionStorage.getItem("cart-reference") ?? newReference("web"))
  const setCart = (next: CartItem[]) => {
    setCartState(next)
    save(next, reference)
  }

  const add = (row: GridRow) => {
    const id = Number(row.product_id)
    const available = Number(row.available)
    if (available < 1) {
      notifyProblem(`${String(row.name)} is out of stock.`)
      return
    }
    const existing = cart.find((item) => item.id === id)
    if (existing) {
      setCart(cart.map((item) => (item.id === id ? { ...item, quantity: Math.min(item.quantity + 1, item.available) } : item)))
    } else {
      setCart([...cart, { id, name: String(row.name), code: String(row.code), price: String(row.price), available, quantity: 1 }])
    }
  }

  const placeOrder = useMutation({
    mutationFn: (delivery: Record<string, string>) =>
      post<WriteResult<{ OrderID: number; OrderValue: string }>>("/api/orders", {
        submission_reference: reference,
        delivery,
        lines: cart.map((item) => ({ product_id: item.id, quantity: item.quantity })),
      }),
    onSuccess: (result) => {
      const order = result.result
      notifyDone(`Order ${order.OrderID} accepted: ${fmt.money(order.OrderValue)}, status pending.`, result.warning)
      // A new cart gets a new reference; stock and the order lists changed.
      const next = newReference("web")
      setReference(next)
      setCartState([])
      save([], next)
      void client.invalidateQueries({ queryKey: ["grid"] })
      void client.invalidateQueries({ queryKey: ["dashboard"] })
      void navigate(`/orders/${order.OrderID}`)
    },
    onError: (error) => {
      // Keep the cart and its reference: retrying with the same reference cannot create a duplicate.
      // Field errors show under their fields; a message on top would cover them.
      if (!(isApiError(error) && error.payload.fields)) notifyError(error)
    },
  })

  const total = cart.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0)

  return (
    <>
      <PageHeader>
        <PageHeading title="Shop">Select a product to add it to your order. Prices are confirmed by the database when the order is accepted.</PageHeading>
      </PageHeader>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <DataGrid
          gridKey="products"
          filters={gridFilters(searchParams)}
          onFiltersChange={(filters) => setSearchParams(filters, { replace: true })}
          onRowSelect={add}
          isSelected={(row) => cart.some((item) => item.id === Number(row.product_id))}
          emptyText="No products match."
        />
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Your order</CardTitle>
            </CardHeader>
            <CardContent>
              {cart.length ? (
                <Table>
                  <TableBody>
                    {cart.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-normal">
                          {item.name}
                          <span className="block text-muted-foreground">{item.code}</span>
                        </TableCell>
                        <TableCell>
                          <Input
                            name={`quantity-${item.id}`}
                            type="number"
                            min={1}
                            max={Math.max(1, item.available)}
                            value={item.quantity}
                            aria-label={`Quantity of ${item.name}`}
                            className="w-16"
                            onChange={(event) =>
                              setCart(cart.map((c) => (c.id === item.id ? { ...c, quantity: Math.max(1, Number.parseInt(event.target.value || "1", 10)) } : c)))
                            }
                          />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{fmt.money(Number(item.price) * item.quantity)}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon-sm" aria-label={`Remove ${item.name}`} onClick={() => setCart(cart.filter((c) => c.id !== item.id))}>
                            <TrashIcon />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <Empty className="p-6">
                  <EmptyHeader>
                    <EmptyTitle>Your order is empty</EmptyTitle>
                    <EmptyDescription>Select products in the list to add them.</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </CardContent>
            {cart.length ? (
              <CardFooter className="flex-col items-start gap-1">
                <span>
                  Estimated total <strong className="tabular-nums">{fmt.money(total)}</strong>
                </span>
                <span className="text-muted-foreground">
                  Submission reference <span className="font-mono" translate="no">{reference}</span>
                </span>
              </CardFooter>
            ) : null}
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Delivery details</CardTitle>
              <CardDescription>The form and its rules come from the ORDER_SUBMIT field metadata.</CardDescription>
            </CardHeader>
            <CardContent>
              <MetaForm
                code="ORDER_SUBMIT"
                initialValues={{ country: "US" }}
                submitLabel="Place order"
                pending={placeOrder.isPending}
                error={placeOrder.error}
                onSubmit={(delivery) => {
                  if (!cart.length) notifyProblem("Add at least one product first.")
                  else placeOrder.mutate(delivery)
                }}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  )
}
