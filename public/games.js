(function () {
  var gridEl = document.getElementById("gGamesGrid");
  var countEl = document.getElementById("gGameCount");
  var countHero = document.getElementById("copeGameCount");
  var emptyEl = document.getElementById("gEmptyState");
  var searchInput = document.getElementById("gSearchInput");
  var pillsEl = document.getElementById("gSourcePills");

  var games = [];
  var filtered = [];
  var currentSource = "all";

  var FAV_KEY = "cope_fav_games";

  function readFavs() {
    try { return JSON.parse(localStorage.getItem(FAV_KEY) || "[]"); } catch (e) { return []; }
  }
  function writeFavs(arr) { try { localStorage.setItem(FAV_KEY, JSON.stringify(arr)); } catch (e) {} }
  function isFav(url) { return readFavs().indexOf(url) !== -1; }
  function toggleFav(url) {
    var arr = readFavs();
    var i = arr.indexOf(url);
    if (i !== -1) arr.splice(i, 1);
    else arr.push(url);
    writeFavs(arr);
    render();
  }

  var CATALOGS = {
    seraph: {
      name: "Seraph",
      json: "https://cdn.jsdelivr.net/gh/gmshelf/seraph@main/seraph.json",
      gameBase: "https://cdn.jsdelivr.net/gh/gmshelf/seraph@main",
      icon: "sports_esports",
      parse: function (data) {
        var list = data || [];
        return list.map(function (g) {
          var url = g.url || "";
          return {
            name: g.name || "Untitled",
            url: url.startsWith("/") ? this.gameBase + url : url,
            source: "seraph",
            cover: ""
          };
        }, this);
      }
    },
    truffled: {
      name: "Truffled",
      json: "https://cdn.jsdelivr.net/gh/gmshelf/truffled@main/truffled.json",
      coverBase: "https://cdn.jsdelivr.net/gh/gmshelf/truffled@main/covers/",
      gameBase: "https://cdn.jsdelivr.net/gh/gmshelf/truffled@main",
      icon: "videogame_asset",
      parse: function (data) {
        var list = data.games || data || [];
        return list.map(function (g) {
          var img = g.img || "";
          var url = g.url || "";
          return {
            name: g.name || "Untitled",
            url: url.startsWith("/") ? this.gameBase + url : url,
            source: "truffled",
            cover: img ? (img.startsWith("/") ? "https://cdn.jsdelivr.net/gh/gmshelf/truffled@main" + img : img) : ""
          };
        }, this);
      }
    },
    ugs: {
      name: "UGS",
      json: "https://cdn.jsdelivr.net/gh/gmshelf/ugs@main/ugs.json",
      coverBase: "https://cdn.jsdelivr.net/gh/gmshelf/ugs@main/",
      gameBase: "https://cdn.jsdelivr.net/gh/gmshelf/ugs@main",
      icon: "extension",
      parse: function (data) {
        var list = data || [];
        return list.map(function (g) {
          var img = g.img || "";
          var url = g.url || "";
          return {
            name: g.name || "Untitled",
            url: url.startsWith("/") ? this.gameBase + url : url,
            source: "ugs",
            cover: img ? (img.startsWith("/") ? "https://cdn.jsdelivr.net/gh/gmshelf/ugs@main" + img : img) : ""
          };
        }, this);
      }
    },
    ckv: {
      name: "CKV",
      json: "https://cdn.jsdelivr.net/gh/gmshelf/ckv@main/ckv.json",
      coverBase: "https://cdn.jsdelivr.net/gh/gmshelf/ckv@main/covers/",
      gameBase: "https://cdn.jsdelivr.net/gh/gmshelf/ckv@main",
      icon: "casino",
      parse: function (data) {
        var list = data.games || data || [];
        return list.map(function (g) {
          var img = g.img || "";
          var url = g.url || "";
          return {
            name: g.name || "Untitled",
            url: url.startsWith("/") ? this.gameBase + url : url,
            source: "ckv",
            cover: img ? (img.startsWith("/") ? "https://cdn.jsdelivr.net/gh/gmshelf/ckv@main" + img : img) : ""
          };
        }, this);
      }
    }
  };

  var SOURCE_ORDER = ["seraph", "truffled", "ugs", "ckv"];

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
      var img = document.createElement("img");
      img.src = game.cover;
      img.alt = "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.style.width = "100%";
      img.style.height = "100%";
      img.style.objectFit = "cover";
      img.style.display = "block";
      img.onerror = function () {
        cover.style.backgroundImage = "none";
        cover.textContent = game.name.charAt(0).toUpperCase();
        cover.style.color = "#ffffff";
        cover.style.backgroundColor = varSafe("--accent-soft", "#1f4a2c");
      };
      cover.appendChild(img);
    } else {
      cover.textContent = game.name.charAt(0).toUpperCase();
      cover.style.color = "#ffffff";
      cover.style.backgroundColor = varSafe("--accent-soft", "#1f4a2c");
      cover.style.display = "flex";
      cover.style.alignItems = "center";
      cover.style.justifyContent = "center";
      cover.style.fontWeight = "800";
      cover.style.fontSize = "20px";
      cover.style.fontFamily = "var(--font-display)";
    }

    var info = document.createElement("span");
    info.className = "info";

    var name = document.createElement("span");
    name.className = "name";
    name.textContent = game.name;

    var cat = document.createElement("span");
    cat.className = "cat";
    cat.textContent = game.source.toUpperCase();

    var favBtn = document.createElement("button");
    favBtn.type = "button";
    favBtn.className = "game-card-fav" + (isFav(game.url) ? " favorited" : "");
    favBtn.innerHTML = '<span class="material-symbols-rounded">' + (isFav(game.url) ? "favorite" : "favorite_border") + "</span>";
    favBtn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      toggleFav(game.url);
    });

    info.appendChild(name);
    info.appendChild(cat);
    link.appendChild(cover);
    link.appendChild(info);
    link.appendChild(favBtn);
    return link;
  }

  function varSafe(varName, fallback) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
      if (v) return v;
    } catch (e) {}
    return fallback;
  }

  function launchGame(game) {
    var url = game.url;
    if (!url) return;

    window.CopeProxy.ensureEngine(function (msg) {
      // status ignored
    }).then(function (engine) {
      var encoded = engine.encode(url);
      var win = window.open(encoded, "_blank");
      if (!win) {
        var cloak = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>" +
          game.name + "</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}" +
          "iframe{border:none;width:100%;height:100%;display:block}</style></head><body>" +
          "<iframe src=\"" + encoded + "\" allow=\"fullscreen\"></iframe></body></html>";
        var blob = new Blob([cloak], { type: "text/html" });
        window.open(URL.createObjectURL(blob), "_blank");
      }
    }).catch(function (err) {
      window.open(url, "_blank");
    });
  }

  function render() {
    var query = searchInput.value.trim().toLowerCase();
    filtered = games.filter(function (g) {
      if (currentSource !== "all" && g.source !== currentSource) return false;
      return !query || g.name.toLowerCase().indexOf(query) !== -1;
    });

    countEl.textContent = filtered.length + " game" + (filtered.length !== 1 ? "s" : "");
    countHero.textContent = "Browse and play " + filtered.length + " games";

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

  function renderPills() {
    pillsEl.innerHTML = "";
    var allPill = document.createElement("button");
    allPill.className = "source-pill" + (currentSource === "all" ? " active" : "");
    allPill.innerHTML = '<span class="material-symbols-rounded">games</span>All';
    allPill.type = "button";
    allPill.addEventListener("click", function () {
      currentSource = "all";
      renderPills();
      render();
    });
    pillsEl.appendChild(allPill);

    SOURCE_ORDER.forEach(function (key) {
      var cat = CATALOGS[key];
      var pill = document.createElement("button");
      pill.className = "source-pill" + (currentSource === key ? " active" : "");
      pill.type = "button";
      pill.innerHTML = '<span class="material-symbols-rounded">' + cat.icon + "</span>" + cat.name;
      pill.addEventListener("click", function () {
        currentSource = key;
        renderPills();
        render();
      });
      pillsEl.appendChild(pill);
    });
  }

  function loadAll() {
    gridEl.innerHTML = "";
    emptyEl.hidden = true;
    countEl.textContent = "loading&hellip;";
    countHero.textContent = "loading games&hellip;";

    var keys = currentSource === "all" ? SOURCE_ORDER : [currentSource];
    var promises = keys.map(function (k) { return loadCatalog(k); });

    Promise.all(promises).then(function (results) {
      var allGames = [];
      results.forEach(function (list) { allGames = allGames.concat(list); });

      // Dedupe by URL (case-insensitive, trimmed)
      var seen = new Set();
      games = [];
      for (var i = 0; i < allGames.length; i++) {
        var g = allGames[i];
        var u = (g.url || "").toLowerCase().trim();
        if (!u || seen.has(u)) continue;
        seen.add(u);
        games.push(g);
      }

      render();
    }).catch(function (err) {
      gridEl.innerHTML = '<div class="loading-state" style="grid-column:1/-1;text-align:center;padding:40px 0;">' +
        '<p style="color:var(--text-muted);">Failed to load game catalogs.</p>' +
        '<p style="color:var(--text-muted);font-size:13px;">' + (err.message || err) + '</p>' +
        '</div>';
      emptyEl.hidden = true;
    });
  }

  searchInput.addEventListener("input", render);
  renderPills();
  loadAll();
})();
