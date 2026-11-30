(function () {
  var gridEl = document.getElementById("gGamesGrid");
  var emptyEl = document.getElementById("gEmptyState");
  var searchInput = document.getElementById("gSearchInput");
  var sourceSelect = document.getElementById("gSource");

  var games = [];
  var filtered = [];
  var currentSource = "all";

  var CATALOGS = {
    ckv: {
      name: "ckv",
      json: "https://cdn.jsdelivr.net/gh/gmshelf/ckv@main/ckv.json",
      coverBase: "https://cdn.jsdelivr.net/gh/gmshelf/ckv@main/covers/",
      gameBase: "https://cdn.jsdelivr.net/gh/gmshelf/ckv@main/ckv/",
      parse: function (data) {
        var list = data.games || data || [];
        return list.map(function (g) {
          var img = g.img || "";
          return {
            name: g.name || "Untitled",
            url: g.url || "",
            cover: img ? (img.startsWith("/") ? "https://cdn.jsdelivr.net/gh/gmshelf/ckv@main" + img : img) : "",
            source: "ckv"
          };
        });
      }
    },
    ugs: {
      name: "ugs",
      json: "https://cdn.jsdelivr.net/gh/gmshelf/ugs@main/ugs.json",
      coverBase: "https://cdn.jsdelivr.net/gh/gmshelf/ugs@main/",
      gameBase: "https://cdn.jsdelivr.net/gh/gmshelf/ugs@main/",
      parse: function (data) {
        var list = data || [];
        return list.map(function (g) {
          var img = g.img || "";
          return {
            name: g.name || "Untitled",
            url: g.url || "",
            cover: img ? (img.startsWith("/") ? "https://cdn.jsdelivr.net/gh/gmshelf/ugs@main" + img : img) : "",
            source: "ugs"
          };
        });
      }
    }
  };

  function buildCard(game) {
    var link = document.createElement("a");
    link.className = "game-card";
    link.href = "#";
    link.title = game.name;

    link.addEventListener("click", function (e) {
      e.preventDefault();
      launchGame(game);
    });

    var cover = document.createElement("span");
    cover.className = "cover";
    if (game.cover) {
      cover.style.backgroundImage = "url('" + game.cover + "')";
    } else {
      cover.textContent = game.name.charAt(0).toUpperCase();
      cover.style.display = "flex";
      cover.style.alignItems = "center";
      cover.style.justifyContent = "center";
      cover.style.fontWeight = "800";
      cover.style.fontSize = "20px";
      cover.style.color = "#ffffff";
    }

    var info = document.createElement("span");
    info.className = "info";

    var name = document.createElement("span");
    name.className = "name";
    name.textContent = game.name;

    var cat = document.createElement("span");
    cat.className = "cat";
    cat.textContent = (game.source || "game").toUpperCase();

    info.appendChild(name);
    info.appendChild(cat);
    link.appendChild(cover);
    link.appendChild(info);
    return link;
  }

  function launchGame(game) {
    var url = game.url;
    if (!url) return;

    // Resolve to full https URL for the proxy
    var fullUrl = url;
    if (url.startsWith("/")) {
      fullUrl = "https://cdn.jsdelivr.net/gh/gmshelf/" + game.source + "@main" + url;
    }

    window.CopeProxy.ensureEngine(function (msg) {
      // status ignored
    }).then(function (engine) {
      var encoded = engine.encode(fullUrl);
      var win = window.open(encoded, "_blank");
      if (!win) {
        // fallback: cloak into about:blank
        var cloak = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>" +
          game.name + "</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}" +
          "iframe{border:none;width:100%;height:100%;display:block}</style></head><body>" +
          "<iframe src=\"" + encoded + "\" allow=\"fullscreen\"></iframe></body></html>";
        var blob = new Blob([cloak], { type: "text/html" });
        window.open(URL.createObjectURL(blob), "_blank");
      }
    }).catch(function (err) {
      // fallback: open directly
      window.open(fullUrl, "_blank");
    });
  }

  function render() {
    var query = searchInput.value.trim().toLowerCase();
    filtered = games.filter(function (g) {
      if (currentSource !== "all" && g.source !== currentSource) return false;
      return !query || g.name.toLowerCase().indexOf(query) !== -1;
    });

    gridEl.innerHTML = "";
    emptyEl.hidden = filtered.length !== 0;

    if (filtered.length === 0) return;

    var frag = document.createDocumentFragment();
    filtered.forEach(function (g) { frag.appendChild(buildCard(g)); });
    gridEl.appendChild(frag);
  }

  function loadCatalog(key) {
    var cat = CATALOGS[key];
    return fetch(cat.json, { signal: AbortSignal.timeout(10000) })
      .then(function (res) { return res.json(); })
      .then(function (data) { return cat.parse(data); })
      .catch(function (err) {
        console.error("Failed to load " + key, err);
        return [];
      });
  }

  function loadAll() {
    gridEl.innerHTML = "";
    emptyEl.hidden = true;

    var keys = currentSource === "all" ? ["ckv", "ugs"] : [currentSource];
    var promises = keys.map(function (k) { return loadCatalog(k); });

    Promise.all(promises).then(function (results) {
      games = [];
      results.forEach(function (list) { games = games.concat(list); });
      render();
    }).catch(function (err) {
      gridEl.innerHTML = '<div class="loading-state" style="grid-column:1/-1;text-align:center;padding:40px 0;">' +
        '<p style="color:var(--text-muted);">Failed to load game catalogs.</p>' +
        '<p style="color:var(--text-muted);font-size:13px;">' + (err.message || err) + '</p>' +
        '</div>';
      emptyEl.hidden = true;
    });
  }

  sourceSelect.addEventListener("change", function () {
    currentSource = sourceSelect.value;
    loadAll();
  });
  searchInput.addEventListener("input", render);

  loadAll();
})();
