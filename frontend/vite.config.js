import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    {
      name: "preload-heart",
      transformIndexHtml(_, context) {
        const chunks = Object.values(context.bundle || {});
        return chunks.filter(chunk => chunk.type === "chunk" &&
          ["HeroScene", "ParticleHeart", "three-engine", "heartAsset"].includes(chunk.name))
          .map(chunk => ({ tag: "link", attrs: { rel: "modulepreload", href: "/" + chunk.fileName } }));
      }
    }
  ],
  build: { rollupOptions: { output: {
    manualChunks(id) {
      if (id.includes("/node_modules/three/")) return "three-engine"
      // Let Rollup keep chart and PDF dependencies behind their dynamic imports.
    }
  } } },
  server: {
    port: 3000,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true
      }
    }
  }
})
