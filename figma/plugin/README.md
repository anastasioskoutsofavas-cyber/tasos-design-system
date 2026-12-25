# Design system from code, a Figma plugin

It draws a design system in Figma from a kit: real variables, text styles, components, variants, properties and slots, each part built from copies of smaller ones. The kit comes from your code, made by the [figma-design-system skill](https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/tree/main/skills/figma-design-system).

## What it needs

- Node 26, to build it once
- A kit: a folder with `kit.json` and `pictures`
- A free Figma account and the Figma desktop app
- The fonts your design system uses. If Figma can't find one, the plugin says which and draws nothing, rather than use another

## Five steps

1. Build it, once: download [the repository](https://github.com/anastasioskoutsofavas-cyber/tasos-design-system), then run `npm install` and `npm run figma:build` in it. This folder can't be built by itself: it shares the kit's format with the skill.
2. In the Figma desktop app, open a new, empty design file. In the menu, choose Plugins, Development, Import plugin from manifest, and pick `manifest.json` in this folder. You do this once too.
3. Run it: Plugins, Development, Design system from code. Choose the kit's folder. The button in the file window may say Upload; the files only go to the plugin's own window.
4. Read what it will do, then press Draw.
5. Press Check, which lists every value that isn't tied to a variable and why. Then press Compare, which measures each part and shows it beside its picture from the code.

## Drawing again

Make a new kit when the code changes, and choose it in the same file. The plugin finds what it drew before, even if you renamed or moved it, and lists what differs. If you changed a value by hand, it says so before it writes the code's value over it. What is no longer in the code is listed and left for you to delete; a token's row in the Foundations says so too, and a renamed token keeps its row.

What you add yourself stays: a layer in a part, another link in a slot, a copy. Check lists each one the code doesn't have. A layer of the plugin's that you moved or hid inside a part goes back to how the code has it.

On the page, what you moved stays where you put it: a look, a part, an example or a group of tokens. It goes back among the others only when something new would lie over it. The rest is laid out as in a new file, and makes room for what has grown. A note you put beside a part goes with it. A whole part can stand anywhere, on any page. One you left in its section goes to another when the code does that.

If a Draw is stopped halfway, choose the kit again: the next one finishes it.

## What it can't do yet

- Use one variable with a light and a dark mode. Figma's free plan has no modes, so there is a collection for each theme, and each part has a light and a dark look
- Keep Figma up to date by itself, or bring changes made in Figma back to the code
- Cut long words with dots where the part around them is a slot: Figma clips them
- Tell you what you changed on a layer inside a copy, such as its colour. It stays as you made it, but if the code puts another kind of layer there, it goes, and the plan doesn't say so

## Nothing leaves your computer

The plugin asks Figma for no network access, so it can't send anything. What it draws is in your Figma file, which Figma keeps as it keeps any other.

MIT licence.
