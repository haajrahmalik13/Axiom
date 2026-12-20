import { createRoot } from "react-dom/client";
import "../src/styles/app.css";
import { Wordmark } from "../src/components/Icon";
import { ResourceLibrary } from "../src/components/ResourceLibrary";
import "./review.css";

createRoot(document.getElementById("root")!).render(
  <main className="staff-preview">
    <header><Wordmark />Staff preview</header>
    <h1>Study Hub</h1>
    <p>This example starts with a Grade 10 quadratics quiz. Change the subject or open a question to try it.</p>
    <p>Offline preview for review only. No sign-in, external links or saved answers.</p>
    <ResourceLibrary review subject="math" course="MPM2D" upcoming="Quadratics quiz" />
  </main>
);
