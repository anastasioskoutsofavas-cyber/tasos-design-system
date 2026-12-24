// Fern's two React parts. A Button has sizes; a Card takes anything.
import { createElement as h } from "react";

/** @param {{ size?: "small" | "large", children: import("react").ReactNode }} props */
export const Button = ({ size = "small", children }) => h("button", { type: "button", className: size === "large" ? "fern-button fern-button--large" : "fern-button" }, children);

/** @param {{ title: string, children?: import("react").ReactNode }} props */
export const Card = ({ title, children }) => h("article", { className: "fern-card" }, h("h3", { className: "fern-card__title" }, title), h("div", { className: "fern-card__body" }, children));
