// A stand-in for Figma, for the tests: as much of its plugin API as the plugin uses, and as strict. It refuses what
// Figma refuses, with Figma's kind of message, and it works out sizes as auto layout does, near enough to compare them.
// What real Figma does differently is first made to fail here, then fixed in the plugin: figma.test.ts holds its answers.

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Paint { type: string; color: { r: number; g: number; b: number }; opacity?: number; visible?: boolean; boundVariables?: Any }

const f32 = Math.fround;
/** A description as Figma keeps it: nothing at either end, and one kind of line end. */
const told = (v: string) => v.replace(/\r\n?/g, "\n").trim();
const LETTER = 0.6;
const NODE_FIELDS = ["height", "width", "itemSpacing", "paddingLeft", "paddingRight", "paddingTop", "paddingBottom", "topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius", "minWidth", "maxWidth", "minHeight", "maxHeight", "strokeWeight", "strokeTopWeight", "strokeRightWeight", "strokeBottomWeight", "strokeLeftWeight", "opacity"];
const TEXT_FIELDS = { fontFamily: "STRING", fontSize: "FLOAT", fontWeight: "FLOAT", lineHeight: "FLOAT", letterSpacing: "FLOAT" } as Record<string, string>;
/** Where each kind of variable can be offered, in the order Figma says them back. */
const SCOPES: Record<string, string[]> = {
  COLOR: ["ALL_SCOPES", "ALL_FILLS", "FRAME_FILL", "SHAPE_FILL", "TEXT_FILL", "STROKE_COLOR", "EFFECT_COLOR"],
  FLOAT: ["ALL_SCOPES", "TEXT_CONTENT", "CORNER_RADIUS", "WIDTH_HEIGHT", "GAP", "STROKE_FLOAT", "EFFECT_FLOAT", "OPACITY", "COLOR_OPACITY", "FONT_WEIGHT", "FONT_SIZE", "LINE_HEIGHT", "LETTER_SPACING", "PARAGRAPH_SPACING", "PARAGRAPH_INDENT"],
  STRING: ["ALL_SCOPES", "TEXT_CONTENT", "FONT_STYLE", "FONT_FAMILY"],
  BOOLEAN: ["ALL_SCOPES"],
};
const FILLS = ["FRAME_FILL", "SHAPE_FILL", "TEXT_FILL"];
/** The weight each style's name stands for, as fonts write it. */
const STYLES: Record<string, number> = { Thin: 100, Light: 300, Regular: 400, Book: 400, Medium: 500, SemiBold: 600, "Semi Bold": 600, Semibold: 600, Demi: 600, Bold: 700, "Extra Bold": 800, Heavy: 800, Black: 900, "Ultra Light": 200, W6: 600 };
const weightOf = (style: string) => STYLES[style.replace(/ ?Italic$/, "") || "Regular"];
/** The ways the fonts Figma has itself can be varied. */
const AXES: Record<string, string[]> = { Inter: ["slnt", "wght"], "JetBrains Mono": ["wght"] };
/** Numbers that may be none. */
const NONE = ["maxLines", "minWidth", "maxWidth", "minHeight", "maxHeight"];
/** What a copy made smaller has less of. */
const SCALED = ["width", "height", "x", "y", "endX", "endY", "itemSpacing", "paddingLeft", "paddingRight", "paddingTop", "paddingBottom", "strokeWeight", "strokeTopWeight", "strokeRightWeight", "strokeBottomWeight", "strokeLeftWeight", "topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius", "fontSize", "minWidth", "maxWidth", "minHeight", "maxHeight"];
const notUnderlined = (field: string) => `in set_${field}: Cannot set text decoration ${field.slice("textDecoration".length).toLowerCase()} on a non-underlined text range`;
const deepFreeze = <T>(v: T): T => {
  if (v && typeof v === "object") for (const x of Object.values(Object.freeze(v))) deepFreeze(x);
  return v;
};
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/**
 * `fonts`: each family with one of its styles, which stands behind a slash where it has a space. `axes`: the ways a family can
 * be varied, where that isn't as with Figma's own.
 */
export interface Options { fonts?: string[]; axes?: Record<string, string[] | null> }

/** A new, empty file open in Figma. `again()` is the plugin started anew on it. `stopAfter(n)` makes the n-th thing made or waited for from then on fail, as a plugin closed halfway. */
export function standIn({ fonts = ["Inter Regular", "Inter Bold", "JetBrains Mono Regular", "JetBrains Mono Bold"], axes: more = {} }: Options = {}) {
  const axes = { ...AXES, ...more };
  const known = fonts.map((f) => (f.includes("/") ? f.split("/") : [f.slice(0, f.lastIndexOf(" ")), f.slice(f.lastIndexOf(" ") + 1)])).map(([family, style]) => ({ family, style }));
  const stylesOf = (family: string) => known.filter((f) => f.family === family).map((f) => f.style);
  /** A font as Figma says it back: one that can be varied says by how much, in each way it can be. */
  const fontName = (f: Any, weight = weightOf(f.style)) => {
    const ways = axes[f.family];
    for (const way of Object.keys(f.variationSettings ?? {})) if (!ways?.includes(way)) throw new Error(`in set_fontName: "${way}" is not a valid variation setting. Font "${f.family}" ${ways ? `has ${ways.join(", ")}` : "has no variation axes"}.`);
    return { family: f.family, style: f.style, ...(ways && { variationSettings: { ...Object.fromEntries(ways.map((way) => [way, { wght: weight, wdth: 100, slnt: /Italic/.test(f.style) ? -10 : 0 }[way] ?? 0])), ...f.variationSettings } }) };
  };
  let ids = 1;
  let left = Infinity;
  let skipHidden = false;
  const open = new Set<Any>();
  const id = () => `1:${ids++}`;
  const making = () => {
    if (left-- <= 0) throw new Error("The plugin was closed");
  };
  const loaded = new Set<string>();
  const collections = new Map<string, Any>();
  const variables = new Map<string, Any>();
  const textStyles = new Map<string, Any>();
  const sync = (name: string) => () => {
    throw new Error(`in ${name}: Cannot call with documentAccess: dynamic-page. Use ${name}Async instead.`);
  };
  /** A variable's value, through its links. */
  const resolve = (v: Any): Any => {
    const value = Object.values(v._values)[0] as Any;
    return value?.type === "VARIABLE_ALIAS" ? resolve(variables.get(value.id)) : value;
  };
  const alias = (v: Any) => ({ type: "VARIABLE_ALIAS", id: v.id });
  const needFont = (f: Any) => {
    if (!loaded.has(`${f.family} ${f.style}`)) throw new Error(`Cannot write to node with unloaded font "${f.family} ${f.style}". Please call figma.loadFontAsync({ family: "${f.family}", style: "${f.style}" }) and await the returned promise first.`);
  };

  class Data {
    _shared: Record<string, string> = {};
    id = id();
    /** What was never noted on a copy it says as its original does by now. */
    getSharedPluginData(space: string, key: string): string {
      const it = this as Any;
      return this._shared[`${space}/${key}`] ?? (it.type === "INSTANCE" ? it.original.getSharedPluginData(space, key) : "");
    }
    setSharedPluginData(space: string, key: string, value: string) {
      if (!/^\w{3,}$/.test(space)) throw new Error("The namespace must be at least 3 letters, numbers or underscores");
      if (typeof value !== "string") throw new Error("Expected a string");
      if (value.length > 100_000) throw new Error("in setSharedPluginData: This pluginData entry exceeds 100 kB per entry limit.");
      this._shared[`${space}/${key}`] = value;
    }
    getSharedPluginDataKeys(space: string): string[] {
      const it = this as Any;
      const own = Object.keys(this._shared).filter((k) => k.startsWith(`${space}/`)).map((k) => k.slice(space.length + 1));
      return [...new Set([...own, ...(it.type === "INSTANCE" ? it.original.getSharedPluginDataKeys(space) : [])])].filter((k) => this.getSharedPluginData(space, k));
    }
  }

  class Node extends Data {
    _name: string;
    _parent: Node | null = null;
    _children: Node[] | null = null;
    _bound: Record<string, Any> = {};
    _refs: Any = null;
    _raw: Record<string, Any>;
    _defs: Record<string, Any> | null = null;
    _main: Node | null = null;
    _ghost: Node | null = null;
    _props: Record<string, Any> = {};
    /** What a words property holds besides its words: their underline. */
    _over: Record<string, Any> = {};
    _drawn: Node[] | null = null;
    /** In a copy: its slots, by the property each comes from, each with what it holds once that is its own. */
    _slots = new Map<Any, Node>();
    _own = false;
    /** In a slot: the property it had, if that was deleted. */
    _lost = "";
    /** In a copy: the fields it has of its own, whatever its original says. */
    _mine = new Set<string>();
    /** In a text: what isn't the same in all of it. */
    _several = new Set<string>();
    /** In a copy: the layer it shows. */
    _from: Node | null = null;
    /** A copy made smaller or larger with all in it: by how much. */
    _scale = 1;
    removed = false;
    type: string;
    /** Only what can hold layers has them: asked whether it has any, words say no. */
    declare readonly children: readonly Node[];

    constructor(type: string) {
      super();
      this.type = type;
      this._name = { FRAME: "Frame", RECTANGLE: "Rectangle", TEXT: "Text", VECTOR: "Vector", GROUP: "Group", SECTION: "Section", COMPONENT: "Component", SLOT: "Slot" }[type] ?? type;
      if (["FRAME", "COMPONENT", "COMPONENT_SET", "SECTION", "PAGE", "SLOT", "GROUP"].includes(type)) this._children = [];
      this._raw = { x: 0, y: 0, width: 100, height: 100, visible: true };
      if (type !== "PAGE" && type !== "SECTION") Object.assign(this._raw, { opacity: 1, isMask: false, effects: [], layoutPositioning: "AUTO", constraints: { horizontal: "MIN", vertical: "MIN" }, endX: 0, endY: 0 });
      // A group is only what it holds: it has no colour, no line and no corners.
      if (type !== "PAGE" && type !== "SECTION" && type !== "GROUP") {
        // A new part's white is there but hidden, where a frame's shows.
        const white = f32(type === "RECTANGLE" ? 217 / 255 : 1);
        Object.assign(this._raw, { fills: ["RECTANGLE", "FRAME", "COMPONENT"].includes(type) ? [{ type: "SOLID", color: { r: white, g: white, b: white }, opacity: 1, visible: type !== "COMPONENT", boundVariables: {} }] : [], strokes: [], strokeWeight: 1, strokeAlign: "INSIDE", minWidth: null, maxWidth: null, minHeight: null, maxHeight: null });
        for (const c of ["topLeft", "topRight", "bottomLeft", "bottomRight"]) this._raw[`${c}Radius`] = type === "COMPONENT_SET" ? 5 : 0;
        if (type !== "TEXT") this._raw.cornerSmoothing = 0;
        for (const s of ["Top", "Right", "Bottom", "Left"]) this._raw[`stroke${s}Weight`] = 1;
      }
      if (type === "SECTION") this._raw.fills = [];
      if (["FRAME", "COMPONENT", "COMPONENT_SET", "INSTANCE", "SLOT"].includes(type)) {
        Object.assign(this._raw, { layoutMode: "NONE", itemSpacing: 0, paddingLeft: 0, paddingRight: 0, paddingTop: 0, paddingBottom: 0, primaryAxisAlignItems: "MIN", counterAxisAlignItems: "MIN", strokesIncludedInLayout: false, clipsContent: type !== "COMPONENT", sizeH: "FIXED", sizeV: "FIXED" });
      } else Object.assign(this._raw, { sizeH: "FIXED", sizeV: "FIXED" });
      if (["COMPONENT", "COMPONENT_SET"].includes(type)) Object.assign(this._raw, { description: "", documentationLinks: [] });
      if (type === "TEXT") {
        Object.assign(this._raw, { characters: "", fontName: fontName({ family: "Inter", style: "Regular" }), fontSize: 12, lineHeight: { unit: "AUTO" }, letterSpacing: { unit: "PERCENT", value: 0 }, textDecoration: null, textDecorationOffset: null, textDecorationThickness: null, textAutoResize: "WIDTH_AND_HEIGHT", textAlignHorizontal: "LEFT", textTruncation: "DISABLED", maxLines: null, textStyleId: "", hyperlink: null, fills: [{ type: "SOLID", color: { r: 0, g: 0, b: 0 } }], strokeAlign: "OUTSIDE", sizeH: "HUG", sizeV: "HUG" });
      }
      if (this._children || type === "INSTANCE") Object.defineProperty(this, "children", { get: this.holds });
      Object.seal(this);
    }

    get name() {
      this.there("get_name");
      return this._name;
    }
    set name(v: string) {
      this.mine("name");
      // A slot and its property have one name, in every look.
      const property = this.type === "SLOT" && !this.inCopy() && this._refs?.slotContentId;
      const owner = property && (this._parent?._parent?.type === "COMPONENT_SET" ? this._parent._parent : this._parent);
      if (owner && v !== this._name) owner.editComponentProperty(property, { name: v });
      else this._name = v;
    }
    get parent() { return this._parent; }
    /** Where it is on the page, and that with what sticks out of it: a line on its edge or outside it, clipped or not. */
    get absoluteBoundingBox(): Any {
      const up = this._parent && this._parent.type !== "PAGE" ? this._parent.absoluteBoundingBox : { x: 0, y: 0 };
      const me = this as Any;
      return { x: up.x + me.x, y: up.y + me.y, width: me.width, height: me.height };
    }
    get absoluteRenderBounds(): Any {
      const own = this.absoluteBoundingBox;
      const out = { INSIDE: 0, CENTER: 0.5, OUTSIDE: 1 }[this._raw.strokeAlign as string] ?? 0;
      const [top, right, bottom, left] = ["Top", "Right", "Bottom", "Left"].map((side) => (this.lined() ? out * this.get(`stroke${side}Weight`) : 0));
      const past = { top, right, bottom, left };
      // A shadow is cast from the outer edge of the line, by what has a colour.
      for (const e of this.lined() || ((this as Any).fills ?? []).some((p: Paint) => p.visible !== false && p.opacity !== 0) ? (this as Any).effects : []) {
        if (e.type !== "DROP_SHADOW" || !e.visible || this.type === "TEXT") continue;
        const grown = e.radius + e.spread;
        for (const [side, by, line] of [["top", -e.offset.y, top], ["right", e.offset.x, right], ["bottom", e.offset.y, bottom], ["left", -e.offset.x, left]] as const) past[side] = Math.max(past[side], line + grown + by);
      }
      Object.assign(own, { x: own.x - past.left, y: own.y - past.top, width: own.width + past.left + past.right, height: own.height + past.top + past.bottom });
      if (!this._children || this._raw.clipsContent) return own;
      const all = [own, ...this.children.map((n: Any) => n.absoluteRenderBounds)];
      const [x, y] = [Math.min(...all.map((b) => b.x)), Math.min(...all.map((b) => b.y))];
      return { x, y, width: Math.max(...all.map((b) => b.x + b.width)) - x, height: Math.max(...all.map((b) => b.y + b.height)) - y };
    }
    async exportAsync(how: Any) {
      if (how?.format !== "PNG") throw new Error("the stand-in exports PNG only");
      return new Uint8Array([137, 80, 78, 71]);
    }
    holds(): readonly Node[] {
      this.there("get_children");
      // A page a plugin hasn't asked for keeps what it holds to itself.
      if (this.type === "PAGE" && !open.has(this)) throw new Error("in get_children: Cannot access children on a page that has not been explicitly loaded. Call page.loadAsync() first.");
      const seen = (all: Node[]) => (skipHidden && this.copied() ? all.filter((n) => n._raw.visible) : all);
      if (this.type === "INSTANCE") return seen(this.drawn());
      return Object.freeze([...seen(this._children!)]);
    }
    /** What is gone has nothing to say but that. */
    there(what: string) {
      if (this.removed) throw new Error(`in ${what}: The node with id "${this.id}" does not exist`);
    }
    getSharedPluginData(space: string, key: string) {
      this.there("getSharedPluginData");
      return super.getSharedPluginData(space, key);
    }
    /** Every write passes here: is it this node's, and does this kind of node have it. */
    mine(field: string) {
      if (this.removed) this.there(`set_${field}`);
    }
    get(field: string) {
      if (!(field in this._raw)) return undefined;
      const b = this._bound[field];
      if (!b) return this._raw[field];
      const n = resolve(variables.get(b.id));
      // How see-through a layer is runs from 0 to 1, but a variable's number for it is a percentage.
      return f32(field === "opacity" ? Math.max(0, Math.min(1, n / 100)) : n);
    }
    put(field: string, v: Any) {
      this.mine(field);
      if (!(field in this._raw)) throw new TypeError(`Cannot add property ${field}, object is not extensible`);
      if (typeof this._raw[field] === "number" && !(v === null && NONE.includes(field)) && (typeof v !== "number" || Number.isNaN(v))) throw new Error(`in set_${field}: Property "${field}" failed validation: Expected number, received ${typeof v}`);
      delete this._bound[field];
      this._raw[field] = typeof v === "number" ? f32(v) : v;
      this.keep(field);
    }
    /** In a copy: what is set on it is its own from then on, unless it is what its original has. */
    keep(...fields: string[]) {
      if (this.type !== "INSTANCE") return;
      const from = this.original._raw;
      for (const f of fields) this._mine[JSON.stringify(from[f]) === JSON.stringify(this._raw[f]) ? "delete" : "add"](f);
    }

    // The tree.
    adopt(n: Node, i: number) {
      if (!this._children) throw new Error(`in appendChild: ${this.type} can't hold children`);
      this.mine("children");
      n.mine("parent");
      if (this.type === "COMPONENT_SET" && n.type !== "COMPONENT") throw new Error("in appendChild: Cannot move node. New parent is a component set, which only holds components");
      this.touch();
      const from = n._parent;
      if (from) from.drop(n);
      if (i < 0 || i > this._children.length) throw new Error("in insertChild: index out of range");
      if (this.copied()) n = this.flat(n, i);
      else this._children.splice(i, 0, n);
      n._parent = this;
      // A slot in another of its part is off its property. The part keeps that, with nothing in it.
      const below = (m: Node): Node[] => [m, ...(m._children ?? []).flatMap(below)];
      if (this.inSlot()) for (const m of below(n)) if (m.type === "SLOT") m._refs = {};
      if (n.type === "COMPONENT" && from !== this) {
        if (from?.type === "COMPONENT_SET") n.leave(from);
        if (this.type === "COMPONENT_SET") n.join(this);
      }
      if (!this.laid()) {
        n._raw.layoutPositioning = "AUTO";
        if (n._raw.sizeH === "FILL") n._raw.sizeH = "FIXED";
        if (n._raw.sizeV === "FILL") n._raw.sizeV = "FIXED";
      }
    }
    /** Puts something in a copy's slot. It can have no slot of its own there: each is a plain box from then on, and one that was put there itself is two. */
    flat(n: Node, i: number): Node {
      const plain = (m: Node) => {
        if (m.type === "INSTANCE") return m;
        if (m.type === "SLOT") Object.assign(m, { type: "FRAME", _refs: null });
        m._children?.forEach(plain);
        return m;
      };
      const all = n.type === "SLOT" ? [n.twin(), n.twin()].map((twin) => Object.assign(plain(twin), { _parent: this })) : [plain(n)];
      if (n.type === "SLOT") Object.assign(n, { _parent: null, removed: true });
      this._children!.splice(i, 0, ...all);
      return all[0];
    }
    /** Every copy there is of a look, wherever it stands. */
    copies(): Node[] {
      const below = (n: Node): Node[] => [n, ...(n._children ?? []).flatMap(below), ...[...n._slots.values()].flatMap((slot) => (slot._own ? below(slot) : []))];
      return pages.flatMap(below).filter((n) => n.type === "INSTANCE" && n._main === this);
    }
    /** Its words and slots go from properties of one part to those of another, and what its copies hold in them goes too. */
    onto(give: (key: string) => string) {
      const now = new Map<string, string>();
      const its = (n: Node): Node[] => (n._children ?? []).flatMap((c) => [c, ...its(c)]);
      for (const n of its(this)) for (const [k, key] of Object.entries(n._refs ?? {}) as [string, string][]) {
        if (!now.has(key)) now.set(key, give(key));
        n._refs[k] = now.get(key);
      }
      for (const c of this.copies()) for (const [was, is] of [...now].map((keys) => keys.map((k) => k.split("#")[1]))) {
        if (was === is) continue;
        if (was in c._props) c._props[is] = c._props[was];
        delete c._props[was];
        if (c._slots.has(was)) c._slots.set(is, c._slots.get(was)!);
        c._slots.delete(was);
      }
    }
    /** A look that goes out of its part is called by that and by its values, and has properties of its own, under new numbers. */
    leave(set: Node) {
      this._name = [set._name, ...this._name.split(", ").map((p) => p.split("=")[1] ?? p)].join("/");
      this._defs = {};
      this.onto((key) => {
        const own = `${key.split("#")[0]}#${ids++}:0`;
        this._defs![own] = copy(set._defs![key]);
        return own;
      });
    }
    /** One that goes into a part has its properties of the same names, and adds those it lacks. Its values are taken for that part's, in their order. */
    join(set: Node) {
      if (this._name.includes("/") && !this._name.includes("=")) {
        const values = this._name.split("/");
        if (values[0] === set._name) values.shift();
        const props = (set._children!.find((c) => c !== this)?._name ?? "").split(", ").map((p) => p.split("=")[0]);
        this._name = values.map((v, i) => `${props[i] || `Property ${i + 1}`}=${v}`).join(", ");
      }
      const its = this._defs ?? {};
      this._defs = {};
      this.onto((key) => {
        const same = Object.keys(set._defs!).find((k) => k.split("#")[0] === key.split("#")[0] && set._defs![k].type === its[key]?.type);
        if (!same && its[key]) set._defs![key] = its[key];
        return same ?? key;
      });
      for (const [key, def] of Object.entries(its)) if (!Object.keys(set._defs!).some((k) => k.split("#")[0] === key.split("#")[0] && set._defs![k].type === def.type)) set._defs![key] = def;
    }
    /** What a slot in a copy holds becomes the copy's own as soon as it changes. */
    touch() {
      if (this.type === "SLOT" && this._parent?.inCopy()) {
        if (!this._parent.keeps(this)) throw new Error("in appendChild: the stand-in can't change a slot in a copy inside a copy");
        this._own = true;
      } else if (this.inCopy()) throw new Error("in appendChild: Cannot move node. New parent is an instance or is inside of an instance");
    }
    inSlot(): boolean { return this.type === "SLOT" || (this._parent?.inSlot() ?? false); }
    /** Whether it is a copy, or anything in one, slots too. */
    copied(): boolean { return this.type === "INSTANCE" || (this._parent?.copied() ?? false); }
    inCopy(): boolean { return this.type === "INSTANCE" || (this.type !== "SLOT" && (this._parent?.inCopy() ?? false)); }
    keeps(slot: Node): boolean { return this.type === "INSTANCE" ? [...this._slots.values()].includes(slot) : (this._parent?.keeps(slot) ?? false); }
    drop(n: Node) {
      const i = this._children!.indexOf(n);
      if (i < 0) throw new Error("in remove: the slot was drawn again since this layer was read");
      this.touch();
      this.emptying(() => this._children!.splice(i, 1));
    }
    /** Does something that may leave it with nothing in its row: it then keeps the size it had. */
    emptying(change: () => void) {
      const was = this.laid() && this.kids().length ? [f32(this.width), f32(this.height)] : null;
      change();
      if (was && !this.kids().length) [this._raw.width, this._raw.height] = was;
    }
    appendChild(n: Node) { this.adopt(n, (this._children?.length ?? 0) - (n._parent === this ? 1 : 0)); }
    insertChild(i: number, n: Node) {
      // Figma counts the places before it takes the layer out of its own.
      const from = n._parent === this ? this._children!.indexOf(n) : -1;
      this.adopt(n, from >= 0 && from < i ? i - 1 : i);
    }
    remove() {
      this.mine("remove");
      const from = this._parent;
      if (from) from.drop(this);
      if (this.type === "COMPONENT") this.haunt(from);
      this._parent = null;
      this.removed = true;
      if (this._children) for (const c of [...this._children]) c.remove();
    }
    /** It isn't there any more, nor is what it holds: Figma has made others in their place. */
    gone() {
      Object.assign(this, { _parent: null, removed: true });
      this._children?.forEach((c) => c.gone());
    }
    /** A part's look that is deleted lives on for its copies with all it had: in no place and under another name, or in its part when all of that went. */
    haunt(set: Node | null) {
      const ghost = new Node("COMPONENT");
      if (set?.type === "COMPONENT_SET" && !set.removed) this.leave(set);
      if (set?.removed) set._ghost ??= Object.assign(new Node("COMPONENT_SET"), { id: set.id, _name: set._name, _shared: set._shared, _defs: copy(set._defs), _children: [] });
      Object.assign(ghost, { id: this.id, _name: this._name, _bound: this._bound, _refs: this._refs, _shared: this._shared, _defs: copy(this._defs), _children: this._children, _parent: set?._ghost ?? null });
      set?._ghost?._children!.push(ghost);
      Object.assign(ghost._raw, this._raw);
      for (const c of ghost._children!) c._parent = ghost;
      this._children = [];
      this._ghost = ghost;
    }
    /** What a copy copies, if only what is left of it. */
    get original(): Node { return this._main!._ghost ?? this._main!; }
    findAll(want: (n: Node) => boolean = () => true): Node[] {
      return this.children.flatMap((c) => [...(want(c) ? [c] : []), ...(c._children || c.type === "INSTANCE" ? c.findAll(want) : [])]);
    }
    findAllWithCriteria({ types }: { types: string[] }): Any[] {
      return this.findAll((n: Any) => types.includes(n.type));
    }
    findOne(want: (n: Node) => boolean) { return this.findAll(want)[0] ?? null; }

    // Layout.
    laid() { return this._raw.layoutMode !== undefined && this._raw.layoutMode !== "NONE"; }
    lined() { return (this._raw.strokes ?? []).some((p: Paint) => p.visible !== false); }
    lines(side: string) {
      if (!this._raw.strokesIncludedInLayout || !this.lined() || this._raw.strokeAlign !== "INSIDE") return 0;
      return this._bound.strokeWeight ? this.get("strokeWeight") : this.get(`stroke${side}Weight`);
    }
    axis(h: boolean): number {
      const size = h ? "sizeH" : "sizeV";
      // A copy is as big as its original with its own words, whether or not anyone has looked inside.
      if (this.type === "INSTANCE") this.drawn();
      if (this.pinned(h) === "STRETCH") return this.held(h, this._parent!.axis(h) - this._raw[h ? "x" : "y"] - this._raw[h ? "endX" : "endY"]);
      const up = this._parent;
      if (this._raw[size] === "FILL" && up?.laid()) return this.held(h, this.filled(h, up));
      if (this.type === "TEXT") return this.held(h, this._raw.textAutoResize === "NONE" || (h && this._raw.textAutoResize === "HEIGHT") ? this.get(h ? "width" : "height") : this.words(h));
      if (this._raw[size] !== "HUG" || !this.laid()) return this.held(h, this.get(h ? "width" : "height"));
      return this.held(h, this.around(h));
    }
    /** Not less than its least size, and not more than its most. */
    held(h: boolean, n: number) {
      const [min, max] = h ? ["minWidth", "maxWidth"] : ["minHeight", "maxHeight"];
      return Math.max(this.get(min) ?? 0, Math.min(this.get(max) ?? Infinity, n));
    }
    /** How big it is where it fills its box: across, all the room; along, its share of what the others leave, on top of its own padding. */
    filled(h: boolean, up: Node): number {
      const [a, b] = h ? ["Left", "Right"] : ["Top", "Bottom"];
      const room = up.axis(h) - up.edges(a) - up.edges(b);
      if ((up._raw.layoutMode === "HORIZONTAL") !== h) return Math.max(0, room);
      const row = up.kids();
      const least = (n: Node) => (n.laid() ? n.edges(a) + n.edges(b) : 0);
      const fill = row.filter((c) => c._raw[h ? "sizeH" : "sizeV"] === "FILL");
      const taken = row.reduce((n, c) => n + (fill.includes(c) ? least(c) : c.axis(h)), (row.length - 1) * (up._raw.primaryAxisAlignItems === "SPACE_BETWEEN" ? 0 : up.get("itemSpacing")));
      return least(this) + Math.max(0, room - taken) / fill.length;
    }
    /** Where it stands in its row, one way: after the side's padding and all before it, with the room that is left before, between or after them. */
    placed(h: boolean): number {
      const up = this._parent!;
      const [a, b] = h ? ["Left", "Right"] : ["Top", "Bottom"];
      const start = up.edges(a);
      const room = up.axis(h) - start - up.edges(b);
      const SHARE = { CENTER: 0.5, MAX: 1 } as Record<string, number>;
      if ((up._raw.layoutMode === "HORIZONTAL") !== h) return start + (SHARE[up._raw.counterAxisAlignItems] ?? 0) * (room - this.axis(h));
      const row = up.kids();
      const sizes = row.map((c) => c.axis(h));
      const spread = up._raw.primaryAxisAlignItems === "SPACE_BETWEEN";
      const left = room - sizes.reduce((x, y) => x + y, 0);
      const gap = spread ? Math.max(0, left / Math.max(1, row.length - 1)) : up.get("itemSpacing");
      const at = row.findIndex((c) => c === this || (c._from !== null && c._from === this._from));
      return start + (SHARE[up._raw.primaryAxisAlignItems] ?? 0) * (left - gap * (row.length - 1)) + sizes.slice(0, at).reduce((x, y) => x + y + gap, 0);
    }
    /** What a side of a box takes: its padding, and a line that counts. */
    edges(side: string): number { return this.get(`padding${side}`) + this.lines(side); }
    /** As big as what it holds, one way. Empty, it keeps the size it had. */
    around(h: boolean): number {
      const size = h ? "sizeH" : "sizeV";
      const kids = this.kids();
      if (!kids.length) return this.get(h ? "width" : "height");
      const along = (this._raw.layoutMode === "HORIZONTAL") === h;
      const every = kids.every((c) => c._raw[size] === "FILL");
      const sizes = kids.map((c) => (c._raw[size] === "FILL" ? c.held(h, c.natural(h, along, every)) : c.axis(h)));
      // One that spreads what it holds leaves its gap out.
      const gap = this._raw.primaryAxisAlignItems === "SPACE_BETWEEN" ? 0 : this.get("itemSpacing");
      const inner = along ? sizes.reduce((a, b) => a + b, 0) + Math.max(0, kids.length - 1) * gap : Math.max(0, ...sizes);
      return inner + this.edges(h ? "Left" : "Top") + this.edges(h ? "Right" : "Bottom");
    }
    /**
     * What a layer that fills counts for in a box as big as what it holds. Along the row, the size it had. Across it, what
     * it holds: a plain box for nothing, and words only where all beside them fill too.
     */
    natural(h: boolean, along: boolean, every: boolean): number {
      if (this.type === "INSTANCE") this.drawn();
      if (this.type === "TEXT") return along || every ? this.words(h, true) : 0;
      return this.laid() && (along || this.kids().length) ? this.around(h) : along ? this.get(h ? "width" : "height") : 0;
    }
    /** What a layer out of the row is pinned to, across or down. */
    pinned(h: boolean): string | null { return this._raw.layoutPositioning === "ABSOLUTE" ? this._raw.constraints[h ? "horizontal" : "vertical"] : null; }
    /** Its place and size, one way. Its size is what is left between the two sides when it is pinned to both. */
    stand(h: boolean, at: number, size: number) {
      const [field, end, dim] = h ? ["x", "endX", "width"] : ["y", "endY", "height"];
      const of = this.pinned(h) ? this._parent!.axis(h) : 0;
      this._raw[field] = f32(at - ({ CENTER: (of - size) / 2, MAX: of - size }[this.pinned(h)!] ?? 0));
      if (this.pinned(h) === "STRETCH") Object.assign(this._raw, { [end]: f32(of - at - size), [dim]: f32(size) });
    }
    kids() { return (this.type === "INSTANCE" ? this.drawn() : this._children!).filter((c) => c._raw.layoutPositioning !== "ABSOLUTE" && c._raw.visible); }
    /** How wide its words are, or how tall: in one piece if asked, else in as many lines as its width breaks them into. */
    words(h: boolean, whole = this._raw.textAutoResize === "WIDTH_AND_HEIGHT"): number {
      const s = this._raw.textStyleId ? textStyles.get(this._raw.textStyleId) : this;
      const size = s.typeOf("fontSize");
      const line = s.typeOf("lineHeight");
      const lines = (this._raw.characters as string).split("\n");
      if (h) return f32(Math.max(...lines.map((l) => l.length)) * size * LETTER);
      const room = whole ? Infinity : Math.max(1, Math.floor(this.axis(true) / size / LETTER + 0.001));
      let count = 0;
      for (const l of lines) {
        let at = 0;
        count++;
        for (const word of l.split(" ")) {
          if (at && at + 1 + word.length > room) [at, count] = [0, count + 1];
          at += (at ? 1 : 0) + word.length;
          for (; at > room; at -= room) count++;
        }
      }
      if (this._raw.textTruncation === "ENDING" && this._raw.maxLines) count = Math.min(count, this._raw.maxLines);
      return Math.ceil(f32(count * (typeof line === "number" ? line : line.unit === "PIXELS" ? line.value : Math.round(size * 1.21))));
    }
    /** Does something that changes its words. Out of the row they grow away from the side they are lined up with, whatever they are held to. */
    rewording(change: () => void) {
      const held = this.type === "TEXT" ? { MIN: 0, CENTER: 0.5, MAX: 1 }[this.pinned(true)!] : undefined;
      const was = held === undefined ? 0 : this.axis(true);
      change();
      if (held === undefined) return;
      const lined = { CENTER: 0.5, RIGHT: 1 }[this._raw.textAlignHorizontal as string] ?? 0;
      this._raw.x = f32(this._raw.x + (held - lined) * (this.axis(true) - was));
    }
    typeOf(field: string) { return this._bound[field] ? resolve(variables.get(this._bound[field].id)) : this._raw[field]; }
    get width() { return this.type === "SECTION" || this.type === "PAGE" ? this._raw.width : this.axis(true); }
    get height() { return this.type === "SECTION" || this.type === "PAGE" ? this._raw.height : this.axis(false); }
    resize(w: number, h: number) {
      this.mine("resize");
      if (!(w >= 0.01) || !(h >= 0.01)) throw new Error("in resize: Expected value to be >= 0.01");
      if (this.type === "SECTION") throw new TypeError("resize is not a function");
      // A tie is lost only where the size changes.
      if (f32(w) !== f32(this.width)) delete this._bound.width;
      if (f32(h) !== f32(this.height)) delete this._bound.height;
      const { x, y } = this as Any;
      const words = this.type === "TEXT" && this._raw.textAutoResize !== "NONE";
      const [across, down] = [f32(w) !== f32(this.width), f32(h) !== f32(this.height)];
      if (words && !across && !down) return;
      if (!this.laid()) this.grow(w / this.width, h / this.height);
      Object.assign(this._raw, { width: f32(w), height: f32(h), sizeH: "FIXED", sizeV: "FIXED" });
      this.stand(true, x, w);
      this.stand(false, y, h);
      // Words keep their height to themselves unless they are given another. They are then cut where that ends.
      if (words) Object.assign(this._raw, down ? { textAutoResize: "NONE", maxLines: null } : { textAutoResize: "HEIGHT", sizeV: "HUG" });
      this.keep("width", "height", "sizeH", "sizeV");
    }
    /** What is pinned to a share of its frame, as a drawing's pieces are, grows with it, in groups too. Lines keep their width. */
    grow(across: number, down: number) {
      for (const c of this._children ?? []) {
        if (c.type !== "GROUP" && c._raw.constraints.horizontal !== "SCALE") continue;
        for (const [f, by] of [["x", across], ["width", across], ["y", down], ["height", down]] as const) c._raw[f] = f32(c._raw[f] * by);
        c.grow(across, down);
      }
    }
    /** Makes a copy smaller or larger with all in it, its lines too. */
    rescale(by: number) {
      this.mine("rescale");
      if (this.type !== "INSTANCE") throw new Error("the stand-in rescales copies only");
      this._scale = f32(this._scale * by);
    }
    get scaleFactor() { return this.type === "INSTANCE" ? this._scale : undefined; }
    resizeWithoutConstraints(w: number, h: number) {
      this.mine("resize");
      // One that is as big as what it holds stays so.
      if (!this.laid() || this._raw.sizeH !== "HUG") this._raw.width = f32(w);
      if (!this.laid() || this._raw.sizeV !== "HUG") this._raw.height = f32(h);
    }
    sizing(axis: "sizeH" | "sizeV", v: string) {
      const name = axis === "sizeH" ? "layoutSizingHorizontal" : "layoutSizingVertical";
      this.mine(name);
      const inside = this._parent?.laid() ?? false;
      if (!this.laid() && !inside) throw new Error(`in set_${name}: node must be an auto-layout frame or a child of an auto-layout frame`);
      if (v === "FILL" && (!inside || this._raw.layoutPositioning === "ABSOLUTE")) throw new Error(`in set_${name}: FILL can only be set on children of auto-layout frames`);
      if (v === "HUG" && !this.laid() && this.type !== "TEXT") throw new Error(`in set_${name}: HUG can only be set on auto-layout frames and text children of auto-layout frames`);
      const [h, field] = axis === "sizeH" ? [true, "width"] : [false, "height"];
      if (v === "FIXED") this._raw[field] = this.axis(h);
      if (this.type === "TEXT") {
        // Words that fill their row, or are held to a width, break into lines; held to a height, they no longer grow.
        const was = this._raw.textAutoResize;
        if (v !== "HUG" && !h) Object.assign(this._raw, { width: this.axis(true), textAutoResize: "NONE", sizeH: this._raw.sizeH === "HUG" ? "FIXED" : this._raw.sizeH });
        else if (v !== "HUG" && was === "WIDTH_AND_HEIGHT") this._raw.textAutoResize = "HEIGHT";
        else if (v === "HUG" && !h && was === "NONE") this._raw.textAutoResize = "HEIGHT";
        else if (v === "HUG" && h) Object.assign(this._raw, { textAutoResize: "WIDTH_AND_HEIGHT", sizeV: "HUG" });
      }
      this._raw[axis] = v;
      this.keep(axis, field);
    }

    // Variables.
    get boundVariables() {
      this.follow();
      const b: Any = {};
      for (const [k, v] of Object.entries(this._bound)) b[k] = this.type === "TEXT" && k in TEXT_FIELDS ? [v] : v;
      // One flat list for all colours, each stop of a gradient too, and one for all of the shadows' fields.
      for (const f of ["fills", "strokes", "effects"]) {
        const ties = (this._raw[f] ?? []).flatMap((p: Any) => p.gradientStops ?? [p]).flatMap((p: Any) => Object.values(p.boundVariables ?? {}));
        if (ties.length) b[f] = ties;
      }
      return deepFreeze(copy(b));
    }
    setBoundVariable(field: string, v: Any) {
      this.mine("boundVariables");
      if (v !== null && typeof v !== "object") throw new Error("in setBoundVariable: expected a variable");
      const type = this.type === "TEXT" && TEXT_FIELDS[field] ? TEXT_FIELDS[field] : NODE_FIELDS.includes(field) ? "FLOAT" : null;
      // On anything but a drawing, a line's width is held by its four sides, and untying it as a whole does nothing.
      if (field === "strokeWeight" && this.type !== "VECTOR") {
        if (v) for (const s of ["strokeTopWeight", "strokeRightWeight", "strokeBottomWeight", "strokeLeftWeight"]) this.setBoundVariable(s, v);
        return;
      }
      if (!type || (type === "FLOAT" && !(field in this._raw))) throw new Error(`in setBoundVariable: ${this.type} has no field ${field} to bind`);
      if (v === null) {
        if (this._bound[field]) this._raw[field] = this.get(field);
        delete this._bound[field];
        return;
      }
      if (v.resolvedType !== type) throw new Error(`in setBoundVariable: ${field} needs a ${type} variable`);
      if (field === "width") this._raw.sizeH = "FIXED";
      if (field === "height") this._raw.sizeV = "FIXED";
      this._bound[field] = alias(v);
    }

    // Component properties.
    get componentPropertyDefinitions() {
      if (this.type === "COMPONENT" && this._parent?.type === "COMPONENT_SET") throw new Error("in get_componentPropertyDefinitions: Can only get component property definitions of a component set or non-variant component");
      if (!this._defs) throw new TypeError("no such property");
      const all: Any = copy(this._defs);
      if (this.type === "COMPONENT_SET") {
        const names = this._children!.map((c) => c._name);
        const sayWhat = new Set(names.map((name) => name.split(", ").map((part) => part.split("=")[0]).sort().join()));
        if (new Set(names).size < names.length || sayWhat.size > 1 || names.some((name) => name.split(", ").some((part) => !part.includes("=")))) throw new Error("in get_componentPropertyDefinitions: Component set has existing errors");
        for (const c of this._children!) for (const part of c._name.split(", ")) {
          const [k, v] = part.split("=");
          all[k] ??= { type: "VARIANT", defaultValue: v, variantOptions: [] };
          if (!all[k].variantOptions.includes(v)) all[k].variantOptions.push(v);
        }
      }
      return deepFreeze(all);
    }
    addComponentProperty(name: string, type: string, defaultValue: Any) {
      this.mine("componentPropertyDefinitions");
      if (!this._defs || (this.type === "COMPONENT" && this._parent?.type === "COMPONENT_SET")) throw new Error("in addComponentProperty: Can only add component property definitions to a component set or non-variant component");
      if (defaultValue === undefined) throw new Error('in addComponentProperty: Property "node.addComponentProperty.defaultValue" failed validation: Expected one of the following, but none matched:\n  Required value missing');
      const key = `${name}#${ids++}:0`;
      this._defs[key] = type === "SLOT" ? { type, description: null, preferredValues: [] } : { type, defaultValue };
      return key;
    }
    editComponentProperty(key: string, to: Any) {
      if (!this._defs?.[key]) throw new Error(`in editComponentProperty: no property ${key}`);
      if (!Object.keys(to).length || (this._defs[key].type === "SLOT" && to.name === key.split("#")[0])) throw new Error("in editComponentProperty: Must pass in valid name, defaultValue, preferredValues, description, or slotSettings");
      if (to.defaultValue !== undefined && this._defs[key].type === "SLOT") throw new Error("in editComponentProperty: a slot has no default value");
      for (const p of to.preferredValues ?? []) if (!/^key-of-/.test(p.key)) throw new Error("in editComponentProperty: preferred values need a part's key");
      const next = to.name === undefined ? key : `${to.name}#${key.split("#")[1]}`;
      const def = { ...this._defs[key], ...to };
      delete def.name;
      delete this._defs[key];
      this._defs[next] = def;
      if (to.defaultValue !== undefined) delete this._over[key.split("#")[1]];
      for (const n of this.findAll()) {
        for (const [k, v] of Object.entries(n._refs ?? {})) {
          if (v === key) n._refs[k] = next;
          if (v === key && k === "slotContentId" && to.name !== undefined) n._name = to.name;
          if (v === key && k === "characters") n.rewording(() => n.reword(def.defaultValue));
        }
      }
      return next;
    }
    /** New words from a property: the text keeps its style and loses an underline of its own. */
    reword(words: string) {
      Object.assign(this._raw, { characters: words, textDecoration: null, textDecorationOffset: null, textDecorationThickness: null });
    }
    /**
     * Where a text's own underline is kept: with its words, so with the property they come from, for every look at once. A
     * copy that says something else has none of it.
     */
    get kept(): Any {
      const key = this._refs?.characters;
      if (!key) return this._raw;
      let up = this._parent!;
      while (up.type !== "COMPONENT" && up.type !== "INSTANCE") up = up._parent!;
      const id = key.split("#")[1];
      if (up.type === "INSTANCE" && (up._props[id] ?? null) !== null) return this._raw;
      const owner = up.type === "INSTANCE" ? up.owner() : up._parent?.type === "COMPONENT_SET" ? up._parent : up;
      return (owner._over[id] ??= {});
    }
    /** A text's underline: its own, or its style's. */
    get underline(): Any {
      const from = [this.kept, textStyles.get(this._raw.textStyleId)?._raw ?? {}].find((u) => u.textDecoration);
      const textDecoration = from?.textDecoration ?? "NONE";
      // Only an underline has a distance and a thickness.
      const has = (f: string) => (textDecoration === "UNDERLINE" ? (from[f] ?? { unit: "AUTO" }) : null);
      return { textDecoration, textDecorationOffset: has("textDecorationOffset"), textDecorationThickness: has("textDecorationThickness") };
    }
    /** A new slot, with a property of its own on the part, which every look of a set shares. */
    createSlot() {
      if (this.type !== "COMPONENT") throw new TypeError("createSlot is not a function");
      making();
      const n = new Node("SLOT");
      n._raw.fills = paints([{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }]);
      this.appendChild(n);
      const owner = this._parent?.type === "COMPONENT_SET" ? this._parent : this;
      const taken = Object.keys(owner._defs!).map((k) => k.split("#")[0]);
      for (let i = 2; taken.includes(n._name); i++) n._name = `Slot ${i}`;
      const key = `${n._name}#${ids++}:0`;
      owner._defs![key] = { type: "SLOT", description: null, preferredValues: [] };
      n._refs = { slotContentId: key };
      return n;
    }
    deleteComponentProperty(key: string) {
      if (!this._defs?.[key]) throw new Error(`in deleteComponentProperty: no property ${key}`);
      // Whatever it reached is on its own from then on, and the copies' own words go with it.
      for (const n of this.findAll()) if (n._refs?.slotContentId === key) n._lost = key.split("#")[1];
      for (const n of this.findAll()) n._refs &&= Object.fromEntries(Object.entries(n._refs).filter(([, k]) => k !== key));
      delete this._defs[key];
    }
    get key() {
      if (this.type !== "COMPONENT" && this.type !== "COMPONENT_SET") throw new TypeError(`no such property key on ${this.type} node`);
      return `key-of-${this.id}`;
    }
    get componentPropertyReferences() { return this._refs ? deepFreeze(copy(this._refs)) : null; }
    set componentPropertyReferences(v: Any) {
      this.mine("componentPropertyReferences");
      let up = this._parent;
      while (up && up.type !== "COMPONENT") up = up._parent;
      if (!up) throw new Error("in set_componentPropertyReferences: Can only set component property references on a component sublayer");
      const set = up._parent?.type === "COMPONENT_SET" ? up._parent : up;
      for (const [k, key] of Object.entries(v)) {
        if (k !== "characters" && k !== "visible" && k !== "mainComponent" && !(k === "slotContentId" && this.type === "SLOT")) throw new Error(`in set_componentPropertyReferences: no field ${k}`);
        const def = set._defs![key as string];
        if (!def) throw new Error(`in set_componentPropertyReferences: Component property ${key} doesn't exist`);
        if (k === "characters") this.rewording(() => this.reword(def.defaultValue));
        if (k === "slotContentId") this._name = (key as string).split("#")[0];
      }
      this._refs = { ...v };
    }

    // Copies.
    createInstance() {
      if (this.type !== "COMPONENT") throw new TypeError("createInstance is not a function");
      making();
      const i = new Node("INSTANCE");
      i._main = this;
      i._name = this._parent?.type === "COMPONENT_SET" ? this._parent._name : this._name;
      page.appendChild(i);
      return i;
    }
    get mainComponent() { return sync("getMainComponent")(); }
    async getMainComponentAsync() { making(); return this.original; }
    /** Another look. A size of its own stays only where both looks are as wide, or as tall. */
    swapComponent(c: Node) {
      if (c.type !== "COMPONENT") throw new Error("in swapComponent: expected a component");
      const was = this.original;
      for (const [h, size] of [[true, "width"], [false, "height"]] as const) if (this._mine.has(size) && was.axis(h) !== c.axis(h)) this._raw[size] = f32(c.axis(h));
      const from = this.owner();
      this._main = c;
      this._drawn = null;
      const to = this.owner();
      // What it holds in a property goes to the other part's of that name.
      for (const [key, { type }] of from === to ? [] : Object.entries(from._defs ?? {})) {
        const [name, number] = key.split("#");
        const other = Object.keys(to._defs ?? {}).find((k) => k.split("#")[0] === name && to._defs![k].type === type)?.split("#")[1];
        if (other === number) continue;
        if (other && number in this._props) this._props[other] = this._props[number];
        delete this._props[number];
        if (other && this._slots.has(number)) this._slots.set(other, this._slots.get(number)!);
        this._slots.delete(number);
      }
      // What is its own in its slots comes along, made again under new numbers.
      for (const slot of this._slots.values()) {
        if (!slot._own) continue;
        const were = slot._children!;
        slot._children = were.map((k) => Object.assign(k.twin(), { _parent: slot }));
        for (const k of slot._children) anew(k, `I${this.id.replace(/^I/, "")};${slot.id}`);
        for (const k of were) k.gone();
      }
    }
    owner() { return this.original._parent?.type === "COMPONENT_SET" ? this.original._parent! : this.original; }
    get componentProperties() {
      const all: Any = {};
      const known = () => {
        try {
          return this.owner().componentPropertyDefinitions;
        } catch {
          throw new Error("in get_componentProperties: Component set for node has existing errors");
        }
      };
      for (const [k, d] of Object.entries(known()) as Any) {
        all[k] = { type: d.type, value: d.type === "VARIANT" ? Object.fromEntries(this.original._name.split(", ").map((p) => p.split("=")))[k] : (this._props[k.split("#")[1]] ?? d.defaultValue) };
      }
      return deepFreeze(all);
    }
    setProperties(p: Record<string, Any>) {
      this.mine("componentProperties");
      const known = this.owner().componentPropertyDefinitions as Any;
      for (const [k, v] of Object.entries(p)) {
        if (!known[k]) throw new Error(`in setProperties: Could not find a component property with name: '${k}'`);
        this._props[k.split("#")[1]] = v;
      }
    }
    /** What a copy shows: its original's layers, with its own words, all as wide as they need. */
    drawn(): Node[] {
      const main = this.original;
      const same = (n: Node, up: Node): Node => {
        const c = new Node(n.type);
        Object.assign(c, { _name: n._name, _parent: up, _bound: n._bound, _refs: n._refs, _main: n._main, _props: n._props, _shared: n._shared, _mine: n._mine, _from: n, _scale: n._scale });
        Object.assign(c._raw, n._raw);
        for (const f of SCALED) if (typeof c._raw[f] === "number") c._raw[f] = f32(c._raw[f] * this._scale);
        const words = n._refs?.characters && this._props[n._refs.characters.split("#")[1]];
        if (words !== undefined && words !== null) c.rewording(() => void (c._raw.characters = words));
        c._slots = n._slots;
        if (n._children) c._children = n._children.map((k) => same(k, c));
        if (n.type !== "SLOT") return c;
        if (!up.inCopy()) return Object.assign(c, { type: "FRAME" });
        // A slot is the same one each time it is read, and what it holds stays its own once it is, in another look too.
        const property = n._refs?.slotContentId?.split("#")[1];
        const which = property ?? (n._lost || n);
        const slot = this._slots.get(which) ?? c;
        this._slots.set(which, slot);
        // Without its property it is a plain box, and what was its own is lost. One that was read before and has nothing of its own says it is a slot for as long as the plugin runs.
        if (!property && (slot === c || slot._own)) Object.assign(slot, { _own: false, type: "FRAME" });
        if (slot !== c) {
          Object.assign(slot, { _bound: n._bound, _refs: n._refs, _name: n._name, _parent: up });
          Object.assign(slot._raw, n._raw);
          if (!slot._own) slot._children = n._children!.map((k) => same(k, slot));
        }
        return slot;
      };
      this.follow();
      return main._children!.map((k) => same(k, this));
    }
    /** A copy has all its original has but what it has of its own, and its place. */
    follow() {
      if (this.type !== "INSTANCE") return;
      const main = this.original;
      for (const f of Object.keys(main._raw)) if (!this._mine.has(f) && !["x", "y", "endX", "endY", "visible", "layoutPositioning", "constraints", "description", "documentationLinks"].includes(f)) this._raw[f] = SCALED.includes(f) && main._raw[f] !== null ? f32(main._raw[f] * this._scale) : main._raw[f];
      this._bound = main._bound;
    }
    async setTextStyleIdAsync(to: string) {
      making();
      this.mine("textStyleId");
      const s = textStyles.get(to);
      if (!s) throw new Error("in setTextStyleIdAsync: no such style");
      needFont(s.font);
      this._raw.textStyleId = to;
      Object.assign(this._raw, { fontName: s.font, textDecoration: null, textDecorationOffset: null, textDecorationThickness: null });
    }
    // What a page has.
    async loadAsync() { open.add(this); }

    /** A second one on the page, with all that is written on it. One of a look alone has none of its part's properties, and a plain box for each slot. */
    clone(): Node {
      const c = this.twin();
      const bare = (n: Node) => {
        Object.assign(n, { _refs: {} }, n.type === "SLOT" && { type: "FRAME" });
        n._children?.forEach(bare);
      };
      if (this.type === "COMPONENT" && this._parent?.type === "COMPONENT_SET") bare(c);
      page.appendChild(c);
      return c;
    }
    /** A second one beside it, as a person makes with cmd+D: that of a look has all its part's properties, and a name of its own where one property tells the looks apart. */
    double(): Node {
      const c = this.twin();
      const up = this._parent!;
      const property = this.type === "COMPONENT" && up.type === "COMPONENT_SET" && !this._name.includes(", ") && this._name.split("=")[0];
      if (property) c._name = `${property}=${property}${up._children!.length + 1}`;
      up.insertChild(up._children!.indexOf(this) + 1, c);
      return c;
    }
    twin(): Node {
      const c = new Node(this.type);
      Object.assign(c, { _name: this._name, _bound: { ...this._bound }, _refs: this._refs && { ...this._refs }, _main: this._main, _props: { ...this._props }, _shared: { ...this._shared }, _mine: new Set(this._mine), _scale: this._scale, _defs: this._defs && copy(this._defs) });
      Object.assign(c._raw, this._raw);
      if (this._children) c._children = this._children.map((k) => Object.assign(k.twin(), { _parent: c }));
      // What a copy holds in its slots its double holds too, known at once by the double and the slot.
      for (const [which, slot] of this.type === "INSTANCE" ? this._slots : []) {
        if (!slot._own) continue;
        const its = Object.assign(slot.twin(), { _own: true, _parent: c });
        for (const k of its._children!) anew(k, `I${c.id.replace(/^I/, "")};${slot.id}`);
        c._slots.set(which, its);
      }
      return c;
    }
    getRangeAllFontNames() { return [copy(this._raw.fontName)]; }
    setRangeFontSize(from: number, to: number, v: number) { this.piece("fontSize", from, to, v); }
    setRangeTextDecoration(from: number, to: number, v: string) { this.piece("textDecoration", from, to, v); }
    /** A piece of a text given a value of its own: the text then has several, and only a value for all of it is one again. */
    piece(f: string, from: number, to: number, v: Any) {
      if (from === 0 && to === this._raw.characters.length) (this as Any)[f] = v;
      else this._several.add(f);
    }
    get hasMissingFont() { return this.type === "TEXT" && !stylesOf(this._raw.fontName.family).includes(this._raw.fontName.style); }
    get fontWeight() { return this.type === "TEXT" ? (this._raw.fontName.variationSettings?.wght ?? weightOf(this._raw.fontName.style)) : undefined; }
  }

  /** Refuses a number from 0 to 1 that isn't, in Figma's words. */
  const within = (name: string, v: number, at = "") => {
    if (v > 1) throw new Error(`in set_${name}: Property "${name}" failed validation: Too big: expected number to be <=1${at}`);
    if (v < 0) throw new Error(`in set_${name}: Property "${name}" failed validation: Too small: expected number to be >=0${at}`);
  };
  const rgba = (c: Any) => ({ r: f32(c.r), g: f32(c.g), b: f32(c.b), a: f32(c.a) });
  const paints = (v: Any): Paint[] => {
    if (!Array.isArray(v)) throw new Error("in set_fills: Expected array");
    return copy(v).map((p: Any, i: number) => {
      const base = { visible: true, opacity: 1, blendMode: "NORMAL" };
      if (/^GRADIENT_(LINEAR|RADIAL|ANGULAR|DIAMOND)$/.test(p.type)) {
        if (p.gradientTransform?.length !== 2 || p.gradientTransform.some((r: Any) => r.length !== 3) || !p.gradientStops?.length) throw new Error(`in set_fills: Property "fills" failed validation: a gradient needs its transform and its stops at [${i}]`);
        p.gradientStops.forEach((s: Any, j: number) => {
          within("fills", s.position, ` at [${i}].gradientStops[${j}].position`);
          for (const k of "rgba") if (!(s.color[k] >= 0 && s.color[k] <= 1)) throw new Error(`in set_fills: Property "fills" failed validation: Required at [${i}].gradientStops[${j}].color.${k}`);
        });
        return { ...base, ...p, gradientStops: p.gradientStops.map((s: Any) => ({ ...s, position: f32(s.position), color: rgba(s.color) })) };
      }
      if (p.type !== "SOLID") throw new Error(`Unknown paint ${p.type}`);
      for (const k of Object.keys(p.color)) if (!"rgb".includes(k)) throw new Error(`in set_fills: Property "fills" failed validation: Unrecognized key(s) in object: '${k}' at [0].color`);
      for (const c of [p.color.r, p.color.g, p.color.b, p.opacity ?? 1]) if (!(c >= 0 && c <= 1)) throw new Error("in set_fills: Number must be less than or equal to 1");
      return { ...base, boundVariables: {}, ...p, color: { r: f32(p.color.r), g: f32(p.color.g), b: f32(p.color.b) } };
    });
  };
  const SHADOWS = ["DROP_SHADOW", "INNER_SHADOW"];
  /** A layer's shadows and blurs. A shadow shows behind what is seen through unless it is told not to, and one of words has no spread. */
  const effects = (n: Node, v: Any): Any[] => {
    if (!Array.isArray(v)) throw new Error("in set_effects: Expected array");
    return copy(v).map((e: Any, i: number) => {
      const shadow = SHADOWS.includes(e.type);
      if (!shadow && !["LAYER_BLUR", "BACKGROUND_BLUR"].includes(e.type)) throw new Error(`Unknown effect ${e.type}`);
      for (const f of ["visible", "radius", ...(shadow ? ["color", "offset", "blendMode"] : [])]) if (e[f] === undefined) throw new Error(`in set_effects: Property "effects" failed validation: Required at [${i}].${f}`);
      if (!shadow) return { boundVariables: {}, blurType: "NORMAL", ...e, radius: f32(e.radius) };
      return { boundVariables: {}, ...(e.type === "DROP_SHADOW" && { showShadowBehindNode: true }), ...e, radius: f32(e.radius), spread: n.type === "TEXT" ? 0 : f32(e.spread ?? 0), offset: { x: f32(e.offset.x), y: f32(e.offset.y) }, color: rgba(e.color) };
    });
  };
  /** A stop or a shadow as its variables have it by now. */
  const byNow = (it: Any): Any => {
    const now = (f: string) => (it.boundVariables?.[f] && variables.has(it.boundVariables[f].id) ? resolve(variables.get(it.boundVariables[f].id)) : undefined);
    const shadow = it.offset && { radius: now("radius") ?? it.radius, spread: now("spread") ?? it.spread, offset: { x: now("offsetX") ?? it.offset.x, y: now("offsetY") ?? it.offset.y } };
    return { ...it, ...shadow, ...(it.color && { color: now("color") ?? it.color }) };
  };
  /** A colour as its variable has it by now: how see-through that is, is the paint's own. One whose variable is gone keeps the last. */
  const solid = (p: Any): Any => {
    const v = p.boundVariables?.color && variables.get(p.boundVariables.color.id);
    if (!v) return p;
    const { a, ...color } = resolve(v);
    return Object.assign(p, { color, opacity: a });
  };
  // Plain fields, each read through its variable and written with a check.
  const field = (name: string, set: (n: Node, v: Any) => void = (n, v) => n.put(name, v), get: (n: Node) => Any = (n) => n.get(name)) =>
    Object.defineProperty(Node.prototype, name, {
      get() {
        if (this.removed) this.there(`get_${name}`);
        this.follow();
        return get(this);
      },
      set(v) { set(this, v); },
      configurable: true,
    });
  // A layer out of the row is kept by its distance from what it is pinned to, so it stays there whatever either's size.
  for (const [f, h] of [["x", true], ["y", false]] as const) {
    field(f, (n, v) => {
      const size = n.pinned(h) && n.axis(h);
      n.put(f, v);
      if (size !== null) n.stand(h, v, size);
    }, (n) => {
      const to = n.pinned(h);
      if (!to && n._raw.visible && n._raw.layoutPositioning === "AUTO" && n._parent?.laid()) return f32(n.placed(h));
      return f32(n._raw[f] + (to === "CENTER" ? (n._parent!.axis(h) - n.axis(h)) / 2 : to === "MAX" ? n._parent!.axis(h) - n.axis(h) : 0));
    });
  }
  field("visible", (n, v) => (n._parent && n._parent.type !== "PAGE" ? n._parent.emptying(() => n.put("visible", v)) : n.put("visible", v)));
  for (const f of ["opacity", "itemSpacing", "paddingLeft", "paddingRight", "paddingTop", "paddingBottom", "primaryAxisAlignItems", "isMask", "strokesIncludedInLayout", "clipsContent", "minWidth", "maxWidth", "minHeight", "maxHeight", "documentationLinks", "strokeAlign", "topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius", "strokeTopWeight", "strokeRightWeight", "strokeBottomWeight", "strokeLeftWeight"]) field(f);
  field("description", (n, v) => n.put("description", told(v)));
  field("constraints", (n, v) => {
    const { x, y, width, height } = n as Any;
    n.put("constraints", copy(v));
    n.stand(true, x, width);
    n.stand(false, y, height);
  }, (n) => (n.type === "GROUP" ? undefined : deepFreeze(copy(n._raw.constraints ?? null))));
  for (const f of ["fills", "strokes"]) {
    field(f, (n, v) => n.put(f, paints(v)), (n) => n._raw[f] && deepFreeze(copy(n._raw[f].map((p: Any) => (p.gradientStops ? { ...p, gradientStops: p.gradientStops.map(byNow) } : solid(p))))));
  }
  field("effects", (n, v) => n.put("effects", effects(n, v)), (n) => n._raw.effects && deepFreeze(copy(n._raw.effects.map(byNow))));
  field("cornerSmoothing", (n, v) => {
    within("cornerSmoothing", v);
    n.put("cornerSmoothing", v);
  });
  field("counterAxisAlignItems", (n, v) => {
    if (v === "BASELINE" && n._raw.layoutMode !== "HORIZONTAL") throw new Error("in set_counterAxisAlignItems: counterAxisAlignItems = BASELINE can only be set when layoutMode === HORIZONTAL");
    n.put("counterAxisAlignItems", v);
  });
  field("layoutMode", (n, v) => {
    const was = n._raw.layoutMode;
    // What fills along a row fills along the column it becomes, at the size it had the other way; and so across.
    if (was !== v && was !== "NONE" && v !== "NONE") for (const c of [...n._children!, n]) {
      const { sizeH, sizeV } = c._raw;
      if (c !== n && sizeH !== "FILL" && sizeV !== "FILL") continue;
      const [width, height] = [c.axis(true), c.axis(false)];
      const turned = (to: string, own: string) => (c === n || to === "FILL" ? to : own === "FILL" ? "FIXED" : own);
      Object.assign(c._raw, { width, height, sizeH: turned(sizeV, sizeH), sizeV: turned(sizeH, sizeV) });
      if (c.type === "TEXT" && c._raw.sizeV === "FILL") c._raw.textAutoResize = "NONE";
    }
    // It counts the room its line takes from the moment it is a row or a column.
    if (was === "NONE" && v !== "NONE") Object.assign(n._raw, { sizeH: "HUG", sizeV: "HUG", strokesIncludedInLayout: true, ...(n.type === "COMPONENT_SET" && { [v === "HORIZONTAL" ? "sizeV" : "sizeH"]: "FIXED" }) });
    n.put("layoutMode", v);
  });
  field("layoutPositioning", (n, v) => {
    if (v === "ABSOLUTE" && !n._parent?.laid()) throw new Error("in set_layoutPositioning: Can only set layoutPositioning = ABSOLUTE if the parent node has layoutMode !== NONE");
    const { x, y, width, height } = n as Any;
    n._parent?.emptying(() => n.put("layoutPositioning", v));
    if (v === "ABSOLUTE") for (const [size, dim, was] of [["sizeH", "width", width], ["sizeV", "height", height]] as const) if (n._raw[size] === "FILL") Object.assign(n._raw, { [size]: "FIXED", [dim]: f32(was) });
    n.stand(true, x, width);
    n.stand(false, y, height);
  });
  field("layoutSizingHorizontal", (n, v) => n.sizing("sizeH", v), (n) => n._raw.sizeH);
  field("layoutSizingVertical", (n, v) => n.sizing("sizeV", v), (n) => n._raw.sizeV);
  const all = (n: Node, names: string[]) => (names.every((f) => n.get(f) === n.get(names[0])) ? n.get(names[0]) : mixed);
  const corners = ["topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius"];
  const sides = ["strokeTopWeight", "strokeRightWeight", "strokeBottomWeight", "strokeLeftWeight"];
  const mixed = Symbol("figma.mixed");
  field("cornerRadius", (n, v) => corners.forEach((c) => n.put(c, v)), (n) => all(n, corners));
  field("strokeWeight", (n, v) => ["strokeWeight", ...sides].forEach((c) => n.put(c, v)), (n) => (n._bound.strokeWeight ? n.get("strokeWeight") : all(n, sides)));
  for (const f of ["characters", "fontName", "fontSize", "lineHeight", "letterSpacing", "textAutoResize", "textAlignHorizontal", "textTruncation", "maxLines", "hyperlink"]) {
    field(f, (n, v) => {
      if (n.type !== "TEXT") throw new TypeError(`no such property ${f} on ${n.type} node`);
      needFont(f === "fontName" ? v : n._raw.fontName);
      n._several.delete(f);
      // Words that come from a property are written there, for all that show them.
      if (f === "characters" && n._refs?.characters && !n.copied()) {
        n.mine(f);
        let up = n._parent!;
        while (up.type !== "COMPONENT") up = up._parent!;
        return void (up._parent?.type === "COMPONENT_SET" ? up._parent : up).editComponentProperty(n._refs.characters, { defaultValue: v });
      }
      if (f === "textAutoResize" && v !== "WIDTH_AND_HEIGHT") n._raw.width = n.width;
      n.rewording(() => n.put(f, f === "fontName" ? fontName(v) : v));
      // Words on one line are as wide as they are, so they can't fill a row.
      if (f === "textAutoResize") Object.assign(n._raw, v === "WIDTH_AND_HEIGHT" ? { sizeH: "HUG", sizeV: "HUG" } : v === "HEIGHT" ? { sizeV: "HUG" } : {}, { textTruncation: "DISABLED", maxLines: null });
      if (f === "textTruncation") n._raw.maxLines = v === "ENDING" && n._raw.textAutoResize !== "NONE" ? (n._raw.maxLines ?? 1) : null;
      if (f === "maxLines" && n._raw.textAutoResize === "NONE") n._raw.maxLines = null;
      if (["fontName", "fontSize", "lineHeight", "letterSpacing"].includes(f)) n._raw.textStyleId = "";
    }, (n) => {
      if (n.type !== "TEXT") return undefined;
      if (n._several.has(f)) return mixed;
      if (f === "textAutoResize" && n._raw[f] === "NONE" && n._raw.textTruncation === "ENDING") return "TRUNCATE";
      const style = ["fontSize", "lineHeight", "letterSpacing"].includes(f) && textStyles.get(n._raw.textStyleId);
      return style ? style[f] : n._raw[f];
    });
  }
  for (const f of ["textDecoration", "textDecorationOffset", "textDecorationThickness"]) {
    field(f, (n, v) => {
      if (n.type !== "TEXT") throw new TypeError(`no such property ${f} on ${n.type} node`);
      n.mine(f);
      needFont(n._raw.fontName);
      n._several.delete(f);
      if (f !== "textDecoration" && n.underline.textDecoration !== "UNDERLINE") throw new Error(notUnderlined(f));
      Object.assign(n.kept, n.underline, { [f]: v });
    }, (n) => (n.type === "TEXT" ? (n._several.has(f) ? mixed : n.underline[f]) : undefined));
  }
  field("textStyleId", () => sync("setTextStyleId")(), (n) => n._raw.textStyleId);

  class Variable extends Data {
    _values: Record<string, Any> = {};
    _scopes: string[] = ["ALL_SCOPES"];
    _code: Record<string, string> = {};
    _about = "";
    _name: string;
    resolvedType: string;
    variableCollectionId: string;
    constructor(name: string, c: Any, type: string) {
      super();
      this._name = name;
      this.resolvedType = type;
      this.variableCollectionId = c.id;
      this._values[c.modes[0].modeId] = { COLOR: { r: 1, g: 1, b: 1, a: 1 }, FLOAT: 0, STRING: "", BOOLEAN: false }[type];
      Object.seal(this);
    }
    get name() { return this._name; }
    set name(v: string) {
      if (/[.{}]/.test(v)) throw new Error(`in set_name: invalid variable name ${v}`);
      if (collections.get(this.variableCollectionId).variableIds.some((i: string) => i !== this.id && variables.get(i).name === v)) throw new Error("in set_name: duplicate variable name");
      this._name = v;
    }
    get description() { return this._about; }
    set description(v: string) { this._about = told(v); }
    get valuesByMode() { return deepFreeze(copy(this._values)); }
    get scopes() { return [...this._scopes]; }
    set scopes(v: string[]) {
      const known = SCOPES[this.resolvedType];
      const apart = (v.includes("ALL_SCOPES") && v.length > 1) || (v.includes("ALL_FILLS") && v.some((s) => FILLS.includes(s)));
      if (v.some((s) => !known.includes(s)) || apart || new Set(v).size < v.length || (this.resolvedType === "BOOLEAN" && !v.length)) throw new Error("in set_scopes: Invalid scope for this variable type");
      this._scopes = known.filter((s) => v.includes(s));
    }
    get codeSyntax() { return { ...this._code }; }
    setVariableCodeSyntax(platform: string, v: string) { this._code[platform] = v; }
    removeVariableCodeSyntax(platform: string) { delete this._code[platform]; }
    setValueForMode(mode: string, v: Any) {
      if (!(mode in this._values)) throw new Error("in setValueForMode: no such mode");
      if (v?.type === "VARIABLE_ALIAS") {
        if (variables.get(v.id)?.resolvedType !== this.resolvedType) throw new Error("in setValueForMode: alias type mismatch");
        this._values[mode] = { type: v.type, id: v.id };
        return;
      }
      const type = { COLOR: "object", FLOAT: "number", STRING: "string", BOOLEAN: "boolean" }[this.resolvedType];
      if (typeof v !== type) throw new Error(`in setValueForMode: Mismatched variable resolved type for value ${v}`);
      const was = this._values[mode];
      this._values[mode] = type === "object" ? { r: f32(v.r), g: f32(v.g), b: f32(v.b), a: f32(v.a ?? 1) } : type === "number" ? f32(v) : v;
      try {
        // What is written in the font it names, or in its weight, is written in the new one from here on.
        for (const s of textStyles.values()) if (s._bound.fontFamily || s._bound.fontWeight) needFont(s.font);
      } catch (e) {
        this._values[mode] = was;
        throw e;
      }
    }
    remove() {
      variables.delete(this.id);
      const c = collections.get(this.variableCollectionId);
      c.variableIds.splice(c.variableIds.indexOf(this.id), 1);
    }
  }

  class TextStyle extends Data {
    type = "TEXT";
    _name = "Text style";
    _about = "";
    _bound: Record<string, Any> = {};
    _raw: Record<string, Any> = { fontName: fontName({ family: "Inter", style: "Regular" }), fontSize: 12, lineHeight: { unit: "AUTO" }, letterSpacing: { unit: "PERCENT", value: 0 }, textCase: "ORIGINAL", textDecoration: "NONE", textDecorationOffset: null, textDecorationThickness: null };
    constructor() {
      super();
      Object.seal(this);
    }
    get name() { return this._name; }
    set name(v: string) { this._name = v; }
    get description() { return this._about; }
    set description(v: string) { this._about = told(v); }
    typeOf(f: string) { return this._bound[f] ? resolve(variables.get(this._bound[f].id)) : this._raw[f]; }
    get boundVariables() { return deepFreeze(copy(this._bound)); }
    setBoundVariable(f: string, v: Any) {
      if (!TEXT_FIELDS[f]) throw new Error(`in setBoundVariable: no field ${f}`);
      if (v === null) return void delete this._bound[f];
      if (v.resolvedType !== TEXT_FIELDS[f]) throw new Error(`in setBoundVariable: ${f} needs a ${TEXT_FIELDS[f]} variable`);
      needFont(this._raw.fontName);
      const was = this._bound;
      this._bound = { ...was, [f]: alias(v) };
      // A family from a variable puts the weight back to its style's, where that isn't from one too.
      if (f === "fontFamily") this._raw.fontName = { family: resolve(v), style: this._raw.fontName.style };
      try {
        needFont(this.font);
      } catch (e) {
        this._bound = was;
        throw e;
      }
    }
    /**
     * Its font as its variables have it by now. A weight no style of the font stands for keeps the last one's name in a
     * font that can be varied, and in any other is the closest it has, the bolder of two as close.
     */
    get font(): Any {
      const family = this._bound.fontFamily ? resolve(variables.get(this._bound.fontFamily.id)) : this._raw.fontName.family;
      const weight = this._bound.fontWeight && resolve(variables.get(this._bound.fontWeight.id));
      const off = (s: string) => Math.abs(weightOf(s) - weight);
      const named = weight && (stylesOf(family).find((s) => !off(s)) ?? (axes[family]?.includes("wght") ? undefined : stylesOf(family).sort((a, b) => off(a) - off(b) || weightOf(b) - weightOf(a))[0]));
      if (named) this._raw.fontName = { ...this._raw.fontName, style: named };
      const { style, variationSettings } = this._raw.fontName;
      return fontName({ family, style, ...(!weight && family === this._raw.fontName.family && variationSettings && { variationSettings }) }, weight || undefined);
    }
    remove() { textStyles.delete(this.id); }
  }
  for (const f of ["fontName", "fontSize", "lineHeight", "letterSpacing", "textCase"]) {
    Object.defineProperty(TextStyle.prototype, f, {
      get() { return f === "fontName" ? this.font : (f === "lineHeight" || f === "letterSpacing") && this._bound[f] ? { unit: "PIXELS", value: f32(this.typeOf(f)) } : this.typeOf(f); },
      set(v) {
        needFont(f === "fontName" ? v : this._raw.fontName);
        this._raw[f] = f === "fontName" ? fontName(v) : v;
        for (const b of f === "fontName" ? ["fontFamily", "fontWeight"] : [f]) delete this._bound[b];
      },
    });
  }

  for (const f of ["textDecoration", "textDecorationOffset", "textDecorationThickness"]) {
    Object.defineProperty(TextStyle.prototype, f, {
      get() { return f === "textDecoration" ? this._raw[f] : this._raw.textDecoration === "UNDERLINE" ? (this._raw[f] ?? { unit: "AUTO" }) : null; },
      set(v) {
        needFont(this._raw.fontName);
        if (f !== "textDecoration" && this._raw.textDecoration !== "UNDERLINE") throw new Error(notUnderlined(f));
        this._raw[f] = v;
      },
    });
  }

  let page = new Node("PAGE");
  page._name = "Page 1";
  open.add(page);
  const pages = [page];
  const root = { children: pages, name: "Untitled" };
  const put = (type: string) => () => {
    making();
    const n = new Node(type);
    if (type === "COMPONENT") n._defs = {};
    page.appendChild(n);
    return n;
  };
  const wait = async () => void (await Promise.resolve());

  const figma = {
    mixed,
    root,
    get skipInvisibleInstanceChildren() { return skipHidden; },
    set skipInvisibleInstanceChildren(v: boolean) { skipHidden = v; },
    get currentPage() { return page; },
    set currentPage(_: Any) { throw new Error("Setting figma.currentPage is not supported with documentAccess: dynamic-page"); },
    async setCurrentPageAsync(p: Any) {
      await wait();
      page = p;
      open.add(p);
    },
    createPage() {
      const p = new Node("PAGE");
      pages.push(p);
      return p;
    },
    createFrame: put("FRAME"),
    createComponent: put("COMPONENT"),
    createRectangle: put("RECTANGLE"),
    createText: put("TEXT"),
    createSection: put("SECTION"),
    createNodeFromSvg(svg: string) {
      const n = put("FRAME")();
      n._raw.fills = [];
      const at = (tag: string, a: string) => new RegExp(`(?<![\\w-])${a}="([^"]*)"`).exec(tag)?.[1];
      const top = /<svg[^>]*>/.exec(svg)?.[0];
      if (!top) throw new Error("in createNodeFromSvg: Failed to convert SVG file");
      const [w, h] = [Number(at(top, "width")), Number(at(top, "height"))];
      n.resize(w, h);
      const scale = w / Number(at(top, "viewBox")?.split(" ")[2] ?? w);
      interface Tag { name: string; tag: string; kids: Tag[] }
      const tree: Tag = { name: "svg", tag: top, kids: [] };
      const inside = [tree];
      for (const [tag, end, name, alone] of svg.slice(svg.indexOf(top) + top.length).matchAll(/<(\/?)([a-zA-Z]+)\b[^>]*?(\/?)>/g)) {
        if (end) {
          if (inside.length > 1) inside.pop();
          continue;
        }
        const t: Tag = { name, tag, kids: [] };
        inside.at(-1)!.kids.push(t);
        if (!alone) inside.push(t);
      }
      const flat = (t: Tag): Tag[] => [t, ...t.kids.flatMap(flat)];
      const group = (into: Node, tag = "", isMask = false) => {
        const g = new Node("GROUP");
        Object.assign(g._raw, { width: f32(w), height: f32(h), opacity: f32(Number(at(tag, "opacity") ?? 1)), isMask });
        into.appendChild(g);
        return g;
      };
      /** A colour as a drawing says it: any but #rrggbb and rgb() comes out black. */
      const coloured = (v: string) => {
        if (v === "none") return [];
        const hex = (/^#(..)(..)(..)$/.exec(v) ?? /^#(.)(.)(.)$/.exec(v))?.slice(1).map((n) => parseInt(n.padEnd(2, n), 16));
        const [r = 0, g = 0, b = 0, a = 1] = hex ?? /^rgba?\(([^)]*)\)$/.exec(v)?.[1].split(",").map(Number) ?? [];
        return paints([{ type: "SOLID", color: { r: r / 255, g: g / 255, b: b / 255 }, opacity: a }]);
      };
      /** A shape or a group, in a group with its mask if it has one. What it doesn't say itself, it has from what it is in. */
      const draw = (t: Tag, into: Node, given: (a: string) => string | undefined) => {
        const says = (a: string) => at(t.tag, a) ?? given(a);
        const by = /url\(#([^)]+)\)/.exec(at(t.tag, "mask") ?? at(t.tag, "clip-path") ?? "")?.[1];
        const mask = by && flat(tree).find((m) => at(m.tag, "id") === by);
        if (mask) {
          into = group(into);
          const over = group(into, "", true);
          for (const k of mask.kids) draw(k, over, () => undefined);
        }
        if (t.name === "g") {
          const g = group(into, t.tag);
          for (const k of t.kids) draw(k, g, says);
          if (!g._children!.length) g.remove();
          return;
        }
        if (!["path", "circle", "rect", "line", "polyline", "polygon", "ellipse"].includes(t.name)) return;
        const v = new Node("VECTOR");
        // As large as the whole drawing: what a path covers isn't worked out here.
        Object.assign(v._raw, { width: f32(w), height: f32(h), strokeAlign: "CENTER", constraints: { horizontal: "SCALE", vertical: "SCALE" } });
        v._raw.fills = coloured(says("fill") ?? "#000");
        v._raw.strokes = coloured(says("stroke") ?? "none");
        for (const s of ["strokeWeight", ...sides]) v._raw[s] = f32(Number(says("stroke-width") ?? 1) * scale);
        into.appendChild(v);
      };
      for (const t of tree.kids) draw(t, n, (a) => at(top, a));
      return n;
    },
    /** The frame of a drawing, made a part as it is. */
    createComponentFromNode(n: Node) {
      if (n.type !== "FRAME") throw new Error("the stand-in makes parts of frames only");
      making();
      const c = new Node("COMPONENT");
      Object.assign(c, { _name: n._name, _defs: {} });
      Object.assign(c._raw, n._raw);
      const up = n._parent!;
      up.insertChild(up._children!.indexOf(n), c);
      for (const k of [...n._children!]) c.appendChild(k);
      n.remove();
      return c;
    },
    combineAsVariants(nodes: Node[], parent: Node, index?: number) {
      if (!nodes.length || nodes.some((n) => n.type !== "COMPONENT" || n._parent?.type === "COMPONENT_SET")) throw new Error("in combineAsVariants: All nodes must be components that aren't variants");
      making();
      const set = new Node("COMPONENT_SET");
      set._name = "Component 1";
      set._defs = {};
      set._raw.fills = [];
      parent.insertChild(index ?? parent.children.length, set);
      for (const n of nodes) set.appendChild(n);
      // As large as they are together, where they were.
      const [x, y] = [Math.min(...nodes.map((n) => n._raw.x)), Math.min(...nodes.map((n) => n._raw.y))];
      for (const n of nodes) Object.assign(n._raw, { x: n._raw.x - x, y: n._raw.y - y });
      Object.assign(set._raw, { x, y, width: Math.max(...nodes.map((n) => n._raw.x + n.width)), height: Math.max(...nodes.map((n) => n._raw.y + n.height)) });
      return set;
    },
    async listAvailableFontsAsync() { return known.map((f) => ({ fontName: { ...f } })); },
    getFontFamilyVariationAxes(family: string) {
      if (!stylesOf(family).length) throw new Error(`in getFontFamilyVariationAxes: Font family "${family}" is not available. Check that you are using the correct family name.`);
      return axes[family] ? [...axes[family]] : null;
    },
    /** One style, or every one of the family where none is named. */
    async loadFontAsync({ family, style }: Any) {
      await wait();
      const has = stylesOf(family);
      if (style === undefined ? !has.length : !has.includes(style)) throw new Error(style === undefined ? `Cannot load font family "${family}": family is not available. Pass a specific style with figma.loadFontAsync({ family: "${family}", style: "Regular" }).` : `The font "${family} ${style}" could not be loaded`);
      for (const s of style === undefined ? has : [style]) loaded.add(`${family} ${s}`);
    },
    createTextStyle() {
      making();
      const s = new TextStyle();
      textStyles.set(s.id, s);
      return s;
    },
    getLocalTextStyles: sync("getLocalTextStyles"),
    async getLocalTextStylesAsync() { return [...textStyles.values()]; },
    getNodeById: sync("getNodeById"),
    variables: {
      getLocalVariables: sync("getLocalVariables"),
      getLocalVariableCollections: sync("getLocalVariableCollections"),
      getVariableById: sync("getVariableById"),
      async getLocalVariablesAsync() { return [...variables.values()]; },
      async getLocalVariableCollectionsAsync() { return [...collections.values()]; },
      async getVariableByIdAsync(i: string) { return variables.get(i) ?? null; },
      createVariableCollection(name: string) {
        making();
        const c = Object.assign(new Data(), { name, modes: [{ modeId: id(), name: "Mode 1" }], variableIds: [] as string[], renameMode(m: string, to: string) { this.modes.find((x: Any) => x.modeId === m)!.name = to; }, addMode() { throw new Error("in addMode: Limited to 1 modes only"); }, remove() { for (const i of this.variableIds) variables.delete(i); collections.delete(this.id); } });
        collections.set(c.id, c);
        return c;
      },
      createVariable(name: string, c: Any, type: string) {
        if (typeof c === "string") throw new Error("in createVariable: Cannot create a variable with a collection id; pass the collection node instead");
        if (/[.{}]/.test(name)) throw new Error(`in createVariable: invalid variable name ${name}`);
        if (c.variableIds.some((i: string) => variables.get(i).name === name)) throw new Error("in createVariable: duplicate variable name");
        making();
        const v = new Variable(name, c, type);
        variables.set(v.id, v);
        c.variableIds.push(v.id);
        return v;
      },
      createVariableAlias: alias,
      setBoundVariableForPaint(p: Paint, f: string, v: Any) {
        if (f !== "color" || v?.resolvedType !== "COLOR") throw new Error("in setBoundVariableForPaint: needs a COLOR variable");
        const { r, g, b } = resolve(v);
        return { ...copy(p), color: { r, g, b }, boundVariables: { color: alias(v) } };
      },
      setBoundVariableForEffect(e: Any, f: string, v: Any) {
        const type = f === "color" ? "COLOR" : ["radius", "spread", "offsetX", "offsetY"].includes(f) ? "FLOAT" : null;
        if (!type || v?.resolvedType !== type) throw new Error(`in setBoundVariableForEffect: ${f} needs a ${type} variable`);
        // It gives back a shadow without the spread it had, but for one that is tied itself.
        return { ...copy(e), ...(f !== "spread" && !e.boundVariables?.spread && { spread: 0 }), boundVariables: { ...e.boundVariables, [f]: alias(v) } };
      },
    },
    viewport: { scrollAndZoomIntoView() {} },
    commitUndo() {},
  };
  /** What stands in a copy's slot is known by the copy, the slot and a new number. */
  const anew = (n: Node, within = ""): void => {
    if (within) n.id = `${within};${id()}`;
    for (const c of n._children ?? []) anew(c, within);
    if (n.type === "INSTANCE") for (const [which, slot] of n._slots) {
      if (slot._own) for (const c of slot._children!) anew(c, `I${n.id.replace(/^I/, "")};${slot.id}`);
      else n._slots.delete(which);
    }
  };
  /** The plugin started anew on the same file: no font is loaded and no page, not even the one that is open. */
  const again = () => {
    loaded.clear();
    open.clear();
    for (const p of pages) anew(p);
  };
  return { figma: figma as unknown as PluginAPI, stopAfter: (n: number) => void (left = n), again };
}
