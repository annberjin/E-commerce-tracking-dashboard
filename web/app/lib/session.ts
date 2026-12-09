// Who is signed in, for route loaders. The database resolves the person from the session on every
// request; the browser only keeps the answer in the query cache.
import { data, redirect } from "react-router"

import { isApiError, setCsrfToken } from "~/lib/api"
import { meQuery } from "~/lib/queries"
import { queryClient } from "~/lib/query-client"
import type { Me } from "~/lib/types"

export function loginUrl(request: Request) {
  const url = new URL(request.url)
  return `/login?next=${encodeURIComponent(url.pathname + url.search)}`
}

export async function requireMe(request: Request) {
  try {
    const me = await queryClient.query(meQuery)
    setCsrfToken(me.csrf_token)
    return me
  } catch (error) {
    if (isApiError(error) && error.status === 401) throw redirect(loginUrl(request))
    throw error
  }
}

// Assets are written as in RoleEntitlement, for example "SCREEN:ORDERS" or "PROCEDURE:sp_adjust_stock".
export function can(me: Me, ...assets: string[]) {
  return assets.some((asset) => me.entitlements.includes(asset))
}

// The server refuses a typed address the same way; this covers moving between pages in the browser.
export async function requireAsset(request: Request, ...assets: string[]) {
  const me = await requireMe(request)
  if (!can(me, ...assets)) {
    throw data({ message: "Your role is not entitled to this screen.", action: "Choose a page from the menu." }, { status: 403 })
  }
  return me
}
