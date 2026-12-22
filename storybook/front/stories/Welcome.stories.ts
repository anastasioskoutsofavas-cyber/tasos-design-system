// The one page of the front door's own: what the five Storybooks beside it hold.
export default { title: "Start here" };

export const FiveFrameworks = {
  render: () => `
    <main style="max-width: 64ch; padding: 8px">
      <h1 style="font: inherit; font-weight: var(--weight-bold)">One system, five frameworks</h1>
      <p>Every part is in the sidebar five times, with the same cases, drawn to the same pixels.</p>
      <p>React and Astro are built by hand. Vue, Svelte and Angular are compiled by Mitosis from one source.</p>
    </main>`,
};
