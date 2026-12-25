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
