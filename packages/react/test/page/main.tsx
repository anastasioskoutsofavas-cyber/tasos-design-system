// The React twin page: draws the case named in ?case=<component>/<case> with the package's component.
import "@tasos/cases/frame.css";
import { cases, type Atom } from "@tasos/cases";
import { Cursor, Glyph, Key, Lights } from "@tasos/react";
import type { ComponentType } from "react";
import { createRoot } from "react-dom/client";

// Each component, by the name its cases are listed under. A case's props are its component's, handed over as they are.
const parts: Record<Atom, unknown> = { glyph: Glyph, lights: Lights, cursor: Cursor, key: Key };

const id = new URLSearchParams(location.search).get("case") ?? "";
const [atom, name] = id.split("/") as [Atom, string];
const c = cases[atom]?.find((x) => x.name === name);
if (!c) throw new Error(`No case ${id}`);
document.documentElement.dataset.theme = c.theme ?? "light";
const Part = parts[atom] as ComponentType<Record<string, unknown>>;
createRoot(document.getElementById("root")!).render(
  <div data-case={id}>
    <Part {...c.props}>{c.text}</Part>
  </div>,
);
