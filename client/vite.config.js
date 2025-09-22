import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173, // custom port
    open: true, // auto open browser
  },
  resolve: {
    alias: {
      "@": "/src", // so you can import like '@/components/Button'
    },
  },
  build: {
    outDir: "dist", // default build folder
    sourcemap: true, // easier debugging
  },
});
