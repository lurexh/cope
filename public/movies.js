(function () {
  var API_KEYS = {
    x8rr: "cope_api_x8rr",
    free: "cope_api_free"
  };

  var FREE_MOVIES = [
    { title: "Nosferatu (1922)", year: 1922, category: "Horror", thumbnail: "https://upload.wikimedia.org/wikipedia/commons/thumb/5/5b/Nosferatu_poster.jpg/410px-Nosferatu_poster.jpg", url: "https://archive.org/download/nosferatu_1922/nosferatu_1922_512kb.mp4" },
    { title: "The Cabinet of Dr. Caligari (1920)", year: 1920, category: "Horror", thumbnail: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8d/Cabinet_of_Dr._Caligari_poster.jpg/410px-Cabinet_of_Dr._Caligari_poster.jpg", url: "https://archive.org/download/cabinet_dr_caligari_1920/Cabinet%20of%20Dr.%20Caligari%20(1920).mp4" },
    { title: "Metropolis (1927)", year: 1927, category: "Sci-Fi", thumbnail: "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Metropolis_1927_poster.jpg/410px-Metropolis_1927_poster.jpg", url: "https://archive.org/download/metropolis_1927/Metropolis_1927_512kb.mp4" },
    { title: "Night of the Living Dead (1968)", year: 1968, category: "Horror", thumbnail: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/Night_of_the_Living_Dead_poster.jpg/410px-Night_of_the_Living_Dead_poster.jpg", url: "https://archive.org/download/Night_of_the_Living_Dead_1968/Night%20of%20the%20Living%20Dead%20(1968).mp4" },
    { title: "Plan 9 from Outer Space (1959)", year: 1959, category: "Sci-Fi", thumbnail: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/Plan_9_from_Outer_Space_poster.jpg/410px-Plan_9_from_Outer_Space_poster.jpg", url: "https://archive.org/download/plan9fromouterspace/Plan%209%20from%20Outer%20Space%20(1959).mp4" },
    { title: "The Great Train Robbery (1903)", year: 1903, category: "Western", thumbnail: "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d7/The_Great_Train_Robbery_1903_poster.jpg/410px-The_Great_Train_Robbery_1903_poster.jpg", url: "https://archive.org/download/great_train_robbery_1903/Great%20Train%20Robbery%20(1903).mp4" }
  ];

  var gridEl = document.getElementById("mvMoviesGrid");
  var emptyEl = document.getElementById("mvEmptyState");
  var searchInput = document.getElementById("mvSearchInput");
  var apiSource = document.getElementById("mvApiSource");
  var apiSettingsBtn = document.getElementById("mvApiSettings");

  var movies = [];
  var filtered = [];
  var currentApi = "free";

  function read(key, fallback) {
    try { var v = localStorage.getItem(key); return v === null ? fallback : v; } catch (e) { return fallback; }
  }
  function write(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }

  function getApiBase(source) {
    return read(API_KEYS[source], "");
  }

  function buildCard(movie) {
    var link = document.createElement("a");
    link.className = "game-card";
    link.href = "#";
    link.title = movie.title;

    link.addEventListener("click", function (e) {
      e.preventDefault();
      openMovie(movie);
    });

    var cover = document.createElement("span");
    cover.className = "cover";
    if (movie.thumbnail) cover.style.backgroundImage = "url('" + movie.thumbnail + "')";

    var info = document.createElement("span");
    info.className = "info";

    var name = document.createElement("span");
    name.className = "name";
    name.textContent = movie.title;

    var meta = document.createElement("span");
    meta.className = "cat";
    meta.textContent = (movie.category || "movie") + (movie.year ? " · " + movie.year : "");

    info.appendChild(name);
    info.appendChild(meta);
    link.appendChild(cover);
    link.appendChild(info);
    return link;
  }

  function openMovie(movie) {
    var url = movie.url;
    if (!url) return;

    // Launch proxied via cope browser if engine available
    if (window.CopeProxy && window.CopeProxy.ensureEngine) {
      window.CopeProxy.ensureEngine().then(function (engine) {
        var encoded = engine.encode(url);
        var win = window.open(encoded, "_blank");
        if (!win) {
          var cloak = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>" +
            movie.title + "</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}" +
            "iframe{border:none;width:100%;height:100%;display:block}</style></head><body>" +
            "<iframe src=\"" + encoded + "\" allow=\"fullscreen\"></iframe></body></html>";
          var blob = new Blob([cloak], { type: "text/html" });
          window.open(URL.createObjectURL(blob), "_blank");
        }
      }).catch(function () {
        window.open(url, "_blank");
      });
    } else {
      window.open(url, "_blank");
    }
  }

  function render() {
    var query = searchInput.value.trim().toLowerCase();
    filtered = movies.filter(function (m) {
      return !query || m.title.toLowerCase().indexOf(query) !== -1 ||
        (m.category || "").toLowerCase().indexOf(query) !== -1;
    });

    gridEl.innerHTML = "";
    emptyEl.hidden = filtered.length !== 0;

    var frag = document.createDocumentFragment();
    filtered.forEach(function (m) { frag.appendChild(buildCard(m)); });
    gridEl.appendChild(frag);
  }

  async function loadMovies() {
    var source = apiSource.value;
    currentApi = source;
    var base = getApiBase(source);

    gridEl.innerHTML = "";
    emptyEl.hidden = true;

    if (source === "free") {
      movies = FREE_MOVIES;
      render();
      return;
    }

    if (!base) {
      gridEl.innerHTML = '<div class="loading-state" style="grid-column:1/-1;text-align:center;padding:40px 0;">' +
        '<p style="color:var(--text-muted);">No x8rr/movies API URL set.</p>' +
        '<p style="color:var(--text-muted);font-size:13px;">Go to Settings → Proxy and set your x8rr/movies base URL.</p>' +
        '</div>';
      emptyEl.hidden = true;
      return;
    }

    try {
      var res = await fetch(base + "/api/trending/movie/day", { signal: AbortSignal.timeout(8000) });
      var data = await res.json();
      movies = (data.results || []).slice(0, 30).map(function (m) {
        return {
          title: m.title || m.name || "Unknown",
          year: (m.release_date || "").slice(0, 4) || "",
          category: "Movie",
          thumbnail: m.poster_path ? "https://image.tmdb.org/t/p/w500" + m.poster_path : "",
          url: base + "/api/stream/movie/" + m.id
        };
      });
      render();
    } catch (err) {
      gridEl.innerHTML = '<div class="loading-state" style="grid-column:1/-1;text-align:center;padding:40px 0;">' +
        '<p style="color:var(--text-muted);">Failed to load from x8rr/movies API.</p>' +
        '<p style="color:var(--text-muted);font-size:13px;">' + (err.message || err) + '</p>' +
        '</div>';
      emptyEl.hidden = true;
    }
  }

  apiSource.addEventListener("change", loadMovies);
  apiSettingsBtn.addEventListener("click", function () {
    var cur = getApiBase(currentApi) || "";
    var url = prompt("Enter x8rr/movies base URL (e.g. https://movies.yourdomain.com):", cur);
    if (url !== null) {
      write(API_KEYS[currentApi], url.replace(/\/$/, ""));
      loadMovies();
    }
  });
  searchInput.addEventListener("input", render);

  loadMovies();
})();
