// A caller styling an atom with its own class, its stylesheet loaded before the package's: the caller still wins, as a
// class outweighs every rule an atom writes: its looks weigh nothing, its layout two element names.
import "@tasos/cases/frame.css";
import "./caller.css";
import { Cursor } from "@tasos/react";
import { createRoot } from "react-dom/client";

createRoot(document.getElementById("root")!).render(<Cursor className="caller" blink={false} />);
