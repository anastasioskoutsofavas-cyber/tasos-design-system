import type { tokens } from "@tasos/tokens";

/** A run of words in a printed line. */
export type Bit =
  | string
  /** A kind of work, one of the tokens' (`website`, `product`…): its word, in its colour. */
  | { type: string }
  /** One of the terminal's colours: its name, in the shade the ground takes. */
  | { ansi: string }
  | { muted: string }
  | { strong: string }
  | { code: string }
  /** One of the terminal's glyphs, by its name: drawn, not read. */
  | { glyph: keyof typeof tokens.claude.glyph }
  /** A link: to a page here, a file here, or (a full address) out, in a new tab. */
  | { link: string; href: string }
  /** A name that acts: picked, it asks for the page at `show` to be printed. */
  | { show: string; label: string };

/** A link on a line of its own. `newTab`: a page here that stands on its own. `download`: a file to save. */
export type LinkLine = { label: string; href: string; newTab?: true; download?: true };

/** A part of a printout. `tight`: it follows the part before it with no space between. */
export type Block =
  | { h: string }
  /** A heading within a heading's part. */
  | { h3: string }
  | { p: readonly Bit[]; tight?: true }
  /** A list; `kind`, the colour its dashes take when it isn't the printout's own. */
  | { ul: readonly (readonly Bit[])[]; kind?: string; tight?: true }
  | { ol: readonly (readonly Bit[])[] }
  | { dl: readonly (readonly [term: string, value: string])[] }
  | { links: readonly LinkLine[] };

/** A page printed as terminal text: its address, its title, the line under it, and its parts. */
export type PrintoutSpec = {
  page: string;
  title: string;
  /** The kind of work it is, whose colour its dot and dashes take. */
  kind?: string;
  sub: readonly Bit[];
  body: readonly Block[];
};

/** An address as a browser reads it: it skips spaces and control characters at the ends and within, and turns \ into /. */
// eslint-disable-next-line no-control-regex
const read = (href: string) => href.replace(/[\u0000-\u0020]/g, "").replaceAll("\\", "/");

/** The colour a terminal colour's name stands for; none for a name that isn't one, which could carry styles of its own. */
export const ansiColour = (name: string): string | undefined => (/^[\w-]+$/.test(name) ? `var(--ansi-${name})` : undefined);

/** Whether an address is a page here: it ends in a slash, or names a part of a page that does. */
export const isPage = (href: string): boolean => /^\/(?!\/)([^#?]*\/)?(#[\w-]+)?$/.test(read(href));

/** An address a link may have: one here, or a kind of address that opens and never runs. */
function safe(href: string): boolean {
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(read(href))?.[1].toLowerCase();
  return scheme === undefined || ["http", "https", "mailto", "tel"].includes(scheme);
}

/**
 * How a printed link is drawn: whether it is a page here, for the site's own link, whether it opens a new tab, which
 * its words then say, and its anchor's attributes.
 */
export function linkOf({ href, newTab, download }: Omit<LinkLine, "label">): {
  page: boolean;
  newTab: boolean;
  attributes: { href?: string; target?: "_blank"; rel?: string; download?: true };
} {
  if (!safe(href)) return { page: false, newTab: false, attributes: {} };
  const out = /^(https?:)?\/\//i.test(read(href));
  if (newTab || out) {
    const rel = out ? "noopener noreferrer" : "noopener";
    return { page: false, newTab: true, attributes: { href, target: "_blank", rel } };
  }
  if (download) return { page: false, newTab: false, attributes: { href, download } };
  return { page: isPage(href), newTab: false, attributes: { href } };
}
