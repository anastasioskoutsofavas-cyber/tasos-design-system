// The diagram's rules as data and geometry, with no framework: where boxes sit, how lines run between them, what the
// key lists and which drawings break the rules. Moved from the portfolio with its assertions; the drawings themselves
// are tested in real browsers (test/twins/diagram.spec.ts).
import { describe, expect, it } from "vitest";
import { checkRules, drawing, keyOf, labelBox, labelPlace, layout, leads, minBoxWidth, route, tone, type DiagramSpec, type Line, type Step } from "../src/index.js";

const box = (lane: number, x: number, w = 120, extra: Partial<Step> = {}): Step => ({ name: `b${lane}-${x}`, kind: "agent", lane, x, w, ...extra });
const spec = (steps: Step[], lines: Line[] = [], extra: Partial<DiagramSpec> = {}): DiagramSpec => ({
  name: "t",
  title: "T",
  lanes: ["One", "Two", "Three"],
  steps,
  lines,
  ...extra,
});
const orthogonal = (pts: [number, number][]) => pts.slice(1).every(([x, y], i) => x === pts[i][0] || y === pts[i][1]);

describe("tone", () => {
  it("marks a box by who acts: white for a step, grey for a person, the focus, and the main colour for the outcome", () => {
    expect(tone(box(0, 108))).toBe("step");
    expect(tone(box(0, 108, 120, { kind: "person" }))).toBe("person");
    expect(tone(box(0, 108, 120, { kind: "tool", focal: true }))).toBe("focus");
    expect(tone(box(0, 108, 120, { kind: "made", focal: true }))).toBe("outcome");
    expect(tone(box(0, 108, 120, { kind: "made" }))).toBe("step");
  });
});

describe("layout", () => {
  it("makes a lane its tallest box plus 24px above and below, and centres each box in its lane", () => {
    // A box is 60px, its 20px title bar and 20px for each line of words past the first.
    const L = layout(spec([box(0, 108), box(1, 108, 300, { sub: ["one", "two"] }), box(2, 108)]));
    expect(L.lanes).toEqual([
      { y: 0, h: 128 },
      { y: 128, h: 148 },
      { y: 276, h: 128 },
    ]);
    expect(L.boxes.map((b) => [b.y, b.h])).toEqual([
      [24, 80],
      [152, 100],
      [300, 80],
    ]);
    expect(L.height).toBe(404);
  });

  it("gives every box its 20px title bar, holding its tools or none", () => {
    // Every box is a small window: its title bar takes the place the tag row had only when a box had tags.
    for (const steps of [[box(0, 108, 120, { tools: ["Slack"] }), box(1, 108)], [box(0, 108), box(1, 108)]]) {
      const L = layout(spec(steps));
      expect(L.boxes.map((b) => b.h)).toEqual([80, 80]);
      expect(L.lanes[0].h).toBe(128);
    }
  });

  it("is 960px wide with lanes, its lane names in a 96px column; without lanes it is as wide as its boxes", () => {
    const withLanes = layout(spec([box(0, 108)]));
    expect([withLanes.width, withLanes.label]).toEqual([960, 96]);
    const bare = layout(spec([box(0, 0, 120), box(1, 160, 200)], [], { lanes: undefined }));
    expect([bare.width, bare.label, bare.lanes.length]).toEqual([360, 0, 2]);
  });
});

describe("route", () => {
  const steps = [box(0, 108), box(1, 108, 588), box(2, 108), box(2, 288), box(0, 656, 140), box(2, 804, 140)];
  const s = spec(steps);
  const L = layout(s);

  it("runs straight down where two boxes share width, from one edge to 2px short of the other", () => {
    const r = route(s, { from: 0, to: 1 });
    expect(r.points).toEqual([
      [168, 104],
      [168, 150],
    ]);
    expect(r.ends.map((e) => e.side)).toEqual(["bottom", "top"]);
  });

  it("meets the boxes where `x` pins it", () => {
    expect(route(s, { from: 1, to: 2, x: 148 }).points).toEqual([
      [148, 232],
      [148, 278],
    ]);
  });

  it("runs straight along a lane from side to side", () => {
    const r = route(s, { from: 2, to: 3 });
    expect(r.points).toEqual([
      [228, 320],
      [286, 320],
    ]);
    expect(r.ends.map((e) => e.side)).toEqual(["right", "left"]);
  });

  it("turns once, across first by default, into the target's top", () => {
    const r = route(s, { from: 4, to: 5 });
    expect(r.points).toEqual([
      [796, 64],
      [874, 64],
      [874, 278],
    ]);
    expect(orthogonal(r.points)).toBe(true);
  });

  it("turns down first when asked, into the target's side", () => {
    const r = route(s, { from: 3, to: 4, turn: "down" });
    expect(r.points).toEqual([
      [348, 280],
      [348, 64],
      [654, 64],
    ]);
    expect(r.ends.map((e) => e.side)).toEqual(["top", "left"]);
    expect(L.boxes[4].x).toBe(656);
  });

  it("draws rounded corners and arrowheads as paths, one at each end when the line goes both ways", () => {
    const r = route(s, { from: 4, to: 5 });
    expect(r.d).toMatch(/^M[\d. -]+L[\d. -]+Q/);
    expect(r.heads).toHaveLength(1);
    expect(r.heads[0]).toMatch(/^M.*Z$/);
    expect(route(s, { from: 2, to: 3, both: true }).heads).toHaveLength(2);
    expect(r.d + r.heads.join("")).not.toMatch(/url\(#/);
  });
});

describe("labelBox", () => {
  const s = spec([box(0, 108), box(1, 108, 588), box(2, 108), box(2, 288)]);

  it("sits 8px beside a vertical line, centred on the gap it crosses", () => {
    const r = labelBox(s, { from: 0, to: 1, label: "EVERY HOUR" })!;
    expect(r.x).toBe(176);
    expect(r.y + r.h / 2).toBe(128);
    expect(labelBox(s, { from: 0, to: 1, label: "EVERY HOUR", side: "left" })!.x + labelBox(s, { from: 0, to: 1, label: "EVERY HOUR", side: "left" })!.w).toBe(160);
  });

  it("sits 8px above a line along a lane, centred on it", () => {
    const r = labelBox(s, { from: 2, to: 3, label: "READY" })!;
    expect(r.y + r.h).toBe(312);
    expect(r.x + r.w / 2).toBe(258);
  });

  it("is wider for every tag it carries", () => {
    const plain = labelBox(s, { from: 0, to: 1, label: "EVERY HOUR" })!;
    const tagged = labelBox(s, { from: 0, to: 1, label: "EVERY HOUR", tools: ["Linear"] })!;
    expect(tagged.w).toBeGreaterThan(plain.w + 40);
  });
});

describe("checkRules", () => {
  it("passes a small, tidy diagram", () => {
    expect(checkRules(spec([box(0, 108, 120, { kind: "person" }), box(1, 108)], [{ from: 0, to: 1, label: "EVERY HOUR" }]))).toEqual([]);
  });

  it("keeps a diagram to nine boxes, twelve lines and two highlights", () => {
    expect(checkRules(spec(Array.from({ length: 10 }, (_, i) => box(i % 3, 108 + (i % 2) * 200))))).toContain("more than nine boxes");
    const lines = Array.from({ length: 13 }, () => ({ from: 0, to: 1 }));
    expect(checkRules(spec([box(0, 108), box(1, 108)], lines))).toContain("more than twelve lines");
    const lit = [0, 1, 2].map((l) => box(l, 108, 120, { focal: true }));
    expect(checkRules(spec(lit))).toContain("more than two highlights");
  });

  it("keeps boxes on the 4px grid, inside the board and apart", () => {
    expect(checkRules(spec([box(0, 110)]))).toContain("b0-110 is off the 4px grid");
    expect(checkRules(spec([box(0, 900)]))).toContain("b0-900 runs past the board");
    expect(checkRules(spec([box(0, 40)]))).toContain("b0-40 sits in the lane names");
    expect(checkRules(spec([box(0, 108), box(0, 248)]))).toContain("b0-108 and b0-248 are closer than 32px");
  });

  it("never runs a line behind a box it does not join", () => {
    const steps = [box(2, 108), box(2, 268), box(2, 428)];
    expect(checkRules(spec(steps, [{ from: 0, to: 2 }]))).toContain("the line from b2-108 to b2-428 runs behind b2-268");
  });

  it("keeps the lines on one edge of a box 12px apart", () => {
    const steps = [box(1, 108, 400), box(2, 108), box(0, 108)];
    const problems = checkRules(spec(steps, [{ from: 1, to: 0, x: 160 }, { from: 0, to: 1, x: 168 }]));
    expect(problems).toContain("two lines meet the top of b2-108 closer than 12px");
  });

  it("keeps labels short, clear of every box and of every other line", () => {
    const steps = [box(0, 108), box(1, 108, 588), box(0, 300)];
    expect(checkRules(spec(steps, [{ from: 0, to: 1, label: "A LABEL FAR TOO LONG" }]))).toContain("label A LABEL FAR TOO LONG is over 14 characters");
    expect(checkRules(spec(steps, [{ from: 0, to: 1, label: "EVERY HOUR", tools: ["Linear", "Slack", "GitHub"] }, { from: 1, to: 2 }]))).toContain(
      "label EVERY HOUR covers the line from b1-108 to b0-300",
    );
  });
});

describe("minBoxWidth", () => {
  const box = (s: Partial<Step>): Step => ({ name: "", kind: "agent", lane: 0, x: 0, w: 0, ...s });

  it("is the name's width in JetBrains Mono at 13px (0.6em a letter) plus 12px of padding a side", () => {
    // 6 letters × 7.8px = 46.8px, rounded up to 47, plus 24.
    expect(minBoxWidth(box({ name: "Checks" }))).toBe(71);
  });

  it("is sized by the sub line at 12px when it is wider than the name", () => {
    // 25 letters × 7.2px = 180px, plus 24.
    expect(minBoxWidth(box({ name: "Ask", sub: "from the person who asked" }))).toBe(204);
  });

  it("takes the wider of two sub lines", () => {
    // "the longer second line" is 22 letters × 7.2px = 158.4px, rounded up to 159, plus 24.
    expect(minBoxWidth(box({ name: "Ask", sub: ["short", "the longer second line"] }))).toBe(183);
  });
});

describe("keyOf", () => {
  const steps: Step[] = [
    box(0, 0, 120, { kind: "person" }),
    box(1, 0, 120, { kind: "check", focal: true, name: "The check" }),
    box(2, 0, 120, { kind: "made", focal: true }),
  ];

  it("lists only what a drawing uses, in the key's order", () => {
    const key = keyOf(spec([box(0, 0), box(1, 0)], [{ from: 0, to: 1 }]));
    expect(key).toEqual([
      { mark: "step", text: "A step" },
      { mark: "flow", text: "The flow" },
    ]);
  });

  it("names the focus by its step's name", () => {
    const key = keyOf(spec(steps, [{ from: 0, to: 1 }, { from: 1, to: 2, kind: "logged" }], { logged: "Kept" }));
    expect(key.map((k) => k.mark)).toEqual(["person", "focus", "outcome", "flow", "logged"]);
    expect(key.find((k) => k.mark === "focus")?.text).toBe("The check");
    expect(key.find((k) => k.mark === "logged")?.text).toBe("Kept");
  });

  it("says Both ways once, for any number of lines both ways", () => {
    const key = keyOf(spec(steps, [{ from: 0, to: 1, both: true }, { from: 1, to: 2, both: true }]));
    expect(key.filter((k) => k.mark === "both")).toEqual([{ mark: "both", text: "Both ways" }]);
    expect(key.some((k) => k.mark === "flow")).toBe(false);
  });

  it("lists a tag when a step or a line names where it happens", () => {
    expect(keyOf(spec([box(0, 0, 120, { tools: ["Editor"] })])).some((k) => k.mark === "tag")).toBe(true);
    expect(keyOf(spec([box(0, 0), box(1, 0)], [{ from: 0, to: 1, tools: ["Queue"] }])).some((k) => k.mark === "tag")).toBe(true);
  });
});

describe("checkRules, on names", () => {
  it("names two steps with the same name", () => {
    const twice = spec([box(0, 0, 120, { name: "Draft" }), box(1, 0, 120, { name: "Draft" })]);
    expect(checkRules(twice)).toContain("two steps named Draft");
  });
});

describe("a board's width", () => {
  it("names a box past the board with no lanes too, and in a frame, which takes room of its own", () => {
    const wide = (w: number, extra: Partial<DiagramSpec> = {}) => checkRules(spec([box(0, 0, w)], [], { lanes: undefined, ...extra }));
    expect(wide(960)).toEqual([]);
    expect(wide(964)).toEqual(["b0-0 runs past the board"]);
    expect(wide(928, { frame: "F" })).toEqual([]);
    expect(wide(932, { frame: "F" })).toEqual(["b0-0 runs past the board"]);
  });
});

describe("labelPlace", () => {
  const steps = [box(0, 108, 120), box(1, 108, 120), box(1, 400, 120)];
  const lines: Line[] = [
    { from: 0, to: 1, label: "right" },
    { from: 0, to: 1, label: "left", side: "left" },
    { from: 1, to: 2, label: "above" },
    { from: 1, to: 2 },
  ];
  const s = spec(steps, lines);
  const L = layout(s);

  it("measures a label from the corner of the box that carries it: its left edge, its right one, or its middle", () => {
    const [right, left, above] = lines.map((l) => labelBox(s, l, L)!);
    const b = L.boxes[1];
    expect(labelPlace(s, lines[0], 1, L)).toEqual({ side: "right", y: right.y - b.y, h: right.h, x: right.x - b.x });
    expect(labelPlace(s, lines[1], 1, L)).toEqual({ side: "left", y: left.y - b.y, h: left.h, right: b.x + b.w - (left.x + left.w) });
    expect(labelPlace(s, lines[2], 1, L)).toEqual({ side: "above", y: above.y - b.y, h: above.h, x: above.x + above.w / 2 - b.x });
  });

  it("places nothing for a line with no words", () => {
    expect(labelPlace(s, lines[3], 1, L)).toBeUndefined();
  });
});

describe("drawing", () => {
  const s = spec(
    [box(0, 12, 160, { tools: ["Mail"], detail: "Reads it", sub: "reads" }), box(0, 240, 160), box(1, 240, 160, { kind: "person" })],
    [{ from: 0, to: 1, label: "note", both: true }, { from: 2, to: 0, kind: "logged", label: "keeps" }],
    { frame: "The desk", caption: "A desk." },
  );
  const d = drawing(s);

  it("is everything a framework draws, worked out once", () => {
    expect(drawing(s)).toBe(d);
    const L = layout(s);
    expect(d.size).toEqual({ "--w": `${L.width}px`, "--h": `${L.height}px` });
    expect(d.box).toBe(`0 0 ${L.width} ${L.height}`);
    // A rule over the first lane and under each, and the one beside their names.
    expect(d.rules.map((r) => r.outer)).toEqual([true, false, false, true, true]);
    expect(d.lanes.map((l) => l.name)).toEqual(["One", "Two", "Three"]);
    expect(d.wires.map((w) => [w.join, w.both, w.d])).toEqual(s.lines.map((l) => [l.kind ?? "flow", !!l.both, route(s, l, L).d]));
    expect(d.key).toEqual(keyOf(s));
    expect(d.tags).toBe(true);
  });

  it("gives each step its box, its words and the lines' words that go with it", () => {
    const [first, second, third] = d.steps;
    expect(first).toMatchObject({ name: "b0-12", kind: "agent", word: "Agent", tone: "step", subs: ["reads"], detail: "Reads it", tools: ["Mail"], both: false });
    expect(first.place["--bw"]).toBe("160px");
    expect(second).toMatchObject({ both: true, join: "flow" });
    expect(second.before.map((l) => [l.word, l.place, l.from])).toEqual([["note", "join", undefined]]);
    const others = d.steps.flatMap((st) => st.inside.map((l) => [st.name, l.word, l.place, l.from]));
    expect(others).toEqual([[third.name, "keeps", "out", ", to b0-12"]].filter(() => others[0][2] === "out").concat(others[0][2] === "out" ? [] : [["b0-12", "keeps", "into", ", from b1-240"]]));
    // Only the side a label is on is said: an unset one would be drawn as the word "undefined".
    for (const l of d.steps.flatMap((st) => [...st.before, ...st.inside])) expect(Object.values(l.at).every((v) => /^-?[\d.]+px$/.test(v))).toBe(true);
  });

  it("has no lanes and no rules where the drawing names none", () => {
    const plain = drawing({ ...s, lanes: undefined });
    expect([plain.rules, plain.lanes]).toEqual([[], []]);
  });
});

describe("checkRules, on words that don't fit", () => {
  const one = (s: Partial<Step>, w = 120) => checkRules(spec([box(0, 108, w, { name: "Draft", ...s })]));

  it("names a box narrower than its words", () => {
    expect(one({ name: "A name far too long for it" })).toEqual(["A name far too long for it is wider than its box"]);
    expect(one({ sub: "a sub line far too long for it" })).toEqual(["Draft is wider than its box"]);
    // Exactly as wide as its words is wide enough.
    expect(one({ name: "Fourteen chars" }, 136)).toEqual([]);
  });

  it("names a bar narrower than its tools, which it draws in one row parted by dots", () => {
    expect(one({ tools: ["Editor", "Queue"] }, 132)).toEqual([]);
    expect(one({ tools: ["Editor", "Queue", "Calendar", "Mail"] }, 132)).toEqual(["Draft's tools are wider than its box"]);
  });

  it("names tools on a line with no label, which a board never shows", () => {
    const line = (l: Partial<Line>) => checkRules(spec([box(0, 108), box(1, 108)], [{ from: 0, to: 1, ...l }]));
    expect(line({ tools: ["Queue"] })).toEqual(["the line from b0-108 to b1-108 has tools and no label, so its tools are not shown"]);
    expect(line({ tools: [] })).toEqual([]);
    expect(line({ label: "sent", tools: ["Queue"] })).toEqual([]);
  });
});

describe("words that leave nothing out", () => {
  const steps = [box(0, 108, 120, { name: "Writer" }), box(1, 108, 120, { name: "Draft" }), box(2, 108, 120, { name: "Page" })];

  it("says a line runs both ways where it can't be drawn between two steps", () => {
    expect(leads(spec(steps), { from: 0, to: 2, both: true }, "into")).toBe("both ways with Writer");
    expect(leads(spec(steps), { from: 2, to: 0, both: true }, "out")).toBe("both ways with Writer");
    expect(leads(spec(steps), { from: 0, to: 2 }, "into")).toBe("from Writer");
    expect(leads(spec(steps), { from: 2, to: 0 }, "out")).toBe("to Writer");
    expect(leads(spec(steps), { from: 0, to: 1, both: true }, "join")).toBeUndefined();
    // Between two neighbours the stacked line has an arrow at each end, which only the eye sees.
    const d = drawing(spec(steps, [{ from: 0, to: 2, both: true, label: "in step" }]));
    expect(d.steps[2].inside[0].from).toBe(", both ways with Writer");
  });

  it("draws no list for a step or a line with an empty one", () => {
    const d = drawing(spec([box(0, 108, 120, { tools: [] }), box(1, 108)], [{ from: 0, to: 1, label: "sent", tools: [] }]));
    expect(d.steps[0].tools).toBeUndefined();
    expect(d.steps[1].before[0].tools).toBeUndefined();
  });

  it("names every step in focus in the key", () => {
    const two = [box(0, 108, 120, { name: "Check", focal: true }), box(1, 108, 120, { name: "Review", focal: true })];
    expect(keyOf(spec(two)).find((k) => k.mark === "focus")?.text).toBe("Check, Review");
  });
});
