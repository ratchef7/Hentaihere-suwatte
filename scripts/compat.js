const fs = require("node:fs");
const esbuild = require("esbuild");

const file = "dist/sources/en-hentaihere.stt";
const source = fs.readFileSync(file, "utf8");

// Suwatte runs this bundle in the iOS JavaScriptCore runtime. The previous
// "ios10.3" target is not supported by esbuild and caused the CI build to fail.
// Use a supported ECMAScript target; current supported iOS versions include it.
esbuild.transform(source, {
  target: "es2020",
  legalComments: "none",
}).then(({ code }) => {
  fs.writeFileSync(file, code, "utf8");
  console.log("Prepared HentaiHere bundle for modern iOS JavaScriptCore (ES2020).");
}).catch((error) => {
  console.error(error);
  process.exit(1);
});
