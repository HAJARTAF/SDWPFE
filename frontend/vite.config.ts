import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";

/**
 * Vite config for the SDW frontend.
 *
 * Plugin order matters:
 *  - tailwindcss     → processes Tailwind CSS during dev/build
 *  - tsConfigPaths   → resolves the `@/*` alias from tsconfig.json
 *  - tanstackStart   → file-based routing + SSR + server functions
 *  - viteReact       → JSX/TSX transform
 */
export default defineConfig({
  server: {
    host: "::",
    port: 8080,
    /**
     * Proxy API calls through the dev server so the browser never hits CORS
     * issues (localhost vs 127.0.0.1, cross-port, etc.).
     * Set VITE_API_URL= (empty) in frontend/.env when using this proxy.
     */
    proxy: {
      "/api": { target: "http://localhost:5000", changeOrigin: true },
      "/users": { target: "http://localhost:5000", changeOrigin: true },
      "/uploads": { target: "http://localhost:5000", changeOrigin: true },
      "/socket.io": { target: "http://localhost:5000", changeOrigin: true, ws: true },
    },
  },
  resolve: {
    // Prevent duplicate copies of React / TanStack Query when transitive deps
    // pull in their own. Required for context-based hooks to work across packages.
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      server: { entry: "server" },
    }),
    viteReact(),
  ],
});
