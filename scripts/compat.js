const fs = require("node:fs");
const esbuild = require("esbuild");

const file = "dist/sources/en-hentaihere.stt";
const source = fs.readFileSync(file, "utf8");

esbuild.transform(source, {
  target: "ios10.3",
  legalComments: "none"
}).then(({ code }) => {
  fs.writeFileSync(file, code, "utf8");
  console.log("Transpiled HentaiHere bundle for iOS 10.3 JavaScriptCore.");
}).catch((error) => {
  console.error(error);
  process.exit(1);
});
