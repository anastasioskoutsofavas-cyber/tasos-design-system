import type { Case } from "./case.js";

const two = [
  { value: "list", label: "List" },
  { value: "grid", label: "Grid" },
];

/** A view switch: two views with the first shown, then the second, three views, and the first shown on the dark page. */
export const viewSwitch: Case[] = [
  { name: "first", props: { views: two, value: "list" } },
  { name: "second", props: { views: two, value: "grid" } },
  {
    name: "three",
    props: {
      views: [
        { value: "day", label: "Day" },
        { value: "week", label: "Week" },
        { value: "month", label: "Month" },
      ],
      value: "week",
      label: "Range",
    },
  },
  { name: "dark", props: { views: two, value: "list" }, theme: "dark" },
];
