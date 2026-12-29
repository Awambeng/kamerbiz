import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const ngrokHosts = [".ngrok-free.app", ".ngrok.app", ".ngrok.io"];

const proxy = {
  "/api": {
    target: process.env.VITE_API_PROXY_TARGET ?? "http://localhost:8080",
    changeOrigin: false,
  },
  "/realms": {
    target: process.env.VITE_KEYCLOAK_PROXY_TARGET ?? "http://localhost:8081",
    changeOrigin: false,
    headers: { "X-Forwarded-Proto": "https", "X-Forwarded-Port": "443" },
  },
  "/resources": {
    target: process.env.VITE_KEYCLOAK_PROXY_TARGET ?? "http://localhost:8081",
    changeOrigin: false,
    headers: { "X-Forwarded-Proto": "https", "X-Forwarded-Port": "443" },
  },
  "/kamerbiz-products": {
    target: process.env.VITE_S3_PROXY_TARGET ?? "http://localhost:9000",
    changeOrigin: false,
    xfwd: true,
  },
};

export default defineConfig({
  envDir: "../../",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    host: "localhost",
    allowedHosts: ngrokHosts,
    proxy,
  },
  preview: {
    allowedHosts: ngrokHosts,
    proxy,
  },
});
