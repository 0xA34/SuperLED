import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import JavaScriptObfuscator from "javascript-obfuscator";

const sourceDir = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(sourceDir, process.argv[2] ?? "dist");
if (outputDir === sourceDir) {
  throw new Error("Choose a build directory separate from the web source.");
}
const source = await readFile(join(sourceDir, "app.js"), "utf8");
const script = JavaScriptObfuscator.obfuscate(source, {
  compact: true,
  controlFlowFlattening: false,
  stringArray: true,
  stringArrayEncoding: ["none"],
  seed: 100,
}).getObfuscatedCode();

await mkdir(outputDir, { recursive: true });
await Promise.all([
  copyFile(join(sourceDir, "index.html"), join(outputDir, "index.html")),
  copyFile(join(sourceDir, "app.css"), join(outputDir, "app.css")),
  writeFile(join(outputDir, "app.js"), script),
]);
