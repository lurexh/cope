(function () {
  var gridEl = document.getElementById("gDownloadsGrid");
  var emptyEl = document.getElementById("gDownloadsEmpty");
  var dlInput = document.getElementById("dlUrlInput");
  var dlBtn = document.getElementById("dlBtn");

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

      var progressHtml = "";
      var btnHtml = "";
      if (item.downloaded !== undefined && item.total > 0) {
        var pct = Math.round((item.downloaded / item.total) * 100);
        progressHtml = "" +
          "<div class='cope-download-progress'>" +
            "<div class='cope-download-bar'>" +
              "<div class='cope-download-bar-fill' style='width:" + pct + "%'></div>" +
            "</div>" +
            "<span class='cope-download-percent'>" + pct + "%</span>" +
          "</div>";
        btnHtml = "" +
          "<button class='cope-download-btn' type='button'>" +
            "<span class='material-symbols-rounded'>download</span>" +
          "</button>";
      } else {
        btnHtml = "" +
          "<button class='cope-download-btn' type='button'>" +
            "<span class='material-symbols-rounded'>download</span>" +
          "</button>";
      }

      var sizeText = "";
      if (item.total) {
        var mb = Math.round(item.total / 1024 / 1024 * 10) / 10;
        sizeText = mb + " MB";
      } else if (item.downloaded) {
        var mb = Math.round(item.downloaded / 1024 / 1024 * 10) / 10;
        sizeText = mb + " MB";
      }

      el.innerHTML = "" +
        "<span class='cope-download-icon'>" + (item.name.charAt(0).toUpperCase()) + "</span>" +
        "<span class='cope-download-info'>" +
          "<span class='cope-download-name'>" + esc(item.name) + "</span>" +
          "<span class='cope-download-url'>" + esc(item.url) + "</span>" +
          "<span class='cope-download-meta'>" +
            "<span>" + esc(item.source || "browser") + "</span>" +
            "<span>" + sizeText + "</span>" +
          "</span>" +
        "</span>" +
        "<div class='cope-download-actions'>" +
          progressHtml +
          btnHtml +
        "</div>" +
      "";

      el.querySelector(".cope-download-btn").addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        try {
          window.CopeProxy.downloadUrl(item.url);
        } catch (err) {
          alert("Download failed: " + err.message);
        }
      });

      gridEl.appendChild(el);
    });
  }

  window.CopeDownloads = {
    add: function (item) {
      downloads.unshift(item);
      writeDownloads(downloads);
      render();
    },
    getAll: function () { return downloads; },
    downloadProgress: function(info) {
      var item = downloads.find(function(d) { return d.url === info.url || d.name === info.name; });
      if (item) {
        item.downloaded = info.downloaded;
        item.total = info.total;
        item.status = info.status;
        writeDownloads(downloads);
        render();
      }
    }
  };

  render();

  dlBtn.addEventListener("click", function () {
    var url = dlInput.value.trim();
    if (!url) return;
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      url = "https://" + url;
    }

    dlBtn.innerHTML = '<span class="material-symbols-rounded">downloading</span>Downloading...';
    dlBtn.disabled = true;

    window.CopeProxy.downloadUrl(url).then(function () {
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