import { PackageIcon, WarningCircleIcon } from "@phosphor-icons/react"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import { useNavigate, useSearchParams } from "react-router"

import { ThemeMenu } from "~/components/theme-menu"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "~/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Spinner } from "~/components/ui/spinner"
import { isApiError, post, setCsrfToken } from "~/lib/api"
import { queryClient } from "~/lib/query-client"

// Only addresses inside this site, so a crafted link cannot send someone elsewhere after sign-in.
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null
}

export default function Login() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [login, setLogin] = useState("")
  const [password, setPassword] = useState("")
  const signIn = useMutation({
    mutationFn: (values: { login: string; password: string }) => post<{ home: string | null; csrf_token: string }>("/api/login", values),
    meta: { signInRedirect: false },
    onSuccess: (result) => {
      setCsrfToken(result.csrf_token)
      // Nothing cached for an earlier sign-in may show for this person.
      queryClient.clear()
      void navigate(safeNext(searchParams.get("next")) ?? result.home ?? "/", { replace: true })
    },
    // After a refused sign-in the login name stays filled in, so only the password is typed again.
    onError: () => setPassword(""),
  })
  const refused = signIn.isError && isApiError(signIn.error) ? signIn.error.payload : null

  return (
    <main className="relative flex min-h-svh items-center justify-center bg-muted/40 p-6">
      <title>Sign in · Order Tracking</title>
      <div className="absolute top-4 right-4">
        <ThemeMenu />
      </div>
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex items-center gap-2 self-center text-sm font-medium">
          <div className="flex size-7 items-center justify-center bg-primary text-primary-foreground">
            <PackageIcon />
          </div>
          Order Tracking
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>E-commerce Order Tracking Dashboard</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                signIn.mutate({ login, password })
              }}
            >
              <FieldGroup>
                {refused ? (
                  <Alert variant="destructive">
                    <WarningCircleIcon />
                    <AlertTitle>Not signed in</AlertTitle>
                    <AlertDescription>{refused.message}</AlertDescription>
                  </Alert>
                ) : null}
                <Field>
                  <FieldLabel htmlFor="login">Login name</FieldLabel>
                  <Input
                    id="login"
                    name="login"
                    autoComplete="username"
                    spellCheck={false}
                    required
                    maxLength={100}
                    autoFocus={!refused}
                    value={login}
                    onChange={(event) => setLogin(event.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    maxLength={128}
                    autoFocus={Boolean(refused)}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </Field>
                <Button type="submit" disabled={signIn.isPending}>
                  {signIn.isPending ? <Spinner data-icon="inline-start" /> : null}
                  Sign in
                </Button>
              </FieldGroup>
            </form>
          </CardContent>
          <CardFooter>
            <p className="text-xs text-muted-foreground">
              Passwords are checked against salted scrypt hashes. After sign-in the database issues a session and resolves who you are on every request.
            </p>
          </CardFooter>
        </Card>
      </div>
    </main>
  )
}
