// Accounts. The create form shows "Customer name" only for the CUSTOMER role (ShowWhen metadata), and
// the edit form shows the role read-only because roles never change after creation.
import { PlusIcon } from "@phosphor-icons/react"
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { Link, type ShouldRevalidateFunctionArgs, useSearchParams } from "react-router"

import type { Route } from "./+types/accounts"
import { DataGrid, gridFilters, loadGrid, sameGridFilters } from "~/components/data-grid"
import { Facts } from "~/components/facts"
import { MetaFormDialog } from "~/components/meta-form"
import { notifyDone } from "~/components/notify"
import { PageActions, PageHeader, PageHeading } from "~/components/page"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "~/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { post } from "~/lib/api"
import { scrollBehavior } from "~/lib/motion"
import { accountQuery, lookupQuery, meQuery } from "~/lib/queries"
import { can, requireAsset } from "~/lib/session"
import type { WriteResult } from "~/lib/types"

export { PageErrorBoundary as ErrorBoundary } from "~/components/page"

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await requireAsset(request, "SCREEN:ACCOUNTS")
  await loadGrid("accounts", gridFilters(new URL(request.url).searchParams))
  return null
}

export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  return sameGridFilters(currentUrl, nextUrl) ? false : defaultShouldRevalidate
}

export default function Accounts() {
  const { data: me } = useSuspenseQuery(meQuery)
  const [searchParams, setSearchParams] = useSearchParams()
  // The open row is part of the address, so a link can open it directly.
  const filters = gridFilters(searchParams)
  const selected = Number(searchParams.get("selected")) || null
  const select = (id: number) => setSearchParams({ ...filters, selected: String(id) }, { replace: true })
  const panelRef = useRef<HTMLDivElement>(null)
  const [creating, setCreating] = useState(false)
  const client = useQueryClient()
  const create = useMutation({
    mutationFn: (values: Record<string, string>) => post<WriteResult<{ AccountID: number }>>("/api/accounts", values),
    onSuccess: (result, values) => {
      notifyDone(`Account ${values.login_name} created.`, result.warning)
      void client.invalidateQueries({ queryKey: ["grid", "accounts"] })
      select(result.result.AccountID)
      setCreating(false)
    },
  })

  return (
    <>
      <PageHeader>
        <PageHeading title="Accounts">Accounts and their fixed roles. Deactivating an account signs it out everywhere at once.</PageHeading>
        {can(me, "PROCEDURE:sp_create_account") ? (
          <PageActions>
            <Button onClick={() => setCreating(true)}>
              <PlusIcon data-icon="inline-start" />
              New account
            </Button>
          </PageActions>
        ) : null}
      </PageHeader>
      <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_26rem]">
        <DataGrid
          gridKey="accounts"
          filters={filters}
          onFiltersChange={(next) => setSearchParams(selected ? { ...next, selected: String(selected) } : next, { replace: true })}
          onRowSelect={(row) => {
            select(Number(row.account_id))
            // On narrower screens the panel sits under the grid, so bring it into view.
            requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() }))
          }}
          isSelected={(row) => Number(row.account_id) === selected}
        />
        <div ref={panelRef} className="min-w-0">
          {selected === null ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>No account selected</EmptyTitle>
                <EmptyDescription>Select an account in the list to see it.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <AccountPanel key={selected} accountId={selected} />
          )}
        </div>
      </div>
      <MetaFormDialog
        open={creating}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false)
            create.reset()
          }
        }}
        title="New account"
        code="ACCOUNT_CREATE"
        submitLabel="Create account"
        pending={create.isPending}
        error={create.error}
        onSubmit={(values) => create.mutate(values)}
      />
    </>
  )
}

function AccountPanel({ accountId }: { accountId: number }) {
  const account = useQuery(accountQuery(accountId))
  const roles = useQuery(lookupQuery("ROLE", true))
  const [editing, setEditing] = useState(false)
  const client = useQueryClient()
  const edit = useMutation({
    mutationFn: (values: Record<string, string>) => post<WriteResult>(`/api/accounts/${accountId}`, values),
    onSuccess: (result) => {
      notifyDone("Account saved.", result.warning)
      void client.invalidateQueries({ queryKey: ["account", accountId] })
      void client.invalidateQueries({ queryKey: ["grid", "accounts"] })
      setEditing(false)
    },
  })

  if (account.isPending) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    )
  }
  if (account.isError) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Could not load this account</EmptyTitle>
          <EmptyDescription>{account.error.message}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const a = account.data.account
  return (
    <Card>
      <CardHeader>
        <CardTitle>{a.DisplayName}</CardTitle>
        <CardDescription>{a.LoginName}</CardDescription>
      </CardHeader>
      <CardContent>
        <Facts
          items={[
            ["Login", a.LoginName],
            ["Display name", a.DisplayName],
            ["Contact e-mail", a.ContactEmail],
            ["Role", roles.data?.find((r) => r.code === a.RoleCode)?.description ?? a.RoleCode],
            ["Customer name", a.CustomerName ?? "—"],
            ["Status", a.IsActive ? "Active" : "Inactive"],
          ]}
        />
      </CardContent>
      <CardFooter className="gap-2">
        {account.data.can_edit ? <Button onClick={() => setEditing(true)}>Edit account</Button> : null}
        <Button variant="outline" render={<Link to={`/audit?entity=Account&record_id=${a.AccountID}`} />} nativeButton={false}>
          History
        </Button>
      </CardFooter>
      <MetaFormDialog
        open={editing}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(false)
            edit.reset()
          }
        }}
        title={`Edit ${a.LoginName}`}
        code="ACCOUNT_EDIT"
        initialValues={{ role: a.RoleCode, display_name: a.DisplayName, contact_email: a.ContactEmail, customer_name: a.CustomerName, is_active: String(a.IsActive) }}
        submitLabel="Save account"
        pending={edit.isPending}
        error={edit.error}
        onSubmit={(values) => edit.mutate(values)}
      />
    </Card>
  )
}
