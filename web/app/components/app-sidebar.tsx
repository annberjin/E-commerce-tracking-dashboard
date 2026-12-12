import {
  CaretUpDownIcon,
  ChartBarIcon,
  ChartLineIcon,
  ClockCounterClockwiseIcon,
  CubeIcon,
  DatabaseIcon,
  GaugeIcon,
  type Icon,
  PackageIcon,
  PaletteIcon,
  ProhibitIcon,
  ReceiptIcon,
  SignOutIcon,
  StorefrontIcon,
  UsersIcon,
  WarningIcon,
} from "@phosphor-icons/react"
import { useMutation } from "@tanstack/react-query"
import { Link, useLocation, useNavigate } from "react-router"

import { ThemeOptions } from "~/components/theme-menu"
import { Avatar, AvatarFallback } from "~/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "~/components/ui/sidebar"
import { post, setCsrfToken } from "~/lib/api"
import { queryClient } from "~/lib/query-client"
import type { Me, MenuItem } from "~/lib/types"

const ICONS: Record<string, Icon> = {
  "/dashboard": ChartBarIcon,
  "/catalog": StorefrontIcon,
  "/orders": ReceiptIcon,
  "/products": CubeIcon,
  "/products?low_stock=1": WarningIcon,
  "/accounts": UsersIcon,
  "/audit": ClockCounterClockwiseIcon,
  "/rejected": ProhibitIcon,
  "/reports": ChartLineIcon,
  "/metadata": DatabaseIcon,
  "/control": GaugeIcon,
}

// The entry for the page on screen: its path matches (or contains the page) and every parameter in
// its address is set, and the most specific such entry wins (Low stock over Products).
export function activeItem(items: MenuItem[], pathname: string, search: string) {
  const params = new URLSearchParams(search)
  let best: MenuItem | null = null
  let bestScore = -1
  for (const item of items) {
    const [path, query = ""] = item.url.split("?")
    const wanted = [...new URLSearchParams(query)]
    const pathMatches = pathname === path || pathname.startsWith(`${path}/`)
    if (pathMatches && wanted.every(([key, value]) => params.get(key) === value) && wanted.length > bestScore) {
      best = item
      bestScore = wanted.length
    }
  }
  return best
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

export function AppSidebar({ me }: { me: Me }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { isMobile, setOpenMobile } = useSidebar()
  const active = activeItem(me.navigation, location.pathname, location.search)
  const signOut = useMutation({
    mutationFn: () => post("/api/logout"),
    onSettled: () => {
      // The session is gone either way; the next person starts with an empty cache and a new token.
      setCsrfToken(null)
      queryClient.clear()
      void navigate("/login", { replace: true })
    },
  })

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link to={me.home ?? "/"} />}>
              <div className="flex aspect-square size-8 items-center justify-center bg-sidebar-primary text-sidebar-primary-foreground">
                <PackageIcon />
              </div>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate font-medium">Order Tracking</span>
                <span className="truncate text-muted-foreground">E-commerce dashboard</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {me.navigation.map((item) => {
                const ItemIcon = ICONS[item.url] ?? CubeIcon
                return (
                  <SidebarMenuItem key={item.url}>
                    <SidebarMenuButton
                      isActive={item === active}
                      tooltip={item.label}
                      render={<Link to={item.url} onClick={() => isMobile && setOpenMobile(false)} />}
                    >
                      <ItemIcon />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger render={<SidebarMenuButton size="lg" />}>
                <Avatar className="size-8">
                  <AvatarFallback>{initials(me.name)}</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate font-medium">{me.name}</span>
                  <span className="truncate text-muted-foreground">
                    {me.login} · {me.role_name}
                  </span>
                </div>
                <CaretUpDownIcon className="ml-auto" />
              </DropdownMenuTrigger>
              <DropdownMenuContent side={isMobile ? "bottom" : "right"} align="end" className="min-w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    {me.name}
                    <span className="block font-normal text-muted-foreground">
                      {me.login} · {me.role_name}
                    </span>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <PaletteIcon />
                      Color scheme
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-52">
                      <ThemeOptions />
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  <DropdownMenuItem onClick={() => signOut.mutate()} disabled={signOut.isPending}>
                    <SignOutIcon />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
