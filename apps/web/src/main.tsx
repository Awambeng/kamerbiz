import "@fontsource-variable/dm-sans";
import "@fontsource-variable/cormorant-garamond";
import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import React from "react";
import ReactDOM from "react-dom/client";

import { initTheme } from "./lib/theme";
import "./styles.css";

initTheme();

const path = window.location.pathname;
const Page = React.lazy(
  path.startsWith("/stock-alerts/")
    ? () => import("./storefront/StockAlertPage")
    : path.startsWith("/agents/")
      ? () => import("./storefront/AgentStorefrontPage")
      : path.startsWith("/store/")
        ? () => import("./storefront/StorefrontPage")
        : path.startsWith("/track/") || path.startsWith("/order-status/")
          ? () => import("./storefront/OrderTrackingPage")
          : () => import("./App"),
);
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <React.Suspense
      fallback={
        <div
          role="status"
          aria-label="KamerBiz"
          className="fixed inset-0 grid place-items-center bg-background"
        />
      }
    >
      <Page />
    </React.Suspense>
  </React.StrictMode>,
);

function dismissBootSplash() {
  const boot = document.getElementById("boot");
  if (!boot || boot.dataset.dismissed === "true") return;

  boot.dataset.dismissed = "true";
  window.setTimeout(() => boot.remove(), 320);
}

// Never leave the splash stuck if animation frames or font loading stall.
window.setTimeout(dismissBootSplash, 1500);

function afterFirstPaint() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

// Reveal the app only after React has painted and webfonts are ready (with a
// short cap), keeping a minimum beat so cached loads do not flash the loader.
void afterFirstPaint()
  .then(() => {
    const minimumVisible = new Promise<void>((resolve) => window.setTimeout(resolve, 180));
    const maximumVisible = new Promise<void>((resolve) => window.setTimeout(resolve, 700));
    const fontsReady =
      typeof document.fonts?.ready?.then === "function"
        ? document.fonts.ready.then(() => undefined)
        : Promise.resolve();

    return Promise.all([minimumVisible, Promise.race([fontsReady, maximumVisible])]);
  })
  .then(dismissBootSplash);
