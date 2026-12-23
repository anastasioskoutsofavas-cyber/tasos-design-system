/**
 * What each Storybook adds to its own page. A server may let a browser keep `iframe.html`, the page that draws the
 * stories, for days: its name never changes, whatever is in it. So each time a Storybook opens it asks whether there is
 * a newer one, and the browser keeps that instead.
 */
export const fresh = (head = "") => `${head}<script>fetch("iframe.html", { cache: "no-cache" }).catch(() => {});</script>`;
