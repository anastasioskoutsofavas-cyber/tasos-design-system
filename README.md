# tasos-design-system

An atomic design system (tokens, atoms, molecules and organisms) hand-built in React and Astro, with the simpler parts compiled to Vue, Svelte and Angular. It is built in the open: the design is in [docs/design-system.md](docs/design-system.md), the plans in [docs/plans](docs/plans/), and what the first trials found in [docs/findings](docs/findings/).

## See it

- The website: <https://anastasioskoutsofavas-cyber.github.io/tasos-design-system/>
- The React Storybook, every atom case by case: <https://anastasioskoutsofavas-cyber.github.io/tasos-design-system/storybook/react/>
- The Astro Storybook, the same cases drawn by the Astro atoms: <https://anastasioskoutsofavas-cyber.github.io/tasos-design-system/storybook/astro/>. A published Storybook draws an Astro story once, when it is built, so its controls are off.

## The packages

Each release attaches its packages as tarballs. Nothing is published to the npm registry: install a package by its release address. To install several, name them all in one command, so npm takes every `@tasos` package from its tarball.

**`@tasos/tokens`**: the design tokens (colour, type, space and shape), as typed TypeScript, CSS custom properties (`@tasos/tokens/tokens.css`) and JSON (`@tasos/tokens/tokens.json`). The atoms are drawn with these custom properties, so a page that uses them loads `tokens.css` once.

```sh
npm install https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v0.3.0/tasos-tokens-0.3.0.tgz
```

**`@tasos/behaviour`**: what the interactive parts do, framework-free. For now, light and dark: the theme switch's state, and `THEME_SCRIPT`, which sets the theme before the first paint.

```sh
npm install https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v0.3.0/tasos-behaviour-0.3.0.tgz
```

**`@tasos/react`**: the atoms in React, hand-built with CSS Modules: `Glyph`, `Lights`, `Cursor`, `Key`, `Link`, `ThemeSwitch` and `TextField`. `ThemeSwitch` is a client component and needs `@tasos/behaviour`; the others draw on a server.

```sh
npm install https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v0.3.0/tasos-react-0.3.0.tgz
```

**`@tasos/astro`**: the same atoms in Astro, hand-built with props, slots and a scoped style each, shipped as source: `import Glyph from "@tasos/astro/Glyph.astro"`.

```sh
npm install https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v0.3.0/tasos-astro-0.3.0.tgz
```

**`@tasos/portrait`**: a picture drawn in words, with a framework-free engine and a `<word-portrait>` element.

```sh
npm install https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v0.3.0/tasos-portrait-0.3.0.tgz
```

## Styling an atom from outside

Every atom puts its own rules in `:where()`, so they weigh nothing, and the class you pass (`className` in React, `class` in Astro) wins.

Astro's scoped styles add one attribute to each rule, so an Astro atom's rule weighs as much as one class. Your component's own scoped style still wins, as it carries its scope too. A site-wide stylesheet's single class ties with the atom's rule, and wins only if it loads later. To remove the tie, set `scopedStyleStrategy: "where"` in your Astro config.
