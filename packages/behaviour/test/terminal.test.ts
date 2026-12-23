// A terminal's conversation: what is asked, the moment it thinks, and what comes back, on a clock of the test's own.
// Its prompt and its scrolling need a page, so they are tested in real browsers (test/twins/terminal.spec.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTerminal, type Ask } from "../src/index.js";

const think = { min: 1000, max: 2000 };
const make = (ask: Ask<string>) => createTerminal<string>({ ask, lost: "lost", word: () => "Reading", think, random: () => 0.5 });
/** The conversation, a line a turn: the question, and its answer or its thinking word. */
const said = (t: { get(): readonly { question: string; word?: string; reply?: string }[] }) =>
  t.get().map((x) => `${x.question}: ${x.reply ?? `${x.word}…`}`);

describe("a terminal's conversation", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("asks at once, as the line is sent, so what the visitor's key press allows is still allowed", () => {
    const ask = vi.fn(() => "yes");
    make(ask).send("  is it?  ");
    expect(ask).toHaveBeenCalledExactlyOnceWith("is it?");
  });

  it("asks nothing for an empty line", () => {
    const ask = vi.fn(() => "yes");
    const t = make(ask);
    t.send("   \n ");
    expect(ask).not.toHaveBeenCalled();
    expect(t.get()).toEqual([]);
  });

  it("thinks for a moment, then the answer takes the thinking line's place", async () => {
    const t = make(() => "yes");
    t.send("is it?");
    expect(said(t)).toEqual(["is it?: Reading…"]);
    await vi.advanceTimersByTimeAsync(1499);
    expect(said(t)).toEqual(["is it?: Reading…"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(said(t)).toEqual(["is it?: yes"]);
  });

  it("measures that moment from the asking: an answer that took longer comes straight away", async () => {
    const t = make(() => new Promise((r) => setTimeout(() => r("late"), 5000)));
    t.send("slow?");
    await vi.advanceTimersByTimeAsync(4999);
    expect(said(t)).toEqual(["slow?: Reading…"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(said(t)).toEqual(["slow?: late"]);
  });

  it("draws no turn for a line that only did something, and takes the thinking one away when that is learnt later", async () => {
    const t = make((line) => (line === "now" ? null : Promise.resolve(null)));
    t.send("now");
    expect(t.get()).toEqual([]);
    t.send("later");
    expect(said(t)).toEqual(["later: Reading…"]);
    // It thinks no longer than it takes to learn it.
    await vi.advanceTimersByTimeAsync(0);
    expect(t.get()).toEqual([]);
  });

  it("takes an answer that is nothing at all as null: it never thinks for ever", async () => {
    const t = make(((line: string) => (line === "now" ? undefined : Promise.resolve(undefined))) as unknown as Ask<string>);
    t.send("now");
    t.send("later");
    await vi.advanceTimersByTimeAsync(0);
    expect(t.get()).toEqual([]);
  });

  it("says so when an answer fails, whether it throws at once or later", async () => {
    const t = make((line) => {
      if (line === "throws") throw new Error("no");
      return Promise.reject(new Error("no"));
    });
    t.send("throws");
    t.send("fails");
    await vi.advanceTimersByTimeAsync(2000);
    expect(said(t)).toEqual(["throws: lost", "fails: lost"]);
  });

  it("keeps two questions asked together apart, each with its own answer, in the order asked", async () => {
    const t = make((line) => (line === "one" ? new Promise((r) => setTimeout(() => r("first"), 9000)) : "second"));
    t.send("one");
    t.send("two");
    const [a, b] = t.get();
    expect(a.id).not.toBe(b.id);
    await vi.advanceTimersByTimeAsync(1500);
    expect(said(t)).toEqual(["one: Reading…", "two: second"]);
    await vi.advanceTimersByTimeAsync(9000);
    expect(said(t)).toEqual(["one: first", "two: second"]);
  });

  it("lets a turn be added, changed and taken away, and a conversation cleared or put back", async () => {
    const t = make(() => "yes");
    const id = t.add("hello", "hi");
    t.update(id, "hi again");
    expect(said(t)).toEqual(["hello: hi again"]);
    t.remove(id);
    expect(t.get()).toEqual([]);
    t.send("is it?");
    t.clear();
    // The answer to a question cleared away doesn't bring it back.
    await vi.advanceTimersByTimeAsync(2000);
    expect(t.get()).toEqual([]);
    t.restore([{ id: 9e15, question: "before", reply: "kept" }]);
    expect(said(t)).toEqual(["before: kept"]);
    expect(t.add("after", "new")).toBeGreaterThan(9e15);
  });

  it("gives every turn an id of its own, those asked within one millisecond too, and each its own answer", async () => {
    const t = make((line) => `re ${line}`);
    t.send("a");
    t.send("b");
    const added = t.add("c", "done");
    const ids = t.get().map((x) => x.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    expect(ids[2]).toBe(added);
    await vi.advanceTimersByTimeAsync(2000);
    expect(said(t)).toEqual(["a: re a", "b: re b", "c: done"]);
  });

  it("gives the same conversation until something changes, and tells whoever listens", () => {
    const t = make(() => "yes");
    const heard = vi.fn();
    const stop = t.subscribe(heard);
    const before = t.get();
    t.remove(1);
    t.clear();
    expect(t.get()).toBe(before);
    expect(heard).not.toHaveBeenCalled();
    t.add("a", "b");
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    t.clear();
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
