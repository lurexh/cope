(function () {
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
  var pending = null;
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
      var triedFallback = false;
      img.addEventListener("error", function () {
        if (!triedFallback) {
          triedFallback = true;
          img.src = "https://www.google.com/s2/favicons?domain=" + encodeURIComponent(app.domain) + "&sz=128";
        } else {
          img.style.display = "none";
          iconWrap.textContent = app.name.charAt(0);
        }
      });

      var label = document.createElement("span");
      label.className = "cope-quick-label";
      label.textContent = app.name;

      iconWrap.appendChild(img);
      btn.appendChild(iconWrap);
      btn.appendChild(label);
      btn.addEventListener("click", function () { navigate(app.url); });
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
    startLoading("starting proxy...");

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

  window.CopeBrowser = {
    currentUrl: "",
    navigate: navigate,
    home: showHome,
  };

  renderQuickApps();

  // ── first-launch wisp discovery ──────────────────────────────────────
  var wispLoader = document.getElementById("copeWispLoader");
  var wispLoaderTitle = document.getElementById("copeWispLoaderTitle");
  var wispLoaderMsg = document.getElementById("copeWispLoaderMsg");
  var wispProgressBar = document.getElementById("copeWispProgress").querySelector(".cope-wisp-progress-bar");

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

  function testWisp(wisp, timeoutMs) {
    return new Promise(function (resolve) {
      var ws;
      try { ws = new WebSocket(wisp); } catch (e) { resolve(null); return; }
      var timer = setTimeout(function () { try { ws.close(); } catch (e) {} resolve(null); }, timeoutMs);
      ws.onopen = function () {
        clearTimeout(timer);
        try { ws.close(); } catch (e) {}
        resolve(wisp);
      };
      ws.onerror = function () {
        clearTimeout(timer);
        resolve(null);
      };
    });
  }

  async function discoverWisp() {
    var saved = localStorage.getItem("cope_working_wisp");
    if (saved) {
      try { localStorage.setItem("cope_wisp_server", saved); } catch (e) {}
      wispLoader.classList.add("hidden");
      return;
    }

    wispLoader.classList.remove("hidden");
    var localWisp = (location.protocol === "https:" ? "wss" : "ws") + "://" + location.host + "/wisp/";
    var candidates = [localWisp].concat(WISP_SERVERS);
    var results = await Promise.all(candidates.map(function (w) { return testWisp(w, 3500); }));
    var working = results.find(Boolean);

    if (working) {
      try {
        localStorage.setItem("cope_working_wisp", working);
        localStorage.setItem("cope_wisp_server", working);
      } catch (e) {}
      wispLoaderTitle.textContent = "proxy ready";
      wispLoaderMsg.textContent = "connected to " + working;
      wispProgressBar.style.width = "100%";
    } else {
      wispLoaderTitle.textContent = "no proxy found";
      wispLoaderMsg.textContent = "will retry on next load";
      wispProgressBar.style.width = "100%";
    }

    setTimeout(function () {
      wispLoader.classList.add("hidden");
    }, 800);
  }

  discoverWisp().then(function () {
    var deepLink = null;
    try {
      var params = new URLSearchParams(location.search);
      var raw = params.get("url");
      if (raw && /^https?:\/\//i.test(raw.trim())) deepLink = raw.trim();
    } catch (e) {}

    if (deepLink) {
      try { history.replaceState({}, "", "/" + (location.search.indexOf("cloaked") !== -1 ? "?cloaked=1" : "")); } catch (e) {}
      navigate(deepLink);
    }

    var settingsParam = new URLSearchParams(location.search).get("settings");
    if (settingsParam !== null) {
      if (window.CopeSettings) window.CopeSettings.open(settingsParam || "appearance");
    }
  });
})();
