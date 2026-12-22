import "@tasos/cases/frame.css";
import "@tasos/svelte/styles.css";
import { mount, unmount } from "svelte";
import { asked } from "../asked.js";
import One from "./One.svelte";

const drawings = asked().map((one) => {
  let now = $state.raw(one.props);
  return {
    app: mount(One, { target: document.getElementById("root")!, props: { one, given: () => now } }),
    set: (props: Record<string, unknown>) => (now = { ...now, ...props }),
  };
});
window.drawn = {
  set: (at, props) => void drawings[at].set(props),
  remove: () => drawings.forEach(({ app }) => void unmount(app)),
};
