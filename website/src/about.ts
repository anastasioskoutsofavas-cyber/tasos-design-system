import type { Part } from "@tasos/cases";

/** One line about each part, for its page and for whoever looks at the map. */
export const about: Record<Part, string> = {
  chip: "A small box with a name in it. Its fill says who acts: a step, a person, the focus or the result.",
  cursor: "The command line's cursor: a grey block, one character wide and one line tall.",
  diagram: "A flow drawn from data: a board with lanes where there is room, a single column where there isn't.",
  filter: "Words that narrow a list, one at a time. Scrolled past, they fold into one line that stays at the top.",
  flow: "A few chips in a row with arrows between them, for a flow short enough to read in a line.",
  footer: "A page's last lines, as a terminal's: a command with its comment, then the status line.",
  glyph: "One of the terminal's marks, such as ● or ❯, in the colour of the text around it.",
  "input-box": "The place to type: two grey rules and a prompt, which light up while the field is in use.",
  key: "A key's name, as a terminal writes one in the middle of a sentence.",
  legend: "What each mark in a diagram means. It lists only the marks that the diagram draws.",
  lights: "A window's three lights, in outline. They close nothing, so screen readers skip them.",
  link: "A link in the colour of its text. Under the pointer it turns cyan and drops its underline.",
  message: "A ● and its words, with every wrapped line starting under the first word.",
  nav: "A site's top bar, drawn as a window's: where you are, the sections and the moon.",
  "path-title": "Where you are, as a shell names it. On a long page it also says how far you have read.",
  printout: "A whole page, printed into the terminal as text.",
  "question-picker": "A question with its options, answered with the arrows, a letter, a number or a click.",
  result: "What came of a message, hung under it from a └ in the grey.",
  status: "What is happening now: a star that turns, a word with a light across it, and a note.",
  "status-line": "The line under the prompt: short items in their own colours, with grey dots between them.",
  tags: "The names of the tools a step uses, in small capitals, each in a light outline.",
  terminal: "A whole session: what was asked, the moment of thought, the answer, and the prompt again.",
  "text-field": "A bare field, in the type around it. A phone doesn't zoom in when you tap it.",
  "theme-switch": "The moon: an outline while the page is light, filled in while it is dark.",
  "title-bar": "The top of a window: its lights, then its title in the middle, in the grey.",
  "view-switch": "Two ways to see the same things, such as a list or cards. The one you see is underlined.",
  window: "A Mac's window: drag it, resize it by whole characters, fill the screen, fold it or put it away.",
  "word-portrait": "A picture drawn in words. The head turns toward your pointer and the words near it light up.",
  "work-item": "One piece of work: a line in a list or, where the page shows cards, an element on a table.",
  "work-list": "A list of work, as lines of output or as a periodic table of cards.",
  "work-table": "Work in order of weight: cards whose size says what matters most, or a list in groups.",
};

/** What a token means, where its name and its value don't say it. */
export const means: Record<string, string> = {
  "motion-page": "The move from one page to the next.",
  "motion-ease": "How that move runs: quick at first, then softly to a stop.",
  "motion-flash": "Something happened here: a light that fades where it is.",
  "motion-kick": "What was pressed gives way a little, and comes back.",
  "motion-beat": "The pause between two moments, so that the second one is seen.",
  "motion-message": "How long a few passing words stay. A whole sentence stays twice as long.",
  "motion-rest": "What moves by itself has come to rest by then.",
};
