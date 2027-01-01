// Every example on the website, as a file its framework builds: the code a page shows is the code it runs. A page for
// each part in each framework that has it imports its own examples and nothing else, so it loads one framework at most.
import { BASE } from "../address.js";
import readme from "../../README.md?raw";
import { cases, frameOf, type Case, type Part } from "@tasos/cases";
import { pascal } from "@tasos/mitosis/parts";
import { system, type Framework } from "./system.js";
import { titles } from "./titles.js";
import { types, usage } from "./usage.js";

/** The parts that do something once drawn. The rest are drawn on the server and send no framework. */
export const interactive: readonly Part[] = ["theme-switch", "view-switch", "filter", "work-table", "question-picker", "path-title", "status", "nav", "window", "terminal", "word-portrait"];

/** A window places itself against the screen, so each of its examples is a page of its own, shown in a frame. */
export const alone = (part: Part) => part === "window";

export interface Example {
  name: string;
  /** What the page calls it (titles.ts). */
  title: string;
  /** What the code can't show. */
  note?: string;
  shown: Case;
  code: string;
  /** Its long data, in a file of its own beside it. */
  data?: { file: string; names: string[] };
}

/** The cases' made-up pages, as pages this site has. */
const PAGES: Record<string, string> = { "/notes/": "tokens/", "/lists/": "work-list/", "/garden/": "diagram/", "/garden/model/": "window/", "/plans/": "flow/", "/shed/": "nav/" };

/** A case's props for this site: its links lead somewhere, and it offers no file, since there is none. */
const here = (props: Case["props"]): Case["props"] =>
  JSON.parse(JSON.stringify(props), (_, value) => {
    if (Array.isArray(value)) return value.filter((x) => !x?.download);
    const [page, place] = typeof value === "string" ? value.split("#") : [];
    return page && PAGES[page] ? `${BASE}${PAGES[page]}${place ? "#made-of" : ""}` : value;
  });

/** The command that installs a framework's packages: the README's own, so the two can't differ. */
export function install(framework: Framework): string {
  const command = [...readme.matchAll(/^ *```sh\n([\s\S]*?)\n *```$/gm)].map(([, text]) => text.replace(/^ {3}(?=npm| )/gm, "")).find((text) => new RegExp(`/tasos-${framework}-[\\d.]+\\.tgz$`).test(text));
  if (!command) throw new Error(`The README has no command that installs @tasos/${framework}`);
  return command;
}

/** What an app loads once, before any of a framework's parts. */
export function setup(framework: Framework): string {
  if (framework === "angular") return '/* src/styles.css */\n@import "@tasos/tokens/tokens.css";\n@import "@tasos/angular/styles.css";\n';
  return `import "@tasos/tokens/tokens.css";\n${framework === "vue" || framework === "svelte" ? `import "@tasos/${framework}/styles.css";\n` : ""}`;
}

/** The cases worth a visitor's look: the pointer, the keyboard and the moon show the states and the dark ones. */
export function examples(part: Part, framework: Framework): Example[] {
  const worth = (cases[part] as Case[]).filter((c) => c.state === undefined && c.theme !== "dark");
  return worth.map((made) => {
    const c: Case = { ...made, props: here(made.props) };
    // Two questions on one page need a name each.
    const shown = typeof c.props.name === "string" && worth.length > 1 ? { ...c, props: { ...c.props, name: `${c.props.name}-${c.name}` } } : c;
    const file = `${c.name}-data`;
    const code = usage(part, shown, framework, file);
    const names = /import \{ ([^}]+) \} from "\.\/[\w-]+\.js"/.exec(code)?.[1].split(", ");
    return { name: c.name, ...titles[`${part}/${c.name}`], shown, code, ...(names ? { data: { file, names } } : {}) };
  });
}

const ending: Record<Framework, string> = { astro: "astro", react: "tsx", vue: "vue", svelte: "svelte", angular: "ts" };

export interface Made {
  files: Record<string, string>;
  routes: { pattern: string; file: string }[];
}

/** A constant in a file of its own, typed as the example's own constants are. */
function written(part: Part, name: string, value: string, framework: Framework): string {
  if (framework === "vue" || framework === "svelte") return `export const ${name} = ${value};\n`;
  const type = types[`${part}.${name}`];
  return type ? `import type { ${type.names} } from "${type.from}";\nexport const ${name}: ${type.type} = ${value};\n` : `export const ${name} = ${value} as const;\n`;
}

/** Every file, by its path under src/examples, and the address of each that is a page. */
export function made(): Made {
  const files: Record<string, string> = {};
  const routes: Made["routes"] = [];
  for (const { part, frameworks } of system) {
    for (const framework of frameworks) {
      const at = `${part}/${framework}`;
      const list = examples(part, framework);
      const address = framework === "astro" ? `/${part}/` : `/${part}/${framework}/`;
      const go = interactive.includes(part) && framework !== "astro" ? (alone(part) ? " client:load" : " client:visible") : "";
      const load = (i: number) => {
        const from = `"./${list[i].name}.${ending[framework]}"`;
        return framework === "react" || framework === "angular" ? `import { Example as Example${i} } from ${from.replace(/\.ts"$/, '"')};` : `import Example${i} from ${from};`;
      };
      const styles = framework === "astro" || framework === "react" ? "" : `import "@tasos/${framework}/styles.css";\n`;
      const draw = (i: number) => {
        const { tag, attributes } = frameOf(part, list[i].shown);
        const held = Object.entries(attributes).map(([k, v]) => ` ${k}="${v}"`).join("");
        return `<${tag}${alone(part) ? "" : held}><Example${i}${go} /></${tag}>`;
      };

      list.forEach((x, i) => {
        files[`${at}/${x.name}.${ending[framework]}`] = x.code;
        if (x.data) files[`${at}/${x.data.file}.${framework === "vue" || framework === "svelte" ? "js" : "ts"}`] = x.data.names.map((name) => written(part, name, JSON.stringify(x.shown.props[name]), framework)).join("\n");
        if (alone(part)) {
          files[`${at}/${x.name}.page.astro`] = `---\nimport Alone from "../../../layouts/Alone.astro";\n${styles}${load(i)}\n---\n<Alone title="${pascal(part)}: ${x.title.toLowerCase()}">${draw(i)}</Alone>\n`;
          routes.push({ pattern: `/${part}/${framework}/${x.name}/`, file: `${at}/${x.name}.page.astro` });
        }
      });
      const inside = alone(part) ? "" : `\n${list.map((x, i) => `  <Fragment slot="${x.name}">${draw(i)}</Fragment>`).join("\n")}\n`;
      files[`${at}/page.astro`] = `---\nimport PartPage from "../../../layouts/PartPage.astro";\n${styles}${alone(part) ? "" : list.map((_, i) => load(i)).join("\n")}\n---\n<PartPage part="${part}" framework="${framework}">${inside}</PartPage>\n`;
      routes.push({ pattern: address, file: `${at}/page.astro` });
    }
  }
  // What was made, for the browser tests.
  files["made.json"] = JSON.stringify(system.map(({ part, frameworks }) => ({ part, frameworks, interactive: interactive.includes(part), alone: alone(part) })));
  return { files, routes };
}
