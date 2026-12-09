import type { Config } from "@react-router/dev/config";

export default {
  // SPA mode: the Flask application serves the built index.html and the JSON API.
  ssr: false,
} satisfies Config;
