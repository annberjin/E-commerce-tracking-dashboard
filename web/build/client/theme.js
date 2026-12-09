// Applies the saved color scheme before the first paint. Kept tiny on purpose: the application
// takes over once it loads. No saved value means "follow the system setting".
(function () {
  var scheme = null;
  try {
    scheme = localStorage.getItem("color-scheme");
  } catch (error) {
    // Site data is blocked: follow the system setting.
  }
  if (scheme !== "light" && scheme !== "dark") scheme = null;
  var meta = document.querySelector('meta[name="color-scheme"]');
  if (meta && scheme) meta.content = scheme;
  var dark = scheme === "dark" || (!scheme && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  // The browser's own bar matches the page background.
  var themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = dark ? "#0a0a0a" : "#ffffff";
})();
