import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { DesktopWidget } from "./components/widget/DesktopWidget";
import { initDesktopLogger } from "./adapter/logger";
import "./styles.css";

initDesktopLogger();

const isWidgetWindow =
  new URLSearchParams(window.location.search).get("window") === "widget";

if (isWidgetWindow) {
  document.documentElement.dataset.window = "widget";
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isWidgetWindow ? <DesktopWidget /> : <App />}
  </React.StrictMode>,
);
