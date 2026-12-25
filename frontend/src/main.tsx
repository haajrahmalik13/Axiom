import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { PlannerDemo } from "./components/StudyPlanner";
import { Privacy } from "./views/Privacy";
import { applyMotion } from "./lib/prefs";
import "./styles/app.css";
import "./styles/reading.css";
import "./styles/intro.css";
import "./styles/bulletin.css";

// Walk with camera loads three.js, so it's fetched only when opened.
const Walk = lazy(() => import("./views/Walk"));
applyMotion();
// After an update, a tab left open asks for page files that are gone. Reload once
// to get the new version. The 3D model has its own fallback to the flat map.
window.addEventListener("vite:preloadError", (event) => {
  if (String((event as Event & { payload?: Error }).payload?.message).includes("Building3D")) return;
  try {
    if (Date.now() - Number(sessionStorage.getItem("axiom:reloaded") ?? 0) < 60_000) return;
    sessionStorage.setItem("axiom:reloaded", String(Date.now()));
  } catch { return; }
  window.location.reload();
});
const path = window.location.pathname.replace(/\/+$/, "");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* Pages of their own, usable signed out, outside the app's address-bar routing. */}
    {path === "/privacy" ? <Privacy />
      : path === "/plan-demo" ? <PlannerDemo />
      : path === "/walk" ? <Suspense fallback={<main className="walk walk-empty"><p>Loading…</p></main>}><Walk /></Suspense>
      : <App />}
  </StrictMode>,
);
