import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const WORKER = "http://localhost:8787";

// Makes the live-reload server act like the real site outside /admin: login at
// "/", short links that redirect, and the 404 page for the ones that don't.
const likeTheWorker: Plugin = {
  name: "like-the-worker",
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const url = req.url ?? "/";
      if (/^\/(admin|api)(\/|$)/.test(url)) return next();
      if (/^\/(\?|$)/.test(url)) {
        req.url = `/admin/login.html${url.slice(1)}`;
        return next();
      }
      try {
        const headers = { "user-agent": req.headers["user-agent"] ?? "" };
        const target = (await fetch(WORKER + url, { redirect: "manual", headers })).headers.get("location");
        if (target) return res.writeHead(302, { location: target }).end();
      } catch {
        // `pnpm dev` isn't running, so no short link can work.
      }
      req.url = "/admin/404.html";
      next();
    });
  },
};

// Three pages: the admin app, the login page and the 404 page.
// scripts/assemble-assets.mjs puts each one where the Worker serves it.
export default defineConfig({
  base: "/admin/",
  plugins: [likeTheWorker, react(), tailwindcss()],
  resolve: { alias: { "@": at("./src") } },
  build: {
    rolldownOptions: { input: [at("./index.html"), at("./login.html"), at("./404.html")] },
  },
  server: {
    port: 5173,
    // `pnpm dev` runs the real API here.
    proxy: { "/api": WORKER },
  },
});
