// Where a printed link goes: a page here, a file here, or out to another site.
import { describe, expect, it } from "vitest";
import { ansiColour, isPage, linkOf } from "../src/index.js";

describe("a printed link", () => {
  it("is a page here when its address ends in a slash, or names a part of such a page", () => {
    for (const page of ["/", "/work/", "/work/garden/", "/work/garden/#how"]) expect(isPage(page), page).toBe(true);
    for (const other of ["/plan.pdf", "/work/garden", "https://example.com/", "http://example.com/a/", "//example.com/", "mailto:a@example.com"])
      expect(isPage(other), other).toBe(false);
  });

  it("goes out to a full address in a new tab, which can't reach back to this one", () => {
    expect(linkOf({ href: "https://example.com/" })).toEqual({
      page: false,
      newTab: true,
      attributes: { href: "https://example.com/", target: "_blank", rel: "noopener noreferrer" },
    });
  });

  it("opens a page of its own here in a new tab too, when it says so", () => {
    expect(linkOf({ href: "/build/", newTab: true })).toEqual({
      page: false,
      newTab: true,
      attributes: { href: "/build/", target: "_blank", rel: "noopener" },
    });
  });

  it("leaves a file to the browser, saved when it says so", () => {
    expect(linkOf({ href: "/plan.pdf" })).toEqual({ page: false, newTab: false, attributes: { href: "/plan.pdf" } });
    expect(linkOf({ href: "/plan.pdf", download: true }).attributes).toEqual({ href: "/plan.pdf", download: true });
  });

  it("is the site's own link for a page here", () => {
    expect(linkOf({ href: "/work/#how" })).toEqual({ page: true, newTab: false, attributes: { href: "/work/#how" } });
  });

  it("never draws an address that would run a script as a link that does", () => {
    for (const href of ["javascript:alert(1)", " JavaScript:alert(1)", "java\nscript:alert(1)", "data:text/html,x"])
      expect(linkOf({ href }).attributes, href).toEqual({});
  });
});

describe("addresses and names made to mislead", () => {
  it.each(["/\\evil.example/", "\\\\evil.example/", "/\t/evil.example/"])("%j is another site, as a browser reads it, never a page here", (href) => {
    expect(isPage(href)).toBe(false);
    expect(linkOf({ href })).toMatchObject({ page: false, newTab: true, attributes: { rel: "noopener noreferrer" } });
  });

  it("gives a colour by its name, and nothing for a name that would add styles", () => {
    expect(ansiColour("green")).toBe("var(--ansi-green)");
    expect(ansiColour("red);position:fixed;inset:0;x:(")).toBeUndefined();
  });
});
