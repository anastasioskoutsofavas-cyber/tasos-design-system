// The pages GitHub serves at the website's first address: each sends its visitor to the same page at the new one.

/**
 * A page that moves its visitor on, with whatever follows the address (a Storybook keeps its story there). Without
 * scripts, the browser is sent to the page itself (only then, or it could overtake the script and lose what follows);
 * the link is for anyone neither moves.
 */
export function moved(to) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>This page has moved</title>
<link rel="canonical" href="${to}">
<script>location.replace(${JSON.stringify(to)} + location.search + location.hash)</script>
<noscript><meta http-equiv="refresh" content="0; url=${to}"></noscript>
<meta name="viewport" content="width=device-width">
</head>
<body><p>This page has moved to <a href="${to}">${to}</a>.</p></body>
</html>
`;
}

/** The page for any other address under the old one: the same path at the new address. */
export function missing(oldBase, home) {
  const page = moved(home);
  const script = `<script>location.replace(${JSON.stringify(home)} + (location.pathname.startsWith(${JSON.stringify(oldBase)}) ? location.pathname.slice(${oldBase.length}) : "") + location.search + location.hash)</script>`;
  return page.replace(/<script>.*<\/script>/, () => script);
}

/** Every file GitHub serves, from the website's own pages: "flow/index.html" sends on to ".../flow/". */
export function redirects(pages, home, oldBase) {
  const files = Object.fromEntries(pages.map((p) => [p, moved(home + p.replace(/(^|\/)index\.html$/, "$1"))]));
  return { ...files, "404.html": missing(oldBase, home) };
}
