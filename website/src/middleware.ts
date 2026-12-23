// Every link to a Storybook opens in a new tab. A Storybook has no way back to the website, so whoever followed one in
// the same tab lost their place. One rule over the finished page, so it holds for the bar, the footer, a part's status
// line, and any link written later. Screen readers are told, as on the portfolio.
import { defineMiddleware } from "astro:middleware";

const LINK = /<a ((?:[^>]*? )?href="[^"]*\/storybook\/[^"]*"[^>]*)>([\s\S]*?)<\/a\s*>/g;

export const onRequest = defineMiddleware(async (_, next) => {
  const page = await next();
  if (!page.headers.get("content-type")?.includes("text/html")) return page;
  const html = (await page.text()).replace(LINK, '<a $1 target="_blank" rel="noopener">$2<span class="visually-hidden"> (opens in a new tab)</span></a>');
  return new Response(html, page);
});
