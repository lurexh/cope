var ENGINE_KEY = "cope_proxy_engine";
var TRANSPORT_KEY = "cope_transport";
var SEARCH_KEY = "cope_search_engine";
var WISP_KEY = "cope_wisp_server";
var SINGLEFILE_KEY = "cope_singlefile";
var WORKING_WISP_KEY = "cope_working_wisp";

var SEARCH_ENGINES = {
  duckduckgo: { label: "DuckDuckGo", url: "https://duckduckgo.com/?q=" },
  chromium: { label: "Chromium", url: "https://www.google.com/search?q=" },
  bing: { label: "Bing", url: "https://www.bing.com/search?q=" },
  brave: { label: "Brave", url: "https://search.brave.com/search?q=" },
  startpage: { label: "Startpage", url: "https://www.startpage.com/sp/search?query=" },
};

var loadedScripts = {};
var scramjetController = null;
var scramjetInitPromise = null;
var activeKey = "";

var WISP_SERVERS = [
  "wss://girlspreples.or/wi/",
  "wss://boxcasa.net/wi/",
  "wss://api.scvmath.org/wi/",
  "wss://kristenblackburnvolleyballcamps.com",
  "wss://southpadreislandkiteboarding.com",
  "wss://bananadogstore.com",
  "wss://aplusmartialarts-templehills.com",
  "wss://actingoutdoor.com",
  "wss://restorecounselingcenter.org/socket/",
  "wss://govern.infocommthailand.com/wisp/",
];

function getEngine() {
  var engine = "";
  try { engine = localStorage.getItem(ENGINE_KEY) || ""; } catch (e) {}
  return engine === "uv" ? "uv" : "scramjet";
}

function getTransport() {
  var transport = "";
  try { transport = localStorage.getItem(TRANSPORT_KEY) || ""; } catch (e) {}
  return transport === "openssl" ? "openssl" : "epoxy";
}

function getSearchEngine() {
  var id = "";
  try { id = localStorage.getItem(SEARCH_KEY) || ""; } catch (e) {}
  return SEARCH_ENGINES[id] ? id : "duckduckgo";
}

function getSearchUrl(query) {
  return SEARCH_ENGINES[getSearchEngine()].url + encodeURIComponent(query);
}

function getCustomWisp() {
  try { return localStorage.getItem(WISP_KEY) || ""; } catch (e) { return ""; }
}

function getSinglefile() {
  try { return localStorage.getItem(SINGLEFILE_KEY) || "off"; } catch (e) { return "off"; }
}

function getWorkingWisp() {
  try { return localStorage.getItem(WORKING_WISP_KEY) || ""; } catch (e) { return ""; }
}

function saveWorkingWisp(wisp) {
  try { localStorage.setItem(WORKING_WISP_KEY, wisp); } catch (e) {}
}

function loadScript(src) {
  if (loadedScripts[src]) return loadedScripts[src];
  loadedScripts[src] = new Promise(function (resolve, reject) {
    var s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = function () { reject(new Error("failed to load " + src)); };
    document.head.appendChild(s);
  });
  return loadedScripts[src];
}

function delay(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error(label + " timed out")); }, ms);
    }),
  ]);
}

// Test many wisps in parallel, return first that opens. 1.5s timeout each.
function testWisp(wisp, ms) {
  return new Promise(function (resolve) {
    var ws;
    try { ws = new WebSocket(wisp); } catch (e) { resolve(null); return; }
    var t = setTimeout(function () { try { ws.close(); } catch (e) {} resolve(null); }, ms);
    ws.onopen = function () {
      clearTimeout(t);
      try { ws.close(); } catch (e) {}
      resolve(wisp);
    };
    ws.onerror = function () { clearTimeout(t); resolve(null); };
  });
}

async function getFastestWisp() {
  var saved = getWorkingWisp();
  if (saved) return saved;

  var custom = getCustomWisp();
  if (custom) return custom;

  var localWisp = (location.protocol === "https:" ? "wss" : "ws") + "://" + location.host + "/wisp/";
  var candidates = [localWisp].concat(WISP_SERVERS);

  var results = await Promise.all(candidates.map(function (w) { return testWisp(w, 1500); }));
  var working = results.find(Boolean);

  if (working) saveWorkingWisp(working);
  return working || candidates[candidates.length - 1];
}

async function waitForActivation(reg) {
  if (!reg) return;
  if (reg.active) return;
  var sw = reg.installing || reg.waiting;
  if (!sw) return;
  await new Promise(function (resolve) {
    var t = setTimeout(resolve, 1500);
    sw.addEventListener("statechange", function handler() {
      if (this.state === "activated") {
        this.removeEventListener("statechange", handler);
        clearTimeout(t);
        resolve();
      }
    });
  });
}

async function registerWorker(path, scope) {
  var reg = await withTimeout(navigator.serviceWorker.register(path, { scope: scope }), 4000, "sw register");
  await withTimeout(waitForActivation(reg), 2000, "sw activate");
  return reg;
}

async function configureTransport(wisp) {
  var BareMux = await import("/bare-mux/index.mjs");
  var conn = new BareMux.BareMuxConnection("/bare-mux/worker.js");
  var transportPath = getTransport() === "openssl" ? "/libcurl/index.mjs" : "/epoxy/index.mjs";
  await withTimeout(conn.setTransport(transportPath, [{ wisp: wisp }]), 4000, "transport setup");
}

async function ensureEngine(onStatus) {
  var status = onStatus || function () {};
  var engine = getEngine();
  var transport = getTransport();
  status("connecting...");
  var wisp = await getFastestWisp();
  var key = engine + "|" + transport + "|" + wisp;

  if (activeKey === key) {
    return { engine: engine, encode: encoderFor(engine) };
  }

  if (engine === "uv") {
    status("loading uv...");
    try {
      await Promise.all([loadScript("/uv/uv.bundle.js"), loadScript("/uv/uv.config.js")]);
    } catch (e) {
      status("uv failed, scramjet fallback...");
      localStorage.setItem(ENGINE_KEY, "scramjet");
      engine = "scramjet";
    }
    if (engine === "uv") {
      status("uv worker...");
      await registerWorker("/uv/sw.js", "/uv/");
      status("transport...");
      await configureTransport(wisp);
    }
  }

  if (engine === "scramjet") {
    status("scramjet...");
    var Scramjet = await import("/scramjet/scramjet.bundle.js");
    if (!scramjetController) {
      if (!scramjetInitPromise) {
        scramjetInitPromise = (async function () {
          scramjetController = new Scramjet.ScramjetController({
            prefix: "/scramjet/",
            files: {
              wasm: "/scramjet/scramjet.wasm.wasm",
              all: "/scramjet/scramjet.all.js",
              sync: "/scramjet/scramjet.sync.js",
            },
          });
          await withTimeout(scramjetController.init(), 5000, "scramjet init");
        })();
      }
      await scramjetInitPromise;
    }
    status("worker...");
    await registerWorker("/sw.js", "/scramjet/");
    status("transport...");
    await configureTransport(wisp);
  }

  activeKey = key;
  status("opening...");
  return { engine: engine, encode: encoderFor(engine) };
}

function encoderFor(engine) {
  if (engine === "uv") {
    return function (url) {
      return self.__uv$config.prefix + self.__uv$config.encodeUrl(url);
    };
  }
  return function (url) {
    return scramjetController.encodeUrl(url);
  };
}

function resolveUrl(input) {
  var trimmed = String(input || "").trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.indexOf(".") !== -1 && trimmed.indexOf(" ") === -1) return "https://" + trimmed;
  return getSearchUrl(trimmed);
}

function singlefileUrl() {
  return "https://cdn.jsdelivr.net/gh/lurexh/cope@latest/singlefile.svg";
}

// Auto-updating jsdelivr links for every file in the repo (gh @latest branch).
function singlefileRepoLinks() {
  var repo = "lurexh/cope";
  var files = [
    "public/index.html",
    "public/games.html",
    "public/terms.html",
    "public/credits.html",
    "public/style.css",
    "public/cope.css",
    "public/theme.js",
    "public/proxy-engine.js",
    "public/home.js",
    "public/settings-modal.js",
    "public/sw.js",
    "public/cloak.js",
    "public/manifest.webmanifest",
    "public/browser.html",
    "public/browser.js",
    "public/cope-server.log",
  ];
  return files.map(function (f) {
    return "https://cdn.jsdelivr.net/gh/lurexh/cope@latest/" + f;
  });
}

async function navigate(frame, url, onStatus) {
  if (onStatus) onStatus("starting " + getEngine() + " (" + getTransport() + ")");
  var engine = await ensureEngine(onStatus);
  var encoded = engine.encode(url);
  if (onStatus) onStatus("loading " + url);
  frame.src = encoded;
  return url;
}

window.CopeProxy = {
  getEngine: getEngine,
  getTransport: getTransport,
  getSearchEngine: getSearchEngine,
  getSearchUrl: getSearchUrl,
  searchEngines: SEARCH_ENGINES,
  ensureEngine: ensureEngine,
  navigate: navigate,
  resolveUrl: resolveUrl,
  getWisp: getFastestWisp,
  getSinglefile: getSinglefile,
  singlefileUrl: singlefileUrl,
  singlefileRepoLinks: singlefileRepoLinks,
  WISP_SERVERS: WISP_SERVERS,
};
