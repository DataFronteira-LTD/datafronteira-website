// cPanel "Setup Node.js App" startup file. Loads settings from .env next to this file,
// then starts the built TanStack Start server (.output/server/index.mjs).
const fs = require("fs");
const path = require("path");
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}
process.env.NODE_ENV = process.env.NODE_ENV || "production";
// LiteSpeed/Passenger give the app an unusual stdin; touching process.stdin then throws EEXIST,
// which breaks any ES module that imports "node:process". Swap in an empty stream instead.
try { void process.stdin; } catch {
  const { Readable } = require("stream");
  Object.defineProperty(process, "stdin", { value: new Readable({ read() {} }), configurable: true, writable: true });
}
import(path.join(__dirname, ".output", "server", "index.mjs")).catch((err) => {
  console.error("Failed to start:", err);
  process.exit(1);
});
