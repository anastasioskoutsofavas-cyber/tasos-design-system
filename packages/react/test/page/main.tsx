// The React twin page: draws the case named in ?case=<component>/<case> with the package's component, or a probe named in
// ?probe=, which checks what a component does with its props.
import "@tasos/cases/frame.css";
import { cases, type Atom } from "@tasos/cases";
import { Cursor, Glyph, Key, Lights, Link, TextField, ThemeSwitch } from "@tasos/react";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { createRoot } from "react-dom/client";

// Each component, by the name its cases are listed under. A case's props are its component's, handed over as they are.
const parts: Record<Atom, unknown> = { glyph: Glyph, lights: Lights, cursor: Cursor, key: Key, link: Link, "theme-switch": ThemeSwitch, "text-field": TextField };

// A stand-in for a router's link (Next's <Link>): an anchor that shows the one prop it keeps for itself.
function Fake({ prefetch, ...rest }: ComponentProps<"a"> & { prefetch?: boolean }) {
  return <a data-fake data-prefetch={String(prefetch)} {...rest} />;
}

const probes: Record<string, () => ReactNode> = {
  "link-component": () => (
    <Link component={Fake} href="/x" aria-current="page" prefetch={false}>
      Read the notes
    </Link>
  ),
  // A ref given to the field reaches the <textarea> itself: the probe marks what it receives.
  "text-field-ref": () => (
    <TextField
      multiline
      ref={(e) => {
        if (e) e.dataset.ref = e.tagName.toLowerCase();
      }}
    />
  ),
  // A one-line field takes the kind of text it holds: an email field brings a phone's email keyboard.
  "text-field-email": () => <TextField type="email" name="email" />,
};

function page(): ReactNode {
  const query = new URLSearchParams(location.search);
  const probe = query.get("probe");
  if (probe) {
    const draw = probes[probe];
    if (!draw) throw new Error(`No probe ${probe}`);
    return <div data-probe={probe}>{draw()}</div>;
  }
  const id = query.get("case") ?? "";
  const [atom, name] = id.split("/") as [Atom, string];
  const c = cases[atom]?.find((x) => x.name === name);
  if (!c) throw new Error(`No case ${id}`);
  document.documentElement.dataset.theme = c.theme ?? "light";
  const Part = parts[atom] as ComponentType<Record<string, unknown>>;
  return (
    <div data-case={id}>
      <Part {...c.props} {...(c.value === undefined ? {} : { defaultValue: c.value })}>
        {c.text}
      </Part>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(page());
