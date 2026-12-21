import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({
  plugins: [
    tailwindcss(),
    react()
  ],
  build: { rollupOptions: { output: {
    manualChunks(id) {
      if (id.includes("/node_modules/three/")) return "three-engine"
      if (id.includes("/node_modules/recharts/")) return "charts"
      if (id.includes("/node_modules/jspdf/")) return "pdf"
    }
  } } },
  server: {
    port: 3000,
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true
      }
    }
  }
})
