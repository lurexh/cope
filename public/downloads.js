(function () {
  var gridEl = document.getElementById("gDownloadsGrid");
  var emptyEl = document.getElementById("gDownloadsEmpty");
  var dlInput = document.getElementById("dlUrlInput");
  var dlBtn = document.getElementById("dlBtn");
  var countEl = document.getElementById("copeDownloadsCount");

  var DOWNLOAD_KEY = "cope_downloads";

  function readDownloads() {
    try { return JSON.parse(localStorage.getItem(DOWNLOAD_KEY) || "[]"); } catch (e) { return []; }
  }
  function writeDownloads(arr) { try { localStorage.setItem(DOWNLOAD_KEY, JSON.stringify(arr)); } catch (e) {} }

  var downloads = readDownloads();

  function render() {
    gridEl.innerHTML = "";
    emptyEl.hidden = downloads.length !== 0;

    downloads.forEach(function (item) {
      var el = document.createElement("div");
      el.className = "cope-download-item";
      el.innerHTML = "" +
        "<span class='cope-download-icon'>" + (item.name.charAt(0).toUpperCase()) + "</span>" +
        "<span class='cope-download-info'>" +
          "<span class='cope-download-name'>" + esc(item.name) + "</span>" +
          "<span class='cope-download-url'>" + esc(item.url) + "</span>" +
        "</span>" +
        "<button class='cope-download-btn' type='button'>" +
          "<span class='material-symbols-rounded'>download</span>Download" +
        "</button>";
      gridEl.appendChild(el);

      el.querySelector(".cope-download-btn").addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        try {
          window.CopeProxy.downloadUrl(item.url);
        } catch (err) {
          alert("Download failed: " + err.message);
        }
      });

      el.addEventListener("click", function (e) {
        if (e.target.tagName === "BUTTON") return;
        try {
          window.CopeProxy.downloadUrl(item.url);
        } catch (err) {
          alert("Download failed: " + err.message);
        }
      });
    });
  }

  window.CopeDownloads = {
    add: function (item) {
      downloads.unshift(item);
      writeDownloads(downloads);
      render();
    },
    getAll: function () { return downloads; }
  };

  render();

  // Download URL input
  dlBtn.addEventListener("click", function () {
    var url = dlInput.value.trim();
    if (!url) return;
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      url = "https://" + url;
    }

    dlBtn.innerHTML = '<span class="material-symbols-rounded">downloading</span>Downloading...';
    dlBtn.disabled = true;

    window.CopeProxy.downloadUrl(url).then(function () {
      var parsed;
      try { parsed = new URL(url); } catch (e) { parsed = { hostname: "unknown", pathname: "/" }; }
      var name = parsed.pathname.split("/").pop() || "download";
      if (!name || name === "/") name = "download";

      var item = {
        name: name,
        url: url,
        domain: parsed.hostname,
        time: new Date().toISOString(),
      };
      window.CopeDownloads.add(item);
      dlBtn.innerHTML = '<span class="material-symbols-rounded">download</span>Download';
      dlBtn.disabled = false;
      dlInput.value = "";
    }).catch(function (err) {
      dlBtn.innerHTML = '<span class="material-symbols-rounded">download</span>Download';
      dlBtn.disabled = false;
      alert("Download failed: " + err.message);
    });
  });

  dlInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      dlBtn.click();
    }
  });
})();

function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}