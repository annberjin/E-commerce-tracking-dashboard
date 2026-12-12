import { redirect } from "react-router"

import type { Route } from "./+types/home"
import { requireMe } from "~/lib/session"

// The start page is the first screen the role may open (the same rule the server applies to "/").
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const me = await requireMe(request)
  throw redirect(me.home ?? "/login")
}

export default function Home() {
  return null
}
