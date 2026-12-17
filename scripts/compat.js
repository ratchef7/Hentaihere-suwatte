const fs = require("node:fs");
const esbuild = require("esbuild");

const file = "dist/sources/en-hentaihere.stt";
const source = fs.readFileSync(file, "utf8");

// Keep the emitted bundle conservative for Suwatte's JavaScriptCore evaluator.
// ES2020 preserved object spread in bundled toolchain helpers; ES2017 lowers it.
esbuild.transform(source, {
  target: "es2017",
  legalComments: "none",
}).then(({ code }) => {
  fs.writeFileSync(file, code, "utf8");
  console.log("Prepared HentaiHere bundle for ES2017 JavaScriptCore compatibility.");
}).catch((error) => {
  console.error(error);
  process.exit(1);
});
