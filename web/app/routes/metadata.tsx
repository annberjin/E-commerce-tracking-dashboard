// A read-only view of the metadata tables: what each role can touch, the coded domains, the workflow,
// the forms, the error taxonomy, the audited tables, and the schema version history.
import { useSuspenseQuery } from "@tanstack/react-query"
import { useState } from "react"
import { useSearchParams } from "react-router"

import type { Route } from "./+types/metadata"
import { PageHeader, PageHeading } from "~/components/page"
import { SimpleTable } from "~/components/simple-table"
import { Card, CardContent } from "~/components/ui/card"
import { Field, FieldLabel } from "~/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { metadataQuery } from "~/lib/queries"
import { queryClient } from "~/lib/query-client"
import { requireAsset } from "~/lib/session"
import type { MetadataRow } from "~/lib/types"

export { PageErrorBoundary as ErrorBoundary } from "~/components/page"

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await requireAsset(request, "SCREEN:METADATA")
  await queryClient.query(metadataQuery)
  return null
}

// Long texts (messages, caller actions, descriptions) wrap, so they are not cut off at the card's edge.
const WRAP = new Set(["Description", "UserMessage", "CallerAction", "ActionLabel"])

function RowsTable({ rows, columns }: { rows: MetadataRow[]; columns: string[] }) {
  return (
    <SimpleTable
      className="max-h-[70vh]"
      columns={columns.map((c) => ({ label: c, wrap: WRAP.has(c) }))}
      rows={rows.map((r) => columns.map((c) => (r[c] === null || r[c] === undefined ? "" : String(r[c]))))}
    />
  )
}

// One table at a time, chosen by a grouping column (a role, a lookup name, a form code).
function Grouped({ rows, by, label, columns }: { rows: MetadataRow[]; by: string; label: string; columns: string[] }) {
  const groups = [...new Set(rows.map((r) => String(r[by])))]
  const [group, setGroup] = useState(groups[0] ?? "")
  const items = groups.map((g) => ({ value: g, label: g }))
  return (
    <div className="flex flex-col gap-3">
      <Field className="w-56 gap-1">
        <FieldLabel htmlFor={`group-${by}`} className="text-muted-foreground">
          {label}
        </FieldLabel>
        <Select items={items} value={group} onValueChange={(value) => setGroup(String(value))}>
          <SelectTrigger id={`group-${by}`}>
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
      <RowsTable rows={rows.filter((r) => String(r[by]) === group)} columns={columns} />
    </div>
  )
}

export default function Metadata() {
  const { data: d } = useSuspenseQuery(metadataQuery)
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get("tab") ?? "roles"
  return (
    <>
      <PageHeader>
        <PageHeading title="Metadata">The data the screens and rules are generated from. Changing a row here changes the application on the next page load, with no code change.</PageHeading>
      </PageHeader>
      <Tabs value={tab} onValueChange={(value) => setSearchParams({ tab: String(value) }, { replace: true })}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="roles">What each role can touch</TabsTrigger>
          <TabsTrigger value="indicators">Indicator values</TabsTrigger>
          <TabsTrigger value="workflow">Order workflow</TabsTrigger>
          <TabsTrigger value="forms">Forms</TabsTrigger>
          <TabsTrigger value="errors">Error catalog</TabsTrigger>
          <TabsTrigger value="audited">Audited tables</TabsTrigger>
          <TabsTrigger value="version">Schema version</TabsTrigger>
        </TabsList>
        <Card className="mt-2">
          <CardContent>
            <TabsContent value="roles" className="flex flex-col gap-3">
              <p className="text-muted-foreground">
                Entitlements are rows, so one query answers this: <code className="font-mono" translate="no">SELECT AssetType, AssetName FROM RoleEntitlement WHERE RoleCode = ?</code>
              </p>
              <Grouped rows={d.entitlements} by="RoleCode" label="Role" columns={["AssetType", "AssetName", "Description"]} />
            </TabsContent>
            <TabsContent value="indicators">
              <Grouped rows={d.indicators} by="LookupName" label="Lookup name" columns={["Code", "Description", "DisplayOrder", "IsActive"]} />
            </TabsContent>
            <TabsContent value="workflow" className="flex flex-col gap-3">
              <p className="text-muted-foreground">Statuses with no outgoing transition are final. A trigger rejects any status change that is not listed here.</p>
              <RowsTable rows={d.workflow} columns={["FromStatus", "ActionCode", "ToStatus", "RoleCode", "ActionLabel", "FormCode", "IsActive"]} />
            </TabsContent>
            <TabsContent value="forms">
              <Grouped
                rows={d.forms}
                by="FormCode"
                label="Form"
                columns={["FieldName", "FieldLabel", "InputType", "IndicatorName", "IsRequired", "IsReadOnly", "MaxLength", "MinimumValue", "MaximumValue", "ShowWhenField", "ShowWhenValue", "IsActive"]}
              />
            </TabsContent>
            <TabsContent value="errors" className="flex flex-col gap-3">
              <p className="text-muted-foreground">
                WARNING: completed with a note. RETRYABLE: temporary, retry with the same reference. REJECTED: fix the request. CRITICAL: stop and alert.
              </p>
              <RowsTable rows={d.errors} columns={["ErrorCode", "ErrorClass", "HttpStatus", "UserMessage", "CallerAction"]} />
            </TabsContent>
            <TabsContent value="audited">
              <RowsTable rows={d.audited} columns={["TableName", "RootEntity", "RootKeyColumn", "IsActive"]} />
            </TabsContent>
            <TabsContent value="version">
              <RowsTable rows={d.version} columns={["VersionTag", "CommitSHA", "AppliedAt", "Description"]} />
            </TabsContent>
          </CardContent>
        </Card>
      </Tabs>
    </>
  )
}
