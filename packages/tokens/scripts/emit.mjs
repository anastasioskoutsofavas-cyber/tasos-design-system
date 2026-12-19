// After tsc: writes the stylesheet and the JSON the package ships, from the built tokens.
import { writeFileSync } from "node:fs";
import { cssFile, jsonFile } from "../dist/index.js";

const dist = new URL("../dist/", import.meta.url);
writeFileSync(new URL("tokens.css", dist), cssFile());
writeFileSync(new URL("tokens.json", dist), jsonFile());
