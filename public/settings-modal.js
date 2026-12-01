(function () {
  var AUTO_CLOAK_KEY = "cope_autocloak";
  var CLOAK_MODE_KEY = "cope_cloak_mode";
  var ENGINE_KEY = "cope_proxy_engine";
  var TRANSPORT_KEY = "cope_transport";
  var SEARCH_KEY = "cope_search_engine";
  var AUTO_DONE_KEY = "cope_autocloak_done";

  var GOOGLE_FAVICON = "https://www.google.com/favicon.ico";

  function read(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }

  function el(tag, className, html) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (html !== undefined) node.innerHTML = html;
    return node;
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ── cloaking ────────────────────────────────────────────────────────────
  function currentTarget() {
    var current = window.CopeBrowser && window.CopeBrowser.currentUrl;
    var base = location.origin + "/";
    if (current) {
      return base + "?url=" + encodeURIComponent(current) + "&cloaked=1";
    }
    try {
      var u = new URL(location.href);
      u.searchParams.set("cloaked", "1");
      return u.href;
    } catch (e) {
      return base + "?cloaked=1";
    }
  }

  function cloakHtml(target) {
    return "<!DOCTYPE html><html><head><meta charset=\"utf-8\">" +
      "<title>Google</title>" +
      "<link rel=\"icon\" href=\"" + GOOGLE_FAVICON + "\">" +
      "<style>html,body{margin:0;padding:0;height:100%;overflow:hidden;background:#fff}" +
      "iframe{border:none;position:fixed;inset:0;width:100%;height:100%;display:block}" +
      "</style></head><body>" +
      "<iframe src=\"" + esc(target) + "\" allow=\"fullscreen; clipboard-read; clipboard-write\"></iframe>" +
      "</body></html>";
  }

  function applyCloakMeta(doc) {
    try {
      doc.title = "Google";
      var link = doc.querySelector("link[rel*='icon']");
      if (!link) {
        link = doc.createElement("link");
        link.rel = "icon";
        doc.head.appendChild(link);
      }
      link.href = GOOGLE_FAVICON;
    } catch (e) {}
  }

  function openCloaked(mode, opts) {
    opts = opts || {};
    var target = currentTarget();
    var html = cloakHtml(target);
    var win = null;

    win = window.open("about:blank", "_blank");
    if (win) {
      try {
        win.document.open();
        win.document.write(html);
        win.document.close();
        applyCloakMeta(win.document);
      } catch (e) {}
    }

    if (win && opts.redirect !== false) {
      setTimeout(function () {
        try { location.replace("https://www.google.com/"); } catch (e) { location.href = "https://www.google.com/"; }
      }, 350);
    }
    return win;
  }

  function maybeAutoCloak() {
    if (read(AUTO_CLOAK_KEY, "off") !== "on") return;
    if (window.top !== window.self) return;
    try {
      if (new URLSearchParams(location.search).has("cloaked")) return;
    } catch (e) {}
    try {
      if (sessionStorage.getItem(AUTO_DONE_KEY) === "1") return;
    } catch (e) {}

    var mode = "about:blank";

    function fire() {
      try {
        if (sessionStorage.getItem(AUTO_DONE_KEY) === "1") return;
        sessionStorage.setItem(AUTO_DONE_KEY, "1");
      } catch (e) {}
      var win = openCloaked(mode, { redirect: true });
      if (!win) {
        try { sessionStorage.removeItem(AUTO_DONE_KEY); } catch (e) {}
      }
    }

    // popups need a user gesture in most browsers; try immediately, then on
    // the first interaction if the browser blocked it.
    setTimeout(function () {
      var win = openCloaked(mode, { redirect: true });
      if (win) {
        try { sessionStorage.setItem(AUTO_DONE_KEY, "1"); } catch (e) {}
        return;
      }
      var once = function () {
        document.removeEventListener("pointerdown", once, true);
        document.removeEventListener("keydown", once, true);
        fire();
      };
      document.addEventListener("pointerdown", once, true);
      document.addEventListener("keydown", once, true);
    }, 600);
  }

  // ── modal markup ────────────────────────────────────────────────────────
  var SECTIONS = [
    { id: "appearance", label: "Appearance", icon: "palette" },
    { id: "privacy", label: "Privacy & Security", icon: "shield" },
    { id: "proxy", label: "Proxy", icon: "vpn_lock" },
    { id: "data", label: "Data", icon: "database" },
  ];

  var overlay, modal, sideEl, bodyEl;

  function buildModal() {
    overlay = el("div", "cope-modal-overlay");
    overlay.id = "copeSettingsOverlay";
    overlay.setAttribute("aria-hidden", "true");

    modal = el("div", "cope-modal");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "Settings");

    var head = el("div", "cope-modal-head");
    var title = el("div", "cope-modal-title", "Settings");
    var close = el("button", "cope-modal-close", '<span class="material-symbols-rounded">close</span>');
    close.type = "button";
    close.setAttribute("aria-label", "Close settings");
    close.addEventListener("click", closeSettings);
    head.appendChild(title);
    head.appendChild(close);

    var body = el("div", "cope-modal-body");

    sideEl = el("nav", "cope-modal-side");
    SECTIONS.forEach(function (section) {
      var btn = el("button", "cope-side-item");
      btn.type = "button";
      btn.dataset.section = section.id;
      btn.innerHTML = '<span class="material-symbols-rounded">' + section.icon + "</span><span>" + section.label + "</span>";
      btn.addEventListener("click", function () { showSection(section.id); });
      sideEl.appendChild(btn);
    });

    bodyEl = el("div", "cope-modal-content");
    body.appendChild(sideEl);
    body.appendChild(bodyEl);

    modal.appendChild(head);
    modal.appendChild(body);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) closeSettings();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && overlay.classList.contains("open")) closeSettings();
    });
  }

  function openSettings(section) {
    if (!overlay) buildModal();
    showSection(section || "appearance");
    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("cope-modal-lock");
  }

  function closeSettings() {
    if (!overlay) return;
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("cope-modal-lock");
  }

  function showSection(id) {
    if (!SECTIONS.some(function (s) { return s.id === id; })) id = "appearance";
    sideEl.querySelectorAll(".cope-side-item").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.section === id);
    });
    bodyEl.innerHTML = "";
    if (id === "appearance") renderAppearance();
    else if (id === "privacy") renderPrivacy();
    else if (id === "proxy") renderProxy();
    else renderData();
  }

  function panel(title, hint) {
    var wrap = el("div", "cope-panel");
    if (title) {
      var h = el("h3", "cope-panel-title", title);
      wrap.appendChild(h);
    }
    if (hint) wrap.appendChild(el("p", "cope-panel-hint", hint));
    return wrap;
  }

  // ── appearance ──────────────────────────────────────────────────────────
  function renderAppearance() {
    var theme = window.CopeTheme;

    var modePanel = panel("Mode", "Default is light.");
    var modes = [
      { id: "light", label: "Light", icon: "light_mode" },
      { id: "dark", label: "Dark", icon: "dark_mode" },
      { id: "system", label: "System", icon: "contrast" },
    ];
    var modeRow = el("div", "cope-mode-row");
    modes.forEach(function (mode) {
      var btn = el("button", "cope-mode-btn");
      btn.type = "button";
      btn.dataset.mode = mode.id;
      btn.classList.toggle("active", theme.getMode() === mode.id);
      btn.innerHTML = '<span class="material-symbols-rounded">' + mode.icon + "</span><span>" + mode.label + "</span>";
      btn.addEventListener("click", function () {
        theme.setMode(mode.id);
        modeRow.querySelectorAll(".cope-mode-btn").forEach(function (b) {
          b.classList.toggle("active", b.dataset.mode === mode.id);
        });
      });
      modeRow.appendChild(btn);
    });
    modePanel.appendChild(modeRow);

    bodyEl.appendChild(modePanel);
  }

  // ── privacy & security ──────────────────────────────────────────────────
  function renderPrivacy() {
    var cloakPanel = panel("Ads AutoCloak", "When enabled, COPE opens itself in a cloaked about:blank tab (title and icon look like Google) and sends the original tab to google.com.");

    var autoRow = el("div", "cope-toggle-row");
    var autoText = el("div", "cope-toggle-copy",
      "<strong>Enable AutoCloak</strong><span>Automatically cloak on load and redirect this tab to Google.</span>");
    var autoSwitch = el("button", "switch");
    autoSwitch.type = "button";
    autoSwitch.setAttribute("role", "switch");
    autoSwitch.innerHTML = '<div class="knob"></div>';
    function paintAuto() {
      var on = read(AUTO_CLOAK_KEY, "off") === "on";
      autoSwitch.classList.toggle("on", on);
      autoSwitch.setAttribute("aria-checked", on ? "true" : "false");
    }
    autoSwitch.addEventListener("click", function () {
      write(AUTO_CLOAK_KEY, read(AUTO_CLOAK_KEY, "off") === "on" ? "off" : "on");
      paintAuto();
    });
    paintAuto();
    autoRow.appendChild(autoText);
    autoRow.appendChild(autoSwitch);
    cloakPanel.appendChild(autoRow);

    var cloakModePanel = panel("URL Cloaker", "Choose how the cloaked tab is created. Both open the site in a cloaked tab.");
    var modeRow = el("div", "cope-choice-row");
    [
      { id: "about:blank", label: "About;blank Cloaker", hint: "opens a blank tab with the site embedded" },
      { id: "blob", label: "Blob URL Cloaker", hint: "opens a blob: page with the site embedded" },
    ].forEach(function (mode) {
      var btn = el("button", "cope-choice");
      btn.type = "button";
      btn.dataset.cloak = mode.id;
      btn.classList.toggle("active", read(CLOAK_MODE_KEY, "about:blank") === mode.id);
      btn.innerHTML = "<strong>" + esc(mode.label) + "</strong><span>" + esc(mode.hint) + "</span>";
      btn.addEventListener("click", function () {
        write(CLOAK_MODE_KEY, mode.id);
        modeRow.querySelectorAll(".cope-choice").forEach(function (b) {
          b.classList.toggle("active", b.dataset.cloak === mode.id);
        });
      });
      modeRow.appendChild(btn);
    });
    cloakModePanel.appendChild(modeRow);

    var applyBtn = el("button", "cope-primary-btn", "Manual Cloak");
    applyBtn.type = "button";
    applyBtn.addEventListener("click", function () {
      var mode = read(CLOAK_MODE_KEY, "about:blank") === "blob" ? "blob" : "about:blank";
      openCloaked(mode, { redirect: true });
    });
    cloakModePanel.appendChild(applyBtn);

    var adBlockPanel = panel("Ad Blocker", "Blocks ads and trackers on proxied pages. Includes YouTube ad skipping.");
    var adRow = el("div", "cope-toggle-row");
    var adText = el("div", "cope-toggle-copy",
      "<strong>Enable Ad Blocker</strong><span>Blocks ad domains and hides ad elements (including YouTube ads).</span>");
    var adSwitch = el("button", "switch");
    adSwitch.type = "button";
    adSwitch.setAttribute("role", "switch");
    adSwitch.innerHTML = '<div class="knob"></div>';
    function paintAd() {
      var on = read(ADBLOCK_KEY, "off") === "on";
      adSwitch.classList.toggle("on", on);
      adSwitch.setAttribute("aria-checked", on ? "true" : "false");
    }
    adSwitch.addEventListener("click", function () {
      write(ADBLOCK_KEY, read(ADBLOCK_KEY, "off") === "on" ? "off" : "on");
      paintAd();
    });
    paintAd();
    adRow.appendChild(adText);
    adRow.appendChild(adSwitch);
    adBlockPanel.appendChild(adRow);

    bodyEl.appendChild(cloakPanel);
    bodyEl.appendChild(cloakModePanel);
    bodyEl.appendChild(adBlockPanel);
  }

  // ── proxy ───────────────────────────────────────────────────────────────
  function renderProxy() {
    var enginePanel = panel("Proxy Engine", "Scramjet service-worker proxy.");
    var engineRow = el("div", "cope-choice-row");
    var btn = el("button", "cope-choice");
    btn.type = "button";
    btn.dataset.engine = "scramjet";
    btn.classList.toggle("active", true);
    btn.innerHTML = "<strong>Scramjet</strong><span>fast, modern service-worker proxy</span>";
    engineRow.appendChild(btn);
    enginePanel.appendChild(engineRow);

    var searchPanel = panel("Search Engine", "Used when you type a query in the address bar.");
    var searchRow = el("div", "cope-choice-row");
    [
      { id: "duckduckgo", label: "DuckDuckGo", hint: "privacy-first search" },
      { id: "chromium", label: "Chromium", hint: "Google search, Chromium default" },
      { id: "bing", label: "Bing", hint: "Microsoft search" },
      { id: "brave", label: "Brave", hint: "independent privacy search" },
      { id: "startpage", label: "Startpage", hint: "Google results, private" },
    ].forEach(function (search) {
      var btn = el("button", "cope-choice");
      btn.type = "button";
      btn.dataset.search = search.id;
      btn.classList.toggle("active", read(SEARCH_KEY, "duckduckgo") === search.id);
      btn.innerHTML = "<strong>" + esc(search.label) + "</strong><span>" + esc(search.hint) + "</span>";
      btn.addEventListener("click", function () {
        write(SEARCH_KEY, search.id);
        searchRow.querySelectorAll(".cope-choice").forEach(function (b) {
          b.classList.toggle("active", b.dataset.search === search.id);
        });
      });
      searchRow.appendChild(btn);
    });
    searchPanel.appendChild(searchRow);

    var transportPanel = panel("Proxy Transport", "How proxy traffic is encrypted. Default is OpenSSL (better for YouTube/HTTP/2).");
    var transportRow = el("div", "cope-choice-row");
    [
      { id: "openssl", label: "OpenSSL", hint: "libcurl TLS transport over Wisp" },
      { id: "epoxy", label: "Epoxy", hint: "TLS transport over Wisp" },
    ].forEach(function (transport) {
      var btn = el("button", "cope-choice");
      btn.type = "button";
      btn.dataset.transport = transport.id;
      btn.classList.toggle("active", read(TRANSPORT_KEY, "epoxy") === transport.id);
      btn.innerHTML = "<strong>" + esc(transport.label) + "</strong><span>" + esc(transport.hint) + "</span>";
      btn.addEventListener("click", function () {
        write(TRANSPORT_KEY, transport.id);
        transportRow.querySelectorAll(".cope-choice").forEach(function (b) {
          b.classList.toggle("active", b.dataset.transport === transport.id);
        });
      });
      transportRow.appendChild(btn);
    });
    transportPanel.appendChild(transportRow);

    bodyEl.appendChild(enginePanel);
    bodyEl.appendChild(searchPanel);
    bodyEl.appendChild(transportPanel);
  }

  // ── data ────────────────────────────────────────────────────────────────
  function renderData() {
    var dataPanel = panel("Data");

    // Export
    var exportPanel = panel("Export Data", "Export all settings, cookies, and localStorage to a JSON file.");
    var exportBtn = el("button", "cope-primary-btn");
    exportBtn.type = "button";
    exportBtn.innerHTML = '<span class="material-symbols-rounded">download</span>Export All Data';
    exportBtn.addEventListener("click", function () {
      var data = {};
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (key.indexOf("cope_") === 0 || key.indexOf("cope_") === 0) {
          data[key] = localStorage.getItem(key);
        }
      }
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "cope-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });
    exportPanel.appendChild(exportBtn);

    // Import
    var importPanel = panel("Import Data", "Import settings from a previous export JSON file.");
    var importInput = el("input");
    importInput.type = "file";
    importInput.accept = ".json";
    importInput.style.display = "none";
    var importBtn = el("button", "cope-primary-btn");
    importBtn.type = "button";
    importBtn.innerHTML = '<span class="material-symbols-rounded">upload</span>Import Data';
    importBtn.addEventListener("click", function () { importInput.click(); });
    importInput.addEventListener("change", function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (e) {
        try {
          var data = JSON.parse(e.target.result);
          var count = 0;
          for (var key in data) {
            localStorage.setItem(key, data[key]);
            count++;
          }
          alert("Imported " + count + " settings. Refresh the page to apply.");
        } catch (err) {
          alert("Invalid JSON file: " + err.message);
        }
      };
      reader.readAsText(file);
    });
    importPanel.appendChild(importInput);
    importPanel.appendChild(btn);

    bodyEl.appendChild(exportPanel);
    bodyEl.appendChild(importPanel);
    bodyEl.appendChild(dataPanel);
  }

  // ── global triggers ─────────────────────────────────────────────────────
  window.CopeSettings = {
    open: openSettings,
    close: closeSettings,
    cloak: openCloaked,
  };

  document.addEventListener("click", function (e) {
    var trigger = e.target.closest && e.target.closest("[data-cope-settings]");
    if (trigger) {
      e.preventDefault();
      openSettings(trigger.getAttribute("data-cope-settings") || "appearance");
      return;
    }
    var oldLink = e.target.closest && e.target.closest('a[href="/settings.html"], a[href="/settings"]');
    if (oldLink) {
      e.preventDefault();
      openSettings("appearance");
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", maybeAutoCloak);
  } else {
    maybeAutoCloak();
  }
})();
