// Drawing again: only what differs is changed, what a person did is said first, and Check explains every value.
import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import type { Kit, Layer } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { lookName } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { check } from "../src/check.ts";
import { draw, plan } from "../src/draw.ts";
import { keyOf } from "../src/keys.ts";
import { standIn, type Options } from "./figma.ts";

// Each draws the whole kit, some of them many times: seconds, on a busy computer.
vi.setConfig({ testTimeout: 30_000 });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const kit: Kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));
const page = () => figma.currentPage as Any;
const open = (options?: Options) => {
  const made = standIn(options);
  (globalThis as Any).figma = made.figma;
  return made;
};
const drawn = (key: string): Any => page().findOne((n: Any) => keyOf(n) === key);
const variable = async (key: string) => (await figma.variables.getLocalVariablesAsync()).find((v) => keyOf(v) === key) as Any;
const said = async (k = kit) => (await plan(k)).map((c) => c.says);
/** The kit after a change in the code. */
const later = (change: (k: Kit) => void) => {
  const next = structuredClone(kit);
  change(next);
  return next;
};
const treeOf = (k: Kit, part: string, look = 0): Layer => k.components.find((c) => c.key === part)!.variants[look].tree;

/** All that is on the page: what it is, where it is and how big. */
const everything = () => page().findAll().map((n: Any) => `${keyOf(n)} ${n.type} at ${[n.x, n.y, n.width, n.height].map((v) => Math.round(v * 10) / 10)}`).sort();

beforeEach(() => void open());

test("a description with spaces or empty lines at its ends, or line ends of another kind, isn't taken for someone's change", async () => {
  const odd = later((k) => {
    k.components[0].about = "\n Takes you elsewhere.\r\nUnderlined. ";
    k.variables[0].about = " For words.\r";
    k.variables[1].code = `${k.variables[1].code} `;
  });
  const file = open();
  await draw(odd);
  expect(drawn(odd.components[0].key).description).toMatch(/^Takes you elsewhere\.\nUnderlined\./);
  file.again();
  expect(await plan(odd)).toEqual([]);
  expect((await check(odd)).unexplained).toEqual([]);
});

test("one token changed in the code is one change, and only its variable is written", async () => {
  await draw(kit);
  const key = "Size and type/space/3";
  const next = later((k) => void Object.assign(k.variables.find((v) => v.key === key)!, { value: 14, code: "0.875rem" }));
  expect(await said(next)).toEqual(["space/3 in Size and type goes from 12 to 14"]);
  const values = async () => new Map((await figma.variables.getLocalVariablesAsync()).map((v) => [keyOf(v), JSON.stringify(v.valuesByMode)]));
  const before = await values();
  expect(await draw(next)).toHaveLength(1);
  const after = await values();
  expect([...after].filter(([k, v]) => before.get(k) !== v).map(([k]) => k)).toEqual([key]);
  // What is written about it follows: its description, and its line in the Foundations.
  expect((await variable(key)).description).toContain("0.875rem");
  expect(page().children[0].findAll((n: Any) => n.type === "TEXT").map((n: Any) => n.characters)).toContain("0.875rem");
  expect(await plan(next)).toEqual([]);
});

test("a colour changed by hand is said before the yes, and the code's is written over it", async () => {
  await draw(kit);
  const ink = await variable("Colour light/color/ink");
  ink.setValueForMode(Object.keys(ink.valuesByMode)[0], { r: 1, g: 0, b: 0, a: 1 });
  expect(await plan(kit)).toEqual([{ key: "Colour light/color/ink", what: "by hand", says: "color/ink in Colour light was changed by hand from #000000 to #ff0000" }]);
  await draw(kit);
  expect(Object.values(ink.valuesByMode)[0]).toMatchObject({ r: 0, g: 0, b: 0 });
});

test("new first words in the code are one change: the copies that had the old ones as their own keep them", async () => {
  await draw(kit);
  const next = later((k) => void (k.components.find((c) => c.key === "nav-link")!.props[0].default = "About"));
  expect(await said(next)).toEqual(["Nav link: Words: what it starts with goes from Work to About"]);
  expect((await draw(next)).map((c) => c.says)).toEqual(["Nav link: Words: what it starts with goes from Work to About"]);
  expect(await said(next)).toEqual([]);
  const words = drawn("nav-links").children[0].children[0].children.map((n: Any) => n.children[0].characters);
  expect(words).toEqual(["notes:", "Work", "About", "Index"]);
});

test("a height new in the code is one change, though it also fixes how tall the part is", async () => {
  await draw(kit);
  const next = later((k) => void (treeOf(k, "chip").fields.height = { value: 60, plain: "layout" }));
  expect(await said(next)).toEqual(["Chip, Theme=Light, Fill=Step: height goes from 28 to 60"]);
  await draw(next);
  expect([await said(next), drawn("chip").children[0].height]).toEqual([[], 60]);
});

test("a text's new style is all that is said: the underline comes with it", async () => {
  await draw(kit);
  const next = later((k) => void (treeOf(k, "chip").layers![0].style = "style/Body, underlined"));
  expect(await said(next)).toEqual(["Chip, Theme=Light, Fill=Step, words: text style goes from Chip to Body, underlined"]);
  await draw(next);
  expect(await said(next)).toEqual([]);
  expect(drawn("chip").children[0].children[0].textDecoration).toBe("UNDERLINE");
});

test("a value may move from a token to a plain one and back", async () => {
  await draw(kit);
  const plain = later((k) => {
    treeOf(k, "chip").fields.paddingLeft = { value: 9, plain: "padding-left: 9px" };
    treeOf(k, "chip").fills = [{ value: { r: 1, g: 1, b: 1, a: 1 }, plain: "background: #fff" }];
    treeOf(k, "title-bar").fields.height = { value: 50, plain: "height: 50px" };
    k.textStyles.find((s) => s.name === "Chip")!.fields.lineHeight = { value: 21, plain: "line-height: 21px" };
  });
  expect(await said(plain)).toHaveLength(4);
  await draw(plain);
  const [step] = drawn("chip").children;
  const style = (await figma.getLocalTextStylesAsync()).find((s) => s.name === "Chip") as Any;
  expect([step.paddingLeft, step.boundVariables.paddingLeft, step.fills[0].boundVariables.color, drawn("title-bar").children[0].height, style.lineHeight.value, style.boundVariables.lineHeight]).toEqual([9, undefined, undefined, 50, 21, undefined]);
  expect(await plan(plain)).toEqual([]);
  await draw(kit);
  expect(step.boundVariables.paddingLeft).toBeDefined();
  expect([step.paddingLeft, drawn("title-bar").children[0].height]).toEqual([12, 44]);
  expect(await plan(kit)).toEqual([]);
});

test("a value the code no longer has goes back to what Figma starts with", async () => {
  await draw(later((k) => void (treeOf(k, "chip").layers![0].fields.letterSpacing = { value: 2, plain: "letter-spacing: 2px" })));
  await draw(kit);
  expect(drawn("chip").children[0].children[0].letterSpacing.value).toBe(0);
  const cut = later((k) => void delete treeOf(k, "path-title").layers![0].fields.textTruncation);
  await draw(cut);
  const path = drawn("path-title").children[0].children[0];
  expect([path.textTruncation, path.maxLines]).toEqual(["DISABLED", null]);
  expect(await plan(cut)).toEqual([]);
});

test("layers the code puts in another order are put in it", async () => {
  await draw(kit);
  const turned = later((k) => void treeOf(k, "path-title").layers!.reverse());
  expect(await said(turned)).toEqual([expect.stringMatching(/^Path title, Theme=Light: order /)]);
  await draw(turned);
  expect(drawn("path-title").children[0].children.map((n: Any) => n.name)).toEqual(["status", "path"]);
  expect(await plan(turned)).toEqual([]);
});

test("a layer, a look or a whole part taken out by hand is made again, in its place", async () => {
  await draw(kit);
  const count = page().findAll().length;
  drawn("link").children[2].children.find((n: Any) => n.name === "focus-ring").remove();
  drawn("chip").children[3].remove();
  drawn("lights").remove();
  (await variable("Size and type/space/4")).remove();
  expect(await said()).toEqual(expect.arrayContaining(["space/4 in Size and type", expect.stringMatching(/^Link, .*focus-ring$/), expect.stringMatching(/^Chip, Theme=/), "Lights, in 2 looks"]));
  await draw(kit);
  expect(page().findAll()).toHaveLength(count);
  expect(await plan(kit)).toEqual([]);
  // The copies in Title bar are of the new Lights, not of the ones taken out.
  expect((await drawn("title-bar").children[0].children[0].getMainComponentAsync()).parent).toBe(drawn("lights"));
});

test("a look left outside its set, by a stop or by hand, is taken back in", async () => {
  await draw(kit);
  const count = page().findAll().length;
  const [light, dark] = drawn("lights").children;
  page().appendChild(light);
  page().children[1].appendChild(dark);
  if (!drawn("lights").removed && drawn("lights").type === "COMPONENT_SET") drawn("lights").remove();
  await draw(kit);
  expect(page().findAll()).toHaveLength(count);
  expect(drawn("lights").children).toEqual([light, dark]);
  expect(await plan(kit)).toEqual([]);
});

// Every 47th step of a Draw, in four turns, so that no one test takes long.
test.each([0, 1, 2, 3])("a Draw stopped at any point is finished by the next, with one of each thing, each in its place (turn %i)", async (turn) => {
  await draw(kit);
  const whole = everything();
  let stopped = 0;
  for (let after = turn * 47; ; after += 4 * 47) {
    const { stopAfter } = open();
    stopAfter(after);
    try {
      await draw(kit);
      break;
    } catch (e) {
      expect(String(e)).toContain("The plugin was closed");
    }
    stopped++;
    stopAfter(Infinity);
    await draw(kit);
    expect(everything(), `stopped after ${after}`).toEqual(whole);
    expect((await figma.variables.getLocalVariablesAsync()).length).toBe(kit.variables.length);
    expect(await figma.getLocalTextStylesAsync()).toHaveLength(kit.textStyles.length);
    expect(await plan(kit)).toEqual([]);
  }
  expect(stopped).toBeGreaterThan(7);
}, 60_000);

test("a part's link leads to its Storybook, whatever stopped the Draw that made it, and follows the code to a new one", async () => {
  const linked = (key: string) => drawn(`${key}/link`)?.hyperlink;
  const until = async (step: number) => {
    const { stopAfter } = open();
    stopAfter(step);
    await draw(kit).catch(() => {});
    stopAfter(Infinity);
  };
  // The first step at which the link is there. It leads nowhere yet.
  let [low, high] = [0, 4096];
  while (low < high) {
    const middle = (low + high) >> 1;
    await until(middle);
    if (drawn("link/link")) high = middle;
    else low = middle + 1;
  }
  await until(low);
  expect([drawn("link/link").type, linked("link")]).toEqual(["TEXT", null]);
  await draw(kit);
  expect(linked("link")).toEqual({ type: "URL", value: kit.components.find((c) => c.key === "link")!.story });
  const next = later((k) => void (k.components.find((c) => c.key === "chip")!.story = "https://example.org/?path=/story/chip"));
  expect(await said(next)).toEqual(["Chip: link goes from https://tasos.outboxed.net/system/storybook/react/?path=/story/molecules-chip--step to https://example.org/?path=/story/chip", "Chip: its link: address is new"]);
  await draw(next);
  expect(linked("chip")).toEqual({ type: "URL", value: "https://example.org/?path=/story/chip" });
  expect(await plan(next)).toEqual([]);
});

test("copies keep their own words when their part starts with others, also where both were the same", async () => {
  const words = () => page().findAll((n: Any) => n.type === "TEXT" && n.parent.type !== "SECTION" && !keyOf(n).startsWith("foundations/")).map((n: Any) => n.characters);
  const others = later((k) => {
    for (const c of k.components) for (const p of c.props) if (p.kind === "TEXT") p.default = "Few";
  });
  await draw(others);
  const fresh = words();
  expect(fresh).toContain(kit.examples[0].tree.set!.Words);
  open();
  await draw(kit);
  await draw(others);
  expect(words()).toEqual(fresh);
  expect(await plan(others)).toEqual([]);
});

test("a renamed layer, part, section or variable is still found, and keeps its new name", async () => {
  await draw(kit);
  const count = page().findAll().length;
  const things = [drawn("chip/Theme=Light, Fill=Step/words"), drawn("chip"), page().children[2], drawn("example/nav/light"), drawn("title-bar").children[0].children[1]];
  things.forEach((t, i) => void (t.name = `Mine ${i}`));
  const space = await variable("Size and type/space/3");
  space.name = "gap/small";
  expect(await plan(kit)).toEqual([]);
  await draw(later((k) => void (treeOf(k, "chip").fields.paddingTop = { value: 4, plain: "padding: 4px" })));
  expect(things.map((t) => t.name)).toEqual(["Mine 0", "Mine 1", "Mine 2", "Mine 3", "Mine 4"]);
  expect(space.name).toBe("gap/small");
  expect(page().findAll()).toHaveLength(count);
});

test("what Figma has a constant for is said as its panel has it, and what someone typed as they typed it", async () => {
  await draw(kit);
  const look = drawn("chip/Theme=Light, Fill=Step");
  Object.assign(look, { layoutMode: "VERTICAL", counterAxisAlignItems: "MAX", clipsContent: true });
  drawn("title-bar/Theme=Light/title").constraints = { horizontal: "MIN", vertical: "STRETCH" };
  drawn("chip/heading").characters = "HUG";
  const ring = drawn("theme-switch/Theme=Light, State=Focus/focus-ring");
  ring.resize(ring.width + 28, ring.height + 8);
  expect((await said()).sort()).toEqual([
    "Chip, Theme=Light, Fill=Step: alignment across its direction was changed by hand from center to end",
    "Chip, Theme=Light, Fill=Step: clip content was changed by hand from off to on",
    "Chip, Theme=Light, Fill=Step: direction was changed by hand from horizontal to vertical",
    "Chip: its heading: words were changed by hand from Chip to HUG",
    "Theme switch, Theme=Light, State=Focus, focus-ring: distance above and below was changed by hand from 2 to 2 and 10",
    "Theme switch, Theme=Light, State=Focus, focus-ring: distance left and right was changed by hand from 2 to 2 and 30",
    "Title bar, Theme=Light, title: constraints were changed by hand from center, center to left, top and bottom",
  ]);
});

test("a variable's name follows the code's, and its key keeps it the same variable", async () => {
  await draw(kit);
  const space = await variable("Size and type/space/3");
  const count = (await figma.variables.getLocalVariablesAsync()).length;
  const next = later((k) => void (k.variables.find((v) => v.key === "Size and type/space/3")!.name = "space-3"));
  expect(await said(next)).toContain("space-3 in Size and type: name goes from space/3 to space-3");
  await draw(next);
  expect([space.name, (await figma.variables.getLocalVariablesAsync()).length]).toEqual(["space-3", count]);
});

test("a text style with no line height of its own has Figma's", async () => {
  const auto = later((k) => void (k.textStyles.find((s) => s.name === "Chip")!.fields.lineHeight = { value: "AUTO", plain: "line-height: normal" }));
  await draw(auto);
  const style = (await figma.getLocalTextStylesAsync()).find((s) => s.name === "Chip")!;
  expect(style.lineHeight).toEqual({ unit: "AUTO" });
  expect(page().children[0].findAll((n: Any) => n.type === "TEXT").map((n: Any) => n.characters).filter((c: string) => /AUTO|NaN/.test(c))).toEqual([]);
  expect(await plan(auto)).toEqual([]);
  await draw(kit);
  await draw(auto);
  expect([style.lineHeight, await plan(auto)]).toEqual([{ unit: "AUTO" }, []]);
});

test("capitals and the space between letters are the text style's, and go when the code drops them", async () => {
  const wide = later((k) => void Object.assign(k.textStyles.find((s) => s.name === "Chip")!.fields, { textCase: { value: "UPPER", plain: "text-transform: uppercase" }, letterSpacing: { value: 1.5, plain: "letter-spacing: 1.5px" } }));
  await draw(kit);
  expect(await said(wide)).toEqual(["The text style Chip: letter spacing goes from 0 to 1.5", "The text style Chip: case goes from as typed to upper"]);
  await draw(wide);
  const style = (await figma.getLocalTextStylesAsync()).find((s) => s.name === "Chip")!;
  expect([style.textCase, style.letterSpacing]).toEqual(["UPPER", { unit: "PIXELS", value: 1.5 }]);
  expect(await plan(wide)).toEqual([]);
  await draw(kit);
  expect([style.textCase, style.letterSpacing.value, await plan(kit)]).toEqual(["ORIGINAL", 0, []]);
});

test("an underline is as thick as the code's, whoever changed it, and Figma's own where the code leaves it to the font", async () => {
  const under = (k: Kit) => k.textStyles.find((s) => s.name === "Body, underlined")!.fields;
  const thick = later((k) => void (under(k).textDecorationThickness = { value: 2, plain: "text-decoration-thickness: 2px" }));
  await draw(thick);
  const style = (await figma.getLocalTextStylesAsync()).find((s) => s.name === "Body, underlined") as Any;
  const words = () => drawn("link").children[0].children[0];
  expect([style.textDecorationThickness, words().textDecorationThickness, await plan(thick)]).toEqual([{ unit: "PIXELS", value: 2 }, { unit: "PIXELS", value: 2 }, []]);
  expect((await check(thick)).plain).toContainEqual({ layer: "The text style Body, underlined", field: "underline thickness", value: "2", reason: "text-decoration-thickness: 2px" });
  style.textDecorationThickness = { unit: "PERCENT", value: 10 };
  expect(await said(thick)).toEqual(["The text style Body, underlined: underline thickness was changed by hand from 2 to 10%"]);
  await draw(thick);
  expect(style.textDecorationThickness).toEqual({ unit: "PIXELS", value: 2 });
  const font = later((k) => void delete under(k).textDecorationThickness);
  expect(await said(font)).toEqual(["The text style Body, underlined: underline thickness goes from 2 to Figma's own"]);
  await draw(font);
  expect([style.textDecorationThickness, await plan(font)]).toEqual([{ unit: "AUTO" }, []]);
});

test("an underline that becomes a line through the words leaves its thickness and distance, which Figma has only for the first", async () => {
  await draw(kit);
  const through = later((k) => {
    for (const s of k.textStyles) if (s.fields.textDecoration) Object.assign(s.fields, { textDecoration: { value: "STRIKETHROUGH", plain: "text-decoration: line-through" }, textDecorationThickness: { value: 2, plain: "x" }, textDecorationOffset: { value: 4, plain: "x" } });
  });
  await draw(through);
  const styles = (await figma.getLocalTextStylesAsync()).filter((s) => s.name.includes("underlined")) as Any[];
  expect(styles.map((s) => [s.textDecoration, s.textDecorationThickness, s.textDecorationOffset])).toEqual(Array(2).fill(["STRIKETHROUGH", null, null]));
  expect(await plan(through)).toEqual([]);
});

test("words that take the room they are given break into lines there, and go back to one line", async () => {
  const words = (k: Kit) => treeOf(k, "chip").layers!.find((l) => l.kind === "text")!;
  const fills = later((k) => void Object.assign(words(k).fields, { layoutSizingHorizontal: { value: "FILL", plain: "layout" }, textAlignHorizontal: { value: "CENTER", plain: "text-align: center" } }));
  const wide = later((k) => void Object.assign(words(k).fields, { width: { value: 60, plain: "where its lines end" } }));
  const text = () => drawn(`chip/${lookName(kit.components.find((c) => c.key === "chip")!.variants[0].look)}/${words(kit).name}`);
  await draw(fills);
  expect([text().textAutoResize, text().layoutSizingHorizontal, text().textAlignHorizontal, await plan(fills)]).toEqual(["HEIGHT", "FILL", "CENTER", []]);
  await draw(wide);
  expect([text().textAutoResize, text().width, text().textAlignHorizontal, await plan(wide)]).toEqual(["HEIGHT", 60, "LEFT", []]);
  await draw(kit);
  expect([text().textAutoResize, await plan(kit)]).toEqual(["WIDTH_AND_HEIGHT", []]);
});

test("a drawing in several colours keeps each piece's own", async () => {
  const path = '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" width="15" height="15"><path fill="#cc0000" stroke="none" d="M0 0h9v9z"/><path fill="none" stroke="#000000" stroke-width="2" d="M4 4h9v9z"/></svg>';
  const many = later((k) => {
    for (const l of k.components.flatMap((c) => c.variants.flatMap((v) => v.tree.layers ?? []))) if (l.kind === "shape") {
      Object.assign(l, { path });
      delete l.fills;
      delete l.strokes;
      delete l.fields.strokeWeight;
    }
  });
  await draw(many);
  const drawing = page().findAll((n: Any) => n.type === "VECTOR" && keyOf(n).startsWith("theme-switch/"));
  expect(drawing.slice(0, 2).map((v: Any) => [v.fills.length, v.strokes.length])).toEqual([[1, 0], [0, 1]]);
  expect(await plan(many)).toEqual([]);
});

test("a part moved on the page, or out of its section, is still found, and stays where a person put it", async () => {
  await draw(kit);
  const of = (key: string): Any => page().findOne((n: Any) => keyOf(n) === key);
  Object.assign(of("chip"), { x: 4000, y: 90 });
  const link = of("link");
  page().appendChild(link);
  Object.assign(link, { x: -900, y: -700 });
  expect(await plan(kit)).toEqual([]);
  await draw(kit);
  expect([of("chip").x, of("chip").y, link.x, link.y]).toEqual([4000, 90, -900, -700]);
  expect(link.parent.type).toBe("PAGE");
});

test("what the code no longer has is said and left, and nothing is ever deleted", async () => {
  await draw(kit);
  const count = page().findAll().length;
  const next = later((k) => {
    k.components = k.components.filter((c) => c.key !== "link");
    k.components.find((c) => c.key === "chip")!.variants.pop();
    treeOf(k, "path-title").layers!.pop();
    k.examples = k.examples.filter((e) => !/dark/i.test(e.theme) || e.tree.of !== "chip");
    k.textStyles = k.textStyles.filter((s) => s.name !== "Body, underlined");
    k.variables = k.variables.filter((v) => v.name !== "terminal/typing/hold");
  });
  const changes = await plan(next);
  // All that is written about it is in the Foundations.
  expect(changes.filter((c) => c.what !== "gone").map((c) => c.says)).toEqual(["Foundations, terminal/typing/hold is marked as no longer in the code", "Foundations, Body, underlined is marked as no longer in the code"]);
  expect(changes.map((c) => c.says)).toEqual(expect.arrayContaining([
    "Link is no longer in the code. It stays until you delete it",
    "Chip, Theme=Dark, Fill=Outcome is no longer in the code. It stays until you delete it",
    "Path title, Theme=Light, status is no longer in the code. It stays until you delete it",
    "The text style Body, underlined is no longer in the code. It stays until you delete it",
    "terminal/typing/hold in Size and type is no longer in the code. It stays until you delete it",
  ]));
  expect(changes.filter((c) => c.key.startsWith("example/"))).toHaveLength(4);
  await draw(next);
  expect(page().findAll()).toHaveLength(count);
  expect(await variable("Size and type/terminal/typing/hold")).toBeDefined();
});

test("what only the code changed is never said to be a person's doing, also when it changes back", async () => {
  const partOf = (k: Kit, key: string) => k.components.find((c) => c.key === key)!;
  const p = (value: number) => ({ value, plain: "a number of its own" });
  // A slot that offers one part less.
  await draw(kit);
  const fewer = later((k) => void (partOf(k, "title-bar").props[1].offers = ["theme-switch"]));
  expect(await plan(fewer)).toEqual([{ key: "title-bar", what: "change", says: "Title bar: End: what End offers goes from nav-links and theme-switch to theme-switch" }]);
  // Something kept to the top, then to the bottom, then to the top again.
  const dot = (side: "top" | "bottom") => later((k) => partOf(k, "nav").variants.forEach(({ tree }) => tree.layers!.push({ name: "dot", kind: "frame", place: "own", fields: { width: p(6), height: p(6), left: p(4), [side]: p(4) }, layers: [] })));
  for (const side of ["top", "bottom"] as const) await draw(dot(side));
  const back = await plan(dot("top"));
  expect([back.length > 0, back.filter((c) => c.what !== "change")]).toEqual([true, []]);
  // What a person did to it since is still theirs.
  drawn("nav/Theme=Light").children.at(-1).x = 40;
  expect((await plan(dot("top"))).filter((c) => c.what !== "change").map((c) => c.says)).toEqual(["Nav, Theme=Light, dot: distance from the left was changed by hand from 4 to 40"]);
});

test("what goes into a slot that is new, or that someone deleted, is in the plan", async () => {
  await draw(kit);
  const next = later((k) => {
    const bar = k.components.find((c) => c.key === "title-bar")!;
    bar.props.push({ name: "Start", kind: "SLOT", offers: [] });
    for (const { tree } of bar.variants) tree.layers!.push({ name: "start", kind: "slot", prop: "Start", fields: { layoutMode: { value: "HORIZONTAL", plain: "a row" } }, layers: [] });
    for (const { tree } of k.components.find((c) => c.key === "nav")!.variants) {
      const { slots } = tree.layers![0];
      slots!.Start = [{ ...structuredClone(slots!.End[1]), name: "second switch" }];
    }
  });
  const holds = ["Light", "Dark"].flatMap((t) => [`Nav, Theme=${t}, title-bar, second switch`]);
  expect((await plan(next)).filter((c) => c.key.startsWith("nav/"))).toEqual(holds.map((says) => ({ key: expect.any(String), what: "make", says })));
  await draw(next);
  expect(await plan(next)).toEqual([]);
  // A slot someone deleted takes along what every copy had in it.
  open();
  await draw(kit);
  for (const look of drawn("title-bar").children) look.findOne((n: Any) => n.type === "SLOT" && n.name === "End").remove();
  expect((await plan(kit)).filter((c) => c.key.startsWith("nav/")).map((c) => `${c.what}: ${c.says}`)).toEqual(["Light", "Dark"].flatMap((t) => ["nav-links", "theme-switch"].map((n) => `make: Nav, Theme=${t}, title-bar, ${n}`)));
  await draw(kit);
  expect(await plan(kit)).toEqual([]);
});

test("words typed into a copy in the Examples stay", async () => {
  await draw(kit);
  const chip = drawn(kit.examples[0].key);
  const id = Object.keys(chip.componentProperties).find((k) => k.startsWith("Words"))!;
  chip.setProperties({ [id]: "My own words" });
  expect(await plan(kit)).toEqual([]);
  await draw(later((k) => void (k.examples[0].tree.set!.Words = "New in the code")));
  expect(chip.componentProperties[id].value).toBe("My own words");
});

test("Check: every value is tied, or plain with its reason", async () => {
  await draw(kit);
  const found = await check(kit);
  expect(found.unexplained).toEqual([]);
  expect(found.tied).toBeGreaterThan(500);
  expect(found.plain).toContainEqual({ layer: "Chip, Theme=Light, Fill=Focus", field: "line's width", value: "1.5", reason: expect.stringContaining("1.5px") });
  expect(found.plain.every((p) => p.reason.length > 0)).toBe(true);
});

test("Check: a number typed over a tie, and a layer of a person's own, are not explained", async () => {
  await draw(kit);
  const [step] = drawn("chip").children;
  step.setBoundVariable("paddingLeft", null);
  step.paddingLeft = 12;
  const mine = figma.createRectangle();
  mine.name = "Mine";
  drawn("chip").children[1].appendChild(mine);
  expect((await check(kit)).unexplained).toEqual([
    { layer: "Chip, Theme=Light, Fill=Step", field: "left padding", value: "12", reason: "the code has space/3" },
    { layer: "Chip, Theme=Light, Fill=Person, Mine", field: "layer", value: "there", reason: "the code doesn't have it" },
  ]);
  // It is the person's: drawing again leaves it.
  await draw(kit);
  expect(mine.removed).toBe(false);
});

test("what the code no longer gives a copy is its part's own again: its words and the room it filled; and what stands in its slot is said", async () => {
  await draw(kit);
  const next = later((k) => {
    for (const look of [0, 1]) {
      delete treeOf(k, "nav-links", look).layers![0].layers![2].set;
      const bar = treeOf(k, "nav", look).layers![0];
      delete bar.slots!.End[0].fields.layoutSizingHorizontal;
      delete bar.slots!.Title;
    }
  });
  const says = (await said(next)).filter((s) => s.includes("Light")).sort();
  expect(says).toEqual([
    "Nav links, Theme=Light, links, about link: Words goes from About to Work",
    "Nav, Theme=Light, title-bar, nav-links: horizontal resizing goes from fill container to hug contents",
    "Nav, Theme=Light, title-bar, path-title is no longer in the code. It stays until you delete it",
  ]);
  await draw(next);
  expect((await said(next)).filter((s) => !s.includes("no longer in the code"))).toEqual([]);
});

test("a box with nothing in it loses the least width the code no longer gives it", async () => {
  const bar = (fields: Layer["fields"]) => later((k) => void treeOf(k, "chip").layers!.push({ name: "bar", kind: "frame", fields: { width: { value: 20, plain: "width: 20px" }, height: { value: 4, plain: "height: 4px" }, ...fields }, fills: [{ value: { r: 1, g: 0, b: 0, a: 1 }, plain: "red" }] }));
  await draw(bar({ minWidth: { value: 60, plain: "min-width: 60px" } }));
  await draw(bar({}));
  expect(drawn("chip").children[0].children.at(-1).width).toBe(20);
  expect(await said(bar({}))).toEqual([]);
});
