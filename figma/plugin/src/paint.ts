// What a layer is painted with, as the kit says it and as Figma has it: colours, gradients, and the shadows it casts.
import type { Layer, Rgba, Shadow, Value } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { reason, single, type Held, type Setting, type Walk } from "./settle.ts";

type Fill = NonNullable<Layer["fills"]>[number];

/** Those that show. Figma starts a new part with a white that is hidden, and a person can hide any. */
export const shownOf = <T extends { readonly visible?: boolean } = Paint>(list: unknown) => (list as readonly T[]).filter((p) => p.visible !== false);

type Given = Value<Rgba> | Value<number>;
const held = (v: Given): Held => (v.tie ? { tie: v.tie } : v.value);
/** For Check: each tied value by itself, and the plain ones of one reason together. */
function told(values: readonly Given[]) {
  const plain = new Map<string, Held[]>();
  for (const v of values) {
    const why = reason(v);
    if (why) plain.set(why, [...(plain.get(why) ?? []), held(v)]);
  }
  return [...values.filter((v) => v.tie).map((v) => ({ value: held(v) })), ...[...plain].map(([why, value]) => ({ value, why }))];
}
const called = (type: string) => `a ${type.toLowerCase().replace(/_/g, " ")}`;
/** What Figma has in a place: the variable that is tied to it, or else the value itself. */
const has = (walk: Walk, tie: VariableAlias | undefined, value: Held): Held => (tie ? { tie: walk.keys.get(tie.id) ?? "a variable that isn't the kit's" } : value);
const colourOf = ({ r, g, b, a = 1 }: RGB & { a?: number }): Rgba => ({ r, g, b, a });

/** In hundredths, since less than that of one nobody sees. `way`: how far along it a point across and one down are, and where it starts. */
const gradient = (way: readonly number[], shows: number, stops: { at: number; colour: Held }[]): Held => ({ gradient: stops.map((s) => s.colour), way: [...way, shows, ...stops.map((s) => s.at)].map((n) => n * 100) });

function paintIn(walk: Walk, p: Paint): Held {
  if (p.type === "SOLID") return has(walk, p.boundVariables?.color, { ...colourOf(p.color), a: p.opacity ?? 1 });
  if (p.type !== "GRADIENT_LINEAR") return called(p.type);
  return gradient(p.gradientTransform[0], p.opacity ?? 1, p.gradientStops.map((s) => ({ at: s.position, colour: has(walk, s.boundVariables?.color, colourOf(s.color)) })));
}

function paintFrom(walk: Walk, v: Fill): Paint {
  if ("stops" in v) {
    const { across, down, start, stops } = v;
    return {
      type: "GRADIENT_LINEAR",
      // The first row says which colour is where. The other turns the same way, through the middle, for a person to take hold of.
      gradientTransform: [[across, down, start], [-down, across, (1 + down - across) / 2]],
      gradientStops: stops.map(({ at, value, tie }) => ({ position: at, color: value, ...(tie ? { boundVariables: { color: figma.variables.createVariableAlias(walk.variables.get(tie)!) } } : {}) })),
    };
  }
  const { a, ...color } = v.value;
  return v.tie ? figma.variables.setBoundVariableForPaint({ type: "SOLID", color }, "color", walk.variables.get(v.tie)!) : { type: "SOLID", color, opacity: a };
}

export function paintSetting(walk: Walk, n: SceneNode & MinimalFillsMixin, field: "fills" | "strokes", list: readonly Fill[]): Setting {
  const paints = n as unknown as Record<"fills" | "strokes", readonly Paint[] | symbol>;
  return {
    field,
    want: list.map((v) => ("stops" in v ? gradient([v.across, v.down, v.start], 1, v.stops.map((s) => ({ at: s.at, colour: held(s) }))) : held(v))),
    each: list.flatMap((v) => told("stops" in v ? v.stops : [v])),
    now: () => {
      const now = paints[field];
      return typeof now === "symbol" ? single(now) : shownOf(now).map((p) => paintIn(walk, p));
    },
    set: () => void (paints[field] = list.map((v) => paintFrom(walk, v))),
  };
}

const SIZES = [["x", "offsetX"], ["y", "offsetY"], ["blur", "radius"], ["spread", "spread"]] as const;
const partsOf = (s: Shadow) => [...SIZES.map(([f]) => s[f]), s.colour];
const shadowOf = (s: Shadow): Held => ({ shadow: s.inside ? "an inner shadow" : "a shadow", has: partsOf(s).map(held) });

/** The shadows a layer casts. In Figma the last lies on top, in the kit the first, as in the CSS. */
export function shadowSetting(walk: Walk, n: SceneNode & BlendMixin, list: readonly Shadow[]): Setting {
  return {
    field: "effects",
    want: list.map(shadowOf),
    // One that is nowhere tied is told whole.
    each: list.flatMap((s) => (partsOf(s).some((v) => v.tie) ? told(partsOf(s)) : [{ value: shadowOf(s), why: reason(s.colour) }])),
    now: () =>
      shownOf<Effect>(n.effects).reverse().map((e): Held => {
        if (e.type !== "DROP_SHADOW" && e.type !== "INNER_SHADOW") return called(e.type);
        const sizes = { x: e.offset.x, y: e.offset.y, blur: e.radius, spread: e.spread ?? 0 };
        const kind = e.type === "INNER_SHADOW" ? "an inner shadow" : e.showShadowBehindNode ? "a shadow that shows through its layer" : "a shadow";
        return { shadow: kind, has: [...SIZES.map(([f, bound]) => has(walk, e.boundVariables?.[bound], sizes[f])), has(walk, e.boundVariables?.color, colourOf(e.color))] };
      }),
    set: () => {
      n.effects = [...list].reverse().map((s): Effect => {
        const cast = { offset: { x: s.x.value, y: s.y.value }, radius: s.blur.value, spread: s.spread.value, color: s.colour.value, visible: true, blendMode: "NORMAL" } as const;
        const tie = (e: Effect, field: VariableBindableEffectField, v: Value<unknown>) => (v.tie ? figma.variables.setBoundVariableForEffect(e, field, walk.variables.get(v.tie)!) : e);
        // A browser never shows a shadow through what casts it. Figma does unless it is told.
        const first: Effect = s.inside ? { type: "INNER_SHADOW", ...cast } : { type: "DROP_SHADOW", ...cast, showShadowBehindNode: false };
        const tied = SIZES.reduce((e, [f, bound]) => tie(e, bound, s[f]), tie(first, "color", s.colour));
        // As it ties anything else, Figma takes away a spread that isn't tied.
        return s.spread.tie ? tied : { ...tied, spread: s.spread.value } as Effect;
      });
    },
  };
}
