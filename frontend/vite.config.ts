import fs from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const certPath = process.env.VITE_HTTPS_CERT;
const keyPath = process.env.VITE_HTTPS_KEY;
const httpsConfig =
  certPath && keyPath && fs.existsSync(certPath) && fs.existsSync(keyPath)
    ? {
        cert: fs.readFileSync(certPath),
        key: fs.readFileSync(keyPath),
      }
    : undefined;

const disablePwaForNative = process.env.VITE_DISABLE_PWA === "1";

export default defineConfig({
  plugins: [
    react(),
    disablePwaForNative
      ? VitePWA({
          selfDestroying: true,
          injectRegister: false,
        })
      : VitePWA({
          registerType: "autoUpdate",
      includeAssets: [
        "icons/icon.svg",
        "icons/icon-192.png",
        "icons/icon-512.png",
        "icons/icon-maskable-512.png",
        "art/mascot.webp",
        "art/catPizza.webp",
        "art/dino.webp",
        "art/tower.webp",
        "art/castle.webp",
      ],
      manifest: {
        name: "ИгроДел",
        short_name: "ИгроДел",
        description: "Создавай свои игры голосом и играй с друзьями",
        lang: "ru",
        start_url: "/",
        display: "standalone",
        orientation: "portrait",
        theme_color: "#201C26",
        background_color: "#201C26",
        icons: [
          {
            src: "/icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
          workbox: {
            skipWaiting: true,
            clientsClaim: true,
            globPatterns: ["**/*.{js,css,html,svg,png,webp,ico,woff2}"],
            navigateFallback: "/index.html",
            navigateFallbackDenylist: [/^\/api\//],
          },
        }),
  ],
  server: {
    host: true,
    allowedHosts: true,
    port: 5173,
    https: httpsConfig,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
});
