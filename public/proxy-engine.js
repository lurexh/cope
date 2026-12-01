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

function getEngine() { return "scramjet"; }

function getTransport() {
  try { return localStorage.getItem(TRANSPORT_KEY) || "openssl"; } catch (e) { return "openssl"; }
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
  // Always test all wisps in parallel — speeds change constantly, don't cache
  var custom = localStorage.getItem(WISP_KEY);
  if (custom) return custom;

  var localWisp = (location.protocol === "https:" ? "wss" : "ws") + "://" + location.host + "/wisp/";
  var candidates = [localWisp].concat(WISP_SERVERS);

  var results = await Promise.all(candidates.map(function (w) { return testWisp(w, 1000); }));
  var working = results.find(Boolean);

  return working || candidates[candidates.length - 1];
}

async function waitForActivation(reg) {
  if (!reg) return;
  if (reg.active) return;
  var sw = reg.installing || reg.waiting;
  if (!sw) return;
  await new Promise(function (resolve) {
    var t = setTimeout(resolve, 1000);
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
  var reg = await withTimeout(navigator.serviceWorker.register(path, { scope: scope }), 3000, "sw register");
  await withTimeout(waitForActivation(reg), 1000, "sw activate");
  return reg;
}

async function configureTransport(wisp) {
  var BareMux = await import("/bare-mux/index.mjs");
  var conn = new BareMux.BareMuxConnection("/bare-mux/worker.js");
  var transportPath = getTransport() === "openssl" ? "/libcurl/index.mjs" : "/epoxy/index.mjs";
  await withTimeout(conn.setTransport(transportPath, [{ wisp: wisp }]), 3000, "transport setup");
}

async function ensureEngine(onStatus) {
  var status = onStatus || function () {};
  var engine = "scramjet";
  var transport = getTransport();
  status("connecting...");
  var wisp = await getFastestWisp();
  var key = engine + "|" + transport + "|" + wisp;

  if (activeKey === key) {
    return { engine: engine, encode: encoderFor(engine) };
  }

  status("loading scramjet...");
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
        await withTimeout(scramjetController.init(), 3000, "scramjet init");
      })();
    }
    await scramjetInitPromise;
  }
  status("worker...");
  await registerWorker("/sw.js", "/scramjet/");
  status("transport...");
  await configureTransport(wisp);

  activeKey = key;
  status("opening...");
  return { engine: engine, encode: encoderFor(engine) };
}

function encoderFor(engine) {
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

function adblockCss() {
  return "\n" +
    "ytd-ad-slot-renderer, ytd-video-ad-renderer, ytd-bumper-ad-renderer, " +
    "ytd-instream-ad-renderer, ytd-player-legacy-desktop-watch-ads-renderer, " +
    "yt-ad-panel-renderer, .video-ads, .ytp-ad-overlay-container, .ytp-ad-text, " +
    ".ytp-ad-preview-container, #masthead-ad, .ytp-ad-show-results, " +
    ".ytd-video-ad-renderer { display: none !important; }\n";
}

function injectAdblockScripts(doc) {
  var adblockOn = getAdblock() === "on";
  if (!adblockOn) return;

  var css = doc.createElement("style");
  css.textContent = adblockCss();
  doc.documentElement.appendChild(css);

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
    "  console.log('[cope] adblock active');\n" +
    "})();\n";
  var s = document.createElement("script");
  s.textContent = blocker.textContent;
  doc.documentElement.appendChild(s);
  s.remove();

  // ── download link interception ──
  var downloadInterceptor = document.createElement("script");
  downloadInterceptor.textContent = "\n" +
    "(function(){\n" +
    "  var ADS = [" + AD_DOMAINS.map(function(d){ return '"' + d + '"'; }).join(",") + "];\n" +
    "  var isAd = function(u){ try{ var h=new URL(u).hostname.toLowerCase(); for(var i=0;i<ADS.length;i++){ if(h.indexOf(ADS[i])!==-1) return true; } }catch(e){} return false; };\n" +
    "  var DOWNLOAD_EXTS = ['zip','rar','7z','tar','gz','bz2','xz','iso','dmg','pkg','deb','rpm','msi','apk','vmdk','ovf','jar','war','ear','cab','iso','dmg','pkg','deb','rpm','msi','apk','tar','bz2','xz','doc','docx','xls','xlsx','ppt','pptx','pdf','mp3','mp4','avi','mkv','mov','wmv','flv','webm','ogg','wav','jpg','jpeg','png','gif','webp','svg','ico','ttf','woff','woff2','eot','psd','ai','eps','cdr','blend','fbx','obj','stl','gltf','glb','tar.gz','tar.bz2','tar.xz'];\n" +
    "  var isDownloadUrl = function(u){ try{ var p=new URL(u).pathname.toLowerCase(); for(var i=0;i<DOWNLOAD_EXTS.length;i++){ if(p.endsWith('.'+DOWNLOAD_EXTS[i])) return true; } }catch(e){} return false; };\n" +
    "  document.addEventListener('click', function(e){\n" +
    "    var a = e.target.closest('a');\n" +
    "    if(!a || !a.href) return;\n" +
    "    var u = a.href;\n" +
    "    try{ var h = new URL(u).hostname.toLowerCase(); var c = window.location.hostname.toLowerCase(); if(h === c) return; }catch(e){} \n" +
    "    var isDl = a.hasAttribute('download') || isDownloadUrl(u);\n" +
    "    if(isDl){\n" +
    "      e.preventDefault();\n" +
    "      e.stopPropagation();\n" +
    "      window.parent.postMessage({type: 'cope-download', url: u}, '*');\n" +
    "    }\n" +
    "  });\n" +
    "})();\n";
  var s2 = document.createElement("script");
  s2.textContent = downloadInterceptor.textContent;
  doc.documentElement.appendChild(s2);
  s2.remove();
}

function patchYoutube(doc) {
  var ytCss = doc.createElement("style");
  ytCss.textContent = "\n" +
    "html.ytd-app { background: #000 !important; }\n" +
    "ytd-watch-flexy { background: #000 !important; }\n" +
    ".html5-video-container { background: #000 !important; }\n" +
    ".ytp-ad-overlay-container, .ytp-ad-preview-container, .ytp-ad-text, " +
    ".ytp-ad-button-icon, .ytp-ad-skip-button, .ytp-ad-duration, " +
    ".ytd-video-ad-renderer, ytd-ad-slot-renderer, ytd-bumper-ad-renderer, " +
    ".ytp-ad-overlay-for-content, .ytp-ad-panel-renderer { display:none !important; }\n" +
    "\n";
  doc.documentElement.appendChild(ytCss);

  var ytJs = doc.createElement("script");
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
  var s = doc.createElement("script");
  s.textContent = ytJs.textContent;
  doc.documentElement.appendChild(s);
  s.remove();
}

function singlefileUrl() {
  return "https://cdn.jsdelivr.net/gh/lurexh/cope@latest/singlefile.svg";
}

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
  if (onStatus) onStatus("starting scramjet (" + getTransport() + ")");
  var engineResult = await ensureEngine(onStatus);
  var encoded = engineResult.encode(url);
  if (onStatus) onStatus("loading " + url);
  frame.src = encoded;
  return url;
}

async function downloadUrl(url) {
  var engineResult = await ensureEngine(function (msg) {});
  
  // If URL is already proxied (starts with /scramjet/), fetch directly without re-encoding
  var encoded;
  if (url.indexOf("/scramjet/") === 0) {
    encoded = url;
  } else {
    encoded = engineResult.encode(url);
  }
  
  var res = await fetch(encoded);
  if (!res.ok) throw new Error("Download failed: " + res.status);
  
  var totalSize = parseInt(res.headers.get("content-length") || "0", 10);
  var name = res.headers.get("content-disposition");
  var fileName = "download";
  if (name) {
    var m = name.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
    if (m) name = m[1].replace(/['"]/g, "");
  }
  if (!name) name = "download";
  
  var reader = res.body.getReader();
  var downloaded = 0;
  var chunks = [];
  
  while (true) {
    var result = await reader.read();
    if (result.done) break;
    downloaded += result.value.length;
    chunks.push(result.value);
    
    var percent = totalSize > 0 ? Math.round((downloaded / totalSize) * 100) : 0;
    window.CopeProxy.downloadProgress({
      url: encoded,
      name: name,
      downloaded: downloaded,
      total: totalSize,
      percent: percent,
      status: "downloading"
    });
  }
  
  var blob = new Blob(chunks);
  var blobUrl = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = blobUrl;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(blobUrl);
  
  window.CopeProxy.downloadProgress({
    url: encoded,
    name: name,
    downloaded: downloaded,
    total: totalSize,
    percent: 100,
    status: "done"
  });
  
  return blob;
}

window.CopeProxy = {
  getEngine: getEngine,
  getTransport: getTransport,
  getSearchEngine: getSearchEngine,
  getSearchUrl: getSearchUrl,
  searchEngines: SEARCH_ENGINES,
  ensureEngine: ensureEngine,
  navigate: navigate,
  downloadUrl: downloadUrl,
  resolveUrl: resolveUrl,
  getWisp: getFastestWisp,
  getSinglefile: getSinglefile,
  singlefileUrl: singlefileUrl,
  singlefileRepoLinks: singlefileRepoLinks,
  getAdblock: getAdblock,
  setAdblock: setAdblock,
  isAdDomain: isAdDomain,
  injectAdblockScripts: injectAdblockScripts,
  patchYoutube: patchYoutube,
  downloadProgress: function(info) {
    window.CopeDownloads.downloadProgress(info);
  },
  WISP_SERVERS: WISP_SERVERS,
};
