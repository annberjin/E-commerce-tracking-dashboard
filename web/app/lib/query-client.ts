import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query"

import { isApiError } from "~/lib/api"

declare module "@tanstack/react-query" {
  interface Register {
    queryMeta: { signInRedirect?: boolean }
    mutationMeta: { signInRedirect?: boolean }
  }
}

// A request refused for lack of a session (signed out elsewhere, or deactivated) goes to the sign-in
// page, which brings the person back here afterwards. Who-am-I and sign-in handle their own 401.
function signInAgain(error: unknown, meta: { signInRedirect?: boolean } | undefined) {
  if (isApiError(error) && error.status === 401 && meta?.signInRedirect !== false) {
    window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (error, query) => signInAgain(error, query.meta) }),
  mutationCache: new MutationCache({ onError: (error, _variables, _context, mutation) => signInAgain(error, mutation.meta) }),
  defaultOptions: {
    queries: {
      // Data read in the last 30 seconds comes from the cache; changes invalidate what they touch.
      staleTime: 30_000,
      // Only temporary failures are worth repeating; a refusal stays a refusal.
      retry: (failureCount, error) => isApiError(error) && error.payload.class === "RETRYABLE" && failureCount < 2,
    },
  },
})
