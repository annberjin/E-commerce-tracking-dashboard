import { useRouteError } from "react-router"

import { ErrorState } from "~/components/error-state"

// The heading block every page starts with: title, a sentence on what the page is for, and the page's
// own actions on the right.
export function PageHeader({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-end justify-between gap-4">{children}</div>
}

export function PageHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex max-w-3xl flex-col gap-1">
      <title>{`${title} · Order Tracking`}</title>
      <h1 className="text-lg font-semibold text-balance">{title}</h1>
      {children ? <div className="text-sm text-pretty text-muted-foreground">{children}</div> : null}
    </div>
  )
}

export function PageActions({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>
}

// Each page exports this as its ErrorBoundary, so a refused or failed page keeps the menu around it.
export function PageErrorBoundary() {
  const error = useRouteError()
  return (
    <div className="mx-auto w-full max-w-lg py-10">
      <title>Error · Order Tracking</title>
      <ErrorState error={error} />
    </div>
  )
}
