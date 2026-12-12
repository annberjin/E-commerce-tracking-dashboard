import { CSPProvider } from "@base-ui/react/csp-provider"
import oxanium from "@fontsource-variable/oxanium/files/oxanium-latin-wght-normal.woff2?url"
import { QueryClientProvider } from "@tanstack/react-query"
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router"

import type { Route } from "./+types/root"
import "./app.css"
import { ErrorState } from "~/components/error-state"
import { ThemeProvider } from "~/components/theme-provider"
import { Spinner } from "~/components/ui/spinner"
import { Toaster } from "~/components/ui/toast"
import { TooltipProvider } from "~/components/ui/tooltip"
import { queryClient } from "~/lib/query-client"

// The interface font is needed for the first paint, so the browser fetches it with the page.
export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "preload", href: oxanium, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
]

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    // public/theme.js sets the scheme class and meta content before React starts, so these differ on purpose.
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" suppressHydrationWarning />
        <meta name="theme-color" content="#ffffff" suppressHydrationWarning />
        <script src="/theme.js" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        {/* The Content Security Policy allows no inline styles; app.css carries the one rule Base UI would inject. */}
        <CSPProvider disableStyleElements>
          <TooltipProvider>
            <Toaster>
              <Outlet />
            </Toaster>
          </TooltipProvider>
        </CSPProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

// Shown in the built index.html until the application has started and loaded the first page's data.
export function HydrateFallback() {
  return (
    <div className="flex min-h-svh items-center justify-center gap-2 text-sm text-muted-foreground">
      <Spinner />
      Loading Order Tracking…
    </div>
  )
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404
  return (
    <main className="mx-auto flex min-h-svh max-w-md items-center p-6">
      <title>{notFound ? "Page not found · Order Tracking" : "Error · Order Tracking"}</title>
      <ErrorState error={notFound ? { message: "There is no page at this address.", action: "Check the address, or go back to the start page." } : error} />
    </main>
  )
}
