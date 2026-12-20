// The atoms on a site whose base stylesheet styles its own elements: the site's looks win, as an atom's looks weigh
// nothing, and the atom's layout wins, as it weighs two element names.
import "@tasos/cases/frame.css";
import "./site.css";
import { Key, Link, TextField, ThemeSwitch } from "@tasos/react";
import { createRoot } from "react-dom/client";

createRoot(document.getElementById("root")!).render(
  <>
    <Link href="#notes">Read the notes</Link>
    <Key>Esc</Key>
    <TextField aria-label="Name" lines={1} />
    <ThemeSwitch />
  </>,
);
