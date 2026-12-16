import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const preload = path.join(path.dirname(fileURLToPath(import.meta.url)), "dns-preload.mjs");
const env = {
  ...process.env,
  NODE_ENV: process.env.NODE_ENV || (process.argv[2] === "dev" ? "development" : "production"),
  NODE_OPTIONS: [process.env.NODE_OPTIONS, `--import "${pathToFileURL(preload).href}"`].filter(Boolean).join(" "),
};
const child = spawn(process.execPath, [require.resolve("next/dist/bin/next"), ...process.argv.slice(2)], { env, stdio: "inherit" });
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
child.on("error", (error) => { console.error("Could not start Next.js:", error); process.exitCode = 1; });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
