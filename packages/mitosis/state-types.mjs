const LETS_GO = "(() => void) | null";

/** How each framework writes a state that starts as null, and a reference to an element, and how with their types. */
const untyped = {
  vue: [
    [/^const (\w+) = ref\(null\);$/gm, `const $1 = ref<${LETS_GO}>(null);`],
    [/^const (\w+) = ref<(\w+)>\(null\);$/gm, "const $1 = ref<$2>(null!);"],
  ],
  svelte: [
    [/^( *)let (\w+) = null;$/gm, `$1let $2: ${LETS_GO} = null;`],
    [/^( *)let (\w+);$/gm, "$1let $2: any;"],
  ],
  angular: [[/^ {2}(\w+) = null;$/gm, `  $1: ${LETS_GO} = null;`]],
};

/**
 * Puts back the types Mitosis drops from a source's state and references, so an app's own type check passes. In our
 * sources a state that starts as null always holds the function that lets go of a behaviour.
 */
export function stateTypes(framework, code) {
  return untyped[framework].reduce((out, [from, to]) => out.replace(from, to), code);
}
