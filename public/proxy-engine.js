var ENGINE_KEY = "cope_proxy_engine";
var TRANSPORT_KEY = "cope_transport";
var SEARCH_KEY = "cope_search_engine";
var WISP_KEY = "cope_wisp_server";
var SINGLEFILE_KEY = "cope_singlefile";
var WORKING_WISP_KEY = "cope_working_wisp";
var ADBLOCK_KEY = "cope_adblock";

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
var uvController = null;
var uvInitPromise = null;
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

// ── ad block lists ──────────────────────────────────────────────────
var AD_DOMAINS = [
  "googlesyndication.com", "googleadservices.com", "doubleclick.net",
  "adsystem.amazon.com", "amazon-adsystem.com", "adnxs.com", "rubiconproject.com",
  "openx.net", "pubmatic.com", "appnexus.com", "adtechus.com", "atdmt.com",
  "yieldoptimizer.com", "adroll.com", "taboola.com", "outbrain.com",
  "ads.youtube.com", "googlevideo.com", "ytimg.com",
  "adsafeprotected.com", "moatads.com", "integralads.com",
  "criteo.com", "adsterra.com", "popads.net", "popcash.net",
  "admedo.com", "connexity.net", "sovrn.com", "indexww.com",
];

var YOUTUBE_AD_PATTERNS = [
  "googlevideo.com/videoplayback", "youtube.com/api/stats",
  "youtube.com/ad", "youtube.com/ads", "youtube.com/api/ad",
  "doubleclick.net", "googlesyndication.com",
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

function getAdblock() {
  try { return localStorage.getItem(ADBLOCK_KEY) || "off"; } catch (e) { return "off"; }
}

function setAdblock(val) {
  try { localStorage.setItem(ADBLOCK_KEY, val); } catch (e) {}
}

function isAdDomain(host) {
  var h = host.toLowerCase();
  for (var i = 0; i < AD_DOMAINS.length; i++) {
    if (h.indexOf(AD_DOMAINS[i]) !== -1) return true;
  }
  return false;
}

function isYoutubeAdUrl(url) {
  var u = url.toLowerCase();
  for (var i = 0; i < YOUTUBE_AD_PATTERNS.length; i++) {
    if (u.indexOf(YOUTUBE_AD_PATTERNS[i]) !== -1) return true;
  }
  return false;
}

function isYoutube(url) {
  try {
    var h = new URL(url).hostname.toLowerCase();
    return h.indexOf("youtube.com") !== -1 || h.indexOf("youtu.be") !== -1 || h.indexOf("googlevideo.com") !== -1;
  } catch (e) { return false; }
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

// ── wisp discovery (parallel, cached) ───────────────────────────────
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

// ── engine init (cached promises for speed) ─────────────────────────
async function ensureEngine(onStatus, targetUrl) {
  var status = onStatus || function () {};
  var engine = getEngine();
  
  // YouTube requires UV - Scramjet can't handle YouTube video streaming
  if (targetUrl && isYoutube(targetUrl) && engine !== "uv") {
    engine = "uv";
    localStorage.setItem(ENGINE_KEY, "uv");
    status("youtube → uv...");
  }
  
  var transport = getTransport();
  status("connecting...");
  var wisp = await getFastestWisp();
  var key = engine + "|" + transport + "|" + wisp;

  if (activeKey === key) {
    return { engine: engine, encode: encoderFor(engine) };
  }

  if (engine === "uv") {
    status("loading uv...");
    if (!uvInitPromise) {
      uvInitPromise = (async function () {
        await loadScript("/uv/uv.bundle.js");
        await loadScript("/uv/uv.config.js");
        // Wait for __uv$config to be available
        for (var i = 0; i < 50; i++) {
          if (typeof self.__uv$config !== "undefined") break;
          await delay(100);
        }
        if (typeof self.__uv$config === "undefined") {
          throw new Error("UV config never loaded");
        }
      })();
    }
    await uvInitPromise;
    status("uv worker...");
    await registerWorker("/uv/sw.js", "/uv/");
    status("transport...");
    await configureTransport(wisp);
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
      // Ensure UV config is loaded before encoding
      if (typeof self.__uv$config === "undefined") {
        throw new Error("UV config not loaded");
      }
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

// ── ad block injection ──────────────────────────────────────────────
function adblockCss() {
  return "\n" +
    "/* uBlock-style ad hide */\n" +
    "ytd-ad-slot-renderer, ytd-video-ad-renderer, ytd-bumper-ad-renderer, " +
    "ytd-instream-ad-renderer, ytd-player-legacy-desktop-watch-ads-renderer, " +
    "yt-ad-panel-renderer, .video-ads, .ytp-ad-overlay-container, .ytp-ad-text, " +
    ".ytp-ad-preview-container, #masthead-ad, .ytp-ad-show-results, " +
    ".ytd-video-ad-renderer { display: none !important; }\n" +
    "html { overflow: auto !important; }\n" +
    "body { overflow: auto !important; }\n" +
    "\n";
}

function injectAdblockScripts() {
  var adblockOn = getAdblock() === "on";
  if (!adblockOn) return;

  var css = document.createElement("style");
  css.textContent = adblockCss();
  document.documentElement.appendChild(css);

  var blocker = document.createElement("script");
  blocker.textContent = "\n" +
    "(function(){\n" +
    "  var ADS = [" + AD_DOMAINS.map(function(d){ return '"' + d + '"'; }).join(",") + "];\n" +
    "  var isAd = function(u){ try{ var h=new URL(u).hostname.toLowerCase(); for(var i=0;i<ADS.length;i++){ if(h.indexOf(ADS[i])!==-1) return true; } }catch(e){} return false; };\n" +
    "  var origFetch = window.fetch;\n" +
    "  window.fetch = function(u, o){ try{ if(isAd(String(u))) return Promise.reject(new Error('adblocked')); }catch(e){} return origFetch(u, o); };\n" +
    "  var XHR = window.XMLHttpRequest;\n" +
    "  var origOpen = XHR.prototype.open;\n" +
    "  XHR.prototype.open = function(m, u){ try{ if(isAd(String(u))) this.abort(); }catch(e){} return origOpen.apply(this, arguments); };\n" +
    "  var iframeAds = document.querySelectorAll('iframe');\n" +
    "  iframeAds.forEach(function(f){ try{ var h=new URL(f.src).hostname.toLowerCase(); for(var i=0;i<ADS.length;i++){ if(h.indexOf(ADS[i])!==-1){ f.style.display='none'; f.remove(); } } }catch(e){} });\n" +
    "  console.log('[cope] adblock active');\n" +
    "})();\n";
  var s = document.createElement("script");
  s.textContent = blocker.textContent;
  document.documentElement.appendChild(s);
  s.remove();
}

// ── youtube specific ────────────────────────────────────────────────
function patchYoutube() {
  if (!isYoutube(location.href)) return;

  var ytCss = document.createElement("style");
  ytCss.textContent = "\n" +
    "/* YouTube fixes */\n" +
    "html.ytd-app { background: #000 !important; }\n" +
    "ytd-watch-flexy { background: #000 !important; }\n" +
    ".html5-video-container { background: #000 !important; }\n" +
    ".ytp-ad-overlay-container, .ytp-ad-preview-container, .ytp-ad-text, " +
    ".ytp-ad-button-icon, .ytp-ad-skip-button, .ytp-ad-duration, " +
    ".ytd-video-ad-renderer, ytd-ad-slot-renderer, ytd-bumper-ad-renderer, " +
    ".ytp-ad-overlay-for-content, .ytp-ad-panel-renderer { display:none !important; }\n" +
    "\n";
  document.documentElement.appendChild(ytCss);

  var ytJs = document.createElement("script");
  ytJs.textContent = "\n" +
    "(function(){\n" +
    "  var origFetch = window.fetch;\n" +
    "  window.fetch = function(u, o){\n" +
    "    try{\n" +
    "      var s = String(u);\n" +
    "      if(s.indexOf('googlevideo.com')!==-1 && s.indexOf('ad')!==-1) return Promise.reject(new Error('adblocked'));\n" +
    "      if(s.indexOf('youtube.com/api/stats')!==-1) return Promise.resolve(new Response('',{status:204}));\n" +
    "    }catch(e){}\n" +
    "    return origFetch(u, o);\n" +
    "  };\n" +
    "  window.yt = window.yt || {};\n" +
    "  window.yt.config_ = window.yt.config_ || {};\n" +
    "  window.yt.config_.ad_sniffing_allowed = false;\n" +
    "  window.yt.config_.ad_break = false;\n" +
    "  console.log('[cope] youtube patched');\n" +
    "})();\n";
  var s = document.createElement("script");
  s.textContent = ytJs.textContent;
  document.documentElement.appendChild(s);
  s.remove();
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
  var engineResult = await ensureEngine(onStatus, url);
  var encoded = engineResult.encode(url);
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
  getAdblock: getAdblock,
  setAdblock: setAdblock,
  isAdDomain: isAdDomain,
  isYoutubeAdUrl: isYoutubeAdUrl,
  isYoutube: isYoutube,
  injectAdblockScripts: injectAdblockScripts,
  patchYoutube: patchYoutube,
  WISP_SERVERS: WISP_SERVERS,
};
