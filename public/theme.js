(function () {
  var THEME_KEY = "cope_theme";
  var MODE_KEY = "cope_mode";

  var THEMES = {
    default: {
      label: "Default",
      desc: "black and green",
      dark: { bg: "#050806", accent: "#3ddc7a" },
      light: { bg: "#f3faf5", accent: "#1a9c52" },
    },
    midnight: {
      label: "Midnight",
      desc: "deep blue and calm focused",
      dark: { bg: "#0a1020", accent: "#5b8cff" },
      light: { bg: "#eef3ff", accent: "#2f5fd0" },
    },
    dusk: {
      label: "Dusk",
      desc: "warm purple twilight tones",
      dark: { bg: "#1a1226", accent: "#b07cff" },
      light: { bg: "#f5efff", accent: "#7a45c9" },
    },
    ember: {
      label: "Ember",
      desc: "fiery oranges and warm amber",
      dark: { bg: "#1a0f0a", accent: "#ff8a3d" },
      light: { bg: "#fff4ea", accent: "#d9641a" },
    },
    rose: {
      label: "Rose",
      desc: "soft pink, elegant and modern",
      dark: { bg: "#1c1014", accent: "#ff7aa2" },
      light: { bg: "#fff0f4", accent: "#d64d7a" },
    },
    nord: {
      label: "Nord",
      desc: "arctic, muted and minimal",
      dark: { bg: "#141a1e", accent: "#88c0d0" },
      light: { bg: "#f0f4f6", accent: "#4f8a9c" },
    },
    sand: {
      label: "Sand",
      desc: "warm neutrals, earthy and calm",
      dark: { bg: "#1b1712", accent: "#d8b56a" },
      light: { bg: "#f7f2e8", accent: "#a07f35" },
    },
    sakura: {
      label: "Sakura",
      desc: "cherry blossom pinks and creams",
      dark: { bg: "#1f151a", accent: "#ffb7c9" },
      light: { bg: "#fff7f8", accent: "#d76a8a" },
    },
  };

  var VARS = [
    "bg", "bg-elevated", "bg-elevated-hover",
    "accent", "accent-bright", "accent-glow", "accent-soft",
    "text", "text-muted", "border", "shadow",
    "icon-color", "cat-color", "filter-bg", "filter-text", "filter-border",
  ];

  function hexToRgb(hex) {
    hex = String(hex || "#000000").replace("#", "");
    if (hex.length === 3) hex = hex.split("").map(function (c) { return c + c; }).join("");
    var n = parseInt(hex, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbToHex(r, g, b) {
    return "#" + [r, g, b].map(function (v) {
      return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
    }).join("");
  }

  function mix(hexA, hexB, weight) {
    var a = hexToRgb(hexA), b = hexToRgb(hexB);
    return rgbToHex(
      a.r + (b.r - a.r) * weight,
      a.g + (b.g - a.g) * weight,
      a.b + (b.b - a.b) * weight
    );
  }

  function lighten(hex, pct) { return mix(hex, "#ffffff", pct / 100); }
  function darken(hex, pct) { return mix(hex, "#000000", pct / 100); }

  function buildPalette(bg, accent, isDark) {
    var accentRgb = hexToRgb(accent);
    var p = {};

    if (isDark) {
      p["bg"] = bg;
      p["bg-elevated"] = lighten(bg, 8);
      p["bg-elevated-hover"] = lighten(bg, 14);
      p["border"] = lighten(bg, 22);
      p["text"] = "#f6f7f9";
      p["text-muted"] = lighten(bg, 58);
      p["accent"] = accent;
      p["accent-bright"] = lighten(accent, 14);
      p["accent-soft"] = mix(accent, bg, 0.72);
      p["icon-color"] = lighten(accent, 14);
      p["cat-color"] = lighten(accent, 14);
      p["filter-bg"] = lighten(bg, 8);
      p["filter-text"] = lighten(bg, 58);
      p["filter-border"] = lighten(bg, 22);
      p["shadow"] = "rgba(0, 0, 0, 0.45)";
    } else {
      p["bg"] = bg;
      p["bg-elevated"] = mix(bg, "#ffffff", 0.55);
      p["bg-elevated-hover"] = mix(bg, "#ffffff", 0.75);
      p["border"] = darken(bg, 18);
      p["text"] = "#12131a";
      p["text-muted"] = darken(bg, 52);
      p["accent"] = accent;
      p["accent-bright"] = darken(accent, 12);
      p["accent-soft"] = mix(accent, bg, 0.72);
      p["icon-color"] = darken(accent, 10);
      p["cat-color"] = darken(accent, 10);
      p["filter-bg"] = mix(bg, "#000000", 0.06);
      p["filter-text"] = darken(bg, 52);
      p["filter-border"] = darken(bg, 18);
      p["shadow"] = "rgba(0, 0, 0, 0.12)";
    }

    p["accent-glow"] = "rgba(" + accentRgb.r + ", " + accentRgb.g + ", " + accentRgb.b + ", " + (isDark ? "0.32" : "0.20") + ")";
    return p;
  }

  function applyPalette(p) {
    VARS.forEach(function (key) {
      if (p[key]) document.documentElement.style.setProperty("--" + key, p[key]);
    });
  }

  function resolveMode(mode) {
    if (mode === "system") {
      try {
        return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      } catch (e) {
        return "dark";
      }
    }
    return mode === "light" ? "light" : "dark";
  }

  var CopeTheme = {
    themes: THEMES,
    order: Object.keys(THEMES),
    getTheme: function () {
      var saved = localStorage.getItem(THEME_KEY);
      return THEMES[saved] ? saved : "sakura";
    },
    setTheme: function (id) {
      if (!THEMES[id]) id = "default";
      localStorage.setItem(THEME_KEY, id);
      this.apply();
    },
    getMode: function () {
      var saved = localStorage.getItem(MODE_KEY);
      return saved === "light" || saved === "dark" || saved === "system" ? saved : "light";
    },
    setMode: function (mode) {
      if (mode !== "light" && mode !== "dark" && mode !== "system") mode = "dark";
      localStorage.setItem(MODE_KEY, mode);
      this.apply();
    },
    getResolvedMode: function () {
      return resolveMode(this.getMode());
    },
    apply: function () {
      var themeId = this.getTheme();
      var theme = THEMES[themeId];
      var mode = this.getResolvedMode();
      var base = theme[mode] || theme.dark;
      applyPalette(buildPalette(base.bg, base.accent, mode === "dark"));
      document.documentElement.setAttribute("data-theme", mode);
      document.documentElement.setAttribute("data-theme-name", themeId);
      document.documentElement.setAttribute("data-mode", this.getMode());
    },
    swatch: function (id) {
      var theme = THEMES[id] || THEMES.default;
      var dark = theme.dark;
      return "linear-gradient(135deg, " + dark.bg + " 0%, " + mix(dark.bg, dark.accent, 0.35) + " 100%)";
    },
  };

  window.CopeTheme = CopeTheme;
  CopeTheme.apply();

  try {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    var onChange = function () { if (CopeTheme.getMode() === "system") CopeTheme.apply(); };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else if (mq.addListener) mq.addListener(onChange);
  } catch (e) {}

  try {
    if (new URLSearchParams(window.location.search).has("embed")) {
      document.documentElement.classList.add("embed");
    }
  } catch (e) {}
})();
