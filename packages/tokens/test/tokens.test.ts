import { describe, expect, it } from "vitest";
import { tokens, tokensToCss } from "../src/index.js";
import { contrast } from "./contrast.js";

// Moved from the portfolio's own token tests, assertions unchanged. The ones about its dark panel, its flipped
// window and the hero window's title stay there.

describe("tokens", () => {
  // The owner: cyan, picked from Claude Code's menu, is the main colour in place of the blue. Its dark shade is the
  // one they picked; the light one is a darker teal, which keeps 4.5:1 on the grey cards as well as on white.
  it("is black and white, with cyan as the one action colour", () => {
    expect(tokens.color.ink).toBe("#000000");
    expect(tokens.color.paper).toBe("#ffffff");
    expect(tokens.color.desk).toBe("#ececec");
    expect(tokens.color.action).toBe("#1d7374");
    expect(tokens.dark.action).toBe("#61d4d5");
    expect(contrast(tokens.color.action, tokens.color.paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokens.dark.action, tokens.dark.paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokens.dark.action, tokens.dark.editor)).toBeGreaterThanOrEqual(4.5);
  });

  it("has one size for every word and its double for titles, and nothing more", () => {
    // The middle ground the owner asked for: between the window's 12px, which the home's list used, and the 16px and
    // more of the inner pages. A page's title is a double-height line, as a terminal draws big letters.
    expect([tokens.type.body.size, tokens.type.body.line]).toEqual([14, 22]);
    expect(tokens.type.display.map((s) => [s.minWidth, s.size, s.line])).toEqual([[0, 2 * 14, 2 * 22]]);
    // The hero is the window on the desk, at the window's own type: no zoomed steps, which no page drew.
    expect(Object.keys(tokens.type).sort()).toEqual(["body", "display"]);
    // The window keeps its own, smaller type: the terminal on the desk is not the page.
    expect([tokens.terminal.window.size, tokens.terminal.window.line]).toEqual([12, 18]);
    // A phone zooms into a field set under 16px, so on a touch screen the window's field is set at 16px and drawn at
    // this scale, its own 12px.
    expect(tokensToCss(tokens)).toContain("--win-field-scale:0.75;");
    // The page's fields are drawn at its 14px the same way: set at 16px on a touch screen, scaled by 14/16.
    expect(tokensToCss(tokens)).toContain("--field-scale:0.875;");
  });

  it("describes the terminal window the site sits in", () => {
    expect(tokens.terminal.wideFrom).toBe(768);
    expect(tokens.terminal.phone).toEqual({ inset: 0, radius: 0, border: 0 });
    expect(tokens.terminal.wide).toEqual({ inset: 16, radius: 10, border: 1 });
    expect(tokens.terminal.prompt).toBe("~ %");
    expect(tokens.hero.max).toBe(840);
  });

  it("has one font, JetBrains Mono, in the three weights the site draws, and the diagram geometry", () => {
    expect(tokens.font.mono).toBe('"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace');
    // The light is the portrait's in dark mode, and nothing else's.
    // The portrait's letters in dark mode, every word, names and headings: no page sets a word in 500 or 800.
    expect(tokens.weight).toEqual({ light: 300, regular: 400, bold: 700 });
    expect(tokens.diagram).toEqual({
      width: 960,
      lane: 96,
      pad: 24,
      box: 60,
      tags: 20,
      line: 1.5,
      hairline: 1,
      dash: "5 4",
      radius: 6,
      arrow: 8,
      labelSize: 11,
      labelLine: 16,
      chipLine: 20,
    });
  });

  it("has a grey for second lines that passes on white", () => {
    expect(tokens.color.muted).toBe("#666666");
    expect(contrast(tokens.color.muted, tokens.color.paper)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps a drawn window's close, minimise and zoom colours apart from the brand colours", () => {
    expect(tokens.window).toEqual({ close: "#ff5f57", minimise: "#febc2e", zoom: "#28c840" });
    expect(Object.values(tokens.color)).not.toContain("#ff5f57");
  });

  it("times what moves and how long words stay, in ms, on one easing", () => {
    expect(tokens.motion).toEqual({ page: 240, ease: "cubic-bezier(0.2, 0, 0, 1)", flash: 220, kick: 140, beat: 900, message: 2600, rest: 5000 });
  });
});

describe("tokensToCss", () => {
  const css = tokensToCss(tokens);

  it("writes every colour as a custom property on :root", () => {
    expect(css).toMatch(/^:root\{/);
    expect(css).toContain("--color-ink:#000000;");
    expect(css).toContain("--color-paper:#ffffff;");
    expect(css).toContain("--color-action:#1d7374;");
  });

  it("writes motion as custom properties", () => {
    expect(css).toContain("--motion-page:240ms;--motion-ease:cubic-bezier(0.2, 0, 0, 1);");
    expect(css).toContain("--motion-flash:220ms;--motion-kick:140ms;--motion-beat:900ms;--motion-message:2600ms;--motion-rest:5000ms;");
  });

  it("takes every move to 0ms under reduced motion, and leaves a fade and the time to read as they are", () => {
    const still = css.match(/@media \(prefers-reduced-motion:reduce\)\{:root\{([^}]*)\}\}/)![1];
    expect(still).toBe("--motion-page:0ms;--motion-kick:0ms;--motion-rest:0ms;");
  });

  it("writes space, radius and weight tokens", () => {
    expect(css).toContain("--space-4:1rem;");
    expect(css).toContain("--radius-pill:24px;");
    expect(css).toContain("--weight-regular:400;");
    expect(css).toContain("--weight-bold:700;");
    expect(css).not.toMatch(/--weight-(medium|heavy)/);
  });

  it("puts the phone window on :root, the wider steps in min-width media queries, in order", () => {
    expect(css).toContain("--type-body-size:14px;--type-body-line:22px;");
    expect(css).toContain("--type-display-size:28px;--type-display-line:44px;");
    expect(css).not.toContain("--type-hero");
    expect(css).toContain("--term-inset:0px;--term-radius:0px;--term-border:0px;");
    const queries = [...css.matchAll(/@media \(min-width:(\d+)px\)\{:root\{([^}]*)\}\}/g)];
    expect(queries.map((q) => Number(q[1]))).toEqual([768, 1280, 1440, 1920]);
    expect(queries[0][2]).toContain("--term-inset:16px;--term-radius:10px;--term-border:1px;");
    expect(queries[3][2]).toContain("--cards-columns:8;");
  });

  it("puts the wider page gutters in the matching media queries", () => {
    const at1440 = css.match(/@media \(min-width:1440px\)\{:root\{([^}]*)\}\}/)?.[1] ?? "";
    expect(at1440).toContain("--gutter-start:84px;--gutter-end:84px;");
  });

  // The owner: the cards weren't centred. Every page's content sits in the middle of the window, at every width:
  // the same room before it as after it.
  it("gives every page the same gutter on both sides, at every width", () => {
    for (const g of tokens.gutter) expect(g.end, `from ${g.minWidth}px`).toBe(g.start);
  });

  it("lays the work out as cards in 2, 4, 6, 7 or 8 columns, at the page's own breakpoints", () => {
    const columns = (rule: string) => rule.match(/--cards-columns:(\d+);/)?.[1];
    expect(columns(css.match(/^:root\{([^}]*)\}/)?.[1] ?? "")).toBe("2");
    const at = (width: number) => css.match(new RegExp(`@media \\(min-width:${width}px\\)\\{:root\\{([^}]*)\\}\\}`))?.[1] ?? "";
    expect([768, 1280, 1440, 1920].map((width) => columns(at(width)))).toEqual(["4", "6", "7", "8"]);
  });

  it("writes the mono font and the diagram values, lengths in px", () => {
    expect(css).toContain(`--font-mono:${tokens.font.mono};`);
    for (const decl of ["--diagram-width:960px;", "--diagram-lane:96px;", "--diagram-pad:24px;", "--diagram-box:60px;", "--diagram-tags:20px;", "--diagram-line:1.5px;", "--diagram-hairline:1px;", "--diagram-dash:5 4;", "--diagram-radius:6px;", "--diagram-arrow:8px;"]) {
      expect(css).toContain(decl);
    }
  });

  it("writes the diagram's small type as tokens: tags, kinds, labels and lane names, and a chip's line", () => {
    expect(css).toContain("--diagram-label-size:11px;");
    expect(css).toContain("--diagram-label-line:16px;");
    expect(css).toContain("--diagram-chip-line:20px;");
  });

  it("writes the window colours", () => {
    expect(css).toContain("--window-close:#ff5f57;--window-minimise:#febc2e;--window-zoom:#28c840;");
  });

});

describe("dark mode, and Claude Code's colours and glyphs", () => {
  it("has Claude Code's colours, each readable: the light shade on white, the dark one on the window and the pane in both modes", () => {
    expect(Object.keys(tokens.ansi)).toEqual(["purple", "green", "yellow", "cyan", "pink", "red", "blue", "orange"]);
    for (const [name, c] of Object.entries(tokens.ansi)) {
      expect(contrast(c.light, tokens.color.paper), `${name} on white`).toBeGreaterThanOrEqual(4.5);
      for (const bg of [tokens.color.editor, tokens.dark.paper, tokens.dark.editor]) {
        expect(contrast(c.dark, bg), `${name} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("gives each project type one of those colours, branding included", () => {
    expect(tokens.kind).toEqual({
      "ai-pipeline": "purple",
      product: "green",
      "design-system": "yellow",
      website: "blue",
      branding: "pink",
      award: "orange",
    });
  });

  // A type's colour never looks like a link: websites, which wore cyan, wear the blue the links wore before it.
  it("dresses no project type in the action colour, in either mode", () => {
    expect(tokens.ansi.blue).toEqual({ light: "#2529d8", dark: "#8e90ff" });
    for (const [type, name] of Object.entries(tokens.kind)) {
      expect(tokens.ansi[name].light, `${type}, light`).not.toBe(tokens.color.action);
      expect(tokens.ansi[name].dark, `${type}, dark`).not.toBe(tokens.dark.action);
    }
  });

  it("has Claude Code's glyphs: the message dot, the status star, the prompt, the result hook, done and failed", () => {
    expect(tokens.claude.glyph).toEqual({ message: "●", status: "✶", prompt: "❯", result: "└", done: "✓", fail: "✗" });
  });

  it("keeps text and grey readable in dark mode, on the window and the pane", () => {
    for (const bg of [tokens.dark.paper, tokens.dark.editor]) {
      expect(contrast(tokens.dark.ink, bg)).toBeGreaterThanOrEqual(7);
      expect(contrast(tokens.dark.muted, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("writes the colours, the types and the glyphs as custom properties, with the dark shades for the dark pane", () => {
    const css = tokensToCss(tokens);
    for (const [name, c] of Object.entries(tokens.ansi)) {
      expect(css).toContain(`--ansi-${name}:${c.light};`);
      expect(css).toContain(`--ansi-${name}-on-dark:${c.dark};`);
    }
    for (const [type, name] of Object.entries(tokens.kind)) {
      expect(css).toContain(`--kind-${type}:${tokens.ansi[name].light};`);
      expect(css).toContain(`--kind-${type}-on-dark:${tokens.ansi[name].dark};`);
    }
    for (const [k, g] of Object.entries(tokens.claude.glyph)) expect(css).toContain(`--glyph-${k}:"${g}";`);
  });

  it("prints the dark mode in the light face: paper is white, whatever the screen wears", () => {
    const rule = tokensToCss(tokens).match(/@media print\{:root\[data-theme="dark"\]\{([^}]*)\}\}/)?.[1] ?? "";
    expect(rule).toContain("color-scheme:light;");
    for (const k of Object.keys(tokens.dark)) {
      const light = tokens.color[k as keyof typeof tokens.color];
      expect(light, k).toBeDefined();
      expect(rule).toContain(`--color-${k}:${light};`);
    }
    for (const [name, c] of Object.entries(tokens.ansi)) expect(rule).toContain(`--ansi-${name}:${c.light};`);
    for (const [type, name] of Object.entries(tokens.kind)) expect(rule).toContain(`--kind-${type}:${tokens.ansi[name].light};`);
  });

  it("keeps the window readable in its dark face: text, grey, action and Claude Code's colours", () => {
    const bg = tokens.terminal.window.dark.bg;
    for (const fg of [tokens.color["editor-text"], tokens.color["editor-gutter"], tokens.dark.action, ...Object.values(tokens.ansi).map((c) => c.dark)]) {
      expect(contrast(fg, bg), fg).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("writes the dark colours for the dark theme the visitor switches on: light until then, never the system's", () => {
    const css = tokensToCss(tokens);
    expect(css).toContain(":root{color-scheme:light;");
    expect(css).not.toContain("prefers-color-scheme");
    const dark = css.match(/:root\[data-theme="dark"\]\{color-scheme:dark;([^}]*)\}/)?.[1] ?? "";
    expect(dark).toContain("--color-paper:#181818;");
    expect(dark).toContain("--color-action:#61d4d5;");
    expect(dark).toContain(`--ansi-green:${tokens.ansi.green.dark};`);
    expect(dark).toContain(`--kind-product:${tokens.ansi.green.dark};`);
  });

});
