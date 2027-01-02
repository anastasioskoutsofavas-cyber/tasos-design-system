// The React twin page: draws the case named in ?case=<component>/<case> with the package's component, or a probe named in
// ?probe=, which checks what a component does with its props.
import "@tasos/cases/frame.css";
import { createTerminal, type TerminalReply } from "@tasos/behaviour";
import { cases, frameOf, gardener, runs, type Case, type Content, type Part } from "@tasos/cases";
import {
  Chip,
  Cursor,
  Diagram,
  Filter,
  Glyph,
  InputBox,
  Flow,
  Footer,
  Key,
  Legend,
  Lights,
  Link,
  Message,
  Nav,
  PathTitle,
  Printout,
  WordPortrait,
  QuestionPicker,
  Result,
  Status,
  StatusLine,
  Tags,
  Terminal,
  TitleBar,
  TextField,
  ThemeSwitch,
  ViewSwitch,
  Window,
  WorkItem,
  WorkList,
  WorkTable,
  type FilterProps,
  type PrintoutProps,
  type WordPortraitProps,
  type WorkTableProps,
} from "@tasos/react";
import { StrictMode, Fragment, useCallback, useState, type ComponentProps, type ComponentType, type KeyboardEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

// Each component, by the name its cases are listed under. A case's props are its component's, handed over as they are.
const parts: Record<Part, unknown> = {
  glyph: Glyph,
  lights: Lights,
  cursor: Cursor,
  key: Key,
  link: Link,
  "theme-switch": ThemeSwitch,
  "text-field": TextField,
  message: Message,
  result: Result,
  status: Status,
  "input-box": InputBox,
  "status-line": StatusLine,
  "title-bar": TitleBar,
  "path-title": PathTitle,
  "view-switch": ViewSwitch,
  filter: Filter,
  "work-item": WorkItem,
  "question-picker": QuestionPicker,
  chip: Chip,
  flow: Flow,
  tags: Tags,
  legend: Legend,
  footer: Footer,
  nav: Nav,
  "work-list": WorkList,
  "work-table": WorkTable,
  diagram: Diagram,
  window: Window,
  printout: Printout,
  "word-portrait": WordPortrait,
  terminal: Terminal,
};

/** Whether a case's content holds a field: its value is then the field's, not the part's. */
const fielded = (c: Case) =>
  [c.text, ...Object.values(c.slots ?? {})].some(
    (x) => x !== undefined && runs(x).some((r) => typeof r !== "string" && "field" in r),
  );

/** Content drawn with the package's own parts: words, links, and a field holding the case's value. */
function content(c: Content, value: string | undefined): ReactNode {
  return runs(c).map((run, i) => (
    <Fragment key={i}>
      {typeof run === "string" ? (
        run
      ) : "href" in run ? (
        <Link href={run.href}>{run.text}</Link>
      ) : (
        <TextField
          {...(run.field === "lines" ? { multiline: true as const, lines: [2, 4] as const } : { lines: 1 })}
          {...(value === undefined ? {} : { defaultValue: value })}
        />
      )}
    </Fragment>
  ));
}

// A stand-in for a router's link (Next's <Link>): an anchor that shows the one prop it keeps for itself.
function Fake({ prefetch, ...rest }: ComponentProps<"a"> & { prefetch?: boolean }) {
  return <a data-fake data-prefetch={String(prefetch)} {...rest} />;
}

// A stand-in for a router's link that writes what it was given into data-given, for the nav's probe.
function Given({ href, className, "aria-current": current, children, ...rest }: ComponentProps<"a">) {
  const part = (rest as Record<string, unknown>)["data-part"];
  const given = { href, part, current: current ?? null, classed: Boolean(className) };
  return (
    <a href={href} className={className} aria-current={current} data-given={JSON.stringify(given)}>
      {children}
    </a>
  );
}

// Two question pickers, the second in a form: the page writes what it hears into [data-heard], a line each.
function Pickers() {
  const [heard, setHeard] = useState<readonly string[]>([]);
  const hear = (line: string) => setHeard((h) => [...h, line]);
  const options = [
    { value: "a", label: "Apples" },
    { value: "b", label: "Bread" },
    { value: "c", label: "Cheese" },
  ];
  return (
    <>
      <QuestionPicker
        name="first"
        question="First?"
        options={options}
        other={{ label: "Something else", name: "first-own" }}
        onChange={(v) => hear(`first change ${v}`)}
        onPick={(v) => hear(`first pick ${v}`)}
        onEnter={() => hear("first enter")}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          hear("second sent");
        }}
      >
        <QuestionPicker
          name="second"
          question="Second?"
          options={options}
          onChange={(v) => hear(`second change ${v}`)}
          onPick={(v) => hear(`second pick ${v}`)}
        />
      </form>
      <pre data-heard>{heard.join("\n")}</pre>
    </>
  );
}

/**
 * A path title reading through a page as tall as a long read, or one that fits the window; its holder can hide it.
 * The Astro twin app draws the same pages (src/Reading.astro).
 */
function Reading({ tall, hidden = false }: { tall: boolean; hidden?: boolean }) {
  return (
    <>
      <div data-holder style={hidden ? { display: "none" } : undefined}>
        <PathTitle path="~/notes/reading" reading />
      </div>
      <div style={{ height: tall ? 4000 : 100 }} />
    </>
  );
}

/** Two view switches, each keeping the view it shows: the page writes what each tells it into [data-heard]. */
function Switches() {
  const [heard, setHeard] = useState<readonly string[]>([]);
  const [view, setView] = useState("list");
  const [range, setRange] = useState("day");
  return (
    <>
      <ViewSwitch
        views={[
          { value: "list", label: "List" },
          { value: "grid", label: "Grid" },
        ]}
        value={view}
        onChange={(v) => {
          setView(v);
          setHeard((h) => [...h, `View ${v}`]);
        }}
      />
      <ViewSwitch
        views={[
          { value: "day", label: "Day" },
          { value: "week", label: "Week" },
        ]}
        value={range}
        label="Range"
        onChange={(v) => {
          setRange(v);
          setHeard((h) => [...h, `Range ${v}`]);
        }}
      />
      <pre data-heard>{heard.join("\n")}</pre>
    </>
  );
}

const casesOf = (part: Part, name: string) => cases[part].find((c) => c.name === name)!.props;

/**
 * A filter over a list as tall as what it leaves, under a bar fixed at the top, as a site's own: the page keeps the word
 * and writes each it is told into [data-heard]. The Astro twin app draws the same page (src/pages/filter.astro).
 */
function Filtering() {
  const [heard, setHeard] = useState<readonly string[]>([]);
  const [value, setValue] = useState("");
  const props = casesOf("filter", "counted") as unknown as FilterProps;
  return (
    <>
      <div style={{ position: "fixed", inset: "0 0 auto", zIndex: 9, height: 44, background: "var(--color-paper)" }} />
      <div style={{ padding: "120px 16px 0", ...({ "--filter-top": "44px", "--filter-reach-start": "16px", "--filter-reach-end": "16px" } as object) }}>
        <Filter
          {...props}
          value={value}
          onChange={(v) => {
            setValue(v);
            setHeard((h) => [...h, v]);
          }}
        >
          <span data-heard>{heard.join()}</span>
        </Filter>
        <div data-list style={{ marginTop: 22, height: value === "award" ? 900 : 3000, background: "var(--color-ink-5)" }} />
      </div>
    </>
  );
}

/** The sample work three times over: enough of it for three rows of cards on the widest page. */
const plenty = [1, 2, 3].flatMap((time) =>
  (casesOf("work-table", "cards") as unknown as WorkTableProps).items.map((item, i) => ({ ...item, key: `${item.key}-${time}`, number: (time - 1) * 9 + i + 1, group: `${item.group} ${time}` })),
);
const websites = plenty.filter((item) => item.types.includes("website"));

/**
 * A work table whose page can narrow it, and show it as rows or as cards. The Astro twin app draws the same page
 * (src/pages/work-table.astro).
 */
function Tabling() {
  const [narrow, setNarrow] = useState(false);
  return (
    <>
      <button type="button" data-narrow onClick={() => setNarrow(true)}>
        narrow
      </button>
      <button type="button" onClick={() => setNarrow(false)}>
        all
      </button>
      <button
        type="button"
        data-view
        onClick={() => (document.documentElement.dataset.workView = document.documentElement.dataset.workView === "cards" ? "list" : "cards")}
      >
        view
      </button>
      <WorkTable items={narrow ? websites : plenty} />
    </>
  );
}

// A status line with an item that acts: the page writes each action it is told into [data-heard], a line each.
function Acting() {
  const [heard, setHeard] = useState<readonly string[]>([]);
  return (
    <>
      <StatusLine
        label="Status"
        items={[
          { text: "~/notes", tone: "cyan" },
          { text: "? to write to me", action: "write" },
        ]}
        onAction={(action) => setHeard((h) => [...h, action])}
      />
      <pre data-heard>{heard.join("\n")}</pre>
    </>
  );
}

/**
 * Two windows on a page that scrolls: one holding a field, and one with none, on the right, that a phone starts in its
 * tab. The Astro twin app draws the same page (src/pages/windows.astro).
 */
const held = (el: HTMLDivElement | null) => el?.setAttribute("data-held", "");
function Windows() {
  return (
    <>
      <div style={{ height: 2000 }} />
      <Window ref={held} title="~/notes — zsh" tabTitle="Notes" data-one="" role="group" aria-label="Notes">
        <textarea aria-label="A line" rows={1} />
      </Window>
      <Window title="~/plans — zsh" tabTitle="Plans" corner="right" phoneStart="tab" size={{ cols: 32, rows: 8 }} data-two="">
        Nothing to type in.
      </Window>
    </>
  );
}

// A printout whose names print a page, and whose page links are the caller's: the page writes each name picked into
// [data-heard].
function Shown() {
  const [heard, setHeard] = useState("");
  const { spec } = cases.printout.find((c) => c.name === "picks")!.props as { spec: PrintoutProps["spec"] };
  return (
    <>
      <Printout spec={spec} link={Given} onShow={(page, label) => setHeard(`${label} ${page}`)} data-mine="" />
      <pre data-heard>{heard}</pre>
    </>
  );
}

// Two portraits on one page: the bust, behind a heading, its picture at rest a plain square, which listens from the
// <header> round it; and the leaf, one of whose words is markup. The button draws the page again, its words an array of
// their own each time. The Astro twin app draws the same page (src/pages/portraits.astro).
function Portraits() {
  const [times, setTimes] = useState(0);
  // What a page may change on a portrait that is there: read from the button pressed.
  const [now, setNow] = useState<Partial<WordPortraitProps>>({});
  const [bust, , leaf] = cases["word-portrait"].map((c) => c.props as unknown as WordPortraitProps);
  return (
    <>
      <header style={{ position: "relative", width: 600, height: 460 }}>
        <WordPortrait {...bust} words={bust.words.map(([w, k]) => [w, k] as const)} within="header" {...now} still={<img src={square} alt="" />} style={{ width: 440 }} data-one="" />
        <h1 style={{ position: "absolute", inset: 0, margin: 0 }}>Behind this</h1>
      </header>
      {times < 5 && <WordPortrait {...leaf} words={[["</script><b data-loose>", "name"], ["LEAF", "skill"]]} turn={false} style={{ width: 300 }} data-two="" />}
      <button onClick={() => setTimes(times + 1)}>Again</button>
      <button onClick={() => setNow({ light: 0.2 })}>Fainter</button>
      <button onClick={() => setNow({ turn: false, within: undefined })}>Still</button>
    </>
  );
}
const square = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'%3E%3Crect width='10' height='10' fill='%23777'/%3E%3C/svg%3E";

/**
 * A terminal in a window, answered by the made-up gardener, on a page that counts what it was asked. Two lines are the
 * React page's own: "print" prints a tall page, and "question" puts something else in the prompt's place.
 */
const spoken = createTerminal<TerminalReply | "print">({
  ask(line) {
    document.documentElement.dataset.asked = `${document.documentElement.dataset.asked ?? ""}[${line}]`;
    return line === "print" ? "print" : gardener(line);
  },
  lost: { text: "Lost." },
  word: () => "Reading",
});
function Talking() {
  const [instead, setInstead] = useState(false);
  // Presses Enter in the prompt while React is changing the page: it hears no events then, and with a view transition
  // that lasts long enough for a visitor's own key to fall in it.
  const [change, setChange] = useState(0);
  const pressed = useCallback((el: HTMLElement | null) => {
    if (!el) document.querySelector("textarea")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  }, []);
  // The page's own keys: Enter with "hold" typed is the page's, and so is ↑ then; "swap" is Enter's, too.
  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const { value } = e.currentTarget;
    if (value === "hold") e.preventDefault();
    if (value === "swap" && e.key === "Enter") {
      e.preventDefault();
      setInstead(true);
    }
  };
  const { spec } = cases.printout.find((c) => c.name === "plain")!.props as { spec: PrintoutProps["spec"] };
  const tall = { ...spec, body: [...spec.body, ...spec.body, ...spec.body] };
  return (
    <>
      <button type="button" onClick={() => setInstead((i) => !i)}>
        Swap
      </button>
      <button type="button" onClick={() => setChange((n) => n + 1)}>
        <span key={change} ref={pressed}>
          Enter as the page changes
        </span>
      </button>
      <Window title="~/garden — zsh" tabTitle="Garden">
        <Terminal
          store={spoken}
          drawReply={(r) => (r === "print" ? <Printout spec={tall} /> : <Message>{r.text}</Message>)}
          intro="Ask about the garden."
          suggestions={["what grows in the shade?", "when is the shed open?"]}
          history
          field={{ onKeyDown: keys }}
          instead={
            instead && (
              <>
                <p>Something else</p>
                <button type="button" onClick={() => setInstead(false)}>
                  Done
                </button>
              </>
            )
          }
        />
      </Window>
    </>
  );
}

const probes: Record<string, () => ReactNode> = {
  windows: () => <Windows />,
  printout: () => <Shown />,
  // Strict: React starts every effect, stops it and starts it again, as it does while a site is being built.
  portraits: () => <StrictMode><Portraits /></StrictMode>,
  // A name left empty, as an untitled picture's may be.
  "portrait-unnamed": () => <WordPortrait {...(cases["word-portrait"][2].props as unknown as WordPortraitProps)} label="" />,
  terminal: () => <Talking />,
  "link-component": () => (
    <Link component={Fake} href="/x" aria-current="page" prefetch={false}>
      Read the notes
    </Link>
  ),
  // A ref given to the field reaches the <textarea> itself: the probe marks what it receives.
  "text-field-ref": () => (
    <TextField
      multiline
      ref={(e) => {
        if (e) e.dataset.ref = e.tagName.toLowerCase();
      }}
    />
  ),
  // A one-line field takes the kind of text it holds: an email field brings a phone's email keyboard.
  "text-field-email": () => <TextField type="email" name="email" />,
  "question-picker": () => <Pickers />,
  "status-line": () => <Acting />,
  "view-switch": () => <Switches />,
  filter: () => <Filtering />,
  "work-table": () => {
    document.documentElement.dataset.workView = "cards";
    return <Tabling />;
  },
  // A group's name that comes back after another, and pieces in no group on both sides of one.
  "work-table-again": () => <WorkTable items={plenty.slice(0, 6).map((item, i) => ({ ...item, group: [undefined, "own", "studio", "own", undefined, "own"][i] }))} />,
  // A nav drawn with a router's link: each link shows what it was given.
  "nav-link": () => (
    <Nav
      items={[
        { key: "home", href: "#home", label: "notes:" },
        { key: "work", href: "#work", label: "Work" },
      ]}
      current="work"
      inside
      path="~/work/garden"
      link={Given}
    />
  ),
  // A command given as null, false or "", as `command={repo && <>…</>}` gives one when a site has no public code.
  "footer-no-command": () => (
    <>
      <Footer command={null} comment={false}>
        © 2026 A. Writer
      </Footer>
      <Footer command={false}>© 2026 A. Writer</Footer>
      <Footer command="" comment="">
        © 2026 A. Writer
      </Footer>
    </>
  ),
  "reading-tall": () => <Reading tall />,
  "reading-short": () => <Reading tall={false} />,
  "reading-hidden": () => <Reading tall hidden />,
  // A note given as false or null, as `note={busy && "…"}` gives one when there is nothing to say.
  "status-no-note": () => (
    <>
      <Status note={false}>Thinking…</Status>
      <Status note={null}>Thinking…</Status>
    </>
  ),
};

function page(): ReactNode {
  const query = new URLSearchParams(location.search);
  const probe = query.get("probe");
  if (probe) {
    const draw = probes[probe];
    if (!draw) throw new Error(`No probe ${probe}`);
    return <div data-probe={probe}>{draw()}</div>;
  }
  const id = query.get("case") ?? "";
  const [part, name] = id.split("/") as [Part, string];
  const c = cases[part]?.find((x) => x.name === name);
  if (!c) throw new Error(`No case ${id}`);
  document.documentElement.dataset.theme = c.theme ?? "light";
  const Drawn = parts[part] as ComponentType<Record<string, unknown>>;
  // Named slots are props of the same names; the value goes to the part, or to the field its content holds.
  const value = fielded(c) ? undefined : c.value;
  const named = Object.fromEntries(Object.entries(c.slots ?? {}).map(([slot, x]) => [slot, content(x, c.value)]));
  // The case's own element: a list for a list part, with the case's attributes round the part.
  const { tag: Frame, attributes } = frameOf(part, c);
  return (
    <Frame {...attributes}>
      <Drawn {...c.props} {...named} {...(value === undefined ? {} : { defaultValue: value })}>
        {c.text === undefined ? undefined : content(c.text, c.value)}
      </Drawn>
    </Frame>
  );
}

createRoot(document.getElementById("root")!).render(page());
