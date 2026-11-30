(function () {
  var gridEl = document.getElementById("mvMoviesGrid");
  var emptyEl = document.getElementById("mvEmptyState");
  var searchInput = document.getElementById("mvSearchInput");

  var movies = [
    { title: "Nosferatu (1922)", year: 1922, category: "Horror", url: "https://archive.org/download/nosferatu_1922/nosferatu_1922_512kb.mp4", thumb: "https://upload.wikimedia.org/wikipedia/commons/thumb/5/5b/Nosferatu_poster.jpg/410px-Nosferatu_poster.jpg" },
    { title: "The Cabinet of Dr. Caligari (1920)", year: 1920, category: "Horror", url: "https://archive.org/download/cabinet_dr_caligari_1920/Cabinet%20of%20Dr.%20Caligari%20(1920).mp4", thumb: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8d/Cabinet_of_Dr._Caligari_poster.jpg/410px-Cabinet_of_Dr._Caligari_poster.jpg" },
    { title: "Metropolis (1927)", year: 1927, category: "Sci-Fi", url: "https://archive.org/download/metropolis_1927/Metropolis_1927_512kb.mp4", thumb: "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Metropolis_1927_poster.jpg/410px-Metropolis_1927_poster.jpg" },
    { title: "Night of the Living Dead (1968)", year: 1968, category: "Horror", url: "https://archive.org/download/Night_of_the_Living_Dead_1968/Night%20of%20the%20Living%20Dead%20(1968).mp4", thumb: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/Night_of_the_Living_Dead_poster.jpg/410px-Night_of_the_Living_Dead_poster.jpg" },
    { title: "Plan 9 from Outer Space (1959)", year: 1959, category: "Sci-Fi", url: "https://archive.org/download/plan9fromouterspace/Plan%209%20from%20Outer%20Space%20(1959).mp4", thumb: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/Plan_9_from_Outer_Space_poster.jpg/410px-Plan_9_from_Outer_Space_poster.jpg" },
    { title: "The Great Train Robbery (1903)", year: 1903, category: "Western", url: "https://archive.org/download/great_train_robbery_1903/Great%20Train%20Robbery%20(1903).mp4", thumb: "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d7/The_Great_Train_Robbery_1903_poster.jpg/410px-The_Great_Train_Robbery_1903_poster.jpg" },
    { title: "A Trip to the Moon (1902)", year: 1902, category: "Sci-Fi", url: "https://archive.org/download/trip-to-the-moon/A_Trip_to_the_Moon.mp4", thumb: "https://upload.wikimedia.org/wikipedia/commons/thumb/e/ea/A_Trip_to_the_Moon_poster.jpg/410px-A_Trip_to_the_Moon_poster.jpg" },
    { title: "The Cabinet of Dr. Caligari Alt", year: 1920, category: "Horror", url: "https://archive.org/download/caligari_1920_512kb/caligari_1920_512kb.mp4", thumb: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8d/Cabinet_of_Dr._Caligari_poster.jpg/410px-Cabinet_of_Dr._Caligari_poster.jpg" }
  ];

  var filtered = [];

  function buildCard(movie) {
    var link = document.createElement("a");
    link.className = "game-card";
    link.href = "#";
    link.title = movie.title;

    link.addEventListener("click", function (e) {
      e.preventDefault();
      launchMovie(movie);
    });

    var cover = document.createElement("span");
    cover.className = "cover";
    if (movie.thumb) cover.style.backgroundImage = "url('" + movie.thumb + "')";

    var info = document.createElement("span");
    info.className = "info";

    var name = document.createElement("span");
    name.className = "name";
    name.textContent = movie.title;

    var meta = document.createElement("span");
    meta.className = "cat";
    meta.textContent = movie.category + " · " + movie.year;

    info.appendChild(name);
    info.appendChild(meta);
    link.appendChild(cover);
    link.appendChild(info);
    return link;
  }

  function launchMovie(movie) {
    var url = movie.url;
    if (!url) return;

    window.CopeProxy.ensureEngine(function (msg) {
      // status ignored
    }).then(function (engine) {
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
    }).catch(function (err) {
      window.open(url, "_blank");
    });
  }

  function render() {
    var query = searchInput.value.trim().toLowerCase();
    filtered = movies.filter(function (m) {
      return !query || m.title.toLowerCase().indexOf(query) !== -1 ||
        (m.category || "").toLowerCase().indexOf(query) !== -1;
    });

    gridEl.innerHTML = "";
    emptyEl.hidden = filtered.length !== 0;

    if (filtered.length === 0) return;

    var frag = document.createDocumentFragment();
    filtered.forEach(function (m) { frag.appendChild(buildCard(m)); });
    gridEl.appendChild(frag);
  }

  searchInput.addEventListener("input", render);
  render();
})();
