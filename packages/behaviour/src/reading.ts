/**
 * less's place in the page, from how far it is scrolled (`top`), the window's height (`view`) and the page's
 * (`height`): null at the top, where the title says the shell again; then how far the bottom of the screen has come
 * through the page, as less counts it ("42%", at most 99% short of the end); "(END)" at the end. A page that fits the
 * window has nothing to read through, so it says nothing either.
 */
export function lessStatus(top: number, view: number, height: number): string | null {
  if (height - view <= 1 || top <= 0) return null;
  // A pixel's grace: a zoomed browser can stop a fraction short of the end.
  if (top + view >= height - 1) return "(END)";
  return `${Math.min(99, Math.floor(((top + view) / height) * 100))}%`;
}

/**
 * Follows how far you've read while `title` is drawn, and tells `show` (lessStatus's words) as it changes: as you
 * scroll, and as the window or the page changes size (a page grows as its pictures come in). It reads at most once a
 * frame. While the title isn't drawn (a phone's bar hides it, say), it listens only to the title's own size, so it
 * costs that page nothing. Returns the function that lets go of everything, a read already asked for included.
 */
export function watchReading(title: Element, show: (status: string | null) => void): () => void {
  let drawn = false;
  let following = false;
  let frame = 0;
  const page = new ResizeObserver(() => soon());
  const follow = (yes: boolean) => {
    if (yes === following) return;
    following = yes;
    if (yes) {
      window.addEventListener("scroll", soon, { passive: true });
      window.addEventListener("resize", soon);
      page.observe(document.body);
    } else {
      window.removeEventListener("scroll", soon);
      window.removeEventListener("resize", soon);
      page.disconnect();
    }
  };
  // Once a frame: start or stop following as the title is drawn or not, then read if it is.
  const read = () => {
    frame = 0;
    follow(drawn);
    if (following) show(lessStatus(window.scrollY, window.innerHeight, document.documentElement.scrollHeight));
  };
  function soon() {
    if (!frame) frame = requestAnimationFrame(read);
  }
  // Drawn is having a size: a title hidden, or in a hidden part of the page, has none. The answer waits for the next
  // frame: watching the page's body from inside the browser's size watching would leave it unreported that frame, and
  // the browser reports that as an error.
  const own = new ResizeObserver((entries) => {
    const box = entries[entries.length - 1]!.contentRect;
    drawn = box.width > 0 || box.height > 0;
    soon();
  });
  own.observe(title);
  return () => {
    own.disconnect();
    follow(false);
    cancelAnimationFrame(frame);
    frame = 0;
  };
}
