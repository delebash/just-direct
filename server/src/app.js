// SPDX-License-Identifier: MIT
// The server's application — the family wiring, in the family's order (app-structure §Q.3, §8,
// §11, §14; docgen's app.js is the donor, JustWrite's the shutdown route and the database layer):
//
//   1. the log ring and the day file, before anything logs (Settings → Logs reads both);
//   2. the kit's server: request ids, problem+json errors, the family 500 (createServer);
//   3. the guards, outermost first and before every route — CSRF, CORS, bearer auth (Hono runs
//      middleware in the order added, for the routes added after it: a CSRF 403 carries no CORS
//      headers; CORS answers a preflight before auth sees it and stamps auth's 401/403);
//   4. the database (migrated) and the app state;
//   5. the family routers — health, shutdown, access tokens, prefs, logs, disk, backups;
//   6. the AI stack — the runner's router, then installLlm (seeding is serve.js's, not here: a
//      test's createApp(tmp) starts from an empty database);
//   7. the app's own routes;
//   8. the built UI for the headless path (GET only; anything else on an unrouted path is 405).

import { statSync } from "node:fs";
import path from "node:path";
import { installLlm, makeImageJobsRouter, makeMocapRouter, runnerRouter } from "@delebash/core/llm";
import { MOCAP_MODELS } from "@delebash/core/runner/config";
import { devBuildOverrides } from "@delebash/core/runner/dev_build";
import {
  bearerAuth,
  CAPACITOR_ORIGINS,
  ChangeCounter,
  createServer,
  JobRegistry,
  makeJobsRouter,
  csrfOrigin,
  installFileLog,
  installLogRing,
  makeDiskRouter,
  MaintenanceGate,
  makeLogsRouter,
  makeShutdownRouter,
  makeSyncRevRouter,
  resourceIsolation,
  SHUTDOWN_PATH,
  serveUi,
  starletteCors,
} from "@delebash/core/platform";
import { purePath } from "@delebash/core/platform/data_paths";
import { getLogger } from "@delebash/core/platform/log";
import { router as clipsRouter } from "./api/clips_api.js";
import { router as cutRouter } from "./api/cut_api.js";
import { router as filmRunRouter } from "./api/film_run_api.js";
import { router as filmsRouter } from "./api/films_api.js";
import { router as framesRouter } from "./api/frames_api.js";
import { router as healthRouter } from "./api/health_api.js";
import { router as prefsRouter } from "./api/prefs_api.js";
import { router as serverAuthRouter } from "./api/server_auth_api.js";
import { router as settingsRouter } from "./api/settings_api.js";
import { router as shotsRouter } from "./api/shots_api.js";
import { router as soundsRouter } from "./api/sounds_api.js";
import { AppState, setState } from "./app_state.js";
import { readAuth } from "./auth.js";
import { router as dataRouter } from "./data_admin.js";
import { openAppDatabase } from "./database/index.js";
import { getSetting, setSetting } from "./database/settings.js";
import { FEATURE_CATALOG } from "./feature_catalog.js";
import { filmsRoot, mocapRoot } from "./files.js";
import { defaultDataDir, SOURCE_ROOT } from "./paths.js";
import { DEFAULT_FEATURE_PROMPTS, FEATURE_PROMPT_HEALS } from "./seed_feature_prompts.js";
import {
  ACE_STEP_SONGS,
  CLASS_TUNE_IDENTITY,
  CLASS_TUNES,
  DEFAULT_ENGINE_PRESETS,
  DEFAULT_FEATURE_PRESETS,
  DEFAULT_PRESET_ID,
  FLUX2_KLEIN,
  LATENTSYNC,
  LTX_23,
  MODEL_CATALOG,
  STABLE_AUDIO_EFFECTS,
  STABLE_AUDIO_MUSIC,
} from "./seed_presets.js";
import { createServices } from "./services.js";
import { PRODUCT } from "./version.js";

const log = getLogger("just_direct.app");

/** The problem-type prefix of every error answer (`type`: `<base><slug>`, app-structure §15). */
export const TYPE_BASE = "https://just-direct.local/errors/";

/** The desktop window's origin — the kit's shell loads the UI from app://<id>. */
export const DESKTOP_ORIGIN = "app://justdirect";
/** The renderer's own origins: the desktop window and Quasar's dev server (its registered port,
 * app-structure §1 — the same number as quasar.config.js `devServer` and installLlmUi's
 * `devPorts`). The phone's webview origins are the kit's own (csrf.js CAPACITOR_ORIGINS). */
export const APP_ORIGINS = [DESKTOP_ORIGIN, "http://localhost:1470", "http://127.0.0.1:1470"];

/**
 * Where the built UI is, for the headless server (null when there is none): JUST_DIRECT_UI_DIR;
 * a checkout's browser build, dist/spa/; or, packaged, the app folder — this package is installed
 * at <app>/node_modules/just-direct-server, so SOURCE_ROOT is <app>/node_modules, and Quasar
 * puts the built UI at <app> itself (resources/app.asar); then the working folder's dist/spa.
 */
export function locateUiDir() {
  const candidates = [];
  if (process.env.JUST_DIRECT_UI_DIR) candidates.push(process.env.JUST_DIRECT_UI_DIR);
  candidates.push(path.join(SOURCE_ROOT, "dist", "spa"));
  if (path.basename(SOURCE_ROOT) === "node_modules") candidates.push(path.dirname(SOURCE_ROOT));
  candidates.push(path.join(process.cwd(), "dist", "spa"));
  return candidates.find((c) => isFile(path.join(c, "index.html"))) ?? null;
}

function isFile(p) {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

/** The writes that change what another window shows: the films and what is in them, and the app's settings. Not one: a
 *  window's own prefs, an AI run, a log line, the tokens. */
export const DATA_WRITES = /^\/v1\/(films|cards|shots|frames|clips|sounds|settings)(\/|$)/;

/** installLlm's arguments: this app's AI data (app-structure §8). */
const llmArgs = (db, dataDir) => ({
  db,
  sourceRoot: SOURCE_ROOT,
  // Always: without it the engine and the models land outside the data folder.
  dataDir,
  // Names this app in the family's cache registry, so the next app installed can offer to share
  // the engine and models already on this machine instead of downloading them again.
  product: PRODUCT,
  featureCatalog: FEATURE_CATALOG,
  featurePrompts: DEFAULT_FEATURE_PROMPTS,
  // a revised prompt reaches a database seeded before it, unless its owner edited it
  featurePromptHeals: FEATURE_PROMPT_HEALS,
  enginePresets: DEFAULT_ENGINE_PRESETS,
  featurePresets: DEFAULT_FEATURE_PRESETS,
  defaultPresetId: DEFAULT_PRESET_ID,
  modelCatalogExtra: MODEL_CATALOG,
  classTunesSeed: CLASS_TUNES,
  classTuneIdentity: CLASS_TUNE_IDENTITY,
  // The kit runtimes this app turns on besides llama.cpp, and the models it brings for them (the kit's
  // docs/plans/2026-10-24-engines-the-llama-way.md): stable-diffusion.cpp paints the cards' pictures and the shots'
  // first frames and makes the clips; the kit installs, downloads, rates and runs them, the AI page shows them.
  // audio.cpp speaks the lines and makes the music and effects; FFmpeg (the kit's tool runtime) reads a guide video's
  // frames and joins the film.
  // motion capture is the kit's (its engine, its models, its screen — the user, 2026-11-07: "mocap is ONE screen inside
  // JustDirect … the screen lives in the kit, so JustStage can share it")
  runtimes: ["sdcpp", "audiocpp", "ffmpeg", "mocap"],
  runtimeModels: [FLUX2_KLEIN, LTX_23, STABLE_AUDIO_MUSIC, STABLE_AUDIO_EFFECTS, ACE_STEP_SONGS, LATENTSYNC, ...MOCAP_MODELS],
  // a development build of our sd.cpp or audio.cpp fork in place of the installed one (the kit's runner/dev_build.js):
  // JUST_DIRECT_SDCPP_BUILD and JUST_DIRECT_AUDIOCPP_BUILD name the build's bin folder (…\stable-diffusion.cpp\build-jd\bin,
  // …\audio.cpp\build\jv-dev\bin); a packaged app ignores them
  runtimeExeOverrides: devBuildOverrides({ sdcpp: "JUST_DIRECT_SDCPP_BUILD", audiocpp: "JUST_DIRECT_AUDIOCPP_BUILD" }),
});

/** The Hono app, not yet listening. `dataDir` defaults to the family data-folder ladder; `services` replaces some of
 *  services.js's AI work (a test's fake painter). */
export async function createApp(dataDir = null, { services = {} } = {}) {
  dataDir = dataDir ? purePath(String(dataDir)) : defaultDataDir();

  // 1. Server logs → the in-memory ring (Settings → Logs) and a day file that survives a crash.
  installLogRing();
  installFileLog(path.join(dataDir, "logs", "just-direct.log"));

  // 2. The kit's server — no onUnhandled of our own: the kit's answer is the family's.
  const app = createServer({ typeBase: TYPE_BASE });

  // 3. The guards. CSRF refuses a cross-site browser write to /v1 (no token, so it can never
  // lock anyone out). CORS answers the app's own origins only — the desktop window (app://), the
  // dev server, the phone — which call this port directly (server/tests/real_server.test.js proves
  // it through a real socket); the UI this server hosts is its own origin and needs none. Never
  // every origin: any web page the user opened could then read this computer's server, backups
  // and keys included (the security review, 2026-10-19). Bearer auth is off until Settings →
  // Server adds a token, and refuses a page that renamed itself to reach this computer (DNS
  // rebinding; JUST_DIRECT_ALLOWED_HOSTS names a reverse proxy's public name); the desktop shell's
  // POST /v1/shutdown carries no token and stays open from this machine (the route refuses
  // anyone else itself).
  const allowedHosts = (process.env.JUST_DIRECT_ALLOWED_HOSTS || "").split(",").map((h) => h.trim()).filter(Boolean);
  // a reverse proxy's public names: the browser's Origin there (https://paint.example.com) is the server's own,
  // though the server sees another scheme and host behind the proxy
  const proxyOrigins = allowedHosts.flatMap((h) => [`https://${h}`, `http://${h}`]);
  app.use("*", csrfOrigin({ appOrigins: APP_ORIGINS, extraOrigins: proxyOrigins, typeBase: TYPE_BASE }));
  // and a read the browser marks cross-site (Fetch Metadata — a cross-site <img> of /v1/data/backup made backups),
  // but the app's own windows by their Origin and a navigation to the UI's pages (the nineteenth review)
  app.use("*", resourceIsolation({ appOrigins: APP_ORIGINS, extraOrigins: proxyOrigins, typeBase: TYPE_BASE }));
  app.use("*", starletteCors({ allowOrigins: [...APP_ORIGINS, ...CAPACITOR_ORIGINS], allowMethods: ["*"], allowHeaders: ["*"] }));
  app.use("*", bearerAuth({ readAuth, typeBase: TYPE_BASE, loopbackOpenPaths: [SHUTDOWN_PATH], allowedHosts }));
  // While a restore or a reset replaces the data, every other window's write is refused (503, Retry-After) and the
  // ones already running finish first — never a save that lands half-way or answers 200 and is lost (the kit's
  // MaintenanceGate; the data router closes it). The shell's shutdown always passes.
  const gate = new MaintenanceGate({ exempt: [SHUTDOWN_PATH] });
  app.use("*", gate.middleware());
  // Each window's writes that succeed are counted apart (the kit's ChangeCounter — its X-Client-Id), so the other
  // windows' pages read again (GET /v1/sync/rev); a restore and a reset are everyone's change (data_admin.js).
  const changes = new ChangeCounter({ writes: DATA_WRITES, getSetting, setSetting });
  app.use("*", changes.middleware());

  // 4. The database and the app state the routes read.
  const db = openAppDatabase(dataDir);
  // the data's epoch is kept in the database (a restore or a reset renews it)
  changes.useDatabase(db);
  // long work as jobs (the kit's JobRegistry): a job that ends is its window's change
  const jobs = new JobRegistry({ onFinish: (job) => changes.note(job.clientId) });
  setState(new AppState(dataDir, db, { changes, jobs, services: createServices(services) }));

  // 5. The family routers.
  app.route("/", healthRouter());
  // POST /v1/shutdown — the desktop shell's clean stop of this app's server it finds on its port
  // (src-electron/electron-main.js `shutdownPath`). The AI engine runs in this process's
  // kill-on-close job and ends with it.
  app.route("/", makeShutdownRouter());
  app.route("/", serverAuthRouter());
  app.route("/", prefsRouter());
  app.route("/", makeSyncRevRouter(changes, { pollSeconds: () => getSetting(db, "windows.checkSeconds") }));
  app.route("/", makeLogsRouter(PRODUCT));
  // Settings → Storage's sizes: the kit's buckets (its engine builds and models cache) and this app's own, the films
  app.route("/", makeDiskRouter(dataDir, { films: filmsRoot(dataDir), mocap: mocapRoot(dataDir) }));
  app.route("/", dataRouter(dataDir, { gate }));

  // 6. The AI stack: the host mounts the runner's process API, installLlm mounts the rest.
  app.route("/", runnerRouter());
  await installLlm(app, llmArgs(db, dataDir));
  // long jobs (/v1/jobs: what one does, its events, cancel) and an image feature run as one over HTTP — the door a
  // caller outside the screens uses (JustStage's Blender extension, 2026-10-29); each picture kept until fetched
  app.route("/", makeJobsRouter(jobs));
  app.route("/", makeImageJobsRouter(jobs, { resultDir: path.join(dataDir, "image-jobs") }));
  // motion capture's takes (the kit's mocap_take rows, each a folder under <data>/mocap)
  app.route("/", makeMocapRouter(jobs, { takesDir: mocapRoot(dataDir) }));

  // 7. The app's own routes.
  app.route("/", settingsRouter());
  app.route("/", filmsRouter());
  app.route("/", shotsRouter());
  app.route("/", framesRouter());
  app.route("/", clipsRouter());
  app.route("/", soundsRouter());
  app.route("/", cutRouter());
  app.route("/", filmRunRouter());

  // 8. The built UI, served for the headless path — a browser at this address is the whole app
  // (the kit's serveUi: a write there 405, hashed files kept, the rest revalidated). Every /v1 route
  // above wins first (Hono runs routes in the order added).
  const uiDir = locateUiDir();
  if (uiDir !== null) {
    serveUi(app, uiDir);
    log.info(`UI served from ${uiDir}`);
  } else {
    log.warning("no built UI found — the headless UI is off. `npm run build:spa` makes dist/spa/, or set JUST_DIRECT_UI_DIR.");
  }

  return app;
}
