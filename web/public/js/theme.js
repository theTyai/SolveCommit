/**
 * Dark or light: "data-theme" on <html>. The visitor's own choice wins, otherwise what their system asks for. A plain
 * script in the head, so nothing flashes before it is decided.
 */
(() => {
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: light)");
  let own = null;
  try {
    own = localStorage.getItem("theme");
  } catch {
    // Storage is switched off: the choice lasts for this page.
  }
  const apply = () => {
    const theme = own === "light" || own === "dark" ? own : system.matches ? "light" : "dark";
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === "light" ? "#f5f5f5" : "#121212";
    const button = document.querySelector("[data-theme-switch]");
    button?.setAttribute("aria-label", `Switch to the ${theme === "light" ? "dark" : "light"} theme`);
    dispatchEvent(new Event("themechange"));
  };
  apply();
  system.addEventListener("change", apply);
  addEventListener("storage", (e) => {
    if (e.key !== "theme") return;
    own = e.newValue;
    apply();
  });
  addEventListener("DOMContentLoaded", () => {
    apply();
    document.querySelector("[data-theme-switch]").onclick = () => {
      own = root.dataset.theme === "light" ? "dark" : "light";
      try {
        localStorage.setItem("theme", own);
      } catch {
        // As above.
      }
      apply();
    };
  });
})();
