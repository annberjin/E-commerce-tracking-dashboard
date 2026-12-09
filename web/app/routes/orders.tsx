import { useSuspenseQuery } from "@tanstack/react-query"
import { useNavigate, useSearchParams } from "react-router"

import type { Route } from "./+types/orders"
import { DataGrid, loadGrid } from "~/components/data-grid"
import { PageHeader, PageHeading } from "~/components/page"
import { meQuery } from "~/lib/queries"
import { requireAsset } from "~/lib/session"

export { PageErrorBoundary as ErrorBoundary } from "~/components/page"

// Filters come from the address, so dashboard links open the grid already narrowed.
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await requireAsset(request, "SCREEN:ORDERS", "SCREEN:MY_ORDERS")
  await loadGrid("orders", Object.fromEntries(new URL(request.url).searchParams))
  return null
}

export default function Orders() {
  const { data: me } = useSuspenseQuery(meQuery)
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  return (
    <>
      <PageHeader>
        {me.is_customer ? (
          // Customers have no dashboard, so their text does not mention its links.
          <PageHeading title="My orders">Your orders, newest first. Select an order to see its details and status history.</PageHeading>
        ) : (
          <PageHeading title="Orders">
            Rows load one page at a time as you scroll. Filters come from the address, so dashboard links open the grid already narrowed.
          </PageHeading>
        )}
      </PageHeader>
      <DataGrid
        gridKey="orders"
        filters={Object.fromEntries(searchParams)}
        onFiltersChange={(filters) => setSearchParams(filters, { replace: true })}
        onRowSelect={(row) => void navigate(`/orders/${String(row.order_id)}`)}
      />
    </>
  )
}
