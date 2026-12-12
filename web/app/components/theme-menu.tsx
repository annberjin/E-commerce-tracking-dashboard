import { DesktopIcon, MoonIcon, SunIcon } from "@phosphor-icons/react"

import { type Scheme, useTheme } from "~/components/theme-provider"
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"

// The three choices, with System naming the scheme it currently resolves to.
export function ThemeOptions() {
  const { scheme, systemScheme, setScheme } = useTheme()
  return (
    <DropdownMenuRadioGroup value={scheme} onValueChange={(value) => setScheme(value as Scheme)}>
      <DropdownMenuRadioItem value="system">
        <DesktopIcon />
        System (currently {systemScheme})
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="light">
        <SunIcon />
        Light
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="dark">
        <MoonIcon />
        Dark
      </DropdownMenuRadioItem>
    </DropdownMenuRadioGroup>
  )
}

// A stand-alone color scheme button, for pages without the menu (the sign-in page).
export function ThemeMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Color scheme" />}>
        <SunIcon className="dark:hidden" />
        <MoonIcon className="hidden dark:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Color scheme</DropdownMenuLabel>
          <ThemeOptions />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
