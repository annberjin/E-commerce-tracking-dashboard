import * as React from "react"

// The color scheme: "system" follows the operating system, including when it changes; "light" and
// "dark" pin one. The choice is saved in localStorage, and public/theme.js applies it before the first
// paint so the page never flashes the wrong scheme.
export type Scheme = "system" | "light" | "dark"

const STORAGE_KEY = "color-scheme"
const DARK_QUERY = "(prefers-color-scheme: dark)"

interface ThemeContextValue {
  scheme: Scheme
  systemScheme: "light" | "dark"
  setScheme: (scheme: Scheme) => void
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null)

function storedScheme(): Scheme {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return value === "light" || value === "dark" ? value : "system"
  } catch {
    return "system"
  }
}

function subscribeToSystem(onChange: () => void) {
  const query = window.matchMedia(DARK_QUERY)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [scheme, setSchemeState] = React.useState<Scheme>(() => (typeof window === "undefined" ? "system" : storedScheme()))
  const systemDark = React.useSyncExternalStore(subscribeToSystem, () => window.matchMedia(DARK_QUERY).matches, () => false)

  // Keep the page in step with the choice: the .dark class switches the theme colors, and the
  // color-scheme meta tag switches the browser's own controls and scrollbars.
  React.useEffect(() => {
    const dark = scheme === "dark" || (scheme === "system" && systemDark)
    document.documentElement.classList.toggle("dark", dark)
    document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", scheme === "system" ? "light dark" : scheme)
    // The browser's own bar matches the page background (--background in app.css).
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0a0a0a" : "#ffffff")
  }, [scheme, systemDark])

  // A choice made in another tab applies here too.
  React.useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setSchemeState(storedScheme())
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      scheme,
      systemScheme: systemDark ? "dark" : "light",
      setScheme: (next) => {
        try {
          if (next === "system") window.localStorage.removeItem(STORAGE_KEY)
          else window.localStorage.setItem(STORAGE_KEY, next)
        } catch {
          // Not saved, but still applied to this page.
        }
        setSchemeState(next)
      },
    }),
    [scheme, systemDark]
  )

  return <ThemeContext value={value}>{children}</ThemeContext>
}

export function useTheme() {
  const context = React.use(ThemeContext)
  if (!context) throw new Error("useTheme must be used inside ThemeProvider")
  return context
}
