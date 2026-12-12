import { useSuspenseQuery } from "@tanstack/react-query"
import { Outlet, useLocation } from "react-router"

import type { Route } from "./+types/app-layout"
import { activeItem, AppSidebar } from "~/components/app-sidebar"
import { ErrorState } from "~/components/error-state"
import { Separator } from "~/components/ui/separator"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "~/components/ui/sidebar"
import { meQuery } from "~/lib/queries"
import { requireMe } from "~/lib/session"

// Every page below needs a signed-in person; without a session the browser goes to sign-in.
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await requireMe(request)
  return null
}

export default function AppLayout() {
  const { data: me } = useSuspenseQuery(meQuery)
  const location = useLocation()
  const section = activeItem(me.navigation, location.pathname, location.search)

  return (
    <SidebarProvider>
      <AppSidebar me={me} />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b bg-background px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 data-vertical:h-4 data-vertical:self-center" />
          <span className="text-xs text-muted-foreground">{section?.label}</span>
        </header>
        <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 lg:p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}

// Only reached when who-am-I itself failed (for example, the database is down): no menu to show.
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <main className="mx-auto flex min-h-svh max-w-md items-center p-6">
      <title>Error · Order Tracking</title>
      <ErrorState error={error} />
    </main>
  )
}
