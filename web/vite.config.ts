import { reactRouter } from "@react-router/dev/vite"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
  resolve: {
    tsconfigPaths: true,
  },
  // During development (npm run dev) the Flask application answers the API on port 5000.
  server: {
    proxy: { "/api": "http://127.0.0.1:5000" },
  },
})
