import { spawn } from "node:child_process";

function run(name, args) {
  const child = spawn("npx", args, { stdio: "inherit", shell: false });
  child.on("exit", (code) => {
    if (code && code !== 0) {
      process.exitCode = code;
    }
  });
  return child;
}

const server = run("server", ["tsx", "watch", "src/server/index.ts"]);
const client = run("client", ["vite"]);

function shutdown() {
  server.kill("SIGTERM");
  client.kill("SIGTERM");
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
