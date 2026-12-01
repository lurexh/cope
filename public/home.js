(async function () {
  var hero = document.getElementById("copeHero");
  var shell = document.getElementById("copeBrowser");
  var bottomNav = document.getElementById("copeBottomNav");
  var quickGrid = document.getElementById("copeQuickGrid");
  var searchForm = document.getElementById("copeSearchForm");
  var searchInput = document.getElementById("copeSearchInput");

  var frame = document.getElementById("copeFrame");
  var backBtn = document.getElementById("copeBack");
  var forwardBtn = document.getElementById("copeForward");
  var reloadBtn = document.getElementById("copeReload");
  var homeBtn = document.getElementById("copeHome");
  var urlInput = document.getElementById("copeUrlInput");
  var goBtn = document.getElementById("copeGo");
  var loading = document.getElementById("copeLoading");
  var loadingMsg = document.getElementById("copeLoadingMsg");
  var loadingBar = document.getElementById("copeLoadingBar");

  var wispLoader = document.getElementById("copeWispLoader");
  var wispLoaderTitle = document.getElementById("copeWispLoaderTitle");
  var wispLoaderMsg = document.getElementById("copeWispLoaderMsg");
  var wispProgressBar = document.getElementById("copeWispProgress").querySelector(".cope-wisp-progress-bar");

  var APPS = [
    { name: "YouTube", domain: "youtube.com", icon: "https://www.youtube.com/favicon.ico", url: "https://www.youtube.com" },
    { name: "GitHub", domain: "github.com", icon: "https://github.com/favicon.ico", url: "https://github.com" },
    { name: "Discord", domain: "discord.com", icon: "https://discord.com/assets/favicon.ico", url: "https://discord.com/app" },
    { name: "TikTok", domain: "tiktok.com", icon: "https://www.tiktok.com/favicon.ico", url: "https://www.tiktok.com" },
    { name: "Google", domain: "google.com", icon: "https://www.google.com/favicon.ico", url: "https://www.google.com" },
    { name: "Roblox", domain: "roblox.com", icon: "https://www.roblox.com/favicon.ico", url: "https://now.gg/play/roblox-corporation/5349/roblox" },
  ];

  var currentUrl = "";
  var navHistory = [];
  var navIndex = -1;
  var loadTimer = null;

  function renderQuickApps() {
    var frag = document.createDocumentFragment();
    APPS.forEach(function (app) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cope-quick-app";
      btn.dataset.url = app.url;

      var iconWrap = document.createElement("span");
      iconWrap.className = "cope-quick-icon";

      var img = document.createElement("img");
      img.alt = "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.src = app.icon;
      img.style.width = "32px";
      img.style.height = "32px";
      img.style.objectFit = "contain";
      img.addEventListener("error", function () {
        img.src = "https://www.google.com/s2/favicons?domain=" + encodeURIComponent(app.domain) + "&sz=128";
      });

      var label = document.createElement("span");
      label.className = "cope-quick-label";
      label.textContent = app.name;

      iconWrap.appendChild(img);
      btn.appendChild(iconWrap);
      btn.appendChild(label);
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        navigate(app.url);
      });
      frag.appendChild(btn);
    });
    quickGrid.innerHTML = "";
    quickGrid.appendChild(frag);
  }

  function startLoading(text) {
    loadingMsg.textContent = text || "loading...";
    loading.classList.remove("hidden");
    loadingBar.style.transition = "none";
    loadingBar.style.width = "0";
    requestAnimationFrame(function () {
      loadingBar.style.transition = "width 0.8s ease";
      loadingBar.style.width = "82%";
    });
  }

  function stopLoading() {
    clearTimeout(loadTimer);
    loadingBar.style.width = "100%";
    setTimeout(function () { loadingBar.style.width = "0"; }, 350);
    loading.classList.add("hidden");
  }

  function showBrowser() {
    hero.classList.add("hidden");
    bottomNav.classList.add("hidden");
    shell.classList.remove("hidden");
    document.body.classList.add("cope-browsing");
  }

  function showHome() {
    shell.classList.add("hidden");
    hero.classList.remove("hidden");
    bottomNav.classList.remove("hidden");
    document.body.classList.remove("cope-browsing");
    currentUrl = "";
    window.CopeBrowser.currentUrl = "";
    urlInput.value = "";
    try { frame.src = "about:blank"; } catch (e) {}
    document.title = "cope";
  }

  async function navigate(rawUrl, opts) {
    opts = opts || {};
    var url = window.CopeProxy.resolveUrl(rawUrl);
    if (!url) return;

    showBrowser();
    urlInput.value = url;
    startLoading("loading via scramjet proxy...");

    try {
      await window.CopeProxy.navigate(frame, url, function (msg) {
        loadingMsg.textContent = msg;
      });
    } catch (err) {
      loadingMsg.textContent = "proxy failed: " + (err && err.message ? err.message : err);
      return;
    }

    currentUrl = url;
    window.CopeBrowser.currentUrl = url;
    document.title = "cope";
    try { localStorage.setItem("cope_last_url", url); } catch (e) {}

    if (!opts.fromHistory) {
      navHistory = navHistory.slice(0, navIndex + 1);
      navHistory.push(url);
      navIndex = navHistory.length - 1;
    }

    clearTimeout(loadTimer);
    loadTimer = setTimeout(stopLoading, 25000);
  }

  function updateNavButtons() {
    backBtn.disabled = navIndex <= 0;
    forwardBtn.disabled = navIndex >= navHistory.length - 1;
  }

  frame.addEventListener("load", function () {
    if (frame.src && frame.src !== "about:blank") {
      stopLoading();
      updateNavButtons();
      try {
        var doc = frame.contentDocument || frame.contentWindow.document;
        if (doc) {
          window.CopeProxy.injectAdblockScripts(doc);
          if (window.CopeProxy.isYoutube(url)) {
            window.CopeProxy.patchYoutube(doc);
          }
        }
      } catch (e) {}
    }
  });

  searchForm.addEventListener("submit", function (e) {
    e.preventDefault();
    navigate(searchInput.value);
  });

  goBtn.addEventListener("click", function () { navigate(urlInput.value); });
  urlInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") { e.preventDefault(); navigate(urlInput.value); }
  });

  backBtn.addEventListener("click", function () {
    if (navIndex <= 0) return;
    navIndex--;
    navigate(navHistory[navIndex], { fromHistory: true });
  });

  forwardBtn.addEventListener("click", function () {
    if (navIndex >= navHistory.length - 1) return;
    navIndex++;
    navigate(navHistory[navIndex], { fromHistory: true });
  });

  reloadBtn.addEventListener("click", function () {
    if (currentUrl) navigate(currentUrl, { fromHistory: true });
  });

  homeBtn.addEventListener("click", showHome);

  // ── download button ──
  var downloadBtn = document.getElementById("copeDownloadBtn");
  if (downloadBtn) {
    downloadBtn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (!currentUrl) return;
      window.CopeProxy.downloadUrl(currentUrl).then(function () {
        var parsed;
        try { parsed = new URL(currentUrl); } catch (e) { parsed = { hostname: "unknown", pathname: "/" }; }
        var name = parsed.pathname.split("/").pop() || "download";
        if (!name || name === "/") name = "download";
        var item = {
          name: name,
          url: currentUrl,
          domain: parsed.hostname,
          time: new Date().toISOString(),
        };
        window.CopeDownloads.add(item);
        dlInput.value = "";
      }).catch(function (err) {
        alert("Download failed: " + err.message);
      });
    });
  }

  window.CopeBrowser = {
    currentUrl: "",
    navigate: navigate,
    home: showHome,
  };

  // ── download messages from proxied iframe ──
  window.addEventListener("message", function (e) {
    try {
      if (e.data && e.data.type === "cope-download") {
        e.preventDefault();
        window.CopeProxy.downloadUrl(e.data.url).then(function () {
          console.log("Downloaded via proxy:", e.data.url);
        }).catch(function (err) {
          alert("Download failed: " + err.message);
        });
      }
    } catch (e) {}
  });

  // ── download progress listener ──
  window.CopeProxy.downloadProgress = function(info) {
    var dlOverlay = document.getElementById("copeDownloadOverlay");
    var dlBar = document.getElementById("copeDownloadBar");
    var dlName = document.getElementById("copeDownloadName");
    var dlPercent = document.getElementById("copeDownloadPercent");
    var dlCancelBtn = document.getElementById("copeDownloadCancel");

    if (info.status === "downloading") {
      dlOverlay.classList.remove("hidden");
      dlName.textContent = info.name;
      dlPercent.textContent = info.percent + "%";
      dlBar.style.width = info.percent + "%";
    } else if (info.status === "done") {
      setTimeout(function () {
        dlOverlay.classList.add("hidden");
      }, 800);
    }
  };

  // ── wisp discovery (always tests all wisps in parallel on first load) ──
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

  function testWisp(wisp, ms) {
    return new Promise(function (resolve) {
      var ws;
      try { ws = new WebSocket(wisp); } catch (e) { resolve(null); return; }
      var timer = setTimeout(function () { try { ws.close(); } catch (e) {} resolve(null); }, ms);
      ws.onopen = function () {
        clearTimeout(timer);
        try { ws.close(); } catch (e) {}
        resolve(wisp);
      };
      ws.onerror = function () { clearTimeout(timer); resolve(null); };
    });
  }

  async function discoverWisp() {
    wispLoader.classList.remove("hidden");

    var custom = localStorage.getItem(WISP_KEY);
    if (custom) {
      wispLoader.classList.add("hidden");
      return custom;
    }

    var localWisp = (location.protocol === "https:" ? "wss" : "ws") + "://" + location.host + "/wisp/";
    var candidates = [localWisp].concat(WISP_SERVERS);

    var results = await Promise.all(candidates.map(function (w) { return testWisp(w, 1000); }));
    var working = results.find(Boolean);

    if (working) {
      try { localStorage.setItem(WISP_KEY, working); } catch (e) {}
      wispLoaderTitle.textContent = "proxy ready";
      wispLoaderMsg.textContent = "connected to " + working;
      wispProgressBar.style.width = "100%";
    } else {
      wispLoaderTitle.textContent = "no proxy found";
      wispLoaderMsg.textContent = "try again later";
      wispProgressBar.style.width = "100%";
    }

    setTimeout(function () {
      wispLoader.classList.add("hidden");
    }, 600);

    return working || null;
  }

  await Promise.race([discoverWisp(), new Promise(function(resolve) { setTimeout(resolve, 3000); })]);

  renderQuickApps();
})();
