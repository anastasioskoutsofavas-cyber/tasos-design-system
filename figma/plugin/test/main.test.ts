// The plugin's own side of the window: what it answers, and that what a person says yes to is what is done.
import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { keyOf } from "../src/keys.ts";
import { standIn } from "./figma.ts";

vi.setConfig({ testTimeout: 30_000 });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));

test("what a person changes after the plan was read is in a new plan, and nothing is drawn until they say yes to that", async () => {
  const answers: Any[] = [];
  const { figma } = standIn();
  (globalThis as Any).figma = Object.assign(figma, { showUI() {}, commitUndo() {}, viewport: { scrollAndZoomIntoView() {} }, ui: { postMessage: (m: Any) => void (m.say === "step" || answers.push(m)) } });
  (globalThis as Any).__html__ = "";
  await import("../src/main.ts");
  const ask = async (message: object) => {
    await (figma as Any).ui.onmessage(message);
    return answers.splice(0);
  };
  const drawn = (key: string): Any => (figma.root.children[0] as Any).findOne((n: Any) => keyOf(n) === key);

  expect(await ask({ ask: "plan", kit: JSON.stringify(kit) })).toMatchObject([{ say: "plan", drawn: false }]);
  expect(await ask({ ask: "draw" })).toMatchObject([{ say: "drawn" }]);

  const next = structuredClone(kit);
  Object.assign(next.variables.find((v: Any) => v.key === "Size and type/space/3"), { value: 14, code: "14px" });
  const [first] = await ask({ ask: "plan", kit: JSON.stringify(next) });
  expect(first).toMatchObject({ say: "plan", changes: [{ what: "change", says: "space/3 in Size and type goes from 12 to 14" }] });
  expect(first.again).toBeFalsy();

  const look = drawn("chip/Theme=Light, Fill=Step");
  look.fills = [{ type: "SOLID", color: { r: 1, g: 0, b: 0 } }];
  const [second, ...rest] = await ask({ ask: "draw" });
  expect(rest).toEqual([]);
  expect(second).toMatchObject({ say: "plan", again: true, changes: [{ says: "space/3 in Size and type goes from 12 to 14" }, { what: "by hand", says: expect.stringMatching(/^Chip, Theme=Light, Fill=Step: fill was changed by hand .* to #ff0000$/) }] });
  expect(look.fills[0].color).toEqual({ r: 1, g: 0, b: 0 });

  expect(await ask({ ask: "draw" })).toMatchObject([{ say: "drawn" }]);
  expect(look.fills[0].boundVariables).toBeTruthy();
  expect(await ask({ ask: "plan", kit: JSON.stringify(next) })).toMatchObject([{ say: "plan", changes: [] }]);
});
