import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" para funcionar em GitHub Pages (https://<user>.github.io/<repo>/)
export default defineConfig({
  plugins: [react()],
  base: "./",
  server: { port: 5173 },
});
