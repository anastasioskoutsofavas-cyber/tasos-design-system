// The diagram's cases keep the language's own rules, so the drawings every framework is measured by are good ones.
import { describe, expect, it } from "vitest";
import { cases } from "@tasos/cases";
import { checkRules, minBoxWidth, type DiagramSpec } from "@tasos/diagram";

describe("every diagram case keeps the diagram's rules", () => {
  it.each(cases.diagram.map((c) => [c.name, c.props.spec as unknown as DiagramSpec] as const))("%s", (_, spec) => {
    expect(checkRules(spec)).toEqual([]);
    expect(spec.steps.filter((s) => s.w < minBoxWidth(s)).map((s) => s.name)).toEqual([]);
  });
});
