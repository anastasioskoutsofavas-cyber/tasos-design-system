/** A component's own classes and the caller's, in one: those not given are left out. */
export const cx = (...classes: readonly (string | false | undefined)[]) => classes.filter(Boolean).join(" ") || undefined;
