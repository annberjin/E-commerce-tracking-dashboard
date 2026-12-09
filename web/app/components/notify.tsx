import { toast } from "~/components/ui/toast"
import { errorDetail, isApiError, type ErrorClass, type ErrorInfo } from "~/lib/api"

// Message labels for the ErrorCatalog classes. REJECTED also covers reads that could not load (an order
// that was not found), so it does not say "not saved".
const KIND: Record<ErrorClass, string> = {
  WARNING: "Warning",
  RETRYABLE: "Try again",
  REJECTED: "Not completed",
  CRITICAL: "Critical",
}

export function notifyDone(message: string, warning?: ErrorInfo) {
  toast.add({ title: message, type: "success", timeout: 5000 })
  // A warning's caller action is an instruction to the application ("show the note"), so only its message is shown.
  if (warning) toast.add({ title: `${KIND.WARNING}: ${warning.message}`, type: "warning", timeout: 12000 })
}

export function notifyProblem(message: string, detail?: string, cls: ErrorClass = "REJECTED") {
  toast.add({ title: `${KIND[cls]}: ${message}`, description: detail, type: cls === "WARNING" ? "warning" : "error", timeout: 12000 })
}

// An API failure in the catalog's terms: class, message, what to do (or the fields to fix), reference.
export function notifyError(error: unknown) {
  if (isApiError(error)) notifyProblem(error.payload.message, errorDetail(error), error.payload.class)
  else notifyProblem(String(error), undefined, "CRITICAL")
}
