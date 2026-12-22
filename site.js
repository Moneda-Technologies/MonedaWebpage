import { catalogueNavigation, catalogueSearchEntries, initialiseCatalogue } from "./catalogue.js";

const headerContent = document.querySelector("#header-content");
const menuButton = document.querySelector(".menu-toggle");
const compactHeader = window.matchMedia("(max-width: 1020px)");
const hoverNavigation = window.matchMedia("(hover: hover)");
const productsNav = document.querySelector(".products-nav");
const productsToggle = document.querySelector(".products-toggle");
const productsMenu = document.querySelector("#products-menu");
const homeLink = headerContent.querySelector('.main-nav > a[href="#home"]');
const knowledgeLink = headerContent.querySelector(".knowledge-link");
let submenuToggle = null;
let productsPinned = false;

function setSubmenu(button) {
  if (submenuToggle) {
    submenuToggle.setAttribute("aria-expanded", "false");
    document.getElementById(submenuToggle.getAttribute("aria-controls")).hidden = true;
  }
  submenuToggle = button;
  if (button) {
    button.setAttribute("aria-expanded", "true");
    document.getElementById(button.getAttribute("aria-controls")).hidden = false;
  }
}

function setProductsOpen(open) {
  productsToggle.setAttribute("aria-expanded", String(open));
  productsMenu.hidden = !open;
  if (!open) {
    productsPinned = false;
    setSubmenu(null);
  }
}

function setMenuOpen(open) {
  headerContent.hidden = compactHeader.matches && !open;
  menuButton.setAttribute("aria-expanded", String(open));
  if (!open) setProductsOpen(false);
}

function updateMenu() {
  menuButton.hidden = !compactHeader.matches;
  setMenuOpen(false);
}

menuButton.addEventListener("click", () => setMenuOpen(headerContent.hidden));
compactHeader.addEventListener("change", updateMenu);
updateMenu();

if (homeLink && knowledgeLink) {
  function updateCurrentSection() {
    if (location.hash === knowledgeLink.hash) {
      homeLink.removeAttribute("aria-current");
      knowledgeLink.setAttribute("aria-current", "location");
    } else {
      knowledgeLink.removeAttribute("aria-current");
      homeLink.setAttribute("aria-current", "page");
    }
  }
  window.addEventListener("hashchange", updateCurrentSection);
  updateCurrentSection();
} else if (homeLink) {
  homeLink.setAttribute("aria-current", "page");
}

productsToggle.addEventListener("click", () => {
  const open = productsMenu.hidden || !productsPinned;
  setProductsOpen(open);
  productsPinned = open;
});

productsNav.addEventListener("pointerenter", (event) => {
  if (!compactHeader.matches && hoverNavigation.matches && event.pointerType === "mouse" && !productsToggle.hidden) {
    setProductsOpen(true);
  }
});
productsNav.addEventListener("pointerleave", () => {
  if (!productsPinned && !productsNav.contains(document.activeElement)) setProductsOpen(false);
});
productsNav.addEventListener("focusout", (event) => {
  if (!productsNav.contains(event.relatedTarget)) setProductsOpen(false);
});

function menuLink(href, name) {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.textContent = name;
  if (anchor.origin === location.origin && anchor.pathname === location.pathname &&
      new URL(anchor.href).searchParams.get("segment") === new URLSearchParams(location.search).get("segment")) {
    anchor.setAttribute("aria-current", "page");
  }
  return anchor;
}

function renderProductsMenu(categories) {
  for (const [index, category] of categories.entries()) {
    const item = document.createElement("li");
    const row = document.createElement("div");
    row.className = "products-menu-row";
    row.append(menuLink(category.href, category.name));
    item.append(row);
    let button = null;
    if (category.subcategories.length) {
      const submenu = document.createElement("ul");
      submenu.className = "products-submenu";
      submenu.id = "products-submenu-" + index;
      submenu.hidden = true;
      for (const subcategory of category.subcategories) {
        const entry = document.createElement("li");
        entry.append(menuLink(subcategory.href, subcategory.name));
        submenu.append(entry);
      }
      button = document.createElement("button");
      button.type = "button";
      button.className = "nav-disclosure submenu-toggle";
      button.setAttribute("aria-label", category.name + " subcategories");
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", submenu.id);
      button.addEventListener("click", () => setSubmenu(submenuToggle === button ? null : button));
      row.append(button);
      item.append(submenu);
    }
    item.addEventListener("pointerenter", (event) => {
      if (!compactHeader.matches && hoverNavigation.matches && event.pointerType === "mouse") setSubmenu(button);
    });
    productsMenu.append(item);
  }
  productsToggle.hidden = !categories.length;
}
catalogueNavigation().then(renderProductsMenu).catch(() => {
  // The Products link still opens the catalogue if its navigation data is unavailable.
});

const searchForm = document.querySelector(".site-search");
const searchInput = document.querySelector("#search-query");
const searchPanel = document.querySelector("#search-panel");
const searchStatus = document.querySelector(".search-status");
const searchResults = document.querySelector(".search-results");
const siteRoot = document.body.dataset.root ?? "./";
const searchItems = [
  { name: "Products", href: "products/index.html", keywords: "catalogue portfolio consumables" },
  { name: "About Moneda", href: "about.html", keywords: "company about us munich" },
  { name: "Pressroom Systems", href: "index.html#pressroom-systems", keywords: "sheet-fed web offset print press" },
  { name: "Technical Centre", href: "index.html#technical", keywords: "documents catalogue pdf testing support tds technical data sheet" },
  { name: "Contact", href: "contact.html", keywords: "enquiry consultation sample customer email phone" }
];

function showResults() {
  const terms = searchInput.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  searchResults.replaceChildren();
  searchPanel.hidden = !terms.length;
  if (!terms.length) return [];

  const matches = searchItems.filter(({ name, keywords }) => {
    const text = (name + " " + keywords).toLowerCase();
    return terms.every((term) => text.includes(term));
  });

  searchStatus.textContent = matches.length
    ? matches.length + (matches.length === 1 ? " result" : " results")
    : "No matching pages or products.";

  for (const { name, href } of matches) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = new URL(href, new URL(siteRoot, document.baseURI));
    link.textContent = name;
    item.append(link);
    searchResults.append(item);
  }
  return matches;
}

function goToSection(link) {
  if (!link.hash || link.origin !== location.origin || link.pathname !== location.pathname) return;
  const section = document.getElementById(link.hash.slice(1));
  if (!section) return;

  searchPanel.hidden = true;
  if (compactHeader.matches) setMenuOpen(false);
  if (!section.hasAttribute("tabindex")) section.tabIndex = -1;
  section.focus({ preventScroll: true });
}

searchInput.addEventListener("input", showResults);
searchInput.addEventListener("focus", showResults);
searchForm.addEventListener("focusout", (event) => {
  if (!searchForm.contains(event.relatedTarget)) searchPanel.hidden = true;
});
searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const matches = showResults();
  if (matches.length === 1) searchResults.querySelector("a").click();
  if (matches.length > 1) searchResults.querySelector("a").focus();
});

headerContent.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");
  if (link) {
    goToSection(link);
    if (productsNav.contains(link)) setProductsOpen(false);
  }
});

document.addEventListener("pointerdown", (event) => {
  if (!searchForm.contains(event.target)) searchPanel.hidden = true;
  if (!productsNav.contains(event.target)) setProductsOpen(false);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!searchPanel.hidden) {
    searchInput.focus();
    searchPanel.hidden = true;
  } else if (submenuToggle) {
    const button = submenuToggle;
    setSubmenu(null);
    button.focus();
  } else if (!productsMenu.hidden) {
    setProductsOpen(false);
    productsToggle.focus();
  } else if (compactHeader.matches && !headerContent.hidden) {
    setMenuOpen(false);
    menuButton.focus();
  }
});

searchForm.hidden = false;

const contactForm = document.querySelector(".contact-form");
contactForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = new FormData(contactForm);
  const subject = fields.get("subject").replace(/[\r\n]+/g, " ").trim();
  const body = "Name: " + fields.get("name").trim() + "\r\nEmail: " + fields.get("email").trim() +
    "\r\n\r\n" + fields.get("message").trim();
  location.href = contactForm.action + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
});

void initialiseCatalogue();
catalogueSearchEntries().then((entries) => {
  searchItems.push(...entries);
  if (!searchPanel.hidden) showResults();
}).catch(() => {
  // Static site links remain searchable when catalogue data is unavailable.
});
