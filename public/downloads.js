(function () {
  var gridEl = document.getElementById("gDownloadsGrid");
  var emptyEl = document.getElementById("gDownloadsEmpty");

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
      el.className = "game-card";
      el.innerHTML = "" +
        "<span class='cover'>" + (item.name.charAt(0).toUpperCase()) + "</span>" +
        "<span class='info'>" +
          "<span class='name'>" + esc(item.name) + "</span>" +
          "<span class='cat'>" + esc(item.type || "file") + "</span>" +
        "</span>" +
        "<button class='game-card-fav' type='button'>" +
          "<span class='material-symbols-rounded'>download</span>" +
        "</button>";
      gridEl.appendChild(el);

      el.querySelector(".game-card-fav").addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        // Download through proxy
        try {
          window.CopeProxy.downloadUrl(item.url);
        } catch (err) {
          console.error("Download failed:", err);
          alert("Download failed: " + err.message);
        }
      });

      el.addEventListener("click", function (e) {
        if (e.target.tagName === "BUTTON") return;
        // Re-download through proxy
        try {
          window.CopeProxy.downloadUrl(item.url);
        } catch (err) {
          console.error("Re-download failed:", err);
          alert("Download failed: " + err.message);
        }
      });
    });
  }

  // Expose globally so home.js can save downloads
  window.CopeDownloads = {
    add: function (item) {
      downloads.unshift(item);
      writeDownloads(downloads);
      render();
    },
    getAll: function () { return downloads; }
  };

  render();
})();

function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}