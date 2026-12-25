// The plugin's side in Figma: it takes a kit from its window, says what drawing it would do, and draws once a person
// says yes. Then it checks what is drawn, and compares it with the code. Nothing leaves the computer: the kit is read from it and drawn in the file that is open.
import type { Kit } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { check } from "./check.ts";
import { compareSizes, pictureOf } from "./compare.ts";
import { draw, plan } from "./draw.ts";
import type { Change } from "./settle.ts";

type Asked = { ask: "plan"; kit: string } | { ask: "draw" | "check" | "compare" } | { ask: "look"; at: number };

let kit: Kit | null = null;
/** What the plan in the window says, as it was sent. */
let shown = "";
let busy = false;

figma.showUI(__html__, { width: 560, height: 640, themeColors: true });

const post = (message: Record<string, unknown>) => figma.ui.postMessage(message);
/** Lets the window show a line before the next piece of work holds everything up. */
let doing = "";
const tell = (text: string) => {
  doing = text;
  post({ say: "step", text });
};

/** Shows a plan, which is what a person then says yes to. */
async function show(kit: Kit, changes: Change[], again = false) {
  const said = summary(changes);
  shown = JSON.stringify(said);
  post({ say: "plan", project: `${kit.project} ${kit.version}`, again, drawn: (await compareSizes(kit)).some((c) => c.figma), changes: said });
}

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
  // A picture only reads, and a person can page faster than Figma draws them: each one asked for is answered.
  if (message.ask === "look") {
    if (kit) post({ say: "look", at: message.at, ...(await pictureOf(kit, message.at).catch(() => null)) });
    return;
  }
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
      await show(kit, changes);
    } else if (message.ask === "draw" && kit) {
      // The file is open beside the window, and what someone changes in it after the plan was read is in no plan they said
      // yes to: they read it again first.
      const isShown = (changes: Change[]) => JSON.stringify(summary(changes)) === shown;
      const changes = await draw(kit, { today: today(), tell, agreed: isShown });
      if (isShown(changes)) {
        figma.commitUndo();
        post({ say: "drawn", changes: changes.length, parts: kit.components.length });
        figma.viewport.scrollAndZoomIntoView(figma.currentPage.children);
      } else await show(kit, changes, true);
    } else if (message.ask === "check" && kit) {
      post({ say: "checked", ...(await check(kit)) });
    } else if (message.ask === "compare" && kit) {
      post({ say: "compared", looks: await compareSizes(kit) });
    }
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    post({ say: "stopped", text: doing ? `Stopped while ${doing[0].toLowerCase()}${doing.slice(1)}: ${why}. Choose the kit again to go on from there.` : why });
  }
  busy = false;
};
