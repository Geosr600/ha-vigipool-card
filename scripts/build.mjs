// Copies src/vigipool-card.js to dist/, stamping the version from the release tag if given.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const version = (process.env.VERSION || "").replace(/^v/, "");
let src = readFileSync("src/vigipool-card.js", "utf8");
if (version) src = src.replace(/const VERSION = "[^"]*";/, `const VERSION = "${version}";`);
mkdirSync("dist", { recursive: true });
writeFileSync("dist/vigipool-card.js", src);
console.log("dist/vigipool-card.js", version || "(version from source)");
