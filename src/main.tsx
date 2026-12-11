import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "./app/tokens.css";
import "./app/app.css";
import "./app/glass.css";
import { App } from "./app/App";
import { applyTheme, initialTheme } from "./app/theme";

applyTheme(initialTheme());

const container = document.getElementById("root");
if (container === null) {
  throw new Error("root element is missing");
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
