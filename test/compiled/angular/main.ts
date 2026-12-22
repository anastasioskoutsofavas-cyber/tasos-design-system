import "@tasos/angular/styles.css";
import "@tasos/cases/frame.css";
import { asked } from "../asked.js";
import { angularApp, drawOne } from "./draw.js";

const app = await angularApp();
const drawings = asked().map((one) => {
  const { holder, made } = drawOne(app, one);
  document.getElementById("root")!.append(holder);
  return made;
});
app.tick();
window.drawn = {
  set(at, props) {
    for (const [input, x] of Object.entries(props)) drawings[at].setInput(input, x);
    app.tick();
  },
  remove: () => drawings.forEach((made) => made.destroy()),
};
