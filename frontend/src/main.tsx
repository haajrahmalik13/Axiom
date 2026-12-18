import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { Privacy } from "./views/Privacy";
import "./styles/app.css";
import "./styles/reading.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* Its own page, readable signed out, outside the app's address-bar routing. */}
    {window.location.pathname.replace(/\/+$/, "") === "/privacy" ? <Privacy /> : <App />}
  </StrictMode>,
);
