import { WarningCircleIcon } from "@phosphor-icons/react"
import { isRouteErrorResponse, Link } from "react-router"

import { Button } from "~/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty"
import { isApiError, type ErrorClass } from "~/lib/api"

// Headings for the ErrorCatalog classes; the message itself comes from the catalog row.
const HEADINGS: Record<ErrorClass, string> = {
  WARNING: "Completed with a note",
  RETRYABLE: "Please try again",
  REJECTED: "Request not completed",
  CRITICAL: "Something went wrong",
}

interface Described {
  title: string
  message: string
  action?: string
  detail?: string
}

function describe(error: unknown): Described {
  if (isApiError(error)) {
    const p = error.payload
    return {
      title: HEADINGS[p.class] ?? HEADINGS.CRITICAL,
      message: p.message,
      action: p.action,
      detail: [`Error class ${p.class}`, `code ${p.code}`, p.reference ? `reference ${p.reference}` : null].filter(Boolean).join(" · "),
    }
  }
  if (isRouteErrorResponse(error)) {
    const data = (error.data ?? {}) as { message?: string; action?: string }
    return { title: error.status === 403 ? "Not allowed" : HEADINGS.REJECTED, message: data.message ?? error.statusText, action: data.action }
  }
  if (error && typeof error === "object" && "message" in error) {
    const e = error as { message: string; action?: string }
    return { title: HEADINGS.REJECTED, message: e.message, action: e.action }
  }
  return { title: HEADINGS.CRITICAL, message: "Something went wrong.", action: "Stop and report it." }
}

// A page that could not be shown: the catalog's message, what to do, and the reference to quote.
export function ErrorState({ error, backTo = "/", backLabel = "Back to the start page" }: { error: unknown; backTo?: string; backLabel?: string }) {
  const info = describe(error)
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <WarningCircleIcon />
        </EmptyMedia>
        <EmptyTitle>{info.title}</EmptyTitle>
        <EmptyDescription>{info.message}</EmptyDescription>
        {info.action ? <EmptyDescription>{info.action}</EmptyDescription> : null}
      </EmptyHeader>
      <EmptyContent>
        {info.detail ? <p className="text-xs text-muted-foreground">{info.detail}</p> : null}
        <Button variant="outline" render={<Link to={backTo} />} nativeButton={false}>
          {backLabel}
        </Button>
      </EmptyContent>
    </Empty>
  )
}
