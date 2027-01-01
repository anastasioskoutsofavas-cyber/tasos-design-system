// The code that draws one case of a part, as someone would write it in each framework.
import { runs, type Case, type Content, type Part, type Prop, type Run } from "@tasos/cases";
import { pascal } from "@tasos/mitosis/parts";
import type { Framework } from "./system.js";

const WIDTH = 88;
/** Data longer than this many lines is kept in a file of its own. */
const LINES = 24;

const indent = (text: string, by: number) => text.replace(/^(?=.)/gm, " ".repeat(by));
const key = (k: string) => (/^[a-z_$][\w$]*$/i.test(k) ? k : JSON.stringify(k));

/** A value as code: on one line where it fits, else a line for each of its items. */
function literal(x: Prop, room = WIDTH): string {
  if (typeof x !== "object") return JSON.stringify(x);
  const list = Array.isArray(x);
  const items = (inner: number) =>
    list ? (x as readonly Prop[]).map((y) => literal(y, inner)) : Object.entries(x as Record<string, Prop>).map(([k, y]) => `${key(k)}: ${literal(y, inner - k.length - 2)}`);
  const [open, close] = list ? ["[", "]"] : ["{", "}"];
  const flat = items(Infinity).join(", ");
  const line = list ? `[${flat}]` : `{ ${flat} }`;
  // A list of records is a line each, however short: it is read down.
  const records = list && (x as readonly Prop[]).length > 1 && typeof (x as readonly Prop[])[0] === "object";
  if (room === Infinity || (!records && line.length <= room)) return line;
  return `${open}\n${indent(items(room - 2).join(",\n"), 2)},\n${close}`;
}

/** A framework's way with a tag, an attribute, words and a slot. */
interface Way {
  tag(name: string): string;
  attribute(name: string, value: Prop, constant?: string): string;
  words(text: string): string;
  slot(name: string, inside: string, plain: boolean): { attribute?: string; child?: string };
}

const entity = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "{": "&#123;", "}": "&#125;", "@": "&#64;" } as Record<string, string>;
const braces = (text: string) => (/[{}<>&]/.test(text) ? `{${JSON.stringify(text)}}` : text);
const entities = (text: string) => text.replace(/[&<>{}@]/g, (c) => entity[c]);
const plain = (x: Prop): x is string => typeof x === "string" && !/["&\n{}<>]/.test(x);

const jsx = (short: boolean): Pick<Way, "tag" | "attribute" | "words"> => ({
  tag: (name) => name,
  attribute: (name, value, constant) =>
    constant ? (short && constant === name ? `{${name}}` : `${name}={${constant}}`) : plain(value) ? `${name}="${value}"` : value === true ? name : `${name}={${literal(value, Infinity)}}`,
  words: braces,
});
/** Words wrapped at a line's length, between two words only: next to a tag, JSX would drop the space a line ends with. */
function wrapped(text: string): string {
  let line = 0;
  return (text.match(/<[^>]*>|\{[^}]*\}|\s+|[^\s<{]+/g) ?? [])
    .map((token, i, all) => {
      const between = /^\s+$/.test(token) && /^[^<{]/.test(all[i + 1] ?? "<") && /[^>}]$/.test(all[i - 1] ?? ">");
      if (between && line + 1 + all[i + 1].length > WIDTH - 12) return (line = 0), "\n";
      line += token.length;
      return token;
    })
    .join("");
}

const ways: Record<Framework, Way> = {
  astro: { ...jsx(false), slot: (name, inside) => ({ child: `<Fragment slot="${name}">${inside}</Fragment>` }) },
  react: { ...jsx(false), slot: (name, inside, plainly) => ({ attribute: plainly ? `${name}="${inside}"` : `${name}={<>${inside}</>}` }) },
  // Svelte drops the space an element starts or ends with.
  svelte: { ...jsx(true), slot: (name, inside) => ({ child: `<svelte:fragment slot="${name}">${inside.replace(/^ | $/g, '{" "}')}</svelte:fragment>` }) },
  vue: {
    tag: (name) => name,
    attribute: (name, value, constant) => {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      return constant ? `:${kebab}="${constant}"` : plain(value) ? `${kebab}="${value}"` : value === true ? kebab : `:${kebab}="${literal(value, Infinity)}"`;
    },
    words: entities,
    slot: (name, inside) => ({ child: `<template #${name}>${inside}</template>` }),
  },
  angular: {
    tag: (name) => `tds${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
    attribute: (name, value, constant) => (constant ? `[${name}]="${constant}"` : plain(value) ? `${name}="${value}"` : `[${name}]="${literal(value, Infinity)}"`),
    words: entities,
    // Angular can't tell a part that a slot is filled: where a part draws something round one, the page says so.
    slot: (name, inside) => ({ attribute: ["command", "comment", "suggestion", "note", "did"].includes(name) ? `[slot${name[0].toUpperCase()}${name.slice(1)}]="true"` : undefined, child: `<ng-container ${name}>${inside}</ng-container>` }),
  },
};

const compiled = (framework: Framework) => framework !== "astro" && framework !== "react";
const fielded = (content: Content | undefined) => content !== undefined && runs(content).some((r) => typeof r !== "string" && "field" in r);

/** The data TypeScript knows by a type of its own, by part and prop. */
export const types: Record<string, { type: string; names: string; from: string }> = {
  "diagram.spec": { type: "DiagramSpec", names: "DiagramSpec", from: "@tasos/diagram" },
  "printout.spec": { type: "PrintoutSpec", names: "PrintoutSpec", from: "@tasos/behaviour" },
  "terminal.turns": { type: "Turn<TerminalReply>[]", names: "TerminalReply, Turn", from: "@tasos/behaviour" },
};

export function usage(part: Part, c: Case, framework: Framework, file: string = part): string {
  const way = ways[framework];
  const name = pascal(part);
  const used = new Set([name]);
  const held = framework === "react" ? "defaultValue" : "value";

  const element = (name: string, attributes: string[], inside: string) => {
    const tag = way.tag(name);
    const closed = inside === "" ? " />" : `>${inside}</${tag}>`;
    const line = `<${[tag, ...attributes].join(" ")}${closed}`;
    if (attributes.length < 2 || line.length <= WIDTH - 8) return line;
    return `<${tag}\n${indent(attributes.join("\n"), 2)}\n${closed.trimStart()}`;
  };
  // A field has a name, as it must on a real page: an attribute of its own, or one of the rest a compiled part takes.
  const named = (label: string): [string, Prop] => (compiled(framework) ? ["attributes", { "aria-label": label }] : ["aria-label", label]);
  // What a part is given: a list or a record goes in a constant of its name, or, when it is long, in a file.
  const constants: string[] = [];
  const files: string[] = [];
  const typeImports: string[] = [];
  // Words with a line break or a quote in them are data too, where an attribute is itself an expression in quotes.
  const inline = (x: Prop) => String(x).length <= WIDTH && typeof x !== "object" && (typeof x !== "string" || plain(x) || (framework !== "vue" && framework !== "angular"));
  const typed = framework === "astro" || framework === "react" || framework === "angular";
  const give = ([prop, value]: [string, Prop]) => {
    const called = prop === "as" && compiled(framework) ? "tag" : prop;
    if (inline(value)) return way.attribute(called, value);
    const text = literal(value);
    const type = typed ? types[`${part}.${prop}`] : undefined;
    const fixed = typed && !type ? " as const" : "";
    if (text.split("\n").length > LINES || text.split("\n").some((l) => l.length > WIDTH)) files.push(prop);
    else if (type) {
      constants.push(`${framework === "angular" ? "" : "const "}${prop}: ${type.type} = ${text};`);
      typeImports.push(`import type { ${type.names} } from "${type.from}";`);
    }
    // As const, in the frameworks whose files are TypeScript here: a kind is then that kind, not any string.
    else constants.push(framework === "angular" ? `${prop} = ${text}${fixed};` : `const ${prop} = ${text}${fixed};`);
    return way.attribute(called, value, prop);
  };
  const draw = (run: Run): string => {
    if (typeof run === "string") return way.words(run);
    if ("href" in run) {
      used.add("Link");
      return element("Link", [way.attribute("href", run.href)], way.words(run.text));
    }
    used.add("TextField");
    const given: [string, Prop][] = [...(run.field === "lines" ? ([["multiline", true], ["lines", [2, 4]]] as [string, Prop][]) : ([["lines", 1]] as [string, Prop][])), ...(c.value === undefined ? [] : ([[held, c.value]] as [string, Prop][])), named(part === "question-picker" ? "Your answer" : "Your question")];
    return element("TextField", given.map(([k, v]) => (k === "attributes" ? give([k, v]) : way.attribute(k, v))), "");
  };
  const content = (x: Content) => runs(x).map(draw).join("");

  const own = c.value !== undefined && ![c.text, ...Object.values(c.slots ?? {})].some(fielded);
  const attributes = [...Object.entries(c.props), ...(part === "text-field" ? [named("Notes")] : []), ...(own ? [[held, c.value!] as [string, Prop]] : [])].map(give);

  const asks = part === "terminal" && c.slots?.instead === undefined;
  if (asks && framework === "react") {
    // The store has the conversation, so what it starts from goes there.
    const turns = attributes.findIndex((a) => a.startsWith("turns="));
    if (turns >= 0) attributes.splice(turns, 1);
    constants.push(`const store = createTerminal({\n${turns >= 0 ? "  turns,\n" : ""}  ask: (line) => ({ text: \`You said \${line}.\` }),\n  lost: { text: "That didn't work. Ask again." },\n});`);
    attributes.unshift("store={store}");
  }

  // A view switch or a filter says what was pressed, and the page keeps it. A filter given none starts with all.
  const keeps = (part === "view-switch" || part === "filter") && framework !== "astro";
  const start = literal(c.props.value ?? "");
  if (keeps) {
    const at = Object.keys(c.props).indexOf("value");
    attributes.splice(at < 0 ? attributes.length : at, at < 0 ? 0 : 1, ...{ react: ["value={value}", "onChange={setValue}"], vue: [':value="value"', '@change="value = $event"'], svelte: ["{value}", "onChange={(next) => (value = next)}"], angular: ['[value]="value()"', '[onChange]="change"'] }[framework]);
    if (framework === "vue") constants.push(`const value = ref(${start});`);
    if (framework === "svelte") constants.push(`let value = $state(${start});`);
    if (framework === "angular") constants.push(`value = signal(${start});\nchange = (next: string) => this.value.set(next);`);
  }

  const children: string[] = [];
  for (const [slot, x] of Object.entries(c.slots ?? {})) {
    const { attribute, child } = way.slot(slot, content(x), typeof x === "string" && plain(x));
    if (attribute) attributes.push(attribute);
    if (child) children.push(child);
  }
  const words = c.text === undefined ? "" : content(c.text);
  const inside = children.length ? `\n${indent([...children, ...(words ? [words] : [])].map(wrapped).join("\n"), 2)}\n` : words.length > 60 ? `\n${indent(wrapped(words), 2)}\n` : words;
  const drawn = element(name, attributes, inside);

  const names = [...used].sort();
  const from = `@tasos/${framework}`;
  const imports = framework === "astro" ? names.map((n) => `import ${n} from "${from}/${n}.astro";`) : [`import { ${names.join(", ")} } from "${from}";`];
  if (asks && framework === "react") imports.unshift('import { createTerminal } from "@tasos/behaviour";');
  imports.unshift(...typeImports);
  if (keeps && framework === "react") imports.unshift('import { useState } from "react";');
  if (keeps && framework === "vue") imports.unshift('import { ref } from "vue";');
  if (files.length) imports.push(`import { ${files.join(", ")} } from "./${file}.js";`);
  const script = [imports.join("\n"), ...constants].join("\n\n");

  switch (framework) {
    case "astro":
      return `---\n${script}\n---\n${drawn}\n${asks ? '\n<script>\n  document.addEventListener("tds:ask", (event) => {\n    const { line, reply } = (event as CustomEvent).detail;\n    reply({ text: `You said ${line}.` });\n  });\n</script>\n' : ""}`;
    case "react":
      if (keeps) return `${script}\n\nexport function Example() {\n  const [value, setValue] = useState(${start});\n  return (\n${indent(drawn, 4)}\n  );\n}\n`;
      return `${script}\n\nexport const Example = () => (\n${indent(drawn, 2)}\n);\n`;
    case "vue":
      return `<script setup>\n${script}\n</script>\n\n<template>\n${indent(drawn, 2)}\n</template>\n`;
    case "svelte":
      return `<script>\n${indent(script, 2)}\n</script>\n\n${drawn}\n`;
    case "angular": {
      const fields = [...files.map((f) => `${f} = ${f};`), ...constants];
      return `import { Component${keeps ? ", signal" : ""} } from "@angular/core";\n${imports.join("\n")}\n\n@Component({\n  selector: "app-example",\n  imports: [${names.join(", ")}],\n  template: \`\n${indent(drawn, 4)}\n  \`,\n})\nexport class Example {${fields.length ? `\n${indent(fields.join("\n\n"), 2)}\n` : ""}}\n`;
    }
  }
}
