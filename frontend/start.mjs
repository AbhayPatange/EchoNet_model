import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
const frontend = join(root, "frontend");
const backend = join(root, "backend");
const venv = join(backend, ".venv");
const windows = process.platform === "win32";
const python = join(venv, windows ? "Scripts/python.exe" : "bin/python");
const host = "127.0.0.1";
const port = Number(process.env.ECHONET_API_PORT || 8000);
const url = "http://" + host + ":" + port;
let api, server, installing;
let stopping = false;

// Windows venv launchers and npm can spawn a second process. Only stop
// trees created by this launcher, never a service discovered via health.
function terminate(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (windows) {
    spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
      stdio: "ignore", windowsHide: true,
    });
  } else {
    child.kill("SIGTERM");
  }
}

function run(command, args, cwd = root) {
  return new Promise((resolve, reject) => {
    installing = spawn(command, args, { cwd, stdio: "inherit" });
    installing.once("error", reject);
    installing.once("exit", code => {
      installing = undefined;
      if (code === 0) resolve();
      else reject(new Error(command + " failed. See the output above."));
    });
  });
}

async function assets() {
  const required = ["backend/model/final_ef_model.pt", "backend/model/nnunet_checkpoint_best.pth",
    "frontend/public/models/heart.glb", "frontend/public/models/heart-compact.glb"];
  const missing = () => required.filter(file => (statSync(join(root,file), {throwIfNoEntry:false})?.size ?? 0) < 1024);
  if (missing().length) {
    console.log("Fetching model assets with Git LFS...");
    try {
      await run("git", ["lfs", "pull", "--include=" + required.join(",")]);
    } catch {
      throw new Error("Install Git LFS and run git lfs install, then git lfs pull. Check your GitHub connection.");
    }
    if (missing().length) throw new Error("Missing Git LFS assets: " + missing().join(", "));
  }
}

async function dependencies(dir, files, marker, executable, install) {
  const hash = createHash("sha256");
  for (const file of files) hash.update(readFileSync(join(dir, file)));
  const version = hash.digest("hex");
  const stamp = join(dir, marker);
  if (existsSync(executable) && existsSync(stamp) && readFileSync(stamp, "utf8") === version) return;
  await install();
  writeFileSync(stamp, version);
}

async function setupApi() {
  if (!existsSync(python)) {
    const choices = process.env.ECHONET_PYTHON ? [[process.env.ECHONET_PYTHON]] :
      windows ? [["py","-3.12"],["python"],["py","-3"]] : [["python3.12"],["python3"],["python"]];
    const found = choices.find(([exe,...args]) => spawnSync(exe,[...args,"-c",
      "import sys; sys.exit(not ((3,10) <= sys.version_info[:2] <= (3,13) and sys.maxsize > 2**32))"]).status === 0);
    if (!found) throw new Error("Install 64-bit Python 3.12 or set ECHONET_PYTHON to its executable.");
    console.log("Creating backend/.venv...");
    await run(found[0], [...found.slice(1), "-m", "venv", venv]);
  }
  await dependencies(backend, ["requirements.txt"], ".venv/.echonet-deps", python, async () => {
    console.log("Installing backend packages. The first PyTorch download can take several minutes.");
    await run(python, ["-m", "pip", "install", "--disable-pip-version-check", "-r", "requirements.txt"], backend);
  });
}

async function ready() {
  try {
    const res = await fetch(url + "/api/health", { signal: AbortSignal.timeout(1500) });
    const status = await res.json();
    return res.ok && status.status === "ready" && status.model_exists && status.model_file === "final_ef_model.pt";
  } catch {
    return false;
  }
}

async function stop(code) {
  if (stopping) return;
  stopping = true;
  terminate(installing);
  terminate(api);
  await server?.close();
  process.exit(code);
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
if (windows) process.on("SIGBREAK", () => stop(0));

try {
  if (Number(process.versions.node.split(".")[0]) < 20) throw new Error("Install Node.js 22 or 24.");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid ECHONET_API_PORT.");
  await dependencies(frontend, ["package.json","package-lock.json"], "node_modules/.echonet-deps",
    join(frontend,"node_modules/vite/package.json"), async () => {
      console.log("Installing frontend packages...");
      await run(process.execPath, [process.env.npm_execpath, "ci", "--include=dev", "--no-audit", "--no-fund"], frontend);
    });
  if (!(await ready())) await setupApi();
  await assets();
  if (!existsSync(join(root, "videos", "EchoNet-Dynamic", "Videos"))) {
    console.log("Optional reference videos are absent. Upload a local study or follow the dataset instructions in README.md.");
  }
  if (await ready()) {
    console.log("Reusing EchoNet API at " + url);
  } else {
    console.log("Starting EchoNet API at " + url);
    api = spawn(python, ["-m", "uvicorn", "app:app", "--host", host, "--port", String(port)],
      { cwd: backend, stdio: "inherit" });
    api.on("error", error => { console.error(error); stop(1); });
    api.on("exit", () => {
      if (!stopping) console.error("EchoNet API stopped. Check the server log and port " + port + ".");
      stop(1);
    });
    const deadline = Date.now() + 180000;
    while (!(await ready())) {
      if (Date.now() > deadline) throw new Error("EchoNet API startup timed out.");
      await wait(500);
    }
  }
  const { createServer } = await import("vite");
  server = await createServer({ root: frontend, server: { host, proxy: { "/api": {target: url} } } });
  await server.listen();
  console.log("API docs: " + url + "/docs");
  server.printUrls();
} catch (error) {
  console.error(error.message);
  await stop(1);
}
