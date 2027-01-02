# tasos-design-system

An atomic design system (tokens, atoms, molecules and organisms): 31 parts, hand-built in React and Astro, 25 of them compiled to Vue, Svelte and Angular from one source. The filter, the work table, the window, the printout, the terminal and the word portrait are made by hand only. It is built in the open: the design is in [docs/design-system.md](docs/design-system.md), the plans in [docs/plans](docs/plans/), and what the first trials found in [docs/findings](docs/findings/).

<a href="https://tasos.outboxed.net/system/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/map-dark.png">
    <img src="docs/pictures/map-light.png" alt="The system as a map, in five columns joined by lines: its tokens, the atoms drawn with them, the molecules and organisms built from those, and the live site that uses them.">
  </picture>
</a>

## See it

- The website: <https://tasos.outboxed.net/system/>. A map of the parts and what each is made of, a page for each with its code in every framework, and the tokens.
- One Storybook for all five frameworks, every part each has: <https://tasos.outboxed.net/system/storybook/>
- The React Storybook, every atom, molecule and organism, case by case: <https://tasos.outboxed.net/system/storybook/react/>
- The Astro Storybook, the same cases drawn by the Astro parts: <https://tasos.outboxed.net/system/storybook/astro/>. A published Storybook draws an Astro story once, when it is built, so its controls are off.
- The compiled ones, the same cases: [Vue](https://tasos.outboxed.net/system/storybook/vue/), [Svelte](https://tasos.outboxed.net/system/storybook/svelte/) and [Angular](https://tasos.outboxed.net/system/storybook/angular/)

## A first part on a page

1. Install the parts for your framework. In React:

   ```sh
   npm install \
     https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-tokens-1.6.0.tgz \
     https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-behaviour-1.6.0.tgz \
     https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-diagram-1.6.0.tgz \
     https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-portrait-1.6.0.tgz \
     https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-react-1.6.0.tgz
   ```

   For Astro, the last line is `tasos-astro-1.6.0.tgz`. For Vue, Svelte and Angular, see [their own steps](#in-vue-svelte-and-angular).

2. Load the tokens once, at the top of your app. Every part takes its colours, type and spacing from them:

   ```ts
   import "@tasos/tokens/tokens.css";
   ```

   Vue, Svelte and Angular also need their parts' styles: `import "@tasos/vue/styles.css"`, say.

3. Use a part. In React:

   ```tsx
   import { Message, Result } from "@tasos/react";

   export function Saved() {
     return (
       <>
         <Message tone="green">Saved your notes</Message>
         <Result>3 files, 12 lines</Result>
       </>
     );
   }
   ```

   In Astro:

   ```astro
   ---
   import "@tasos/tokens/tokens.css";
   import Message from "@tasos/astro/Message.astro";
   import Result from "@tasos/astro/Result.astro";
   ---

   <Message tone="green">Saved your notes</Message>
   <Result>3 files, 12 lines</Result>
   ```

A part takes its typeface and size from the page around it; the pictures here are set in JetBrains Mono, which you load yourself. For a dark page, put `data-theme="dark"` on `<html>`, or let `ThemeSwitch` do it.

## The parts

Each name opens the part's page, with examples and their code in every framework it has.

| Part | Level | React | Astro | Vue | Svelte | Angular |
| --- | --- | :-: | :-: | :-: | :-: | :-: |
| [Cursor](https://tasos.outboxed.net/system/cursor/) | atom | ● | ● | ● | ● | ● |
| [Glyph](https://tasos.outboxed.net/system/glyph/) | atom | ● | ● | ● | ● | ● |
| [Key](https://tasos.outboxed.net/system/key/) | atom | ● | ● | ● | ● | ● |
| [Lights](https://tasos.outboxed.net/system/lights/) | atom | ● | ● | ● | ● | ● |
| [Link](https://tasos.outboxed.net/system/link/) | atom | ● | ● | ● | ● | ● |
| [TextField](https://tasos.outboxed.net/system/text-field/) | atom | ● | ● | ● | ● | ● |
| [ThemeSwitch](https://tasos.outboxed.net/system/theme-switch/) | atom | ● | ● | ● | ● | ● |
| [Chip](https://tasos.outboxed.net/system/chip/) | molecule | ● | ● | ● | ● | ● |
| [Filter](https://tasos.outboxed.net/system/filter/) | molecule | ● | ● | – | – | – |
| [Flow](https://tasos.outboxed.net/system/flow/) | molecule | ● | ● | ● | ● | ● |
| [InputBox](https://tasos.outboxed.net/system/input-box/) | molecule | ● | ● | ● | ● | ● |
| [Legend](https://tasos.outboxed.net/system/legend/) | molecule | ● | ● | ● | ● | ● |
| [Message](https://tasos.outboxed.net/system/message/) | molecule | ● | ● | ● | ● | ● |
| [PathTitle](https://tasos.outboxed.net/system/path-title/) | molecule | ● | ● | ● | ● | ● |
| [QuestionPicker](https://tasos.outboxed.net/system/question-picker/) | molecule | ● | ● | ● | ● | ● |
| [Result](https://tasos.outboxed.net/system/result/) | molecule | ● | ● | ● | ● | ● |
| [Status](https://tasos.outboxed.net/system/status/) | molecule | ● | ● | ● | ● | ● |
| [StatusLine](https://tasos.outboxed.net/system/status-line/) | molecule | ● | ● | ● | ● | ● |
| [Tags](https://tasos.outboxed.net/system/tags/) | molecule | ● | ● | ● | ● | ● |
| [TitleBar](https://tasos.outboxed.net/system/title-bar/) | molecule | ● | ● | ● | ● | ● |
| [ViewSwitch](https://tasos.outboxed.net/system/view-switch/) | molecule | ● | ● | ● | ● | ● |
| [WorkItem](https://tasos.outboxed.net/system/work-item/) | molecule | ● | ● | ● | ● | ● |
| [Diagram](https://tasos.outboxed.net/system/diagram/) | organism | ● | ● | ● | ● | ● |
| [Footer](https://tasos.outboxed.net/system/footer/) | organism | ● | ● | ● | ● | ● |
| [Nav](https://tasos.outboxed.net/system/nav/) | organism | ● | ● | ● | ● | ● |
| [Printout](https://tasos.outboxed.net/system/printout/) | organism | ● | ● | – | – | – |
| [Terminal](https://tasos.outboxed.net/system/terminal/) | organism | ● | ● | – | – | – |
| [Window](https://tasos.outboxed.net/system/window/) | organism | ● | ● | – | – | – |
| [WordPortrait](https://tasos.outboxed.net/system/word-portrait/) | organism | ● | ● | – | – | – |
| [WorkList](https://tasos.outboxed.net/system/work-list/) | organism | ● | ● | ● | ● | ● |
| [WorkTable](https://tasos.outboxed.net/system/work-table/) | organism | ● | ● | – | – | – |

## What 1.0 promises

From 1.0 on, a version number tells you what an update can do to your site:

- **A major version** (2.0.0) may rename or remove something you use: a part, a prop, a slot, an event, a `data-part`, a token, or a package's export. Its release notes say what to change.
- **A minor version** (1.1.0) adds.
- **A patch** (1.1.1) repairs, and may move a pixel to do it.

Not promised: a part's class names, the markup inside it beyond its `data-part`s, and the private packages (`cases` and `mitosis`). To restyle a part, use what is described under [Styling a part from outside](#styling-a-part-from-outside).

## The packages

Each release attaches its packages as tarballs. Nothing is published to the npm registry: install a package by its release address. To install several, name them all in one command, so npm takes every `@tasos` package from its tarball.

**`@tasos/tokens`**: the design tokens (colour, type, space, shape and motion), as typed TypeScript, CSS custom properties (`@tasos/tokens/tokens.css`) and JSON (`@tasos/tokens/tokens.json`). The atoms are drawn with these custom properties, so a page that uses them loads `tokens.css` once. Motion is the move between pages with its easing (`--motion-page`, `--motion-ease`), and five times for any page: `--motion-flash`, `--motion-kick`, `--motion-beat`, `--motion-message` and `--motion-rest`. For a visitor who asks for reduced motion the stylesheet sets `--motion-page`, `--motion-kick` and `--motion-rest` to 0ms; a fade and the time to read stay.

```sh
npm install https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-tokens-1.6.0.tgz
```

**`@tasos/behaviour`**: what the interactive parts do, framework-free: light and dark (the theme switch's state, and `THEME_SCRIPT`, which sets the theme before the first paint), Claude Code's spinner (`startSpinner`), how a question takes its keys and clicks (`letter`, `optionForKey` and `attachChoice`), how cards of different sizes are laid with no gap (`masonry`, `cardPlaces`), and the stores behind a window and a terminal (`createWindow`, `createTerminal`). It imports `@tasos/tokens`, so the line installs both.

```sh
npm install \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-tokens-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-behaviour-1.6.0.tgz
```

**`@tasos/diagram`**: the language the `Diagram` is drawn in, as data and geometry, with no framework: the types a drawing is written in (`DiagramSpec`), where its lanes, boxes, lines and words go (`layout`, `route`, `labelBox`), its key (`keyOf`), and `checkRules`, which lists every rule of the language a drawing breaks, for a test of your own. It imports `@tasos/tokens`, so the line installs both.

```sh
npm install \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-tokens-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-diagram-1.6.0.tgz
```

**`@tasos/react`**: the atoms in React, hand-built with CSS Modules: `Glyph`, `Lights`, `Cursor`, `Key`, `Link`, `ThemeSwitch` and `TextField`; and the molecules and organisms (below). `ThemeSwitch`, `Status`, `QuestionPicker`, `StatusLine`, `PathTitle`, `ViewSwitch`, `Filter`, `WorkTable`, `Window`, `Printout`, `Terminal` and `WordPortrait` are client components; the others draw on a server. The parts import `@tasos/tokens`, `@tasos/behaviour`, `@tasos/diagram` and `@tasos/portrait`, which npm doesn't install by itself, so the line installs all five.

```sh
npm install \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-tokens-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-behaviour-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-diagram-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-portrait-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-react-1.6.0.tgz
```

**`@tasos/astro`**: the same atoms, molecules and organisms in Astro, hand-built with props, slots and a style each, shipped as source: `import Glyph from "@tasos/astro/Glyph.astro"`. Like the React parts, they import `@tasos/tokens`, `@tasos/behaviour`, `@tasos/diagram` and `@tasos/portrait`, so the line installs all five.

```sh
npm install \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-tokens-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-behaviour-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-diagram-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-portrait-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-astro-1.6.0.tgz
```

**`@tasos/vue`**, **`@tasos/svelte`** and **`@tasos/angular`**: the same atoms, molecules and organisms but the window, the printout, the terminal and the word portrait, compiled by Mitosis ([how they differ](#in-vue-svelte-and-angular)). Each needs three more: `@tasos/tokens`, `@tasos/behaviour` and `@tasos/diagram`. The line below is Vue's.

```sh
npm install \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-tokens-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-behaviour-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-diagram-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-vue-1.6.0.tgz
```

```sh
npm install \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-tokens-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-behaviour-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-diagram-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-svelte-1.6.0.tgz
```

```sh
npm install \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-tokens-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-behaviour-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-diagram-1.6.0.tgz \
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-angular-1.6.0.tgz
```

**`@tasos/portrait`**: a picture drawn in words, with a framework-free engine and a `<word-portrait>` element. `mountPortrait(canvas, options)` starts one once the page is idle, a step at a time, and returns what stops it, whose `set({ light, turn, roll, within })` changes the portrait that is there without starting it again. If it can't start, it says why in the console and draws nothing. `pose(turnModel(parseGrid(grid)), yaw, pitch)` gives a grid's strengths with its head turned, for a test of your own that it turns without a tear. The picture is a `grid`: rows of strengths, one base-36 digit a cell. The head turns toward the pointer unless `turn` is false (on the element, `turn="off"`). It turns up to 15° to each side and nods up to 8°. With `roll` (the attribute `roll` on the element), words turn over by themselves now and then, about one in three in its kind's colour: in the first five seconds, and for five each time the pointer has moved and then rested for a second. Every word has its turn before one comes back, and where fewer than eight can be seen none does.

The head turns in depth, guessed from the grid. Give a `shape` and it turns as the solid thing it is: the nose, the jaw and the ears each move as far as they stand out, the body keeps still, and the side that comes round, which a picture from the front doesn't have, is made from it. A shape is:

- `depth`: a base-36 digit for every cell of the head, how far it stands in front of the axis the head turns about, from `back` (0) to `front` (z), and `.` for every other cell.
- `back` and `front`: the depths 0 and z stand for, in widths of a letter. Behind the axis is negative.
- `col` and `row`: the column the head turns about and the row it nods about.
- `from`, if you know it: how far in front of the axis the picture was taken, in the same widths. It turns in that perspective.
- `behind`, if you have it: strengths, as the grid's, of what the head hides at rest, such as the neck behind the jaw.
- `lens`, for depth of field: how strongly a letter's size follows how near it is. 1 is as the camera saw it from `from`, more is stronger. The face stays sharp and what is behind it goes soft; its hollows, such as the eyes' and the one under the nose, are drawn smaller still, and stronger for it.

A shape that isn't its grid's, or has a number that can't be, is refused, and the console says which. It reaches the visitor: Astro writes it into the page's HTML, and React has it in the page's script. If it was measured from a person, ask them first.

```sh
npm install https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v1.6.0/tasos-portrait-1.6.0.tgz
```

## Molecules

The parts of Claude Code's window and of the page round it, each built from the atoms and the tokens, in React and in Astro, drawing the same pixels. What a part holds comes in slots: in React the default slot is `children` and a named slot is the prop of that name; in Astro both are slots. The rest is data, the same props in both.

- **`Message`**: ● and the words after it, every wrapped line starting where the first word did. Slot: the words. Data: `tone`, the dot's colour (the words' own by default), and `as`, `div` or `li`.
- **`Result`**: └ under a message's words, then the result in the grey. Slot: the words.
- **`Status`**: ✶ and a word in a colour (`tone`, the action colour by default), then a note in the grey. Slots: the word, and `note`. Data: `spin`, which turns the star through Claude Code's frames and sweeps a light across the word; under reduced motion both hold still. In React it is a client component; in Astro its script turns it, on pages Astro's client router swaps in too.
- **`InputBox`**: a grey rule above and below, ❯, and the field. Slots: the field (the `TextField` atom, usually), and `suggestion`, drawn over the empty field in the grey and hidden from screen readers. The rules take the action colour under a pointer, and ❯ with them while the field is in use. The field's lines and size come from `--field-line`, `--field-size` and `--field-scale`, set on the box. It is a `<form>`, and every other prop goes to it.
- **`StatusLine`**: items in their colours, apart by a grey dot. Data: `items` (`{ text, tone?, href?, external?, action? }`) and `label`, what screen readers call the list. An item with an `href` is the `Link` atom; an `external` one opens in a new tab, safely. An item with an `action` acts rather than goes: it is the `Link` atom drawn as a button, looking the same, with the action's name in `data-action`. React tells `onAction(action, event)`; in Astro, the page's own script listens for the button's click.
- **`QuestionPicker`**: a question, then options A, B, C with ❯ at the one in hand, and a hint. Slots: `question`, and `hint` (`hint={false}` draws none). Data: `name`, `options` (`{ value, label }`), `other` for the visitor's own words (`{ label, name, field?, words? }`), the option picked (`defaultValue` or `value` in React, `value` in Astro), `required` and `describedBy`. The options are real radios, so arrows choose and a form sends the answer without JavaScript; with it, a letter or a number picks. React tells `onChange`, `onPick` and `onEnter`. Astro tells a pick as a bubbling `tds:pick` event and Enter as a cancelable `tds:enter`: when no listener cancels it, the picker's form is sent.
- **`TitleBar`**: a window's bar: the lights, then a title in its middle, which gives way with an ellipsis when it has no room, then what follows it. Slots: the title, and `end`, drawn as it is after the title (a menu, say). Data: `as`, the title's element: a `span`, or `h2`, `h3` or `h4` where the title names what the window holds. The title keeps clear of the bar's ends by `--title-room`, 5rem unless you set it.
- **`PathTitle`**: a bar's title as a shell names its folder: the path, then "— zsh", or while you read a page through, the pager and how far you've read: "— less — 42%". Data: `path`, `reading`, `shell` and `pager`. A long path gives way first; what follows it shows whole. It follows the page only while it is drawn. In React it is a client component; in Astro its script follows the reading on pages Astro's client router swaps in too, and lets go of the page it leaves.
- **`ViewSwitch`**: ways to see the same things (a list, cards) as buttons in a group: the view shown is pressed, in the ink and underlined, the others in the grey. Data: `views` (`{ value, label }`), `value`, the view shown, and `label`, what screen readers call the group. It keeps no choice of its own: React tells `onChange`, and Astro tells a click as a bubbling `tds:view` event whose detail is `{ value }`. The page decides what a view changes.
- **`Filter`**: words that narrow a list, one at a time: a line for each kind of word, each word in its type's colour or the grey, the one chosen underlined and the others then grey. Scrolled past, the words fold into one thin line that stays at the top, and the page under it doesn't move; its button brings them down again. In less than 900px of room that line stands from the start, its words in two columns under it. Data: `lines` (lists of `{ value, label, type? }`), `value`, the word chosen (none for all), `all`, the first word's label, and, where you want them shown, how many pieces each leaves: `count` on a word, drawn beside it while it is chosen, and `count` for all of them, always beside `all`, and `label`, what screen readers call the group. Slot: what stands at the other end, as a `ViewSwitch` does. In React it keeps no choice of its own and tells `onChange`; in Astro it keeps it, and tells a bubbling `tds:filter` event whose detail is `{ value }`. The page decides what a word leaves. Put it first in the element that holds the list: the line stays as long as that element shows. Say what is fixed above it with `--filter-top`, and how far its line may reach past its own edges with `--filter-reach-start` and `--filter-reach-end`. Give the links under it a `scroll-margin-top` that clears all of that, so the keyboard never brings one beneath the line. It isn't drawn on paper, nor in a page without scripts. React and Astro only.
- **`WorkItem`**: one piece of work in a list, as a line of output: its number, its name, which links to it, then its types, each in its colour and written out, and what was done. Inside an element with `data-work-view="cards"`, the same item is a square card, as an element on the periodic table: its number in the corner, its two letters in its first type's colour, its name and its types, and the whole card opens it, as the whole line does in the list. Set that attribute before the page is drawn, and the cards are right from the first paint. A name already visited is struck through in the grey. Browsers let a visited link change colours only, so the line is always there, under the letters in the colour of the ground: on any ground but the page's paper, set `--work-item-ground` to it. With forced colours on (Windows High Contrast), which paint every line in the link's colour, the line is left out. Slots: the name, and `did`, what was done (a row shows it; a card has no room). Data: `number`, `symbol`, `href` and `types`, and `style`, by which a work table says where its card lies; in React, `link`, so a router's link can draw the name. Its root is an `<li>`: the list round it is yours.
- **`Chip`**, **`Flow`**, **`Tags`** and **`Legend`**: a diagram's small parts. A chip is a name in a small box whose `fill` says who acts (`step`, `person`, `focus` or `outcome`); its `kind` ("Agent", "Check") is read with its name and not drawn. Slot: the name. A flow is chips in a row that wraps, an arrow leading each later step, dashed for a record. Data: `steps` (`{ name, kind, fill? }`) and `join`, `flow` or `logged`. Tags say where a step happens, in small capitals. Data: `items`. A key names a diagram's marks, each with its words. Data: `items` (a fill, a line, `flow`, `logged` or `both`, or a `tag` and its word) and `label`, "Key" by default. Screen readers hear the words, not the marks.

What the moving parts do is framework-free, in `@tasos/behaviour`: `startSpinner` turns a status's star, `attachChoice` gives a question its keys, `watchReading` follows how far a page is read (`lessStatus` writes it as a pager does), `attachViewSwitch` presses a view, `attachFilter` chooses a word and `attachFold` folds the words away, and `attachGlide` moves the cards of a work table.

## Organisms

The page's own parts, each put together from the molecules and atoms, in React and in Astro, drawing the same pixels. Slots and data work as the molecules' do. An organism draws the parts it holds as they are and never restyles them: for a part it holds to look otherwise, write a rule of yours with a class in it that finds the part by its `data-part`, such as `.my-bar [data-part="theme-switch"]`. Tags over a line or a picture take a ground from `--tags-ground`, set on anything round them; with none set they have none.

- **`Footer`**: a page's last lines, as a Terminal's: a command after Claude Code's ❯ (drawn and not read), its comment in the grey, then the status line in the grey. Slots: `command`, `comment` and the status line; with no command (in React, none, `null`, `false` or `""`, as `command={repo && …}` gives), the footer is its status line. Its links keep their own look: give them your class for another colour. Under its last line it keeps 64px, or the room you set in `--footer-room` and 16px more, for anything resting over the page's end. Its root is a `<footer>`, and every other prop goes to it.
- **`Nav`**: a site's top bar, drawn as a Terminal window's: the title bar and its lights, where you are as the path title, then the sections and the dark mode switch. Data: `items` (`{ key, href, label }`); `current`, the key of the section you are in; `inside`, when you are inside that section rather than on its own page (a project inside Work), so its link says `aria-current="true"`, not `"page"`; `path` and `reading`, for the path title; and `label`, what screen readers call the sections, "Main" by default. In React, `link`, so a router's link can draw each section. Where the bar sits, the room its title keeps (`--title-room`) and how it fits a phone are yours. Its root is a `<header>`, and every other prop goes to it.
- **`WorkList`**: a list of work, each piece a `WorkItem`: as rows, or inside an element with `data-work-view="cards"`, as cards, as many to a row as `--cards-columns` gives (from `tokens.css`: two on a phone, up to eight on the widest screens). Data: `items` (`{ key, name, href, symbol, types, did? }`) and `start`, the first item's number. In React, `link`, handed to every item. It keeps no view: the page says which shows, before it is drawn. Its root is a `<ul>`, and every other prop goes to it.
- **`WorkTable`**: work whose cards say what matters most. Inside an element with `data-work-view="cards"`, a periodic table whose cards differ in size, laid as one full table however many there are, with no gap between them, none at the end of a row and a straight foot, the letters on each as large as its card allows; as rows, a list in groups, each under its name. Data: `items`, a `WorkList`'s with three more, each optional: `size`, how many columns wide (1 or 2) and how many half squares high (2, 3 or 4), for the pieces that matter more: what the table lacks to be full goes to them first, then to the first of the others, so a card may be larger than you ask, but not larger than one that matters more; where your sizes can't close a table, one that matters less may be a little smaller, and where nothing near them can, which is rare, the table is even rows; `group`, the name over it in the list, and `number`, where you show only some of the work; and `heading`, the element a group's name is (`h3`, or `h2` or `h4`). In React, `link`, handed to every item. The places are worked out beforehand for every width, so nothing moves as the page loads and a resized window needs no script. Its columns follow the window, as a `WorkList`'s do: give it the page's width. To narrow it, give it fewer `items` in React; in Astro, `narrowTable(table, keep)` from `@tasos/behaviour` leaves the pieces `keep` says yes to. Each piece then glides to its new place, and nothing moves under reduced motion. React and Astro only.
- **`Diagram`**: a drawing of who does what, from data: a Terminal window whose title bar names it, its steps as boxes whose fill says who acts, and the lines between them. With 960px of room it is a board, its boxes placed in lanes, and a key of the marks it uses. In less, as on a phone, the same steps stack into one column, each with its kind, its tools and where its lines go written out. Data: `spec`, the whole drawing (`DiagramSpec`, from `@tasos/diagram`: its title, steps and lines, and its lanes, frame and caption if it has them), and `heading`, the title's element, `h3` by default. Keep a drawing to the language with a test of your own: `checkRules(spec)` lists every rule it breaks, and `minBoxWidth(step)` is the least width that holds a step's name and sub lines. It draws on a server, with no script. Its root is a `<figure>`, and every other prop goes to it.

### A window, a printout, a terminal and a portrait

These four are in React and Astro only.

- **`Window`**: a Terminal window on a page. Its three lights close it to a tab, fold it to its bar and fill the screen with it; its bar drags it, and its edges and corners resize it, never off the screen. On a phone it rests at the foot of the screen, as wide as that allows; its bar moves it up and down, and it isn't resized. Slots: `title`, `end` (after the title), `tab` (the closed window's icon) and what it holds. Data: `mode` (`open`, `folded`, `zoomed` or `closed`), `size` in letters and lines (`{ cols, rows }`), `tabTitle` and `tabLabel`, `corner`, where it starts, and `phoneStart`, its mode on a phone. In React, `store`, made with `createWindow()`, lets the page read it, move it and put a kept one back, once the page is mounted; in Astro, each change is told as a bubbling `tds:window` event, and `drawWindow(element)` from `@tasos/behaviour` gives its store. Under a bar of your own, say where the window may sit: `desk` in either call. Colours: `--window-bg`, `--window-rule` and `--window-title`.
- **`Printout`**: a page printed as terminal text, from one prop, `spec` (`PrintoutSpec`, from `@tasos/behaviour`): its title and where it links, a line under it, then headings, text, lists, terms, links and names. In a log, a screen reader hears the title and leaves the rest to be read. A name (`show`) asks for another page to be printed: React tells `onShow(page, label, event)`, and Astro a cancelable `tds:show` event whose detail is `{ page, label }`. When nothing takes it, the name goes to its page. A link or a name whose address would run a script goes nowhere. In React, `link` draws links to the site's own pages.
- **`Terminal`**: a conversation: each question in the grey, the moment it thinks, the ● answer, then the prompt and a last line. Enter sends and Shift+Enter is a new line; `history` lets ↑ and ↓ bring back what was sent, and `suggestions` type themselves in the empty field. A key your own handler on the field takes, with `preventDefault()`, does none of this. The view follows its own end, but never past the last question: an answer too long for the window shows from its first line, and typing brings the prompt back. Slots: `intro`, `instead`, which takes the prompt's place (in React the focus comes back with the prompt, if it was there), and `status`. What is asked and answered is only ever drawn as text.
- **`WordPortrait`**: a picture drawn in words (`@tasos/portrait`), in the system's colours, light and dark. The head turns toward the pointer under letters that keep their places, and the words round the pointer come up in their kinds' colours. What it does by itself is over within five seconds, and with motion turned down it is one still picture. Data: `grid` and `words`; `shape`, the head's shape in depth, if it has one made for it; `label`, what screen readers call it; `light`, its strength at rest from 0 to 1; `turn`; `roll`, whether words turn over by themselves now and then; and `within`, a selector for the element round it that listens for the pointer, where the portrait sits behind other content. Slot: `still`, a picture of it at rest on a light page (an `<img alt="">`), shown until it draws and all there is without JavaScript. Its root is a `<figure>` as wide as its place, its height kept from the first paint, and every other prop goes to it.

In React the conversation is a store, and a reply is whatever you say it is: plain data (`{ text, tone?, links? }`), or your own, drawn by `drawReply`.

```tsx
const store = createTerminal<TerminalReply>({
  ask: async (line) => ({ text: await answer(line) }),
  lost: { text: "The answer didn’t come. Ask again." },
});

<Window title="~/garden — zsh" tabTitle="Garden">
  <Terminal store={store} suggestions={["what grows in the shade?"]} />
</Window>;
```

In Astro a line sent is told to the page, whose listener answers it, now or with a promise. `null`, or no answer, draws nothing.

```ts
document.addEventListener("tds:ask", (e) => {
  const { line, reply } = (e as CustomEvent<AskDetail>).detail;
  reply({ text: `You said ${line}.` });
});
```

## In Vue, Svelte and Angular

Every part above but the window, the printout, the terminal and the word portrait is also written once in [Mitosis](https://mitosis.builder.io)'s format and compiled to these three. Nothing compiled is edited by hand: each file's first line says it is compiled, from what, and that it went through one fix-up step, the same for every part (Svelte's is in Svelte 4's syntax, which Svelte 5 runs). Each case is held to React's pixels in Chromium and WebKit, and to the same markup and behaviour. Vue and Svelte ship as source, which your build compiles; Angular ships as Angular's own library format.

Load the styles once, after the tokens, from the package of your framework: Angular's has two rules of its own.

```ts
import "@tasos/tokens/tokens.css";
import "@tasos/vue/styles.css";
```

Then a part, in Vue:

```vue
<script setup lang="ts">
import { ref } from "vue";
import { QuestionPicker } from "@tasos/vue";

const options = [
  { value: "a", label: "Tokens" },
  { value: "b", label: "Motion" },
];
const picked = ref("");
</script>

<template>
  <QuestionPicker name="talk" question="Which talk?" :options="options" @pick="picked = $event" />
  <p>{{ picked }}</p>
</template>
```

In Svelte:

```svelte
<script lang="ts">
  import { QuestionPicker } from "@tasos/svelte";

  const options = [
    { value: "a", label: "Tokens" },
    { value: "b", label: "Motion" },
  ];
  let picked = $state("");
</script>

<QuestionPicker name="talk" question="Which talk?" {options} onPick={(value) => (picked = value)} />
<p>{picked}</p>
```

In Angular, where a callback is an input. Give it an arrow function, which keeps your component as its `this`, and keep what it tells you in a signal, so the page is drawn again:

```angular-ts
import { Component, signal } from "@angular/core";
import { QuestionPicker } from "@tasos/angular";

@Component({
  selector: "app-root",
  imports: [QuestionPicker],
  template: `
    <tds-question-picker name="talk" question="Which talk?" [options]="options" [onPick]="answer" />
    <p>{{ picked() }}</p>
  `,
})
export class App {
  options = [
    { value: "a", label: "Tokens" },
    { value: "b", label: "Motion" },
  ];
  picked = signal("");
  answer = (value: string) => this.picked.set(value);
}
```

Drawn on a server, the Vue parts need your build to compile them there too, as they ship as `.vue` files: in Vite, `ssr: { noExternal: [/^@tasos\//] }`; in Nuxt, `build: { transpile: [/^@tasos\//] }`. Svelte and Angular need nothing.

The props are React's, but for these:

- **`tag`**, not `as`, names a part's element (`<Message tag="li">`), and **`className`** gives it your class.
- **`attributes`** takes any other attribute a part would pass on, and listeners by their names in HTML: `{ id: "top", onclick: … }`. One that is `false` or missing is off. What makes a part that part (its `role`, its `data-part`, a switch's `type` and `aria-label`) stays its own: name a switch with `label`. For a class, use `className`.
- **`otherInput`**, more for the field a question gives the visitor's own words, isn't offered.
- **`value`** is what a field holds, or which option is picked, to begin with.
- **Callbacks** are React's: `onAction`, `onChange`, `onPick`, `onEnter`, and `onInput` on a text field. In Vue, `@pick` is `onPick`; in Angular they are inputs, `[onPick]`.
- **A named slot** (`question`, `note`, `command`, `comment`, `suggestion`, `did`) also takes plain words, as a prop of its name. Filled as a slot, it is Vue's `#command`, Svelte's `slot="command"` or snippet, and in Angular an element with the attribute `command`. An Angular part can't tell that a slot is filled: say so with `[slotCommand]="true"`. The title bar's `end` is a slot only, and needs no telling. A question's `hint` takes words only.
- **`link`**, a router's own link, isn't offered: the work item, the work list and the nav draw plain anchors.
- **A question's `name`** also makes its hint's id. Two questions of one name on a page need a `hintId` each.

In Angular every part is an element named `tds-…` that draws nothing itself. To lay out a list of work, use `<tds-work-list>`: it keeps each `<li>` directly in its `<ul>`.

## In Figma

Ten of the parts can be drawn in Figma as real components, in 36 looks, light and dark, with the tokens as variables: links, lights, the theme switch, chips, and what a title bar and a nav are made of. [Nostos](https://github.com/anastasioskoutsofavas-cyber/nostos), a project of its own, has the tools. This repository has the kit they draw from, [`figma/kit`](figma/kit).

1. Get Nostos' plugin, [`nostos-plugin.zip`](https://github.com/anastasioskoutsofavas-cyber/nostos/releases/latest), and add it to the Figma desktop app as its README says. A free account is enough.
2. Open a new, empty design file, run the plugin and choose the folder `figma/kit`.
3. Read what it will do, and press Draw.

To make the kit again after a change to a part: `npm run build`, commit, then `npm run kit`. What was changed in Figma comes back to the code by Nostos' skill, which `npm run figma:tools` puts where an agent looks for skills.

## Styling a part from outside

Every part writes two kinds of rule, in React and in Astro alike. Its layout, whatever moves a box or sizes it (display, spacing, alignment, width and height, the text's face and size), weighs two element names: `:where(…):not(tds-layout tds-layout)`, a negation that matches every element. A reset's rule for an element, such as `ul { padding-left }` or `legend { float }`, weighs one, so it no longer moves a part, whichever stylesheet loads last; nor does a rule for every element (`* { … }`). The class you pass (`className` in React and the compiled versions, `class` in Astro) still wins whatever order the stylesheets load in, and so does any rule of yours with a class, an attribute or a state such as `:hover` in it, or with three element names or more, such as `nav ul a`. A rule with two element names, such as `nav a`, ties with a part's layout, and the one loaded last wins. A rule of yours for an element alone, such as `kbd { padding }`, no longer reaches a part's layout or type, as it did before 0.6.0: give the part your class instead.

Its looks, whatever is only painted (colours, a border's colour and corners, shadows, lines under text) and how the pointer meets it, weigh nothing, as before: a reset's link colour or square buttons still reach a part, and so does your site's own rule for an element, such as `a { color }`: under Bootstrap, a key keeps its size but takes Reboot's dark `kbd` colours and corners. A rule for every element (`* { … }`) ties with a part's looks, so for those the stylesheet loaded last wins: load the parts after a reset. Give the part your class to set them. One rule weighs a class: a visited work item's, as Safari never matches `:visited` inside `:where()`. It stands aside under the pointer and from the keyboard, and a rule of yours for `:visited` with your class in it wins over it.

Every case is drawn again under Bootstrap's Reboot and normalize.css, each loaded before the parts' styles and after them, with the page's own type held as it was, and every box stays where it was. A part's text takes its type from the page, so a reset that changes the body's type changes a part's text with it.

A part's `link` in React (the work item's, the work list's, the nav's) is for a router's link that draws a plain anchor, such as Next's `Link`. The part hands it its own class and `data-part`. The system's `Link` atom would answer with looks of its own, which weigh as little as the part's, so which wins would hang on the order the stylesheets load, and the atom names itself `link`. Built on the atom, give it your own class for its looks.

The Astro parts keep their styles global, as a scoped style would get Astro's attribute on every rule and weigh as much as a class. Their class names start with `tds-`, so they meet none of your own.
