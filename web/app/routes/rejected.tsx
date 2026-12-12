import { useSearchParams } from "react-router"

import type { Route } from "./+types/rejected"
import { DataGrid, loadGrid } from "~/components/data-grid"
import { PageHeader, PageHeading } from "~/components/page"
import { requireAsset } from "~/lib/session"

export { PageErrorBoundary as ErrorBoundary } from "~/components/page"

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await requireAsset(request, "SCREEN:REJECTED_OPERATIONS")
  await loadGrid("rejected", Object.fromEntries(new URL(request.url).searchParams))
  return null
}

export default function Rejected() {
  const [searchParams, setSearchParams] = useSearchParams()
  return (
    <>
      <PageHeader>
        <PageHeading title="Rejected operations">Every rejected or failed operation, written after its rollback so the attempt is never lost.</PageHeading>
      </PageHeader>
      <DataGrid gridKey="rejected" filters={Object.fromEntries(searchParams)} onFiltersChange={(filters) => setSearchParams(filters, { replace: true })} />
    </>
  )
}
