// What a part takes in each framework (its props, slots and events), read from the part's own code when the site is
// built: the names and types it declares, and the line written over each. A thing one version has no line for takes the
// line of the version that does, so each is written once.
import type { Part } from "@tasos/cases";
import { pascal } from "@tasos/mitosis/parts";
import { tokens } from "@tasos/tokens";
import ts from "typescript";
import type { Framework } from "./system.js";

export interface Taken {
  /** As the framework's own code writes it: onPick, @pick, tds:pick; or "default slot". */
  name: string;
  /** Whether the part can't be drawn without it. */
  needed: boolean;
  type: string;
  about: string;
}
export interface Takes {
  rows: Taken[];
  /** Where everything else goes. */
  rest: string;
}

const files: Record<string, string> = import.meta.glob(["../../packages/{react,mitosis,behaviour}/src/*.{ts,tsx}", "../../packages/astro/src/*.astro"], { query: "?raw", import: "default", eager: true });
const file = (path: string) => files[`../../packages/${path}`];

/** An Astro part tells the page with an event, which no type of its props says. */
const tells: Partial<Record<Part, Record<string, { detail: string; about: string }>>> = {
  "question-picker": {
    "tds:pick": { detail: "{ value: string }", about: "Tells the page an option picked outright: by its letter or number, or a click." },
    "tds:enter": { detail: "none", about: "Tells the page that Enter was pressed. Unless a listener cancels it, the picker's form is sent." },
  },
  printout: { "tds:show": { detail: "{ page: string; label: string }", about: "Tells the page that a name which acts was picked. Unless a listener cancels it, the browser goes to that page." } },
  terminal: { "tds:ask": { detail: "{ line: string; reply(answer): void }", about: "Tells the page what was asked. Its listener answers with `reply({ text, tone, links })`, now or with a promise, or with null for a line that only did something." } },
  "view-switch": { "tds:view": { detail: "{ value: string }", about: "Tells the page that a view was picked. The page decides what it changes." } },
  filter: { "tds:filter": { detail: "{ value: string }", about: "Tells the page that a word was chosen: its value, or an empty one for all. The page decides what it leaves." } },
  window: { "tds:window": { detail: "the window's state", about: "Tells the page of each change: moved, resized, folded, filling the screen, put away." } },
};

/** The named types a reader needs the values of; any other is said by its name. */
const values = (of: object, more: string[] = []) => [...Object.keys(of), ...more].map((x) => JSON.stringify(x)).join(" | ");
const known: Record<string, string> = {
  Tone: values(tokens.ansi, ["muted", "action", "ink"]),
  WorkType: values(tokens.kind),
  "keyof typeof tokens.claude.glyph": values(tokens.claude.glyph),
  DiagramFill: '"step" | "person" | "focus" | "outcome"',
  Words: "[word: string, kind: WordKind][]",
  C: "ElementType",
  "Record<string, unknown>": "object",
};

type Member = { name: string; needed: boolean; types: string[]; about: string };
type Read = { members: Map<string, Member>; elements: string[]; omitted: string[] };

const named = (text: string) => {
  const source = ts.createSourceFile("part.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const types = new Map<string, ts.TypeAliasDeclaration | ts.InterfaceDeclaration>();
  source.forEachChild((x) => {
    if (ts.isTypeAliasDeclaration(x) || ts.isInterfaceDeclaration(x)) types.set(x.name.text, x);
  });
  return types;
};
/** The window's own two: a React window takes them from the package that moves it. */
const shared = named(file("behaviour/src/window.ts"));
const line = (x: ts.Node) =>
  ts.getJSDocCommentsAndTags(x).map((doc) => ts.getTextOfJSDocComment((doc as ts.JSDoc).comment) ?? "").join(" ").replace(/\s+/g, " ").trim();
/** A type on one line, without the words that only say how the code is written. */
const plain = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\breadonly /g, "").replace(/<R>/g, "").replace(/;\s*\}/g, " }").replace(/\s+/g, " ").trim();

/** Everything a part's props declare, through every type they are made of, and the elements whose own props they add. */
function read(text: string, name: string): Read {
  const types = named(text);
  const found: Read = { members: new Map(), elements: [], omitted: [] };
  const props = types.get(name)!;
  const defaults = new Map((props.typeParameters ?? []).map((p) => [p.name.text, p.default?.getText() ?? ""]));

  /** A type as a reader wants it: a name this file gives a type, or one of those above, is what it stands for. */
  const written = (type: ts.TypeNode): string => {
    if (ts.isTypeOperatorNode(type) && type.operator === ts.SyntaxKind.ReadonlyKeyword) return written(type.type);
    if (ts.isArrayTypeNode(type)) {
      const of = written(type.elementType);
      return of.includes(" | ") ? `(${of})[]` : `${of}[]`;
    }
    if (ts.isUnionTypeNode(type)) return type.types.map(written).join(" | ");
    const said = plain(type.getText());
    if (known[said]) return known[said];
    const alias = ts.isTypeReferenceNode(type) ? (types.get(said) ?? (["WindowMode", "Size"].includes(said) ? shared.get(said) : undefined)) : undefined;
    // What a field inside the part takes: the element's own props.
    const field = /^Omit<(?:ComponentProps<"(\w+)">|(Input)HTMLAttributes)/.exec(plain(alias && ts.isTypeAliasDeclaration(alias) ? alias.type.getText() : said));
    if (field) return `the props of an <${field[1] ?? field[2].toLowerCase()}>`.replace("an <t", "a <t");
    // An event's signature and a small record are worth reading whole; a type made from others is only its name.
    if (alias && ts.isTypeAliasDeclaration(alias)) return written(alias.type);
    return said.replace(/^Turn<.*>$/, "Turn");
  };
  const add = (m: ts.TypeElement) => {
    if (!ts.isPropertySignature(m) || !m.type) return;
    const name = m.name.getText();
    const had = found.members.get(name);
    const type = written(m.type);
    if (!had) return void found.members.set(name, { name, needed: !m.questionToken, types: [type], about: line(m) });
    if (!had.types.includes(type)) had.types.push(type);
    // In one of two shapes it may be left out, so it may be left out.
    had.needed &&= !m.questionToken;
    had.about ||= line(m);
  };
  const walk = (type: ts.Node): void => {
    if (ts.isTypeLiteralNode(type)) return type.members.forEach(add);
    if (ts.isIntersectionTypeNode(type) || ts.isUnionTypeNode(type)) return type.types.forEach(walk);
    if (ts.isParenthesizedTypeNode(type)) return walk(type.type);
    // A type that turns on another: both its ways are ways to use the part.
    if (ts.isConditionalTypeNode(type)) return [type.trueType, type.falseType].forEach(walk);
    if (!ts.isTypeReferenceNode(type) && !ts.isExpressionWithTypeArguments(type)) return;
    const [name, args] = [(ts.isTypeReferenceNode(type) ? type.typeName : type.expression).getText(), type.typeArguments ?? []];
    if (name === "Omit") {
      found.omitted.push(...[...args[1].getText().matchAll(/"([^"]+)"/g)].map(([, x]) => x));
      return walk(args[0]);
    }
    if (name === "ComponentProps" || name === "HTMLAttributes") {
      const of = args[0].getText();
      const element = (defaults.get(of) ?? of).replaceAll('"', "");
      if (!found.elements.includes(element)) found.elements.push(element);
      return;
    }
    const own = types.get(name);
    if (own) walk(ts.isTypeAliasDeclaration(own) ? own.type : own);
  };
  if (ts.isTypeAliasDeclaration(props)) walk(props.type);
  else {
    props.heritageClauses?.forEach((h) => h.types.forEach(walk));
    props.members.forEach(add);
  }
  return found;
}

/** What the page says in one sentence, not in a row: a class or a style of one's own. */
const OWN = ["className", "class", "style"];
const slotsOf = (text: string, tag: "slot" | "Slot") => [...new Set([...text.matchAll(new RegExp(`<${tag}(?=[\\s/>])(?: name="([^"]+)")?`, "g"))].map(([, name]) => name ?? "default slot"))];
const type = (types: string[]) => {
  const all = types.join(" | ");
  return ["true | false", "false | true"].includes(all) ? "boolean" : all;
};

export function takes(part: Part, framework: Framework): Takes {
  const name = pascal(part);
  const react = read(file(`react/src/${name}.tsx`), `${name}Props`);
  const lite = file(`mitosis/src/${name}.lite.tsx`);
  const compiled = lite ? read(lite, `${name}Props`) : undefined;
  const page = file(`astro/src/${name}.astro`);
  const astro = read(page.split("---")[1], "Props");
  const about = (of: Read, name: string): string => [of, react, astro, compiled].map((x) => x?.members.get(name)?.about).find(Boolean) ?? "";
  const row = (of: Read, m: Member): Taken => ({ name: m.name, needed: m.needed, type: type(m.types), about: about(of, m.name) });
  const own = (of: Read) => [...of.members.values()].filter((m) => !OWN.includes(m.name));
  const rest = (of: Read, called: string) =>
    of.elements.length
      ? `Anything else goes to its ${of.elements.map((x) => `<${x}>`).join(" or ")}, ${of.elements.includes("a") ? "href and " : ""}${called} too.`
      : `It takes ${called} too, for a class of your own.`;

  if (framework === "react") {
    const rows = own(react).map((m) => row(react, m));
    // A part that hands its element everything takes its words the same way.
    if (slotsOf(page, "slot").includes("default slot") && !react.members.has("children") && !react.omitted.includes("children")) rows.push({ name: "children", needed: true, type: "ReactNode", about: about(react, "children") });
    return { rows, rest: rest(react, "className") };
  }

  if (framework === "astro") {
    const slots = slotsOf(page, "slot").map((slot) => {
      const prop = astro.members.get(slot);
      return { name: slot, needed: false, type: prop ? `${type(prop.types)}, or a slot` : "slot", about: about(prop?.about ? astro : react, slot === "default slot" ? "children" : slot) };
    });
    const rows = own(astro).filter((m) => !slots.some((s) => s.name === m.name)).map((m) => row(astro, m));
    const events = Object.entries(tells[part] ?? {}).map(([name, { detail, about }]) => ({ name, needed: false, type: detail === "none" ? "event" : `event, with ${detail}`, about }));
    return { rows: [...rows, ...slots, ...events], rest: rest(astro, "class") };
  }

  const slots = slotsOf(lite, "Slot");
  const rows = own(compiled!).flatMap((m): Taken[] => {
    const taken = row(compiled!, m);
    if (m.name === "children") return [{ ...taken, name: "default slot", type: "slot" }];
    // Vue and Svelte see that a slot is filled. Angular is told.
    if (/^slot[A-Z]/.test(m.name)) return framework === "angular" ? [{ ...taken, type: "true", about: `Say so when the \`${m.name[4].toLowerCase()}${m.name.slice(5)}\` slot is filled: Angular can't tell by itself.` }] : [];
    taken.type = taken.type.replace(/ \| null$/, "");
    if (slots.includes(m.name)) return [{ ...taken, type: `${taken.type}, or a slot` }];
    if (framework === "vue" && /^on[A-Z]/.test(m.name)) return [{ ...taken, name: `@${m.name[2].toLowerCase()}${m.name.slice(3)}` }];
    return [taken];
  });
  // A slot that is filled with elements only is no prop of the part's.
  for (const slot of slots) if (!compiled!.members.has(slot)) rows.push({ name: slot, needed: false, type: "slot", about: about(react, slot) });
  return { rows, rest: rest(compiled!, "className") };
}
