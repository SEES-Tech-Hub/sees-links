import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Three pages: the admin app, the login page and the 404 page.
// scripts/assemble-assets.mjs puts each one where the Worker serves it.
export default defineConfig({
  base: "/admin/",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": at("./src") } },
  build: {
    rolldownOptions: { input: [at("./index.html"), at("./login.html"), at("./404.html")] },
  },
  server: {
    port: 5173,
    // `pnpm dev` runs the real API here. Log in there first.
    proxy: { "/api": "http://localhost:8787" },
  },
});
