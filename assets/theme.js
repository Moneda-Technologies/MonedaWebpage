(() => {
  const root = document.documentElement;
  const key = "moneda-theme";
  const darkWordmark = new URL("moneda-wordmark-dark.svg", document.currentScript.src).href;
  function apply(value) {
    root.dataset.theme = value;
    root.style.colorScheme = value;
    for (const logo of document.querySelectorAll(".site-bar .brand-wordmark")) {
      logo.dataset.lightSrc ||= logo.src;
      const source = value === "dark" ? darkWordmark : logo.dataset.lightSrc;
      if (logo.src !== source) logo.src = source;
    }
    const toggle = document.querySelector(".theme-toggle");
    if (toggle) {
      toggle.setAttribute("aria-pressed", String(value === "dark"));
      toggle.textContent = value === "dark" ? "\u2600" : "\u263E";
    }
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  apply(saved === "dark" ? "dark" : "light");

  function mount() {
    const header = document.querySelector(".site-bar");
    if (!header || header.querySelector(".theme-toggle")) return;
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "theme-toggle";
    toggle.setAttribute("aria-label", "Dark mode");
    header.append(toggle);
    apply(root.dataset.theme);
    toggle.addEventListener("click", () => {
      const value = root.dataset.theme === "dark" ? "light" : "dark";
      apply(value);
      try { localStorage.setItem(key, value); } catch {}
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    mount();
    new MutationObserver(mount).observe(document.body, { childList: true });
  }, { once: true });
})();
