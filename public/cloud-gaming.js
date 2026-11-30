(function () {
  var gridEl = document.getElementById("cgGamesGrid");
  var emptyEl = document.getElementById("cgEmptyState");
  var searchInput = document.getElementById("cgSearchInput");

  var games = [];
  var filtered = [];

  function buildCard(game) {
    var link = document.createElement("a");
    link.className = "game-card";
    link.href = "#";
    link.title = game.title;

    link.addEventListener("click", function (e) {
      e.preventDefault();
      launchGame(game);
    });

    var cover = document.createElement("span");
    cover.className = "cover";
    if (game.thumbnail) cover.style.backgroundImage = "url('" + game.thumbnail + "')";

    var info = document.createElement("span");
    info.className = "info";

    var name = document.createElement("span");
    name.className = "name";
    name.textContent = game.title;

    var cat = document.createElement("span");
    cat.className = "cat";
    cat.textContent = game.category || "cloud";

    info.appendChild(name);
    info.appendChild(cat);
    link.appendChild(cover);
    link.appendChild(info);
    return link;
  }

  function launchGame(game) {
    var url = game.url;
    if (!url) return;

    // Ensure proxy engine is ready, then open the proxied URL in a new tab.
    window.CopeProxy.ensureEngine(function (msg) {
      // status updates ignored here
    }).then(function (engine) {
      var encoded = engine.encode(url);
      var win = window.open(encoded, "_blank");
      if (!win) {
        // fallback: cloak into about:blank
        var cloak = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>" +
          game.title + "</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}" +
          "iframe{border:none;width:100%;height:100%;display:block}</style></head><body>" +
          "<iframe src=\"" + encoded + "\" allow=\"fullscreen\"></iframe></body></html>";
        var blob = new Blob([cloak], { type: "text/html" });
        var blobUrl = URL.createObjectURL(blob);
        window.open(blobUrl, "_blank");
      }
    }).catch(function (err) {
      alert("proxy failed: " + (err && err.message ? err.message : err));
    });
  }

  function updateCount() {
    if (!countEl) return;
    var query = searchInput.value.trim();
    if (query) {
      countEl.textContent = "Browse and play " + filtered.length + " of " + games.length + " cloud games";
    } else {
      countEl.textContent = "Browse and play " + games.length + " cloud games";
    }
  }

  var countEl = document.createElement("p");
  countEl.className = "game-count";
  gridEl.parentNode.insertBefore(countEl, gridEl);

  function render() {
    var query = searchInput.value.trim().toLowerCase();
    filtered = games.filter(function (game) {
      return !query || game.title.toLowerCase().indexOf(query) !== -1 ||
        (game.category || "").toLowerCase().indexOf(query) !== -1;
    });

    gridEl.innerHTML = "";
    emptyEl.hidden = filtered.length !== 0;

    var frag = document.createDocumentFragment();
    filtered.forEach(function (game) { frag.appendChild(buildCard(game)); });
    gridEl.appendChild(frag);
    updateCount();
  }

  searchInput.addEventListener("input", render);

  fetch("/cloud-gaming.json")
    .then(function (res) { return res.json(); })
    .then(function (data) {
      games = data;
      var q = new URLSearchParams(location.search).get("q");
      if (q) searchInput.value = q;
      render();
    })
    .catch(function (err) {
      gridEl.innerHTML = "";
      emptyEl.hidden = false;
      emptyEl.textContent = "couldn't load cloud-gaming.json — check the console";
      console.error(err);
    });
})();
