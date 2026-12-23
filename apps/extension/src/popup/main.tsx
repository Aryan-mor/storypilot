import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Popup } from "./popup";
import "./popup.css";

const root = document.querySelector("#root");
if (!root) {
  throw new Error("popup.html has no #root element");
}

createRoot(root).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
);
