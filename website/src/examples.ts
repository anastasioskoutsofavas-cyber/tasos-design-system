// Every example on the website, as a file its framework builds: the code a page shows is the code it runs. A page for
// each part in each framework that has it imports its own examples and nothing else, so it loads one framework at most.
import { cases, frameOf, type Case, type Part } from "@tasos/cases";
import { system, type Framework } from "./system.js";
import { types, usage } from "./usage.js";

/** The parts that do something once drawn. The rest are drawn on the server and send no framework. */
export const interactive: readonly Part[] = ["theme-switch", "view-switch", "question-picker", "path-title", "status", "nav", "window", "terminal", "word-portrait"];

/** A window places itself against the screen, so each of its examples is a page of its own, shown in a frame. */
export const alone = (part: Part) => part === "window";

export interface Example {
  name: string;
  /** What the page calls it: "row-long" is "row, long". */
  title: string;
  shown: Case;
  code: string;
}

/** The cases worth a visitor's look: the pointer, the keyboard and the moon show the states and the dark ones. */
export function examples(part: Part, framework: Framework): Example[] {
  const worth = (cases[part] as Case[]).filter((c) => c.state === undefined && c.theme !== "dark");
  return worth.map((made) => {
    // The cases' made-up pages are no pages of this site: an address becomes a place on this page.
    const c: Case = { ...made, props: JSON.parse(JSON.stringify(made.props), (_, value) => (typeof value === "string" && /^\/[\w./#-]*$/.test(value) ? `#${value.replaceAll(/^\/|\/$/g, "")}` : value)) };
    // Two questions on one page need a name each.
    const shown = typeof c.props.name === "string" && worth.length > 1 ? { ...c, props: { ...c.props, name: `${c.props.name}-${c.name}` } } : c;
    return { name: c.name, title: c.name.replaceAll("-", ", "), shown, code: usage(part, shown, framework) };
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
        const data = x.code.match(/import \{ ([^}]+) \} from "\.\/([\w-]+)\.js"/);
        // A file of data is named by its part: where two examples have different data, each has its own.
        if (data) {
          const own = `${x.name}.data`;
          files[`${at}/${x.name}.${ending[framework]}`] = x.code.replace(`./${data[2]}.js`, `./${own}.js`);
          files[`${at}/${own}.${framework === "vue" || framework === "svelte" ? "js" : "ts"}`] = data[1].split(", ").map((name) => written(part, name, JSON.stringify(x.shown.props[name]), framework)).join("");
        }
        if (alone(part)) {
          files[`${at}/${x.name}.page.astro`] = `---\nimport Alone from "../../../layouts/Alone.astro";\n${styles}${load(i)}\n---\n<Alone title="${x.title}">${draw(i)}</Alone>\n`;
          routes.push({ pattern: `/${part}/${framework}/${x.name}/`, file: `${at}/${x.name}.page.astro` });
        }
      });
      const inside = alone(part) ? "" : `\n${list.map((x, i) => `  <Fragment slot="${x.name}">${draw(i)}</Fragment>`).join("\n")}\n`;
      files[`${at}/page.astro`] = `---\nimport PartPage from "../../../layouts/PartPage.astro";\n${styles}${alone(part) ? "" : list.map((_, i) => load(i)).join("\n")}\n---\n<PartPage part="${part}" framework="${framework}">${inside}</PartPage>\n`;
      routes.push({ pattern: address, file: `${at}/page.astro` });
    }
  }
  return { files, routes };
}
