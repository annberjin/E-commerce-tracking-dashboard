import { ErrorState } from "~/components/error-state"

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-lg py-10">
      <title>Page not found · Order Tracking</title>
      <ErrorState error={{ message: "There is no page at this address.", action: "Choose a page from the menu." }} />
    </div>
  )
}
