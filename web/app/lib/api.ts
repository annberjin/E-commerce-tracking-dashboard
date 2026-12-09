// The one way the browser talks to the Flask API. Every failure arrives in ErrorCatalog terms
// (class, message, what to do, reference), so screens can show it the same way everywhere.

export type ErrorClass = "WARNING" | "RETRYABLE" | "REJECTED" | "CRITICAL"

export interface ErrorInfo {
  code: string
  class: ErrorClass
  status: number
  message: string
  action: string
}

export interface ErrorPayload extends ErrorInfo {
  reference?: string
  fields?: Record<string, string>
}

export class ApiError extends Error {
  readonly payload: ErrorPayload
  readonly status: number

  constructor(payload: ErrorPayload, status: number) {
    super(payload.message)
    this.name = "ApiError"
    this.payload = payload
    this.status = status
  }
}

// Changes carry the CSRF token of the current session. It comes with /api/me and the sign-in answer,
// or from /api/csrf for a browser that is not signed in yet.
let csrfToken: string | null = null

export function setCsrfToken(token: string | null) {
  csrfToken = token
}

async function currentCsrfToken() {
  if (csrfToken === null) {
    const { csrf_token } = await request<{ csrf_token: string }>("/api/csrf")
    csrfToken = csrf_token
  }
  return csrfToken
}

const UNREACHABLE: ErrorPayload = {
  code: "unavailable",
  class: "RETRYABLE",
  status: 0,
  message: "The server could not be reached.",
  action: "Check your connection and try again.",
}

const UNREADABLE: ErrorPayload = {
  code: "unexpected",
  class: "CRITICAL",
  status: 0,
  message: "The server sent an unreadable response.",
  action: "Stop and report it.",
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      ...init,
      headers: { Accept: "application/json", ...init.headers },
    })
  } catch {
    throw new ApiError(UNREACHABLE, 0)
  }
  const payload: unknown = await response.json().catch(() => UNREADABLE)
  if (!response.ok || (payload as { outcome?: string }).outcome === "error") {
    throw new ApiError(payload as ErrorPayload, response.status)
  }
  return payload as T
}

export function get<T>(path: string, params?: Record<string, string>) {
  const query = params ? new URLSearchParams(params).toString() : ""
  return request<T>(query ? `${path}?${query}` : path)
}

export async function post<T>(path: string, body: unknown = {}) {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRFToken": await currentCsrfToken() },
    body: JSON.stringify(body),
  })
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

// A short line for the message area: what to fix (the field messages when the server names them),
// otherwise what to do next, then the reference a user can quote.
export function errorDetail(error: unknown) {
  if (!isApiError(error)) return String(error)
  const p = error.payload
  const fields = [...new Set(Object.values(p.fields ?? {}))].filter((m) => m && m !== p.message)
  return [fields.length ? fields.join(" ") : p.action, p.reference ? `Reference ${p.reference}` : null]
    .filter(Boolean)
    .join(" · ")
}
