# figma-design-system

A skill that turns the design system in your code into a kit that Figma can draw: your tokens as variables, your parts as components with variants, properties and slots. Its companion, the [Figma plugin](https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/tree/main/figma/plugin), does the drawing.

Every size and colour is measured in a browser from your own examples, and tied to the token it comes from. Nothing is typed in by hand or guessed from a picture.

## What it needs

- React components with a Storybook, built or running (version 7 or later)
- Tokens as CSS variables, set on `:root`. They are read from the browser, so any colour format CSS has will do
- A dark theme turned on by a class or an attribute on the page's root, such as `class="dark"` or `data-theme="dark"`, or by the computer's own setting (`prefers-color-scheme`)
- A font Figma can load, such as one from Google Fonts or one installed on your computer, named in your CSS. If your CSS names only the computer's own (`system-ui, Arial`), the agent asks which font to draw it in, such as Inter, and the drawing says which you chose
- The project in git, because the kit names the commit it describes
- Playwright in the project: `npm install --save-dev @playwright/test && npx playwright install chromium`
- An agent that reads skills, such as Claude Code
- For drawing: a free Figma account, the Figma desktop app, and the plugin, which you build once from its repository

## Five steps

1. Put this folder in your project, at `.claude/skills/figma-design-system`.
2. Ask for it: "Draw my design system in Figma."
3. The agent finds your tokens and examples, then says what it thinks each part is made of. Correct it and say yes: this is the part a browser can't tell it.
4. It writes a folder called `kit`, and tells you which tokens Figma can't hold, and why.
5. Open the plugin in a new, empty Figma file, choose that folder, and press Draw.

When the code changes, make the kit again and draw again in the same file. The plugin lists what differs and changes only that. What you added to the file yourself stays.

## What it can't do yet

- Read tokens that never become CSS variables, such as ones in a token file or in JavaScript, without a small reader of your own
- Read components in anything but React
- Draw a design system that has no dark theme
- Draw a picture behind a part, a gradient that goes round or a shadow under words: it notes them instead
- Keep Figma up to date by itself, or bring changes made in Figma back to the code

## Your code stays with you

The scripts run on your computer, open your examples in a browser there, and write one folder there. They upload nothing. The agent you use reads your code under its own terms.

MIT licence.
