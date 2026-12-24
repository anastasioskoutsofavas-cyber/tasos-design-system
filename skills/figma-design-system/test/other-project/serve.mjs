// Fern's examples at the addresses a Storybook has them at: index.json, and each story in iframe.html. Run alone, it
// stays up at the address its settings name: node serve.mjs
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button, Card } from "./src/parts.mjs";

const css = (/** @type {string} */ name) => readFileSync(new URL(`./src/${name}.css`, import.meta.url), "utf8");

/** @type {Record<string, import("react").ReactElement>} */
const stories = {
  "forms-button--small": h(Button, { children: "Save" }),
  "forms-button--large": h(Button, { size: "large", children: "Save" }),
  "surfaces-card--with-a-button": h(Card, { title: "Water the ferns", children: h(Button, { children: "Save" }) }),
};

/** The font comes with Storybook, so Fern keeps no copy of it. */
const FONTS = new URL("assets/browser/", import.meta.resolve("storybook/package.json"));
const faces = Object.entries({ 400: "regular", 700: "bold" }).map(([weight, name]) => `@font-face{font-family:"Nunito Sans";font-weight:${weight};src:url("/nunito-sans-${name}.woff2")}`).join("");

/**
 * @param {{ port?: number, fonts?: boolean, tokens?: (css: string) => string }} [how] `port`: any free one when it is left out;
 *   `fonts`: whether the page loads the font it names; `tokens`: what to make of Fern's tokens
 * @returns {Promise<{ address: string, close: () => void }>}
 */
export function serve({ port = 0, fonts = true, tokens = (css) => css } = {}) {
  const server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost");
    if (pathname === "/index.json") {
      const entries = Object.fromEntries(Object.keys(stories).map((id) => [id, { id, type: "story" }]));
      return void response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ v: 5, entries }));
    }
    if (/^\/nunito-sans-(regular|bold)\.woff2$/.test(pathname)) return void response.writeHead(200, { "content-type": "font/woff2" }).end(readFileSync(new URL(`.${pathname}`, FONTS)));
    const story = pathname === "/iframe.html" && stories[searchParams.get("id") ?? ""];
    if (!story) return void response.writeHead(404).end();
    response.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Fern</title><style>${fonts ? faces : ""}${tokens(css("tokens"))}${css("parts")}</style><div id="storybook-root">${renderToStaticMarkup(story)}</div></html>`);
  });
  return new Promise((done) =>
    server.listen(port, "127.0.0.1", () => {
      const at = /** @type {import("node:net").AddressInfo} */ (server.address());
      done({ address: `http://127.0.0.1:${at.port}/`, close: () => (server.closeAllConnections(), void server.close()) });
    }),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(`Fern's examples: ${(await serve({ port: Number(process.argv[2] ?? 6116) })).address}`);
