(function () {
  var gridEl = document.getElementById("gamesGrid");
  var emptyEl = document.getElementById("emptyState");
  var searchInput = document.getElementById("searchInput");
  var countEl = document.getElementById("copeGameCount");

  var games = [];
  var filtered = [];

  function openAboutBlank(url) {
    var win = window.open("about:blank", "_blank");
    if (!win) return;
    var d = win.document;
    d.title = "about:blank";
    d.body.style.cssText = "margin:0;height:100%;background:#000";
    d.documentElement.style.height = "100%";
    var frame = d.createElement("iframe");
    frame.src = url;
    frame.style.cssText = "border:none;position:fixed;inset:0;width:100%;height:100%;display:block";
    d.body.appendChild(frame);
  }

  function gameHref(game) {
    return "/game.html?url=" + encodeURIComponent(game.url) + "&title=" + encodeURIComponent(game.title);
  }

  function buildCard(game) {
    var link = document.createElement("a");
    link.className = "game-card";
    link.href = gameHref(game);
    link.title = game.title;

    link.addEventListener("click", function (e) {
      if (e.shiftKey || localStorage.getItem("cope_launch_mode") === "about-blank") {
        e.preventDefault();
        openAboutBlank(gameHref(game));
      }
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
    cat.textContent = game.category || "game";

    info.appendChild(name);
    info.appendChild(cat);
    link.appendChild(cover);
    link.appendChild(info);
    return link;
  }

  function updateCount() {
    if (!countEl) return;
    var query = searchInput.value.trim();
    if (query) {
      countEl.textContent = "Browse and play " + filtered.length + " of " + games.length + " games";
    } else {
      countEl.textContent = "Browse and play " + games.length + " games";
    }
  }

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

  fetch("/games.json")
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
      emptyEl.textContent = "couldn't load games.json — check the console";
      console.error(err);
    });
})();
