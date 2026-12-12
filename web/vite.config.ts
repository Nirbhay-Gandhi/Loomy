import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/* ------------------------------------------------------------
   The app version is stamped into every bundle at transform
   time (define → __APP_VERSION__) AND served live at
   /__loomy_version (read fresh from package.json on every
   request). main.tsx compares the two on boot: if the bundle
   the browser is running is older than what the dev server
   would serve now, it reloads itself once — see
   guardAgainstStaleBundle in main.tsx. This is what turns
   "the preview silently shows an old version" into a
   self-healing reload.
   ------------------------------------------------------------ */
const pkg = JSON.parse(
  readFileSync(fileURLToPath(new URL("./package.json", import.meta.url)), "utf-8"),
) as { version: string };

/** Dev-only middleware: the LIVE version of the code on disk.
    Served with no-store + a unique URL from the client side so
    no cache layer between the browser and this server can sit
    on the answer. */
function loomyVersionPlugin(): Plugin {
  return {
    name: "loomy-version",
    configureServer(server) {
      server.middlewares.use("/__loomy_version", (_req, res) => {
        let v = pkg.version;
        try {
          // read fresh each request — edits to package.json are picked up
          v = (JSON.parse(readFileSync(fileURLToPath(new URL("./package.json", import.meta.url)), "utf-8")) as { version: string }).version;
        } catch { /* fall back to the startup copy */ }
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "no-store");
        res.end(JSON.stringify({ v }));
      });
    },
  };
}

// Vite = the dev server + bundler. It serves src/ locally with hot reload,
// and bundles everything into dist/ for production.
export default defineConfig({
  plugins: [react(), loomyVersionPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    // Fail loudly instead of silently drifting to :3001 when the port is
    // taken — a "Port 3000 is already in use" error almost always means
    // an old dev server from a previous session is still running (that
    // zombie server is how stale code keeps getting served to the browser).
    strictPort: true,
    allowedHosts: true,
    // Never let ANYTHING cache a dev response. Vite's default is
    // "no-cache" (store, then revalidate) — safe against a live server,
    // but any cache layer that ignores revalidation (a proxy, a gateway)
    // can then serve yesterday's bundle. "no-store" forbids storing at
    // all: every page load re-fetches, so the browser can never boot an
    // old version from its HTTP cache.
    headers: {
      "Cache-Control": "no-store",
    },
  },
});
