// The dark mode switch on a page that keeps the visitor's choice, as a site does: the theme script runs first, then
// the switch is drawn.
import "@tasos/cases/frame.css";
import { THEME_SCRIPT } from "@tasos/behaviour";
import { ThemeSwitch } from "@tasos/react";
import { createRoot } from "react-dom/client";

document.head.append(Object.assign(document.createElement("script"), { textContent: THEME_SCRIPT }));
createRoot(document.getElementById("root")!).render(<ThemeSwitch />);
