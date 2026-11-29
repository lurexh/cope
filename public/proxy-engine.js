var ENGINE_KEY = "cope_proxy_engine";
var TRANSPORT_KEY = "cope_transport";
var SEARCH_KEY = "cope_search_engine";
var WISP_KEY = "cope_wisp_server";
var SINGLEFILE_KEY = "cope_singlefile";

var SEARCH_ENGINES = {
  duckduckgo: { label: "DuckDuckGo", url: "https://duckduckgo.com/?q=" },
  chromium: { label: "Chromium", url: "https://www.google.com/search?q=" },
  bing: { label: "Bing", url: "https://www.bing.com/search?q=" },
  brave: { label: "Brave", url: "https://search.brave.com/search?q=" },
  startpage: { label: "Startpage", url: "https://www.startpage.com/sp/search?query=" },
};

var loadedScripts = {};
var scramjetController = null;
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

async function getWisp() {
  var custom = getCustomWisp();
  var localWisp = (location.protocol === "https:" ? "wss" : "ws") + "://" + location.host + "/wisp/";
  var hasLocal = await fetch("/api/wisp-available").then(function (r) { return r.ok; }).catch(function () { return false; });
  if (custom) return custom;
  if (hasLocal) return localWisp;
  // auto-pick fastest wisp: try local first, then rotate through provided wisps
  return WISP_SERVERS[Math.floor(Math.random() * WISP_SERVERS.length)];
}

async function waitForActivation(reg) {
  if (!reg) return;
  if (reg.active) return;
  var sw = reg.installing || reg.waiting;
  if (!sw) return;
  await new Promise(function (resolve) {
    sw.addEventListener("statechange", function handler() {
      if (this.state === "activated") {
        this.removeEventListener("statechange", handler);
        resolve();
      }
    });
  });
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error(label + " timed out")); }, ms);
    }),
  ]);
}

async function registerWorker(path, scope) {
  var reg = await withTimeout(navigator.serviceWorker.register(path, { scope: scope }), 15000, "service worker register");
  await withTimeout(waitForActivation(reg), 15000, "service worker activate");
  return reg;
}

async function configureTransport(wisp) {
  var BareMux = await import("/bare-mux/index.mjs");
  var conn = new BareMux.BareMuxConnection("/bare-mux/worker.js");
  var transportPath = getTransport() === "openssl" ? "/libcurl/index.mjs" : "/epoxy/index.mjs";
  await withTimeout(conn.setTransport(transportPath, [{ wisp: wisp }]), 15000, "transport setup");
}

async function ensureEngine(onStatus) {
  var status = onStatus || function () {};
  var engine = getEngine();
  var transport = getTransport();
  status("connecting...");
  var wisp = await getWisp();
  var key = engine + "|" + transport + "|" + wisp;

  if (activeKey === key) {
    return { engine: engine, encode: encoderFor(engine) };
  }

  if (engine === "uv") {
    status("loading ultraviolet...");
    try {
      await loadScript("/uv/uv.bundle.js");
    } catch (e) {
      status("uv bundle failed, using scramjet fallback...");
      localStorage.setItem(ENGINE_KEY, "scramjet");
      engine = "scramjet";
    }
    if (engine === "uv") {
      try {
        await loadScript("/uv/uv.config.js");
      } catch (e) {
        status("uv config failed, using scramjet fallback...");
        localStorage.setItem(ENGINE_KEY, "scramjet");
        engine = "scramjet";
      }
    }
    if (engine === "uv") {
      status("registering ultraviolet worker...");
      await registerWorker("/uv/sw.js", "/uv/");
      status("starting " + transport + " transport...");
      await withTimeout(configureTransport(wisp), 15000, "transport setup");
    }
  }

  if (engine === "scramjet") {
    status("loading scramjet...");
    var Scramjet = await import("/scramjet/scramjet.bundle.js");
    if (!scramjetController) {
      scramjetController = new Scramjet.ScramjetController({
        prefix: "/scramjet/",
        files: {
          wasm: "/scramjet/scramjet.wasm.wasm",
          all: "/scramjet/scramjet.all.js",
          sync: "/scramjet/scramjet.sync.js",
        },
      });
      status("starting scramjet...");
      await withTimeout(scramjetController.init(), 15000, "scramjet init");
    }
    status("registering scramjet worker...");
    await registerWorker("/sw.js", "/scramjet/");
    status("starting " + transport + " transport...");
    await withTimeout(configureTransport(wisp), 15000, "transport setup");
  }

  activeKey = key;
  status("opening page...");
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

function singlefileUrl(url) {
  var sf = getSinglefile();
  if (sf === "on") {
    return "https://cdn.jsdelivr.net/gh/singlefile-dev/singlefile@latest/singlefile.js";
  }
  return null;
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
  getWisp: getWisp,
  getSinglefile: getSinglefile,
  singlefileUrl: singlefileUrl,
  WISP_SERVERS: WISP_SERVERS,
};
