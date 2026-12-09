import { type RouteConfig, index, layout, route } from "@react-router/dev/routes"

export default [
  route("login", "routes/login.tsx"),
  layout("routes/app-layout.tsx", [
    index("routes/home.tsx"),
    route("dashboard", "routes/dashboard.tsx"),
    route("orders", "routes/orders.tsx"),
    route("orders/:orderId", "routes/order.tsx"),
    route("catalog", "routes/catalog.tsx"),
    route("products", "routes/products.tsx"),
    route("accounts", "routes/accounts.tsx"),
    route("audit", "routes/audit.tsx"),
    route("rejected", "routes/rejected.tsx"),
    route("metadata", "routes/metadata.tsx"),
    route("reports", "routes/reports.tsx"),
    route("control", "routes/control.tsx"),
    route("*", "routes/not-found.tsx"),
  ]),
] satisfies RouteConfig
