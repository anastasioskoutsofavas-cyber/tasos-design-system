// The plugin's side in Figma: it takes a kit from its window, says what drawing it would do, and draws once a person
// says yes. Nothing leaves the computer: the kit is read from it and drawn in the file that is open.
import type { Kit } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { draw, plan } from "./draw.ts";
import type { Change } from "./settle.ts";

type Asked = { ask: "plan"; kit: string } | { ask: "draw" };

let kit: Kit | null = null;
let busy = false;

figma.skipInvisibleInstanceChildren = true;
figma.showUI(__html__, { width: 420, height: 560, themeColors: true });

const post = (message: Record<string, unknown>) => figma.ui.postMessage(message);
/** Lets the window show a line before the next piece of work holds everything up. */
let doing = "";
const tell = (text: string) => {
  doing = text;
  post({ say: "step", text });
};

/** The changes in few words: how many variables, and each part by name. */
function summary(changes: Change[]) {
  const variables = changes.filter((c) => c.what === "make" && / in (Colour light|Colour dark|Size and type)$/.test(c.says));
  const rest = changes.filter((c) => !variables.includes(c));
  return [...(variables.length ? [{ what: "make", says: `${variables.length} variables` }] : []), ...rest.map(({ what, says }) => ({ what, says }))];
}

const today = () => {
  const d = new Date();
  const month = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][d.getMonth()];
  return `${d.getDate()} ${month} ${d.getFullYear()}`;
};

figma.ui.onmessage = async (message: Asked) => {
  if (busy) return;
  busy = true;
  doing = "";
  try {
    if (message.ask === "plan") {
      kit = null;
      let given: Kit;
      try {
        given = JSON.parse(message.kit);
      } catch {
        throw new Error("This file isn't a kit. Choose the kit.json that the skill wrote.");
      }
      const changes = await plan(given);
      kit = given;
      post({ say: "plan", project: `${kit.project} ${kit.version}`, changes: summary(changes) });
    } else if (message.ask === "draw" && kit) {
      const changes = await draw(kit, { today: today(), tell });
      figma.commitUndo();
      post({ say: "drawn", changes: changes.length, parts: kit.components.length });
      const page = figma.currentPage;
      figma.viewport.scrollAndZoomIntoView(page.children);
    }
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    post({ say: "stopped", text: doing ? `Stopped while ${doing[0].toLowerCase()}${doing.slice(1)}: ${why}. Choose the kit again to go on from there.` : why });
  }
  busy = false;
};
