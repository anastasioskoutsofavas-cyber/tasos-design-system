// The parts written in Mitosis's format, by the names their cases are listed under. A part named here is compiled to
// all three frameworks, and held to React's pixels in each.
export const compiled = ["link", "message"];

/** A part's name as its framework's component: "status-line" is StatusLine. */
export const pascal = (kebab) => kebab.replace(/(^|-)([a-z])/g, (_, __, c) => c.toUpperCase());
