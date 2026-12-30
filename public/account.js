async function apiRequest(url, options) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options && options.headers),
      ...(options && options.body ? { "Content-Type": "application/json" } : {}),
    },
  });

  let result;
  try {
    result = await response.json();
  } catch {
    result = { error: "The server returned an unreadable response." };
  }

  if (!response.ok) {
    const error = new Error(result.error || "The request could not be completed.");
    error.status = response.status;
    if (result.fields) error.fields = result.fields;
    if (result.canArchive) error.canArchive = true;
    throw error;
  }
  return result;
}

function showStatus(element, message, state) {
  if (!element) return;
  element.textContent = message;
  element.dataset.state = state || "";
}

function notifyToast(message, state) {
  if (typeof window.leoitToast === "function") window.leoitToast(message, state);
}

function clearAccountFieldErrors(form) {
  form.querySelectorAll("[aria-invalid]").forEach((input) => input.removeAttribute("aria-invalid"));
  form.querySelectorAll(".field-error").forEach((note) => note.remove());
}

function applyAccountFieldErrors(form, fields) {
  if (!fields || typeof fields !== "object") return;
  for (const [name, message] of Object.entries(fields)) {
    const input = form.querySelector(`[name="${CSS.escape(name)}"]`);
    if (!input) continue;
    input.setAttribute("aria-invalid", "true");
    const note = document.createElement("span");
    note.className = "field-error";
    note.textContent = message;
    input.closest(".field")?.append(note);
  }
}

let publicCatalogPromise;
function getPublicCatalog(forceRefresh = false) {
  if (!publicCatalogPromise || forceRefresh) {
    publicCatalogPromise = apiRequest("/api/catalog").then((result) => result.items || []);
  }
  return publicCatalogPromise;
}

function addTextElement(parent, tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function formatPrice(item) {
  if (item.price_amount === null || item.price_amount === undefined) return "Request a quote";
  const amount = Number(item.price_amount);
  if (!Number.isFinite(amount)) return "Request a quote";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: item.currency || "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

function animateCounter(el, target) {
  if (!el) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || target <= 0) {
    el.textContent = String(target);
    return;
  }
  const duration = 650;
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min(1, (now - start) / duration);
    el.textContent = String(Math.round(progress * target));
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function buildSvgIcon(paths, size = 22) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.9");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  for (const d of paths) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}

const SERVICE_META = {
  "web-design-development": {
    colorClass: "",
    paths: ["M3 5h18v12H3z", "M8 21h8", "M12 17v4"],
    benefits: ["Responsive mobile-first layouts", "Accessible semantic HTML & fast load times", "Conversion-focused UX architecture"],
  },
  "seo": {
    colorClass: "cyan",
    paths: ["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z", "M21 21l-4.35-4.35"],
    benefits: ["Technical SEO & structured metadata", "Search-intent content optimization", "Measurable organic visibility tracking"],
  },
  "brand-identity": {
    colorClass: "purple",
    paths: ["M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"],
    benefits: ["Logo & visual design systems", "Consistent typography & color palettes", "Digital brand guidelines for teams"],
  },
  "digital-marketing": {
    colorClass: "magenta",
    paths: ["M3 11l18-5v12L3 13z", "M11.6 16.8a3 3 0 1 1-5.8-1.6"],
    benefits: ["Targeted campaign strategy", "Clear conversion funnel messaging", "Performance-driven audience outreach"],
  },
  "cloud-solutions": {
    colorClass: "cyan",
    paths: ["M17.5 19H7a5 5 0 0 1-.5-9.98A6 6 0 0 1 18.2 10a4.5 4.5 0 0 1-.7 9z"],
    benefits: ["Serverless & managed Postgres hosting", "Secure authentication & API integration", "Scalable production deployments"],
  },
  "analytics": {
    colorClass: "purple",
    paths: ["M4 20V10", "M10 20V4", "M16 20v-7", "M22 20H2"],
    benefits: ["Actionable KPI dashboards", "User journey & funnel visibility", "Data-backed product decisions"],
  },
};

function isSafeImageUrl(url) {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function formatCatalogDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

function getServiceFeatures(item) {
  if (Array.isArray(item.features) && item.features.length) return item.features;
  return SERVICE_META[item.slug]?.benefits || ["Tailored architecture & delivery", "Reliable ongoing support", "Connected with your digital tools"];
}

function openProductDetailModal(item) {
  const modal = document.querySelector("#product-detail-modal");
  if (!modal) return;
  modal.querySelector("[data-detail-category]").textContent = item.category;
  modal.querySelector("[data-detail-title]").textContent = item.name;
  modal.querySelector("[data-detail-description]").textContent = item.description;
  const imgEl = modal.querySelector("[data-detail-image]");
  if (imgEl) {
    if (isSafeImageUrl(item.image_url)) {
      imgEl.src = item.image_url;
      imgEl.alt = item.name;
      imgEl.hidden = false;
    } else {
      imgEl.hidden = true;
    }
  }
  modal.querySelector("[data-detail-price]").textContent = formatPrice(item);
  modal.querySelector("[data-detail-slug]").textContent = `Catalog ID: ${item.slug}`;

  const quoteLink = modal.querySelector("[data-detail-quote]");
  if (quoteLink) {
    quoteLink.href = `/contact.html?product=${encodeURIComponent(item.name)}#contact-message`;
  }
  const portalLink = modal.querySelector("[data-detail-portal]");
  if (portalLink) {
    portalLink.href = `/portal.html?product=${encodeURIComponent(item.slug)}`;
  }

  if (typeof window.leoitOpenModal === "function") window.leoitOpenModal(modal);
  else modal.hidden = false;
}

function openServiceDetailModal(item) {
  const modal = document.querySelector("#service-detail-modal");
  if (!modal) {
    window.location.assign(`/contact.html?product=${encodeURIComponent(item.name)}#contact-message`);
    return;
  }
  modal.querySelector("[data-svc-detail-category]").textContent = item.category;
  modal.querySelector("[data-svc-detail-title]").textContent = item.name;
  modal.querySelector("[data-svc-detail-description]").textContent = item.description;
  modal.querySelector("[data-svc-detail-slug]").textContent = `Service ID: ${item.slug}`;
  const imgEl = modal.querySelector("[data-svc-detail-image]");
  if (imgEl) {
    if (isSafeImageUrl(item.image_url)) {
      imgEl.src = item.image_url;
      imgEl.alt = item.name;
      imgEl.hidden = false;
    } else {
      imgEl.hidden = true;
    }
  }
  const featList = modal.querySelector("[data-svc-detail-features]");
  if (featList) {
    featList.replaceChildren();
    for (const f of getServiceFeatures(item)) {
      addTextElement(featList, "li", "", f);
    }
  }
  const enqLink = modal.querySelector("[data-svc-detail-enquire]");
  if (enqLink) enqLink.href = `/contact.html?product=${encodeURIComponent(item.name)}#contact-message`;
  const portalLink = modal.querySelector("[data-svc-detail-portal]");
  if (portalLink) portalLink.href = `/portal.html?product=${encodeURIComponent(item.slug)}`;

  if (typeof window.leoitOpenModal === "function") window.leoitOpenModal(modal);
  else modal.hidden = false;
}

function buildProductCard(item) {
  const card = document.createElement("article");
  card.className = "product-card";
  card.dataset.productSlug = item.slug;

  if (isSafeImageUrl(item.image_url)) {
    const img = document.createElement("img");
    img.className = "catalog-thumb";
    img.src = item.image_url;
    img.alt = item.name;
    img.loading = "lazy";
    card.append(img);
  } else {
    const visual = document.createElement("div");
    visual.className = "product-card-visual";
    const visualIcon = buildSvgIcon(["M12 2L3 7l9 5 9-5-9-5z", "M3 17l9 5 9-5", "M3 12l9 5 9-5"], 20);
    visualIcon.style.color = "var(--blue)";
    visual.append(visualIcon);
    addTextElement(visual, "span", "product-visual-tag", item.category);
    card.append(visual);
  }

  const head = document.createElement("div");
  head.className = "product-card-head";
  addTextElement(head, "span", "product-category", item.category);
  addTextElement(head, "span", "product-icon-pill", (item.name || "L").slice(0, 2).toUpperCase());

  const title = document.createElement("h3");
  title.textContent = item.name;

  const desc = document.createElement("p");
  desc.textContent = item.short_description || item.description;

  const price = document.createElement("p");
  price.className = "product-price";
  price.textContent = formatPrice(item);

  const actions = document.createElement("div");
  actions.className = "product-card-actions";

  const detailsBtn = document.createElement("button");
  detailsBtn.type = "button";
  detailsBtn.className = "button button-outline button-sm";
  detailsBtn.textContent = "View Details";
  detailsBtn.addEventListener("click", () => openProductDetailModal(item));

  const quoteBtn = document.createElement("a");
  quoteBtn.className = "button button-sm";
  quoteBtn.href = `/contact.html?product=${encodeURIComponent(item.name)}#contact-message`;
  quoteBtn.textContent = "Request a Quote";

  actions.append(detailsBtn, quoteBtn);
  card.append(head, title, desc, price, actions);
  return card;
}

function buildServiceCard(item) {
  const meta = SERVICE_META[item.slug] || {
    colorClass: "",
    paths: ["M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"],
  };

  const card = document.createElement("article");
  card.className = "service-card";
  card.dataset.serviceSlug = item.slug;

  if (isSafeImageUrl(item.image_url)) {
    const img = document.createElement("img");
    img.className = "catalog-thumb";
    img.src = item.image_url;
    img.alt = item.name;
    img.loading = "lazy";
    card.append(img);
  } else {
    const badge = document.createElement("div");
    badge.className = meta.colorClass ? `icon-badge ${meta.colorClass}` : "icon-badge";
    badge.setAttribute("aria-hidden", "true");
    badge.append(buildSvgIcon(meta.paths, 22));
    card.append(badge);
  }

  addTextElement(card, "span", "product-category", item.category);
  const title = document.createElement("h3");
  title.style.marginTop = "10px";
  title.textContent = item.name;

  const desc = document.createElement("p");
  desc.textContent = item.short_description || item.description;

  const ul = document.createElement("ul");
  ul.className = "service-benefits";
  for (const benefit of getServiceFeatures(item)) {
    addTextElement(ul, "li", "", benefit);
  }

  const actions = document.createElement("div");
  actions.className = "product-card-actions";
  if (document.querySelector("#service-detail-modal")) {
    const detailBtn = document.createElement("button");
    detailBtn.type = "button";
    detailBtn.className = "button button-outline button-sm";
    detailBtn.textContent = "View Details";
    detailBtn.addEventListener("click", () => openServiceDetailModal(item));
    actions.append(detailBtn);
  }
  const cta = document.createElement("a");
  cta.className = "button button-sm";
  cta.href = `/contact.html?product=${encodeURIComponent(item.name)}#contact-message`;
  cta.textContent = "Enquire Now →";
  actions.append(cta);

  card.append(title, desc, ul, actions);
  return card;
}

const INDUSTRY_GROUPS = [
  { label: "Education", match: ["Education"] },
  { label: "Healthcare", match: ["Healthcare", "HealthTech"] },
  { label: "Commerce & Services", match: ["Retail & Service", "Service Operations", "Accommodation", "Appointments", "Fitness", "Food Service", "E-commerce"] },
  { label: "Finance & ERP", match: ["Finance", "Finance & Compliance", "Personal Finance", "ERP"] },
  { label: "Real Estate & Build", match: ["Real Estate", "Real Estate & Construction", "Construction", "Design & Build"] },
  { label: "Logistics & Fleet", match: ["Fleet Operations", "Logistics"] },
  { label: "Digital Platforms", match: ["Web", "Social", "Recruitment", "Legal Operations", "Integration"] },
  { label: "AI & IoT", match: ["Generative AI", "AI & Media", "AI & Vision", "IoT & Analytics", "Engineering & AI", "Custom Software"] },
];

async function initializeDynamicCatalogViews() {
  const statProducts = [...document.querySelectorAll('[data-live-stat="products"]')];
  const statActive = [...document.querySelectorAll('[data-live-stat="active"]')];
  const statServices = [...document.querySelectorAll('[data-live-stat="services"]')];
  const statCategories = [...document.querySelectorAll('[data-live-stat="categories"]')];
  const servicesContainer = document.querySelector("[data-services-container]");
  const catalogRoot = document.querySelector("[data-products-catalog]");
  const statusEl = document.querySelector("[data-catalog-status]");

  if (!statProducts.length && !statActive.length && !servicesContainer && !catalogRoot) return;

  try {
    const items = await getPublicCatalog();
    const products = items.filter((item) => item.kind === "product");
    const services = items.filter((item) => item.kind === "service");
    const categories = [...new Set(products.map((item) => item.category))].sort();

    statProducts.forEach((el) => animateCounter(el, products.length));
    statActive.forEach((el) => animateCounter(el, items.length));
    statServices.forEach((el) => animateCounter(el, services.length));
    statCategories.forEach((el) => animateCounter(el, categories.length));

    if (servicesContainer) {
      const svcSearch = document.querySelector("[data-service-search]");
      const svcCatSelect = document.querySelector("[data-service-category-select]");
      const svcEmpty = document.querySelector("[data-service-search-empty]");
      const svcCategories = [...new Set(services.map((s) => s.category))].sort();
      if (svcCatSelect) {
        svcCatSelect.replaceChildren(new Option(`All categories (${svcCategories.length})`, "All"));
        for (const cat of svcCategories) svcCatSelect.append(new Option(cat, cat));
      }
      const renderServices = () => {
        const q = (svcSearch?.value || "").trim().toLowerCase();
        const cat = svcCatSelect?.value || "All";
        const filtered = services.filter((s) => {
          const mCat = cat === "All" || s.category === cat;
          const hay = `${s.name} ${s.category} ${s.short_description || ""} ${s.description} ${getServiceFeatures(s).join(" ")}`.toLowerCase();
          return mCat && (!q || hay.includes(q));
        });
        servicesContainer.replaceChildren();
        for (const service of filtered) servicesContainer.append(buildServiceCard(service));
        if (svcEmpty) svcEmpty.hidden = filtered.length > 0;
        else if (!filtered.length) addTextElement(servicesContainer, "p", "empty-state", "No active services available right now.");
      };
      svcSearch?.addEventListener("input", renderServices);
      svcCatSelect?.addEventListener("change", renderServices);
      renderServices();
    }

    if (catalogRoot) {
      const grid = catalogRoot.querySelector("[data-products-grid]");
      const filtersWrap = catalogRoot.querySelector("[data-category-filters]");
      const categorySelect = catalogRoot.querySelector("[data-category-select]");
      const sortSelect = catalogRoot.querySelector("[data-product-sort]");
      const searchInput = catalogRoot.querySelector("[data-product-search]");
      const paginationWrap = catalogRoot.querySelector("[data-products-pagination]");
      const emptyEl = catalogRoot.querySelector("[data-product-search-empty]");
      const pageSize = Number(catalogRoot.dataset.pageSize || 12);

      let activeGroup = "All";
      let exactCategory = "All";
      let searchQuery = "";
      let sortMode = "default";
      let currentPage = 1;

      if (sortSelect) {
        sortSelect.addEventListener("change", () => {
          sortMode = sortSelect.value || "default";
          currentPage = 1;
          renderProducts();
        });
      }

      if (categorySelect) {
        categorySelect.replaceChildren(new Option(`All categories (${categories.length})`, "All"));
        for (const cat of categories) {
          categorySelect.append(new Option(cat, cat));
        }
        categorySelect.addEventListener("change", () => {
          exactCategory = categorySelect.value;
          activeGroup = "All";
          currentPage = 1;
          renderFilters();
          renderProducts();
        });
      }

      const renderFilters = () => {
        if (!filtersWrap) return;
        filtersWrap.replaceChildren();
        const groups = ["All", ...INDUSTRY_GROUPS.map((g) => g.label)];
        for (const label of groups) {
          const btn = document.createElement("button");
          btn.type = "button";
          const isActive = activeGroup === label && exactCategory === "All";
          btn.className = `filter-pill${isActive ? " is-active" : ""}`;
          btn.setAttribute("aria-pressed", String(isActive));
          btn.textContent = label === "All" ? `All (${products.length})` : label;
          btn.addEventListener("click", () => {
            activeGroup = label;
            exactCategory = "All";
            if (categorySelect) categorySelect.value = "All";
            currentPage = 1;
            renderFilters();
            renderProducts();
          });
          filtersWrap.append(btn);
        }
      };

      const renderProducts = () => {
        const groupDef = INDUSTRY_GROUPS.find((g) => g.label === activeGroup);
        const filtered = products.filter((item) => {
          let matchesCat = true;
          if (exactCategory !== "All") {
            matchesCat = item.category === exactCategory;
          } else if (groupDef) {
            matchesCat = groupDef.match.includes(item.category);
          }
          const haystack = `${item.name} ${item.category} ${item.description}`.toLowerCase();
          const matchesQuery = !searchQuery || haystack.includes(searchQuery);
          return matchesCat && matchesQuery;
        });

        if (sortMode === "name_asc") {
          filtered.sort((a, b) => a.name.localeCompare(b.name));
        } else if (sortMode === "price_asc") {
          filtered.sort((a, b) => {
            const pa = a.price_amount === null ? Number.MAX_SAFE_INTEGER : Number(a.price_amount);
            const pb = b.price_amount === null ? Number.MAX_SAFE_INTEGER : Number(b.price_amount);
            return pa - pb || a.name.localeCompare(b.name);
          });
        } else if (sortMode === "quote_first") {
          filtered.sort((a, b) => {
            const qa = a.price_amount === null ? 0 : 1;
            const qb = b.price_amount === null ? 0 : 1;
            return qa - qb || a.name.localeCompare(b.name);
          });
        }

        const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
        if (currentPage > totalPages) currentPage = totalPages;
        const start = (currentPage - 1) * pageSize;
        const pageItems = filtered.slice(start, start + pageSize);

        grid.replaceChildren();
        for (const item of pageItems) {
          grid.append(buildProductCard(item));
        }

        if (emptyEl) emptyEl.hidden = filtered.length > 0;

        if (paginationWrap) {
          paginationWrap.replaceChildren();
          if (filtered.length > pageSize) {
            const info = addTextElement(
              paginationWrap,
              "span",
              "pagination-info",
              `Showing ${start + 1}–${Math.min(start + pageSize, filtered.length)} of ${filtered.length}`,
            );
            info.setAttribute("aria-live", "polite");

            const prev = document.createElement("button");
            prev.type = "button";
            prev.className = "button button-outline button-sm";
            prev.textContent = "Previous";
            prev.disabled = currentPage <= 1;
            prev.addEventListener("click", () => {
              currentPage -= 1;
              renderProducts();
            });
            paginationWrap.append(prev);

            for (let p = 1; p <= totalPages; p += 1) {
              const pBtn = document.createElement("button");
              pBtn.type = "button";
              pBtn.className = `button button-sm ${p === currentPage ? "" : "button-outline"}`;
              pBtn.textContent = String(p);
              pBtn.addEventListener("click", () => {
                currentPage = p;
                renderProducts();
              });
              paginationWrap.append(pBtn);
            }

            const next = document.createElement("button");
            next.type = "button";
            next.className = "button button-outline button-sm";
            next.textContent = "Next";
            next.disabled = currentPage >= totalPages;
            next.addEventListener("click", () => {
              currentPage += 1;
              renderProducts();
            });
            paginationWrap.append(next);
          }
        }
      };

      if (searchInput) {
        searchInput.addEventListener("input", () => {
          searchQuery = searchInput.value.trim().toLowerCase();
          currentPage = 1;
          renderProducts();
        });
      }

      renderFilters();
      renderProducts();
    }

    if (statusEl) {
      showStatus(statusEl, `Live catalog synced (${products.length} products, ${services.length} services).`, "success");
    }
  } catch (error) {
    if (statusEl) showStatus(statusEl, `Catalog could not be loaded: ${error.message}`, "error");
    if (catalogRoot) {
      const grid = catalogRoot.querySelector("[data-products-grid]");
      grid?.replaceChildren();
      if (grid) addTextElement(grid, "p", "empty-state", "Unable to load products right now. Please refresh or contact us.");
    }
  }
}

function populateCatalogSelect(select, items) {
  const selected = select.value;
  select.replaceChildren(new Option("Choose a product or service", ""));

  for (const kind of ["product", "service"]) {
    const groupItems = items.filter((item) => item.kind === kind);
    if (!groupItems.length) continue;

    const group = document.createElement("optgroup");
    group.label = kind === "product" ? "Products" : "Services";
    for (const item of groupItems) {
      group.append(new Option(`${item.name} — ${item.category}`, item.slug));
    }
    select.append(group);
  }

  if (selected) select.value = selected;
  select.disabled = false;
}

let catalogSelectsPromise;
async function initializeCatalogSelects() {
  const selects = [...document.querySelectorAll("[data-catalog-select]")];
  if (!selects.length) return;
  if (catalogSelectsPromise) return catalogSelectsPromise;

  catalogSelectsPromise = (async () => {
    try {
      const items = await getPublicCatalog();
      for (const select of selects) populateCatalogSelect(select, items);
      document.querySelectorAll("[data-catalog-submit]").forEach((button) => {
        button.disabled = false;
      });
    } catch (error) {
      selects.forEach((select) => { select.disabled = true; });
      document.querySelectorAll("[data-catalog-form-status]").forEach((status) => {
        showStatus(status, error.message, "error");
      });
    }
  })();
  return catalogSelectsPromise;
}

function initializeRegistration() {
  const form = document.querySelector("[data-register-form]");
  if (!form) return;

  form.addEventListener("input", (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.hasAttribute("aria-invalid")) {
      target.removeAttribute("aria-invalid");
      target.closest(".field")?.querySelector(".field-error")?.remove();
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = form.querySelector(".form-status");
    const submit = form.querySelector('[type="submit"]');
    const values = Object.fromEntries(new FormData(form).entries());

    clearAccountFieldErrors(form);
    if (values.password !== values.password_confirmation) {
      applyAccountFieldErrors(form, { password_confirmation: "Passwords do not match." });
      showStatus(status, "Passwords do not match.", "error");
      return;
    }

    submit.disabled = true;
    showStatus(status, "Creating your customer account…", "loading");
    try {
      const result = await apiRequest("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(values),
      });

      if (result.authenticated) {
        notifyToast("Account created! Redirecting to your portal…", "success");
        window.location.assign("/portal.html");
        return;
      }

      form.reset();
      showStatus(status, result.message, "success");
      notifyToast(result.message, "success");
    } catch (error) {
      applyAccountFieldErrors(form, error.fields);
      showStatus(status, error.message, "error");
      notifyToast(error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });
}

function safeNextPath(defaultPath = "/portal.html") {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : defaultPath;
}

function initializeLogin() {
  const form = document.querySelector("[data-login-form]");
  if (!form) return;

  const activeBanner = document.querySelector("[data-login-active]");
  const guestView = document.querySelector("[data-login-guest-view]");
  if (activeBanner) {
    apiRequest("/api/auth/session?optional=1")
      .then((session) => {
        if (!session.authenticated || !session.user) return;
        const emailEl = document.querySelector("[data-login-active-email]");
        if (emailEl) emailEl.textContent = session.user.email;
        const roleBadge = document.querySelector("[data-login-active-role]");
        const isSuperAdmin = session.profile?.role === "super_admin";
        if (roleBadge) roleBadge.textContent = isSuperAdmin ? "Super Admin" : "Customer";

        const portalLink = document.querySelector("[data-login-portal-link]");
        const secondaryLink = document.querySelector("[data-login-secondary-link]");
        if (portalLink && isSuperAdmin) {
          portalLink.href = "/admin.html";
          portalLink.textContent = "Open Admin Dashboard";
          if (secondaryLink) secondaryLink.hidden = false;
        }
        activeBanner.hidden = false;
        if (guestView) guestView.hidden = true;
      })
      .catch(() => {});
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = form.querySelector(".form-status");
    const submit = form.querySelector('[type="submit"]');
    const values = Object.fromEntries(new FormData(form).entries());

    submit.disabled = true;
    showStatus(status, "Signing in…", "loading");
    try {
      await apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      });
      const session = await apiRequest("/api/auth/session");
      const role = session.profile?.role;
      const requestedNext = new URLSearchParams(window.location.search).get("next") || "";

      if (role !== "super_admin" && requestedNext.startsWith("/admin")) {
        const msg = "You do not have administrator permissions.";
        showStatus(status, msg, "error");
        notifyToast(msg, "error");
        return;
      }

      notifyToast("Signed in successfully.", "success");
      const target = role === "super_admin" ? safeNextPath("/admin.html") : safeNextPath("/portal.html");
      window.location.assign(target);
    } catch (error) {
      showStatus(status, error.message, "error");
      notifyToast(error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });
}

function initializeAdminLogin() {
  const form = document.querySelector("[data-admin-login-form]");
  if (!form) return;

  const deniedBanner = document.querySelector("[data-admin-login-denied]");
  const deniedEmail = document.querySelector("[data-admin-denied-email]");
  const guestBox = document.querySelector("[data-admin-login-guest]");

  apiRequest("/api/auth/session?optional=1")
    .then((session) => {
      if (!session.authenticated || !session.profile) return;
      if (session.profile.role === "super_admin") {
        window.location.replace("/admin.html");
        return;
      }
      if (deniedEmail && session.user?.email) deniedEmail.textContent = session.user.email;
      if (deniedBanner) deniedBanner.hidden = false;
      if (guestBox) guestBox.hidden = true;
    })
    .catch(() => {});

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = form.querySelector(".form-status");
    const submit = form.querySelector('[type="submit"]');
    const values = Object.fromEntries(new FormData(form).entries());

    if (deniedBanner) deniedBanner.hidden = true;
    submit.disabled = true;
    showStatus(status, "Verifying super-admin credentials…", "loading");
    try {
      await apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      });
      const session = await apiRequest("/api/auth/session");
      if (session.profile?.role !== "super_admin") {
        const msg = "You do not have administrator permissions.";
        showStatus(status, msg, "error");
        notifyToast(msg, "error");
        if (deniedEmail && session.user?.email) deniedEmail.textContent = session.user.email;
        if (deniedBanner) deniedBanner.hidden = false;
        if (guestBox) guestBox.hidden = true;
        return;
      }

      notifyToast("Super-admin verified. Opening Admin Console…", "success");
      window.location.assign("/admin.html");
    } catch (error) {
      showStatus(status, error.message, "error");
      notifyToast(error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });
}

function setupSidebarNavigation(rootSelector, scopeLabel = "Dashboard") {
  const root = document.querySelector(rootSelector);
  if (!root) return () => {};

  const tabs = [...root.querySelectorAll("[data-tab-target]")];
  const panels = [...root.querySelectorAll("[data-tab-panel]")];
  const sidebar = root.querySelector(".dashboard-sidebar");
  const mobileBtn = root.querySelector("[data-sidebar-toggle]");
  const crumbEl = root.querySelector("[data-dashboard-breadcrumb]");
  const titleEl = root.querySelector("[data-dashboard-title]");

  const activate = (target) => {
    tabs.forEach((t) => t.classList.toggle("is-active", t.dataset.tabTarget === target));
    panels.forEach((p) => { p.hidden = p.dataset.tabPanel !== target; });
    const activeTab = tabs.find((t) => t.dataset.tabTarget === target);
    const cleanTitle = (activeTab?.textContent || target).replace(/^\d+\.\s*/, "").trim();
    if (crumbEl) crumbEl.textContent = `${scopeLabel} / ${cleanTitle}`;
    if (titleEl) titleEl.textContent = cleanTitle;
    if (sidebar && mobileBtn) {
      sidebar.classList.remove("is-open");
      mobileBtn.setAttribute("aria-expanded", "false");
    }
  };

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => activate(tab.dataset.tabTarget));
  });

  if (mobileBtn && sidebar) {
    mobileBtn.addEventListener("click", () => {
      const open = sidebar.classList.toggle("is-open");
      mobileBtn.setAttribute("aria-expanded", String(open));
    });
  }

  return activate;
}

function renderCustomerProfile(profile, email, catalogItems, container) {
  if (!container || !profile) return;
  container.replaceChildren();
  const catalogNames = new Map(catalogItems.map((item) => [item.slug, item.name]));
  const addressParts = [
    profile.address_line1,
    profile.address_line2,
    profile.city,
    profile.state,
    profile.postal_code,
    profile.country,
  ].filter(Boolean);

  const items = [
    ["Full name", profile.full_name],
    ["Email", email || "—"],
    ["Company", profile.company],
    ["Phone", profile.phone],
    ["Primary interest", catalogNames.get(profile.primary_interest_slug) || profile.primary_interest_slug],
    ["Address", addressParts.join(", ")],
  ];

  for (const [label, value] of items) {
    const row = document.createElement("div");
    row.className = "profile-field";
    addTextElement(row, "span", "profile-label", label);
    addTextElement(row, "strong", "profile-value", value || "—");
    container.append(row);
  }
}

function fillProfileSettingsForm(form, profile) {
  if (!form || !profile) return;
  const fields = ["full_name", "phone", "company", "address_line1", "address_line2", "city", "state", "postal_code", "country", "primary_interest_slug"];
  for (const key of fields) {
    const input = form.querySelector(`[name="${key}"]`);
    if (input) input.value = profile[key] ?? "";
  }
}

function renderEnquiries(enquiries, catalogItems, container, { allowWithdraw = false, onChanged } = {}) {
  if (!container) return;
  container.replaceChildren();
  if (!enquiries.length) {
    addTextElement(container, "p", "empty-state", "No enquiries match this view yet.");
    return;
  }

  const names = new Map(catalogItems.map((item) => [item.slug, item.name]));
  for (const enquiry of enquiries) {
    const card = document.createElement("article");
    card.className = "enquiry-card";
    addTextElement(card, "h3", "", enquiry.catalog_items?.name || names.get(enquiry.catalog_slug) || enquiry.catalog_slug || "Product or service");
    const pill = addTextElement(card, "span", "status-pill", enquiry.status.replaceAll("_", " "));
    pill.dataset.status = enquiry.status;
    addTextElement(card, "p", "", enquiry.message);
    const created = new Date(enquiry.created_at);
    if (!Number.isNaN(created.getTime())) {
      addTextElement(card, "time", "enquiry-date", created.toLocaleString());
    }
    if (allowWithdraw && enquiry.status === "new") {
      const row = document.createElement("div");
      row.style.marginTop = "10px";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "button button-danger button-sm";
      btn.textContent = "Withdraw enquiry";
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await apiRequest(`/api/enquiries?id=${encodeURIComponent(enquiry.id)}`, { method: "DELETE" });
          notifyToast("Enquiry withdrawn.", "success");
          if (typeof onChanged === "function") await onChanged();
        } catch (error) {
          notifyToast(error.message, "error");
          btn.disabled = false;
        }
      });
      row.append(btn);
      card.append(row);
    }
    container.append(card);
  }
}

function renderTrackingList(enquiries, catalogItems, container) {
  if (!container) return;
  container.replaceChildren();
  if (!enquiries.length) {
    addTextElement(container, "p", "empty-state", "Submit an enquiry to track its milestone progress here.");
    return;
  }

  const names = new Map(catalogItems.map((item) => [item.slug, item.name]));
  const stages = [
    { key: "new", label: "1. Submitted" },
    { key: "in_progress", label: "2. Under Review" },
    { key: "responded", label: "3. Responded" },
    { key: "closed", label: "4. Closed" },
  ];

  for (const enquiry of enquiries) {
    const card = document.createElement("article");
    card.className = "enquiry-card";
    const head = document.createElement("div");
    head.style.display = "flex";
    head.style.justifyContent = "space-between";
    head.style.flexWrap = "wrap";
    head.style.gap = "8px";
    addTextElement(head, "h3", "", enquiry.catalog_items?.name || names.get(enquiry.catalog_slug) || enquiry.catalog_slug);
    const pill = addTextElement(head, "span", "status-pill", enquiry.status.replaceAll("_", " "));
    pill.dataset.status = enquiry.status;
    card.append(head);

    addTextElement(card, "p", "", enquiry.message);
    const created = new Date(enquiry.created_at);
    if (!Number.isNaN(created.getTime())) {
      addTextElement(card, "time", "enquiry-date", `Submitted: ${created.toLocaleString()}`);
    }

    const currentIdx = Math.max(0, stages.findIndex((s) => s.key === enquiry.status));
    const timeline = document.createElement("div");
    timeline.className = "tracking-timeline";
    stages.forEach((stage, idx) => {
      const cls = idx < currentIdx ? "tracking-step is-done" : idx === currentIdx ? "tracking-step is-current" : "tracking-step";
      addTextElement(timeline, "div", cls, stage.label);
    });
    card.append(timeline);
    container.append(card);
  }
}

async function loadCustomerPortal() {
  const area = document.querySelector("[data-customer-area]");
  if (!area) return;

  setupSidebarNavigation("[data-customer-area]", "Customer Portal");

  const status = document.querySelector("[data-portal-status]");
  const loadingEl = document.querySelector("[data-portal-loading]");
  try {
    const [session, catalog] = await Promise.all([
      apiRequest("/api/auth/session?optional=1"),
      getPublicCatalog(),
      initializeCatalogSelects(),
    ]);

    if (loadingEl) loadingEl.hidden = true;
    if (!session.authenticated || !session.profile) {
      showStatus(status, "Please sign in to access your customer portal.", "error");
      const login = document.querySelector("[data-portal-login]");
      if (login) login.hidden = false;
      return;
    }

    area.hidden = false;
    document.querySelectorAll("[data-customer-name]").forEach((el) => {
      el.textContent = `${session.profile.full_name} (${session.user.email})`;
    });
    document.querySelectorAll("[data-customer-first]").forEach((el) => {
      el.textContent = session.profile.full_name;
    });
    const avatarEl = document.querySelector("[data-customer-avatar]");
    if (avatarEl) {
      avatarEl.textContent = (session.profile.full_name || "C").trim().slice(0, 2).toUpperCase();
    }

    renderCustomerProfile(session.profile, session.user.email, catalog, document.querySelector("[data-customer-profile]"));
    fillProfileSettingsForm(document.querySelector("[data-profile-settings-form]"), session.profile);

    const requestedSlug = new URLSearchParams(window.location.search).get("product");
    const interestSelect = document.querySelector("#enquiry-product");
    if (interestSelect && !interestSelect.value) {
      const targetSlug = requestedSlug || session.profile.primary_interest_slug;
      if (targetSlug) interestSelect.value = targetSlug;
    }

    const adminLink = document.querySelector("[data-admin-link]");
    if (adminLink && session.profile.role === "super_admin") adminLink.hidden = false;

    const [enquiriesRes, downloadsRes] = await Promise.all([
      apiRequest("/api/enquiries"),
      apiRequest("/api/downloads").catch(() => ({ downloads: [] })),
    ]);
    const enquiries = enquiriesRes.enquiries || [];
    const portalDownloads = downloadsRes.downloads || [];

    const pendingCount = enquiries.filter((e) => e.status === "new" || e.status === "in_progress").length;
    const completedCount = enquiries.filter((e) => e.status === "responded" || e.status === "closed").length;

    const totalEl = document.querySelector('[data-portal-stat="total"]');
    const pendingEl = document.querySelector('[data-portal-stat="pending"]');
    const completedEl = document.querySelector('[data-portal-stat="completed"]');
    if (totalEl) totalEl.textContent = String(enquiries.length);
    if (pendingEl) pendingEl.textContent = String(pendingCount);
    if (completedEl) completedEl.textContent = String(completedCount);

    renderEnquiries(enquiries.slice(0, 3), catalog, document.querySelector("[data-recent-enquiries]"));
    renderTrackingList(enquiries, catalog, document.querySelector("[data-portal-tracking-list]"));

    const historySearch = document.querySelector("[data-portal-enquiry-search]");
    const historyFilter = document.querySelector("[data-portal-enquiry-filter]");
    const renderHistory = () => {
      const q = (historySearch?.value || "").trim().toLowerCase();
      const st = historyFilter?.value || "all";
      const filtered = enquiries.filter((e) => {
        const name = (e.catalog_items?.name || e.catalog_slug || "").toLowerCase();
        const matchesQ = !q || name.includes(q) || (e.message || "").toLowerCase().includes(q);
        const matchesSt = st === "all" || e.status === st;
        return matchesQ && matchesSt;
      });
      renderEnquiries(filtered, catalog, document.querySelector("[data-enquiry-list]"), {
        allowWithdraw: true,
        onChanged: loadCustomerPortal,
      });
    };

    if (historySearch && !historySearch.dataset.bound) {
      historySearch.dataset.bound = "1";
      historySearch.addEventListener("input", renderHistory);
    }
    if (historyFilter && !historyFilter.dataset.bound) {
      historyFilter.dataset.bound = "1";
      historyFilter.addEventListener("change", renderHistory);
    }
    renderHistory();

    // Module 5: Product Information inside Customer Portal
    const portalCatalogGrid = document.querySelector("[data-portal-catalog-grid]");
    const portalCatalogSearch = document.querySelector("[data-portal-catalog-search]");
    const portalCatalogKind = document.querySelector("[data-portal-catalog-kind]");
    const renderPortalCatalog = () => {
      if (!portalCatalogGrid) return;
      const q = (portalCatalogSearch?.value || "").trim().toLowerCase();
      const kind = portalCatalogKind?.value || "all";
      const filtered = catalog.filter((item) => {
        const hay = `${item.name} ${item.category} ${item.description}`.toLowerCase();
        return (!q || hay.includes(q)) && (kind === "all" || item.kind === kind);
      });
      portalCatalogGrid.replaceChildren();
      if (!filtered.length) {
        addTextElement(portalCatalogGrid, "p", "empty-state", "No catalog items match your search.");
        return;
      }
      for (const item of filtered) {
        const card = document.createElement("article");
        card.className = "product-card";
        const head = document.createElement("div");
        head.className = "product-card-head";
        addTextElement(head, "span", "product-category", item.category);
        addTextElement(head, "span", "product-icon-pill", item.kind === "service" ? "SV" : "PR");
        addTextElement(card, "h3", "", item.name);
        addTextElement(card, "p", "", item.description);
        addTextElement(card, "p", "product-price", item.kind === "service" ? "Service · Request quote" : formatPrice(item));
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "button button-sm";
        btn.textContent = "Enquire About This";
        btn.addEventListener("click", () => {
          const tabBtn = document.querySelector('[data-customer-area] [data-tab-target="new-enquiry"]');
          tabBtn?.click();
          const sel = document.querySelector("#enquiry-product");
          if (sel) sel.value = item.slug;
          document.querySelector("#enquiry-message")?.focus();
        });
        card.append(head, btn);
        portalCatalogGrid.append(card);
      }
    };
    if (portalCatalogSearch && !portalCatalogSearch.dataset.bound) {
      portalCatalogSearch.dataset.bound = "1";
      portalCatalogSearch.addEventListener("input", renderPortalCatalog);
    }
    if (portalCatalogKind && !portalCatalogKind.dataset.bound) {
      portalCatalogKind.dataset.bound = "1";
      portalCatalogKind.addEventListener("change", renderPortalCatalog);
    }
    renderPortalCatalog();

    // Module 6: Downloads inside Customer Portal
    const portalDlGrid = document.querySelector("[data-portal-downloads-grid]");
    const portalDlSearch = document.querySelector("[data-portal-dl-search]");
    const renderPortalDownloads = () => {
      if (!portalDlGrid) return;
      const q = (portalDlSearch?.value || "").trim().toLowerCase();
      const filtered = portalDownloads.filter((d) => {
        const hay = `${d.name} ${d.category} ${d.description} ${d.file_type}`.toLowerCase();
        return !q || hay.includes(q);
      });
      portalDlGrid.replaceChildren();
      if (!filtered.length) {
        addTextElement(portalDlGrid, "p", "empty-state", "No downloadable documents are available yet.");
        return;
      }
      for (const doc of filtered) {
        const card = document.createElement("article");
        card.className = "product-card";
        const head = document.createElement("div");
        head.className = "product-card-head";
        addTextElement(head, "span", "product-category", doc.category);
        addTextElement(head, "span", "product-icon-pill", doc.file_type || "FILE");
        addTextElement(card, "h3", "", doc.name);
        addTextElement(card, "p", "", doc.description);
        addTextElement(card, "p", "enquiry-date", `${doc.file_type} · ${formatBytes(doc.file_size)}`);
        const dlBtn = document.createElement("button");
        dlBtn.type = "button";
        dlBtn.className = "button button-sm";
        dlBtn.textContent = "Download";
        dlBtn.addEventListener("click", () => {
          triggerSecureDownload(doc.id, dlBtn).catch((err) => showStatus(status, err.message, "error"));
        });
        card.append(head, dlBtn);
        portalDlGrid.append(card);
      }
    };
    if (portalDlSearch && !portalDlSearch.dataset.bound) {
      portalDlSearch.dataset.bound = "1";
      portalDlSearch.addEventListener("input", renderPortalDownloads);
    }
    renderPortalDownloads();

    showStatus(status, "", "");
  } catch (error) {
    showStatus(status, error.message, "error");
  }
}

function initializeEnquiryForm() {
  const form = document.querySelector("[data-enquiry-form]");
  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = form.querySelector(".form-status");
    const submit = form.querySelector('[type="submit"]');
    const values = Object.fromEntries(new FormData(form).entries());

    submit.disabled = true;
    showStatus(status, "Sending your enquiry…", "loading");
    try {
      const result = await apiRequest("/api/enquiries", {
        method: "POST",
        body: JSON.stringify(values),
      });
      form.reset();
      showStatus(status, result.message, "success");
      notifyToast(result.message, "success");
      await loadCustomerPortal();
    } catch (error) {
      showStatus(status, error.message, "error");
      notifyToast(error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });
}

function initializeProfileSettingsForm() {
  document.querySelectorAll("[data-profile-settings-form]").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const status = form.querySelector(".form-status");
      const submit = form.querySelector('[type="submit"]');
      const values = Object.fromEntries(new FormData(form).entries());

      clearAccountFieldErrors(form);
      submit.disabled = true;
      showStatus(status, "Saving account settings…", "loading");
      try {
        const result = await apiRequest("/api/profile", {
          method: "PATCH",
          body: JSON.stringify(values),
        });
        showStatus(status, result.message || "Profile settings saved.", "success");
        notifyToast(result.message || "Profile settings saved.", "success");
        if (result.profile?.full_name) {
          const adminAvatar = document.querySelector("[data-admin-avatar]");
          if (adminAvatar) adminAvatar.textContent = result.profile.full_name.trim().slice(0, 2).toUpperCase();
        }
        if (document.querySelector("[data-customer-area]")) {
          await loadCustomerPortal();
        }
      } catch (error) {
        applyAccountFieldErrors(form, error.fields);
        showStatus(status, error.message, "error");
        notifyToast(error.message, "error");
      } finally {
        submit.disabled = false;
      }
    });
  });
}

function initializeLogout() {
  document.querySelectorAll("[data-logout]").forEach((button) => {
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await apiRequest("/api/auth/logout", { method: "POST" });
        const target = window.location.pathname === "/admin.html" || window.location.pathname === "/admin-login.html"
          ? "/admin-login.html"
          : "/login.html";
        window.location.assign(target);
      } catch (error) {
        const status = document.querySelector("[data-portal-status], [data-admin-status]");
        showStatus(status, error.message, "error");
        button.disabled = false;
      }
    });
  });
}

let confirmCallback = null;
function openConfirmDialog(title, message, onConfirm, confirmLabel = "Confirm") {
  const modal = document.querySelector("#admin-confirm-modal");
  if (!modal) {
    onConfirm();
    return;
  }
  modal.querySelector("[data-confirm-title]").textContent = title;
  modal.querySelector("[data-confirm-message]").textContent = message;
  const okBtn = modal.querySelector("[data-confirm-accept]");
  if (okBtn) okBtn.textContent = confirmLabel;
  confirmCallback = onConfirm;
  if (typeof window.leoitOpenModal === "function") window.leoitOpenModal(modal);
  else modal.hidden = false;
}

function setupConfirmDialog() {
  const modal = document.querySelector("#admin-confirm-modal");
  if (!modal) return;
  const okBtn = modal.querySelector("[data-confirm-accept]");
  okBtn?.addEventListener("click", () => {
    const fn = confirmCallback;
    confirmCallback = null;
    if (typeof window.leoitCloseModal === "function") window.leoitCloseModal(modal);
    else modal.hidden = true;
    if (typeof fn === "function") fn();
  });
}

function csvCell(value) {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
}

function downloadCsvFile(filename, headers, rows) {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(","));
  }
  const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function renderBarListCard(title, subtitle, entries) {
  const card = document.createElement("div");
  card.className = "account-card";
  addTextElement(card, "h2", "", title);
  addTextElement(card, "p", "account-note", subtitle);
  if (!entries.length) {
    addTextElement(card, "p", "empty-state", "No database records yet for this metric.");
    return card;
  }
  const maxVal = Math.max(1, ...entries.map((e) => e.value));
  const list = document.createElement("div");
  list.className = "bar-list";
  for (const entry of entries) {
    const row = document.createElement("div");
    row.className = "bar-row";
    const meta = document.createElement("div");
    meta.className = "bar-meta";
    addTextElement(meta, "span", "", entry.label);
    addTextElement(meta, "strong", "", entry.display ?? String(entry.value));
    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.width = `${Math.max(4, Math.round((entry.value / maxVal) * 100))}%`;
    track.append(fill);
    row.append(meta, track);
    list.append(row);
  }
  card.append(list);
  return card;
}

function renderAdminMessages(result, container, { search = "", statusEl, onDeleted } = {}) {
  if (!container) return;
  container.replaceChildren();
  if (result.error) {
    addTextElement(container, "p", "empty-state", result.error);
    return;
  }
  if (result.readGrantRequired) {
    addTextElement(container, "p", "empty-state", result.notice || "Run the messages SELECT migration in Supabase to view contact form submissions here.");
    return;
  }
  const q = search.trim().toLowerCase();
  const messages = (result.messages || []).filter((m) => {
    const hay = `${m.name} ${m.email} ${m.phone} ${m.subject || ""} ${m.message}`.toLowerCase();
    return !q || hay.includes(q);
  });
  if (!messages.length) {
    addTextElement(container, "p", "empty-state", "No contact form messages match this view.");
    return;
  }
  for (const msg of messages) {
    const card = document.createElement("article");
    card.className = "enquiry-card";
    addTextElement(card, "h3", "", msg.subject ? `${msg.subject} — ${msg.name}` : `${msg.name} (${msg.email})`);
    addTextElement(card, "p", "account-note", `From: ${msg.name} · ${msg.email} · Phone: ${msg.phone}`);
    addTextElement(card, "p", "", msg.message);
    const created = new Date(msg.created_at);
    if (!Number.isNaN(created.getTime())) {
      addTextElement(card, "time", "enquiry-date", created.toLocaleString());
    }
    if (onDeleted) {
      const actions = document.createElement("div");
      actions.style.marginTop = "10px";
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "button button-danger button-sm";
      delBtn.textContent = "Delete message";
      delBtn.addEventListener("click", () => {
        openConfirmDialog(
          "Delete contact message?",
          `Delete the message from "${msg.name}" (${msg.email}) permanently?`,
          async () => {
            delBtn.disabled = true;
            try {
              await apiRequest(`/api/contact?id=${encodeURIComponent(msg.id)}`, { method: "DELETE" });
              const idx = result.messages.findIndex((x) => x.id === msg.id);
              if (idx >= 0) result.messages.splice(idx, 1);
              showStatus(statusEl, "Contact message deleted.", "success");
              notifyToast("Contact message deleted.", "success");
              onDeleted();
            } catch (error) {
              showStatus(statusEl, error.message, "error");
              notifyToast(error.message, "error");
              delBtn.disabled = false;
            }
          },
        );
      });
      actions.append(delBtn);
      card.append(actions);
    }
    container.append(card);
  }
}

function wireAutoSlug(form) {
  const nameInput = form?.querySelector('[name="name"]');
  const slugInput = form?.querySelector('[name="slug"]');
  if (!nameInput || !slugInput) return () => {};
  let edited = false;
  slugInput.addEventListener("input", () => { edited = slugInput.value.trim().length > 0; });
  nameInput.addEventListener("input", () => {
    if (edited) return;
    slugInput.value = nameInput.value
      .normalize("NFKD")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  });
  return () => { edited = false; };
}

function renderOverviewCharts(container, enquiries, catalogItems) {
  if (!container) return;
  container.replaceChildren();

  // Chart 1: Enquiry Status Distribution (SVG Donut)
  const statusCard = document.createElement("div");
  statusCard.className = "account-card";
  addTextElement(statusCard, "h2", "", "Enquiry Status Distribution");
  addTextElement(statusCard, "p", "account-note", "Live PostgreSQL enquiry status split.");
  const statusDefs = [
    { key: "new", label: "New", color: "#2563EB" },
    { key: "in_progress", label: "In Progress", color: "#F59E0B" },
    { key: "responded", label: "Responded", color: "#16A34A" },
    { key: "closed", label: "Closed", color: "#64748B" },
  ];
  const totalEnq = enquiries.length;
  const donutWrap = document.createElement("div");
  donutWrap.className = "donut-layout";

  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 120 120");
  svg.setAttribute("width", "124");
  svg.setAttribute("height", "124");
  svg.setAttribute("aria-label", "Enquiry status distribution chart");

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const baseCircle = document.createElementNS(ns, "circle");
  baseCircle.setAttribute("cx", "60");
  baseCircle.setAttribute("cy", "60");
  baseCircle.setAttribute("r", String(radius));
  baseCircle.setAttribute("fill", "none");
  baseCircle.setAttribute("stroke", "#E2E8F0");
  baseCircle.setAttribute("stroke-width", "14");
  svg.append(baseCircle);

  let offset = 0;
  if (totalEnq > 0) {
    for (const def of statusDefs) {
      const count = enquiries.filter((e) => e.status === def.key).length;
      if (!count) continue;
      const slice = (count / totalEnq) * circumference;
      const arc = document.createElementNS(ns, "circle");
      arc.setAttribute("cx", "60");
      arc.setAttribute("cy", "60");
      arc.setAttribute("r", String(radius));
      arc.setAttribute("fill", "none");
      arc.setAttribute("stroke", def.color);
      arc.setAttribute("stroke-width", "14");
      arc.setAttribute("stroke-dasharray", `${slice} ${circumference}`);
      arc.setAttribute("stroke-dashoffset", String(-offset));
      arc.setAttribute("transform", "rotate(-90 60 60)");
      svg.append(arc);
      offset += slice;
    }
  }
  const centerText = document.createElementNS(ns, "text");
  centerText.setAttribute("x", "60");
  centerText.setAttribute("y", "65");
  centerText.setAttribute("text-anchor", "middle");
  centerText.setAttribute("font-size", "18");
  centerText.setAttribute("font-weight", "800");
  centerText.setAttribute("fill", "#080D24");
  centerText.textContent = String(totalEnq);
  svg.append(centerText);

  const legend = document.createElement("div");
  legend.className = "donut-legend";
  for (const def of statusDefs) {
    const count = enquiries.filter((e) => e.status === def.key).length;
    const item = document.createElement("div");
    item.className = "legend-item";
    const lbl = document.createElement("span");
    lbl.className = "legend-label";
    const dot = document.createElement("span");
    dot.className = "legend-dot";
    dot.style.background = def.color;
    lbl.append(dot, document.createTextNode(def.label));
    addTextElement(item, "strong", "", String(count));
    item.prepend(lbl);
    legend.append(item);
  }
  donutWrap.append(svg, legend);
  statusCard.append(donutWrap);

  // Chart 2: Monthly Enquiry Trends (SVG Bar Chart from real created_at)
  const monthlyCard = document.createElement("div");
  monthlyCard.className = "account-card";
  addTextElement(monthlyCard, "h2", "", "Monthly Enquiry Trends");
  addTextElement(monthlyCard, "p", "account-note", "Real enquiry submissions grouped by month.");
  const monthBuckets = new Map();
  for (const e of enquiries) {
    const dt = new Date(e.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    monthBuckets.set(key, (monthBuckets.get(key) || 0) + 1);
  }
  const monthEntries = [...monthBuckets.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-6);
  if (!monthEntries.length) {
    addTextElement(monthlyCard, "p", "empty-state", "No enquiry trend data recorded in PostgreSQL yet.");
  } else {
    const wrap = document.createElement("div");
    wrap.className = "svg-chart-wrap";
    const chartSvg = document.createElementNS(ns, "svg");
    chartSvg.setAttribute("viewBox", "0 0 300 130");
    chartSvg.setAttribute("width", "100%");
    chartSvg.setAttribute("height", "130");
    chartSvg.setAttribute("aria-label", "Monthly enquiry trends bar chart");
    const maxCount = Math.max(1, ...monthEntries.map((x) => x[1]));
    const colW = Math.floor(260 / monthEntries.length);
    monthEntries.forEach(([month, val], idx) => {
      const barH = Math.max(12, Math.round((val / maxCount) * 80));
      const x = 24 + idx * colW + Math.max(4, Math.floor(colW * 0.2));
      const bw = Math.max(16, Math.floor(colW * 0.6));
      const y = 96 - barH;
      const rect = document.createElementNS(ns, "rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(bw));
      rect.setAttribute("height", String(barH));
      rect.setAttribute("rx", "5");
      rect.setAttribute("fill", "#2563EB");
      chartSvg.append(rect);

      const valTxt = document.createElementNS(ns, "text");
      valTxt.setAttribute("x", String(x + bw / 2));
      valTxt.setAttribute("y", String(y - 4));
      valTxt.setAttribute("text-anchor", "middle");
      valTxt.setAttribute("font-size", "10");
      valTxt.setAttribute("font-weight", "700");
      valTxt.setAttribute("fill", "#080D24");
      valTxt.textContent = String(val);
      chartSvg.append(valTxt);

      const lblTxt = document.createElementNS(ns, "text");
      lblTxt.setAttribute("x", String(x + bw / 2));
      lblTxt.setAttribute("y", "116");
      lblTxt.setAttribute("text-anchor", "middle");
      lblTxt.setAttribute("font-size", "9");
      lblTxt.setAttribute("fill", "#64748B");
      lblTxt.textContent = month.slice(2);
      chartSvg.append(lblTxt);
    });
    wrap.append(chartSvg);
    monthlyCard.append(wrap);
  }

  // Chart 3: Product Category Distribution
  const catMap = new Map();
  for (const item of catalogItems.filter((i) => i.kind === "product")) {
    catMap.set(item.category, (catMap.get(item.category) || 0) + 1);
  }
  const topCats = [...catMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([label, value]) => ({ label, value }));
  const catCard = renderBarListCard("Product Category Distribution", "Top industries across catalog_items.", topCats);

  container.append(statusCard, monthlyCard, catCard);
}

async function initializeAdmin() {
  const area = document.querySelector("[data-admin-area]");
  if (!area) return;

  const activateTab = setupSidebarNavigation("[data-admin-area]", "Admin Console");
  setupConfirmDialog();

  const status = document.querySelector("[data-admin-status]");
  const loadingEl = document.querySelector("[data-admin-loading]");
  const notifBtn = document.querySelector("[data-admin-notif-btn]");
  if (notifBtn && typeof activateTab === "function") {
    notifBtn.addEventListener("click", () => activateTab("enquiries"));
  }

  try {
    const session = await apiRequest("/api/auth/session?optional=1");
    if (loadingEl) loadingEl.hidden = true;
    if (!session.authenticated || !session.profile) {
      showStatus(status, "Authentication required. Redirecting to admin login…", "error");
      const login = document.querySelector("[data-admin-login]");
      if (login) login.hidden = false;
      window.location.replace("/admin-login.html");
      return;
    }
    if (session.profile.role !== "super_admin") {
      area.hidden = true;
      showStatus(status, "You do not have administrator permissions.", "error");
      const forbidden = document.querySelector("[data-admin-forbidden]");
      if (forbidden) forbidden.hidden = false;
      return;
    }

    area.hidden = false;
    document.querySelectorAll("[data-admin-email]").forEach((el) => {
      el.textContent = session.user.email;
    });
    const adminAvatar = document.querySelector("[data-admin-avatar]");
    if (adminAvatar) {
      adminAvatar.textContent = (session.profile.full_name || "SA").trim().slice(0, 2).toUpperCase();
    }
    fillProfileSettingsForm(document.querySelector("[data-profile-settings-form]"), session.profile);

    const [catalogRes, enquiriesRes, customersRes, messagesRes, downloadsRes, configRes] = await Promise.all([
      apiRequest("/api/catalog?all=1"),
      apiRequest("/api/enquiries"),
      apiRequest("/api/customers"),
      apiRequest("/api/contact").catch((err) => ({ messages: [], error: err.message })),
      apiRequest("/api/downloads?all=1").catch((err) => ({ downloads: [], error: err.message })),
      apiRequest("/api/config").catch(() => null),
    ]);

    const catalogItems = catalogRes.items || [];
    const enquiries = enquiriesRes.enquiries || [];
    const customers = customersRes.customers || [];
    const downloadItems = downloadsRes.downloads || [];

    const refreshDerivedViews = () => {
      const products = catalogItems.filter((i) => i.kind === "product");
      const activeProducts = products.filter((i) => i.is_active);
      const services = catalogItems.filter((i) => i.kind === "service");
      const customerAccounts = customers.filter((c) => c.role === "customer");
      const pending = enquiries.filter((e) => e.status === "new" || e.status === "in_progress");
      const completed = enquiries.filter((e) => e.status === "responded" || e.status === "closed");
      const dlHits = downloadItems.reduce((sum, d) => sum + (Number(d.download_count) || 0), 0);

      const map = {
        "total-products": products.length,
        "active-products": activeProducts.length,
        "total-services": services.length,
        "total-customers": customerAccounts.length,
        "total-enquiries": enquiries.length,
        "pending-enquiries": pending.length,
        "completed-enquiries": completed.length,
        "total-download-hits": dlHits,
      };
      for (const [key, val] of Object.entries(map)) {
        const el = document.querySelector(`[data-admin-stat="${key}"]`);
        if (el) el.textContent = String(val);
      }

      const notifCount = document.querySelector("[data-admin-notif-count]");
      if (notifCount) notifCount.textContent = String(pending.length);

      renderOverviewCharts(document.querySelector("[data-admin-overview-charts]"), enquiries, catalogItems);

      // Overview Recent Catalog & Download Activities
      const actEl = document.querySelector("[data-admin-recent-activities]");
      if (actEl) {
        actEl.replaceChildren();
        const activities = [
          ...catalogItems
            .filter((i) => i.updated_at)
            .map((i) => ({
              title: `${i.name} (${i.kind})`,
              detail: `${i.category} · ${i.is_active ? "Active" : "Hidden"}`,
              ts: i.updated_at,
            })),
          ...downloadItems.map((d) => ({
            title: `Document: ${d.name}`,
            detail: `${d.category} · ${d.download_count || 0} downloads`,
            ts: d.updated_at || d.created_at,
          })),
        ]
          .filter((a) => a.ts)
          .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime())
          .slice(0, 5);

        if (!activities.length) {
          addTextElement(actEl, "p", "empty-state", "No recent catalog or download changes recorded yet.");
        } else {
          for (const act of activities) {
            const row = document.createElement("div");
            row.className = "activity-item";
            const left = document.createElement("div");
            addTextElement(left, "strong", "", act.title);
            addTextElement(left, "span", "", act.detail);
            const dt = new Date(act.ts);
            const right = addTextElement(row, "time", "enquiry-date", Number.isNaN(dt.getTime()) ? "" : dt.toLocaleDateString());
            row.prepend(left);
            row.append(right);
            actEl.append(row);
          }
        }
      }

      // Overview Recent Enquiries
      const recentEnqEl = document.querySelector("[data-admin-recent-enquiries]");
      if (recentEnqEl) {
        recentEnqEl.replaceChildren();
        if (!enquiries.length) {
          addTextElement(recentEnqEl, "p", "empty-state", "No customer enquiries yet.");
        } else {
          for (const e of enquiries.slice(0, 4)) {
            const card = document.createElement("article");
            card.className = "enquiry-card";
            addTextElement(card, "h3", "", `${e.catalog_items?.name || e.catalog_slug} — ${e.profiles?.full_name || "Customer"}`);
            const pill = addTextElement(card, "span", "status-pill", e.status.replaceAll("_", " "));
            pill.dataset.status = e.status;
            addTextElement(card, "p", "", e.message);
            recentEnqEl.append(card);
          }
        }
      }

      // Overview Recent Contact Messages
      const recentMsgEl = document.querySelector("[data-admin-recent-messages]");
      if (recentMsgEl) {
        const recentCopy = { ...messagesRes, messages: (messagesRes.messages || []).slice(0, 4) };
        renderAdminMessages(recentCopy, recentMsgEl);
      }

      // Module 8: Reports
      const reportsGrid = document.querySelector("[data-admin-reports-grid]");
      if (reportsGrid) {
        reportsGrid.replaceChildren();
        const statusCounts = ["new", "in_progress", "responded", "closed"].map((st) => ({
          label: st.replaceAll("_", " "),
          value: enquiries.filter((e) => e.status === st).length,
        }));
        reportsGrid.append(renderBarListCard("Enquiry Status Report", "Live breakdown across all enquiry lifecycle stages.", statusCounts));

        const pricedProducts = products.filter((p) => p.price_amount !== null).length;
        const catalogReport = [
          { label: "Active Products", value: activeProducts.length },
          { label: "Hidden Products", value: products.length - activeProducts.length },
          { label: "Priced Products", value: pricedProducts },
          { label: "Quote-on-Request Products", value: products.length - pricedProducts },
          { label: "Active Services", value: services.filter((s) => s.is_active).length },
        ];
        reportsGrid.append(renderBarListCard("Catalog Inventory & Pricing Report", "Distribution of products, pricing modes, and services.", catalogReport));

        const dlByCat = DOWNLOAD_CATEGORIES.map((cat) => ({
          label: cat,
          value: downloadItems.filter((d) => d.category === cat).length,
        })).filter((x) => x.value > 0);
        reportsGrid.append(renderBarListCard("Downloads Repository Report", "Uploaded documents grouped by resource category.", dlByCat));

        const custRoles = [
          { label: "Customer Accounts", value: customerAccounts.length },
          { label: "Super-Admin Accounts", value: customers.filter((c) => c.role === "super_admin").length },
        ];
        reportsGrid.append(renderBarListCard("Account Roles Summary", "Registered accounts segmented by PostgreSQL role.", custRoles));
      }

      // Module 9: Analytics
      const analyticsGrid = document.querySelector("[data-admin-analytics-grid]");
      if (analyticsGrid) {
        analyticsGrid.replaceChildren();

        const enqBySlug = new Map();
        for (const e of enquiries) {
          const label = e.catalog_items?.name || e.catalog_slug;
          enqBySlug.set(label, (enqBySlug.get(label) || 0) + 1);
        }
        const topEnquired = [...enqBySlug.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(([label, value]) => ({ label, value }));
        analyticsGrid.append(renderBarListCard("Top Enquired Products & Services", "Ranked by real enquiries stored in PostgreSQL.", topEnquired));

        const topDownloads = [...downloadItems]
          .sort((a, b) => (b.download_count || 0) - (a.download_count || 0))
          .slice(0, 6)
          .map((d) => ({ label: d.name, value: d.download_count || 0 }));
        analyticsGrid.append(renderBarListCard("Most Downloaded Resources", "Ranked by verified signed-URL downloads.", topDownloads));

        const countryMap = new Map();
        for (const c of customers) {
          const country = c.country || "Unspecified";
          countryMap.set(country, (countryMap.get(country) || 0) + 1);
        }
        const byCountry = [...countryMap.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(([label, value]) => ({ label, value }));
        analyticsGrid.append(renderBarListCard("Customer Geographic Distribution", "Registered profiles grouped by country.", byCountry));

        const totalEnq = enquiries.length;
        const resolutionPct = totalEnq ? Math.round((completed.length / totalEnq) * 100) : 0;
        const perfEntries = totalEnq ? [
          { label: "Completion Rate", value: resolutionPct, display: `${resolutionPct}% (${completed.length}/${totalEnq})` },
          { label: "Pending Queue", value: pending.length, display: `${pending.length} open` },
        ] : [];
        analyticsGrid.append(renderBarListCard("Enquiry Resolution Performance", "Real completion rate from enquiry statuses.", perfEntries));
      }
    };
    refreshDerivedViews();

    // Collapsible Create Form Toggles (Product & Service Management)
    const setupCollapsibleCreate = ({ toggleSel, cancelSel, cardSel, formSel, resetSlug }) => {
      const toggleBtn = document.querySelector(toggleSel);
      const card = document.querySelector(cardSel);
      const form = document.querySelector(formSel);
      const cancelBtns = [...document.querySelectorAll(cancelSel)];
      if (!toggleBtn || !card || !form) return () => {};

      const close = () => {
        card.hidden = true;
        toggleBtn.setAttribute("aria-expanded", "false");
        form.reset();
        const formStatus = form.querySelector(".form-status");
        if (formStatus) showStatus(formStatus, "", "");
        if (typeof resetSlug === "function") resetSlug();
      };
      const open = () => {
        card.hidden = false;
        toggleBtn.setAttribute("aria-expanded", "true");
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
        form.querySelector("input, textarea, select")?.focus();
      };
      toggleBtn.addEventListener("click", () => (card.hidden ? open() : close()));
      cancelBtns.forEach((btn) => btn.addEventListener("click", close));
      return close;
    };

    const syncCategoryOptions = (selectEl, items) => {
      if (!selectEl) return;
      const current = selectEl.value || "all";
      const cats = [...new Set(items.map((i) => i.category).filter(Boolean))].sort();
      selectEl.replaceChildren(new Option(`All categories (${cats.length})`, "all"));
      for (const c of cats) selectEl.append(new Option(c, c));
      selectEl.value = cats.includes(current) ? current : "all";
    };

    const archiveCatalogItem = async (item, { onDone }) => {
      showStatus(status, `Archiving ${item.name}…`, "loading");
      const res = await apiRequest(`/api/catalog?slug=${encodeURIComponent(item.slug)}&archive=1`, { method: "DELETE" });
      if (res.item) Object.assign(item, res.item);
      else item.is_active = false;
      refreshDerivedViews();
      onDone();
      showStatus(status, res.message || `Archived ${item.name}.`, "success");
      notifyToast(`Archived ${item.name} (preserved history).`, "success");
    };

    // Module 2: Product Management (Collapsible Create + Full CRUD)
    const prodTbody = document.querySelector("[data-admin-products-tbody]");
    const prodSearch = document.querySelector("[data-admin-prod-search]");
    const prodCatFilter = document.querySelector("[data-admin-prod-category]");
    const prodStatusFilter = document.querySelector("[data-admin-prod-status]");
    const prodPagination = document.querySelector("[data-admin-products-pagination]");
    let prodPage = 1;
    const PROD_PAGE_SIZE = 10;

    const renderProductsTable = () => {
      if (!prodTbody) return;
      const products = catalogItems.filter((i) => i.kind === "product");
      syncCategoryOptions(prodCatFilter, products);
      const q = (prodSearch?.value || "").trim().toLowerCase();
      const cat = prodCatFilter?.value || "all";
      const act = prodStatusFilter?.value || "all";
      const filtered = products.filter((item) => {
        const mQ = !q || item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q) || item.slug.toLowerCase().includes(q);
        const mC = cat === "all" || item.category === cat;
        const mA = act === "all" || (act === "active" ? item.is_active : !item.is_active);
        return mQ && mC && mA;
      });

      const totalPages = Math.max(1, Math.ceil(filtered.length / PROD_PAGE_SIZE));
      if (prodPage > totalPages) prodPage = totalPages;
      const start = (prodPage - 1) * PROD_PAGE_SIZE;
      const pageItems = filtered.slice(start, start + PROD_PAGE_SIZE);

      prodTbody.replaceChildren();
      if (!pageItems.length) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 7;
        td.textContent = "No products match the current filters.";
        tr.append(td);
        prodTbody.append(tr);
      }

      for (const item of pageItems) {
        const tr = document.createElement("tr");

        const tdName = document.createElement("td");
        const nameWrap = document.createElement("div");
        nameWrap.className = "table-item-cell";
        if (isSafeImageUrl(item.image_url)) {
          const thumb = document.createElement("img");
          thumb.className = "table-thumb";
          thumb.src = item.image_url;
          thumb.alt = "";
          nameWrap.append(thumb);
        }
        const nameMeta = document.createElement("div");
        addTextElement(nameMeta, "strong", "", item.name);
        addTextElement(nameMeta, "div", "enquiry-date", item.slug);
        nameWrap.append(nameMeta);
        tdName.append(nameWrap);

        const tdCat = document.createElement("td");
        addTextElement(tdCat, "span", "product-category", item.category);

        const tdPrice = document.createElement("td");
        const priceInput = document.createElement("input");
        priceInput.type = "number";
        priceInput.min = "0";
        priceInput.step = "0.01";
        priceInput.value = item.price_amount === null ? "" : String(item.price_amount);
        priceInput.placeholder = "Quote";
        priceInput.style.maxWidth = "115px";
        priceInput.setAttribute("aria-label", `Price for ${item.name}`);
        tdPrice.append(priceInput);

        const tdCurrency = document.createElement("td");
        const currSelect = document.createElement("select");
        currSelect.setAttribute("aria-label", `Currency for ${item.name}`);
        for (const c of ["INR", "USD", "EUR", "GBP"]) currSelect.append(new Option(c, c));
        currSelect.value = item.currency || "INR";
        tdCurrency.append(currSelect);

        const tdActive = document.createElement("td");
        const activeLabel = document.createElement("label");
        activeLabel.className = "active-toggle";
        const activeBox = document.createElement("input");
        activeBox.type = "checkbox";
        activeBox.checked = Boolean(item.is_active);
        activeBox.setAttribute("aria-label", `Active visibility for ${item.name}`);
        const activeSpan = addTextElement(activeLabel, "span", "status-pill", item.is_active ? "Active" : "Inactive");
        activeSpan.dataset.status = item.is_active ? "active" : "hidden";
        activeBox.addEventListener("change", () => {
          activeSpan.textContent = activeBox.checked ? "Active" : "Inactive";
          activeSpan.dataset.status = activeBox.checked ? "active" : "hidden";
        });
        activeLabel.append(activeBox, activeSpan);
        tdActive.append(activeLabel);

        const tdDate = document.createElement("td");
        tdDate.className = "enquiry-date";
        tdDate.textContent = formatCatalogDate(item.created_at || item.updated_at);

        const tdAction = document.createElement("td");
        tdAction.style.whiteSpace = "nowrap";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "button button-outline button-sm";
        editBtn.textContent = "Edit";
        editBtn.style.marginRight = "6px";
        editBtn.addEventListener("click", () => {
          const editModal = document.querySelector("#admin-edit-product-modal");
          const editForm = editModal?.querySelector("[data-admin-edit-product-form]");
          if (!editModal || !editForm) return;
          editForm.querySelector('[name="original_slug"]').value = item.slug;
          editForm.querySelector('[name="slug"]').value = item.slug;
          editForm.querySelector('[name="name"]').value = item.name;
          editForm.querySelector('[name="category"]').value = item.category;
          editForm.querySelector('[name="price_amount"]').value = item.price_amount === null ? "" : String(item.price_amount);
          editForm.querySelector('[name="currency"]').value = item.currency || "INR";
          editForm.querySelector('[name="is_active"]').value = String(Boolean(item.is_active));
          editForm.querySelector('[name="image_url"]').value = item.image_url || "";
          editForm.querySelector('[name="short_description"]').value = item.short_description || "";
          editForm.querySelector('[name="description"]').value = item.description;
          if (typeof window.leoitOpenModal === "function") window.leoitOpenModal(editModal);
          else editModal.hidden = false;
        });

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "button button-sm";
        saveBtn.textContent = "Save";
        saveBtn.style.marginRight = "6px";
        saveBtn.addEventListener("click", () => {
          const rawPrice = priceInput.value.trim();
          let priceAmount = null;
          if (rawPrice !== "") {
            priceAmount = Number(rawPrice);
            if (!Number.isFinite(priceAmount) || priceAmount < 0) {
              showStatus(status, `Enter a valid non-negative price for ${item.name}.`, "error");
              priceInput.focus();
              return;
            }
          }
          const payload = {
            slug: item.slug,
            price_amount: priceAmount,
            currency: currSelect.value,
            is_active: activeBox.checked,
          };

          const performSave = async () => {
            saveBtn.disabled = true;
            showStatus(status, `Saving ${item.name}…`, "loading");
            try {
              const res = await apiRequest("/api/catalog", { method: "PATCH", body: JSON.stringify(payload) });
              Object.assign(item, res.item);
              refreshDerivedViews();
              renderProductsTable();
              showStatus(status, `Saved updates for ${item.name}.`, "success");
              notifyToast(`Saved ${item.name}.`, "success");
            } catch (error) {
              showStatus(status, error.message, "error");
              notifyToast(error.message, "error");
            } finally {
              saveBtn.disabled = false;
            }
          };

          if (item.is_active && !activeBox.checked) {
            openConfirmDialog("Deactivate product?", `Deactivating "${item.name}" hides it from the public website. Continue?`, performSave, "Deactivate");
          } else {
            performSave();
          }
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "button button-danger button-sm";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", () => {
          openConfirmDialog(
            "Delete product?",
            `Are you sure you want to delete "${item.name}" (${item.slug})? Linked enquiries will be protected automatically.`,
            async () => {
              delBtn.disabled = true;
              try {
                await apiRequest(`/api/catalog?slug=${encodeURIComponent(item.slug)}`, { method: "DELETE" });
                const idx = catalogItems.findIndex((i) => i.slug === item.slug);
                if (idx >= 0) catalogItems.splice(idx, 1);
                refreshDerivedViews();
                renderProductsTable();
                showStatus(status, `Deleted ${item.name}.`, "success");
                notifyToast(`Deleted ${item.name}.`, "success");
              } catch (error) {
                delBtn.disabled = false;
                if (error.canArchive) {
                  openConfirmDialog(
                    "Archive instead of deleting?",
                    `"${item.name}" has linked customer enquiries or profiles. Archive (deactivate) it now so historical records stay intact?`,
                    () => archiveCatalogItem(item, { onDone: renderProductsTable }).catch((e) => showStatus(status, e.message, "error")),
                    "Archive Product",
                  );
                } else {
                  showStatus(status, error.message, "error");
                  notifyToast(error.message, "error");
                }
              }
            },
            "Confirm Delete",
          );
        });

        tdAction.append(editBtn, saveBtn, delBtn);
        tr.append(tdName, tdCat, tdPrice, tdCurrency, tdActive, tdDate, tdAction);
        prodTbody.append(tr);
      }

      if (prodPagination) {
        prodPagination.replaceChildren();
        if (filtered.length > PROD_PAGE_SIZE) {
          addTextElement(prodPagination, "span", "pagination-info", `Page ${prodPage} of ${totalPages} (${filtered.length} products)`);
          const prev = document.createElement("button");
          prev.type = "button";
          prev.className = "button button-outline button-sm";
          prev.textContent = "Previous";
          prev.disabled = prodPage <= 1;
          prev.addEventListener("click", () => { prodPage -= 1; renderProductsTable(); });

          const next = document.createElement("button");
          next.type = "button";
          next.className = "button button-outline button-sm";
          next.textContent = "Next";
          next.disabled = prodPage >= totalPages;
          next.addEventListener("click", () => { prodPage += 1; renderProductsTable(); });
          prodPagination.append(prev, next);
        }
      }
    };
    prodSearch?.addEventListener("input", () => { prodPage = 1; renderProductsTable(); });
    prodCatFilter?.addEventListener("change", () => { prodPage = 1; renderProductsTable(); });
    prodStatusFilter?.addEventListener("change", () => { prodPage = 1; renderProductsTable(); });
    renderProductsTable();

    // Module 3: Service Management (Collapsible Create + Full CRUD + Pagination)
    const svcTbody = document.querySelector("[data-admin-services-tbody]");
    const svcSearch = document.querySelector("[data-admin-svc-search]");
    const svcCatFilter = document.querySelector("[data-admin-svc-category]");
    const svcStatusFilter = document.querySelector("[data-admin-svc-status]");
    const svcPagination = document.querySelector("[data-admin-services-pagination]");
    let svcPage = 1;
    const SVC_PAGE_SIZE = 10;

    const renderServicesTable = () => {
      if (!svcTbody) return;
      const allServices = catalogItems.filter((i) => i.kind === "service");
      syncCategoryOptions(svcCatFilter, allServices);
      const q = (svcSearch?.value || "").trim().toLowerCase();
      const cat = svcCatFilter?.value || "all";
      const act = svcStatusFilter?.value || "all";
      const filtered = allServices.filter((item) => {
        const mQ = !q || item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q) || item.slug.toLowerCase().includes(q);
        const mC = cat === "all" || item.category === cat;
        const mA = act === "all" || (act === "active" ? item.is_active : !item.is_active);
        return mQ && mC && mA;
      });
      const totalPages = Math.max(1, Math.ceil(filtered.length / SVC_PAGE_SIZE));
      if (svcPage > totalPages) svcPage = totalPages;
      const start = (svcPage - 1) * SVC_PAGE_SIZE;
      const pageItems = filtered.slice(start, start + SVC_PAGE_SIZE);

      svcTbody.replaceChildren();
      if (!pageItems.length) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 6;
        td.textContent = "No services match the current filters.";
        tr.append(td);
        svcTbody.append(tr);
      }

      for (const svc of pageItems) {
        const tr = document.createElement("tr");

        const tdName = document.createElement("td");
        const nameWrap = document.createElement("div");
        nameWrap.className = "table-item-cell";
        if (isSafeImageUrl(svc.image_url)) {
          const thumb = document.createElement("img");
          thumb.className = "table-thumb";
          thumb.src = svc.image_url;
          thumb.alt = "";
          nameWrap.append(thumb);
        }
        const nameMeta = document.createElement("div");
        addTextElement(nameMeta, "strong", "", svc.name);
        addTextElement(nameMeta, "div", "enquiry-date", svc.slug);
        nameWrap.append(nameMeta);
        tdName.append(nameWrap);

        const tdCat = document.createElement("td");
        addTextElement(tdCat, "span", "product-category", svc.category);

        const tdDesc = document.createElement("td");
        tdDesc.textContent = (svc.short_description || svc.description).slice(0, 120);

        const tdActive = document.createElement("td");
        const activeLabel = document.createElement("label");
        activeLabel.className = "active-toggle";
        const activeBox = document.createElement("input");
        activeBox.type = "checkbox";
        activeBox.checked = Boolean(svc.is_active);
        activeBox.setAttribute("aria-label", `Active visibility for ${svc.name}`);
        const pill = addTextElement(activeLabel, "span", "status-pill", svc.is_active ? "Active" : "Inactive");
        pill.dataset.status = svc.is_active ? "active" : "hidden";
        activeBox.addEventListener("change", () => {
          pill.textContent = activeBox.checked ? "Active" : "Inactive";
          pill.dataset.status = activeBox.checked ? "active" : "hidden";
        });
        activeLabel.append(activeBox, pill);
        tdActive.append(activeLabel);

        const tdDate = document.createElement("td");
        tdDate.className = "enquiry-date";
        tdDate.textContent = formatCatalogDate(svc.created_at || svc.updated_at);

        const tdAction = document.createElement("td");
        tdAction.style.whiteSpace = "nowrap";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "button button-outline button-sm";
        editBtn.textContent = "Edit";
        editBtn.style.marginRight = "6px";
        editBtn.addEventListener("click", () => {
          const editModal = document.querySelector("#admin-edit-service-modal");
          const editForm = editModal?.querySelector("[data-admin-edit-service-form]");
          if (!editModal || !editForm) return;
          editForm.querySelector('[name="original_slug"]').value = svc.slug;
          editForm.querySelector('[name="slug"]').value = svc.slug;
          editForm.querySelector('[name="name"]').value = svc.name;
          editForm.querySelector('[name="category"]').value = svc.category;
          editForm.querySelector('[name="is_active"]').value = String(Boolean(svc.is_active));
          editForm.querySelector('[name="image_url"]').value = svc.image_url || "";
          editForm.querySelector('[name="short_description"]').value = svc.short_description || "";
          editForm.querySelector('[name="description"]').value = svc.description;
          editForm.querySelector('[name="features"]').value = Array.isArray(svc.features) ? svc.features.join("\n") : "";
          if (typeof window.leoitOpenModal === "function") window.leoitOpenModal(editModal);
          else editModal.hidden = false;
        });

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "button button-sm";
        saveBtn.textContent = "Save";
        saveBtn.style.marginRight = "6px";
        saveBtn.addEventListener("click", () => {
          const nextActive = activeBox.checked;
          const performSave = async () => {
            saveBtn.disabled = true;
            try {
              const res = await apiRequest("/api/catalog", {
                method: "PATCH",
                body: JSON.stringify({ slug: svc.slug, is_active: nextActive }),
              });
              Object.assign(svc, res.item);
              refreshDerivedViews();
              renderServicesTable();
              showStatus(status, `Saved ${svc.name} visibility.`, "success");
              notifyToast(`Service ${svc.is_active ? "activated" : "deactivated"}.`, "success");
            } catch (error) {
              showStatus(status, error.message, "error");
              notifyToast(error.message, "error");
            } finally {
              saveBtn.disabled = false;
            }
          };
          if (svc.is_active && !nextActive) {
            openConfirmDialog("Deactivate service?", `Deactivating "${svc.name}" hides it from the public Services page. Continue?`, performSave, "Deactivate");
          } else {
            performSave();
          }
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "button button-danger button-sm";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", () => {
          openConfirmDialog(
            "Delete service?",
            `Are you sure you want to delete "${svc.name}" (${svc.slug})? Linked enquiries will be protected automatically.`,
            async () => {
              delBtn.disabled = true;
              try {
                await apiRequest(`/api/catalog?slug=${encodeURIComponent(svc.slug)}`, { method: "DELETE" });
                const idx = catalogItems.findIndex((i) => i.slug === svc.slug);
                if (idx >= 0) catalogItems.splice(idx, 1);
                refreshDerivedViews();
                renderServicesTable();
                showStatus(status, `Deleted ${svc.name}.`, "success");
                notifyToast(`Deleted ${svc.name}.`, "success");
              } catch (error) {
                delBtn.disabled = false;
                if (error.canArchive) {
                  openConfirmDialog(
                    "Archive instead of deleting?",
                    `"${svc.name}" has linked customer enquiries or profiles. Archive (deactivate) it now so historical records stay intact?`,
                    () => archiveCatalogItem(svc, { onDone: renderServicesTable }).catch((e) => showStatus(status, e.message, "error")),
                    "Archive Service",
                  );
                } else {
                  showStatus(status, error.message, "error");
                  notifyToast(error.message, "error");
                }
              }
            },
            "Confirm Delete",
          );
        });

        tdAction.append(editBtn, saveBtn, delBtn);
        tr.append(tdName, tdCat, tdDesc, tdActive, tdDate, tdAction);
        svcTbody.append(tr);
      }

      if (svcPagination) {
        svcPagination.replaceChildren();
        if (filtered.length > SVC_PAGE_SIZE) {
          addTextElement(svcPagination, "span", "pagination-info", `Page ${svcPage} of ${totalPages} (${filtered.length} services)`);
          const prev = document.createElement("button");
          prev.type = "button";
          prev.className = "button button-outline button-sm";
          prev.textContent = "Previous";
          prev.disabled = svcPage <= 1;
          prev.addEventListener("click", () => { svcPage -= 1; renderServicesTable(); });
          const next = document.createElement("button");
          next.type = "button";
          next.className = "button button-outline button-sm";
          next.textContent = "Next";
          next.disabled = svcPage >= totalPages;
          next.addEventListener("click", () => { svcPage += 1; renderServicesTable(); });
          svcPagination.append(prev, next);
        }
      }
    };
    svcSearch?.addEventListener("input", () => { svcPage = 1; renderServicesTable(); });
    svcCatFilter?.addEventListener("change", () => { svcPage = 1; renderServicesTable(); });
    svcStatusFilter?.addEventListener("change", () => { svcPage = 1; renderServicesTable(); });
    renderServicesTable();

    // Product Edit Modal handler (Full fields + safe slug rename)
    const prodEditModal = document.querySelector("#admin-edit-product-modal");
    const prodEditForm = prodEditModal?.querySelector("[data-admin-edit-product-form]");
    if (prodEditForm && prodEditModal) {
      prodEditForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const fd = new FormData(prodEditForm);
        const originalSlug = String(fd.get("original_slug") || "").trim();
        const priceRaw = String(fd.get("price_amount") || "").trim();
        let priceAmount = null;
        if (priceRaw !== "") {
          priceAmount = Number(priceRaw);
          if (!Number.isFinite(priceAmount) || priceAmount < 0) {
            showStatus(status, "Enter a valid non-negative price, or leave blank for Quote.", "error");
            return;
          }
        }
        const payload = {
          original_slug: originalSlug,
          slug: String(fd.get("slug") || "").trim().toLowerCase(),
          name: String(fd.get("name") || "").trim(),
          category: String(fd.get("category") || "").trim(),
          price_amount: priceAmount,
          currency: String(fd.get("currency") || "INR"),
          is_active: String(fd.get("is_active")) === "true",
          image_url: String(fd.get("image_url") || "").trim() || null,
          short_description: String(fd.get("short_description") || "").trim() || null,
          description: String(fd.get("description") || "").trim(),
        };
        const btn = prodEditForm.querySelector('[type="submit"]');
        btn.disabled = true;
        showStatus(status, `Updating ${payload.name}…`, "loading");
        try {
          const res = await apiRequest("/api/catalog", { method: "PATCH", body: JSON.stringify(payload) });
          const target = catalogItems.find((i) => i.slug === originalSlug);
          if (target && res.item) Object.assign(target, res.item);
          refreshDerivedViews();
          renderProductsTable();
          if (typeof window.leoitCloseModal === "function") window.leoitCloseModal(prodEditModal);
          else prodEditModal.hidden = true;
          showStatus(status, `Updated ${res.item.name}.`, "success");
          notifyToast(`Updated ${res.item.name}.`, "success");
        } catch (error) {
          showStatus(status, error.message, "error");
          notifyToast(error.message, "error");
        } finally {
          btn.disabled = false;
        }
      });
    }

    // Service Edit Modal handler (Full fields + features + safe slug rename)
    const svcEditModal = document.querySelector("#admin-edit-service-modal");
    const svcEditForm = svcEditModal?.querySelector("[data-admin-edit-service-form]");
    if (svcEditForm && svcEditModal) {
      svcEditForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const fd = new FormData(svcEditForm);
        const originalSlug = String(fd.get("original_slug") || "").trim();
        const featuresList = String(fd.get("features") || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        const payload = {
          original_slug: originalSlug,
          slug: String(fd.get("slug") || "").trim().toLowerCase(),
          name: String(fd.get("name") || "").trim(),
          category: String(fd.get("category") || "").trim(),
          is_active: String(fd.get("is_active")) === "true",
          image_url: String(fd.get("image_url") || "").trim() || null,
          short_description: String(fd.get("short_description") || "").trim() || null,
          description: String(fd.get("description") || "").trim(),
          features: featuresList,
        };
        const btn = svcEditForm.querySelector('[type="submit"]');
        btn.disabled = true;
        showStatus(status, `Updating ${payload.name}…`, "loading");
        try {
          const res = await apiRequest("/api/catalog", { method: "PATCH", body: JSON.stringify(payload) });
          const target = catalogItems.find((i) => i.slug === originalSlug);
          if (target && res.item) Object.assign(target, res.item);
          refreshDerivedViews();
          renderServicesTable();
          if (typeof window.leoitCloseModal === "function") window.leoitCloseModal(svcEditModal);
          else svcEditModal.hidden = true;
          showStatus(status, `Updated ${res.item.name}.`, "success");
          notifyToast(`Updated ${res.item.name}.`, "success");
        } catch (error) {
          showStatus(status, error.message, "error");
          notifyToast(error.message, "error");
        } finally {
          btn.disabled = false;
        }
      });
    }

    // Collapsible Create Product & Create Service Forms
    for (const cfg of [
      {
        toggleSel: "[data-toggle-create-product]",
        cancelSel: "[data-cancel-create-product]",
        cardSel: "[data-create-product-card]",
        formSel: "[data-admin-create-product]",
      },
      {
        toggleSel: "[data-toggle-create-service]",
        cancelSel: "[data-cancel-create-service]",
        cardSel: "[data-create-service-card]",
        formSel: "[data-admin-create-service]",
      },
    ]) {
      const form = document.querySelector(cfg.formSel);
      if (!form) continue;
      const resetSlug = wireAutoSlug(form);
      const closeCard = setupCollapsibleCreate({ ...cfg, resetSlug });
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const formStatus = form.querySelector(".form-status");
        const formData = new FormData(form);
        const kind = String(formData.get("kind") || "product");
        const priceRaw = String(formData.get("price_amount") || "").trim();
        let priceAmount = null;
        if (kind === "product" && priceRaw !== "") {
          priceAmount = Number(priceRaw);
          if (!Number.isFinite(priceAmount) || priceAmount < 0) {
            showStatus(formStatus, "Enter a valid non-negative price, or leave blank for Request a Quote.", "error");
            return;
          }
        }
        const featuresRaw = String(formData.get("features") || "");
        const payload = {
          slug: String(formData.get("slug") || "").trim().toLowerCase(),
          name: String(formData.get("name") || "").trim(),
          kind,
          category: String(formData.get("category") || "").trim(),
          short_description: String(formData.get("short_description") || "").trim() || null,
          description: String(formData.get("description") || "").trim(),
          image_url: String(formData.get("image_url") || "").trim() || null,
          price_amount: priceAmount,
          currency: String(formData.get("currency") || "INR"),
          is_active: String(formData.get("is_active") ?? "true") === "true",
          ...(kind === "service"
            ? { features: featuresRaw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean) }
            : {}),
        };
        const btn = form.querySelector('[type="submit"]');
        btn.disabled = true;
        showStatus(formStatus, `Saving ${kind}…`, "loading");
        showStatus(status, `Saving ${kind}…`, "loading");
        try {
          const created = await apiRequest("/api/catalog", { method: "POST", body: JSON.stringify(payload) });
          catalogItems.unshift(created.item);
          refreshDerivedViews();
          renderProductsTable();
          renderServicesTable();
          closeCard();
          showStatus(status, `Added ${created.item.name} to catalog.`, "success");
          notifyToast(`Added ${created.item.name}.`, "success");
        } catch (error) {
          showStatus(formStatus, error.message, "error");
          showStatus(status, error.message, "error");
          notifyToast(error.message, "error");
        } finally {
          btn.disabled = false;
        }
      });
    }

    // Module 6: Enquiry Management (CRUD)
    const enqTbody = document.querySelector("[data-admin-enquiries-tbody]");
    const enqSearch = document.querySelector("[data-admin-enquiry-search]");
    const enqFilter = document.querySelector("[data-admin-enquiry-status]");
    const renderEnquiriesTable = () => {
      if (!enqTbody) return;
      const q = (enqSearch?.value || "").trim().toLowerCase();
      const st = enqFilter?.value || "all";
      const filtered = enquiries.filter((e) => {
        const hay = `${e.catalog_items?.name || e.catalog_slug} ${e.profiles?.full_name || ""} ${e.profiles?.company || ""} ${e.message}`.toLowerCase();
        return (!q || hay.includes(q)) && (st === "all" || e.status === st);
      });
      enqTbody.replaceChildren();
      if (!filtered.length) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 5;
        td.textContent = "No enquiries match this view.";
        tr.append(td);
        enqTbody.append(tr);
        return;
      }

      for (const enquiry of filtered) {
        const tr = document.createElement("tr");
        const tdCust = document.createElement("td");
        addTextElement(tdCust, "strong", "", enquiry.profiles?.full_name || "Customer");
        addTextElement(tdCust, "div", "enquiry-date", [enquiry.profiles?.company, enquiry.profiles?.phone].filter(Boolean).join(" · "));

        const tdItem = document.createElement("td");
        addTextElement(tdItem, "strong", "", enquiry.catalog_items?.name || enquiry.catalog_slug);
        const dt = new Date(enquiry.created_at);
        if (!Number.isNaN(dt.getTime())) addTextElement(tdItem, "div", "enquiry-date", dt.toLocaleString());

        const tdMsg = document.createElement("td");
        tdMsg.textContent = enquiry.message;

        const tdStatus = document.createElement("td");
        const select = document.createElement("select");
        select.setAttribute("aria-label", "Enquiry status");
        for (const opt of ["new", "in_progress", "responded", "closed"]) {
          select.append(new Option(opt.replaceAll("_", " "), opt));
        }
        select.value = enquiry.status;
        tdStatus.append(select);

        const tdBtn = document.createElement("td");
        tdBtn.style.whiteSpace = "nowrap";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "button button-sm";
        btn.textContent = "Update";
        btn.style.marginRight = "6px";
        btn.addEventListener("click", async () => {
          btn.disabled = true;
          showStatus(status, "Updating enquiry status…", "loading");
          try {
            const res = await apiRequest("/api/enquiries", {
              method: "PATCH",
              body: JSON.stringify({ id: enquiry.id, status: select.value }),
            });
            enquiry.status = res.enquiry.status;
            refreshDerivedViews();
            showStatus(status, "Enquiry status updated.", "success");
            notifyToast("Enquiry status updated.", "success");
          } catch (error) {
            showStatus(status, error.message, "error");
            notifyToast(error.message, "error");
          } finally {
            btn.disabled = false;
          }
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "button button-danger button-sm";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", () => {
          openConfirmDialog("Delete enquiry?", `Remove this enquiry from ${enquiry.profiles?.full_name || "Customer"} permanently?`, async () => {
            delBtn.disabled = true;
            try {
              await apiRequest(`/api/enquiries?id=${encodeURIComponent(enquiry.id)}`, { method: "DELETE" });
              const idx = enquiries.findIndex((e) => e.id === enquiry.id);
              if (idx >= 0) enquiries.splice(idx, 1);
              refreshDerivedViews();
              renderEnquiriesTable();
              showStatus(status, "Enquiry deleted.", "success");
              notifyToast("Enquiry deleted.", "success");
            } catch (error) {
              showStatus(status, error.message, "error");
              notifyToast(error.message, "error");
              delBtn.disabled = false;
            }
          });
        });

        tdBtn.append(btn, delBtn);
        tr.append(tdCust, tdItem, tdMsg, tdStatus, tdBtn);
        enqTbody.append(tr);
      }
    };
    enqSearch?.addEventListener("input", renderEnquiriesTable);
    enqFilter?.addEventListener("change", renderEnquiriesTable);
    renderEnquiriesTable();

    // Module 5: Customer Management (Full CRUD)
    const custTbody = document.querySelector("[data-admin-customers-tbody]");
    const custSearch = document.querySelector("[data-admin-customer-search]");
    const custRoleFilter = document.querySelector("[data-admin-customer-role]");
    const custEditModal = document.querySelector("#admin-edit-customer-modal");
    const custEditForm = custEditModal?.querySelector("[data-admin-edit-customer-form]");

    const renderCustomersTable = () => {
      if (!custTbody) return;
      const q = (custSearch?.value || "").trim().toLowerCase();
      const rFilter = custRoleFilter?.value || "all";
      const filtered = customers.filter((c) => {
        const hay = `${c.full_name} ${c.email || ""} ${c.company} ${c.city} ${c.country} ${c.primary_interest_slug}`.toLowerCase();
        return (!q || hay.includes(q)) && (rFilter === "all" || c.role === rFilter);
      });
      custTbody.replaceChildren();
      if (!filtered.length) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 6;
        td.textContent = "No registered accounts match your search.";
        tr.append(td);
        custTbody.append(tr);
        return;
      }
      for (const c of filtered) {
        const tr = document.createElement("tr");
        const tdName = document.createElement("td");
        addTextElement(tdName, "strong", "", c.full_name);
        addTextElement(tdName, "div", "enquiry-date", [c.email, c.phone].filter(Boolean).join(" · "));

        const tdCompany = document.createElement("td");
        addTextElement(tdCompany, "div", "", c.company);
        addTextElement(tdCompany, "div", "enquiry-date", c.primary_interest_slug);

        const tdLoc = document.createElement("td");
        tdLoc.textContent = [c.city, c.state, c.country].filter(Boolean).join(", ");

        const tdCount = document.createElement("td");
        tdCount.textContent = String(c.enquiry_count ?? 0);

        const tdRole = document.createElement("td");
        const pill = addTextElement(tdRole, "span", "status-pill", c.role.replaceAll("_", " "));
        pill.dataset.status = c.role === "super_admin" ? "active" : "new";

        const tdActions = document.createElement("td");
        tdActions.style.whiteSpace = "nowrap";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "button button-outline button-sm";
        editBtn.textContent = "Edit";
        editBtn.style.marginRight = "6px";
        editBtn.addEventListener("click", () => {
          if (!custEditModal || !custEditForm) return;
          custEditForm.querySelector('[name="id"]').value = c.id;
          custEditForm.querySelector('[name="full_name"]').value = c.full_name;
          custEditForm.querySelector('[name="phone"]').value = c.phone;
          custEditForm.querySelector('[name="company"]').value = c.company;
          custEditForm.querySelector('[name="role"]').value = c.role;
          custEditForm.querySelector('[name="city"]').value = c.city;
          custEditForm.querySelector('[name="country"]').value = c.country;
          if (typeof window.leoitOpenModal === "function") window.leoitOpenModal(custEditModal);
          else custEditModal.hidden = false;
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "button button-danger button-sm";
        delBtn.textContent = "Delete";
        delBtn.disabled = c.id === session.user.id;
        delBtn.addEventListener("click", () => {
          openConfirmDialog(
            "Delete customer account?",
            `This deletes "${c.full_name}" (${c.email || c.id}) and their enquiries permanently. Continue?`,
            async () => {
              delBtn.disabled = true;
              try {
                await apiRequest(`/api/customers?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
                const idx = customers.findIndex((x) => x.id === c.id);
                if (idx >= 0) customers.splice(idx, 1);
                refreshDerivedViews();
                renderCustomersTable();
                showStatus(status, `Deleted customer ${c.full_name}.`, "success");
                notifyToast("Customer account deleted.", "success");
              } catch (error) {
                showStatus(status, error.message, "error");
                notifyToast(error.message, "error");
                delBtn.disabled = false;
              }
            },
          );
        });

        tdActions.append(editBtn, delBtn);
        tr.append(tdName, tdCompany, tdLoc, tdCount, tdRole, tdActions);
        custTbody.append(tr);
      }
    };
    custSearch?.addEventListener("input", renderCustomersTable);
    custRoleFilter?.addEventListener("change", renderCustomersTable);
    renderCustomersTable();

    if (custEditForm && custEditModal) {
      custEditForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const fd = new FormData(custEditForm);
        const id = String(fd.get("id") || "");
        const payload = {
          id,
          full_name: String(fd.get("full_name") || "").trim(),
          phone: String(fd.get("phone") || "").trim(),
          company: String(fd.get("company") || "").trim(),
          role: String(fd.get("role") || "customer"),
          city: String(fd.get("city") || "").trim(),
          country: String(fd.get("country") || "").trim(),
        };
        const btn = custEditForm.querySelector('[type="submit"]');
        btn.disabled = true;
        showStatus(status, "Saving customer changes…", "loading");
        try {
          const res = await apiRequest("/api/customers", { method: "PATCH", body: JSON.stringify(payload) });
          const target = customers.find((x) => x.id === id);
          if (target && res.customer) Object.assign(target, res.customer);
          refreshDerivedViews();
          renderCustomersTable();
          if (typeof window.leoitCloseModal === "function") window.leoitCloseModal(custEditModal);
          else custEditModal.hidden = true;
          showStatus(status, "Customer record updated.", "success");
          notifyToast("Customer updated.", "success");
        } catch (error) {
          showStatus(status, error.message, "error");
          notifyToast(error.message, "error");
        } finally {
          btn.disabled = false;
        }
      });
    }

    // Module 7: Contact Messages (Read, Search, Delete)
    const msgSearch = document.querySelector("[data-admin-message-search]");
    const msgContainer = document.querySelector("[data-admin-messages]");
    const refreshMessagesList = () => {
      renderAdminMessages(messagesRes, msgContainer, {
        search: msgSearch?.value || "",
        statusEl: status,
        onDeleted: () => {
          refreshDerivedViews();
          refreshMessagesList();
        },
      });
    };
    msgSearch?.addEventListener("input", refreshMessagesList);
    refreshMessagesList();

    // Module 8: CSV Exports
    document.querySelectorAll("[data-export-csv]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const type = btn.dataset.exportCsv;
        if (type === "catalog") {
          downloadCsvFile(
            "leoit-catalog.csv",
            ["Slug", "Name", "Type", "Category", "Price", "Currency", "Active"],
            catalogItems.map((i) => [i.slug, i.name, i.kind, i.category, i.price_amount ?? "Quote", i.currency, i.is_active]),
          );
        } else if (type === "enquiries") {
          downloadCsvFile(
            "leoit-enquiries.csv",
            ["ID", "Customer", "Company", "Catalog Item", "Status", "Message", "Created At"],
            enquiries.map((e) => [e.id, e.profiles?.full_name || "", e.profiles?.company || "", e.catalog_items?.name || e.catalog_slug, e.status, e.message, e.created_at]),
          );
        } else if (type === "customers") {
          downloadCsvFile(
            "leoit-customers.csv",
            ["ID", "Full Name", "Email", "Phone", "Company", "City", "Country", "Role", "Enquiries", "Created At"],
            customers.map((c) => [c.id, c.full_name, c.email || "", c.phone, c.company, c.city, c.country, c.role, c.enquiry_count ?? 0, c.created_at]),
          );
        } else if (type === "downloads") {
          downloadCsvFile(
            "leoit-downloads.csv",
            ["ID", "Name", "Category", "File Name", "File Type", "Size Bytes", "Status", "Downloads", "Created At"],
            downloadItems.map((d) => [d.id, d.name, d.category, d.file_name, d.file_type, d.file_size, d.status, d.download_count, d.created_at]),
          );
        }
        notifyToast(`Exported ${type} CSV.`, "success");
      });
    });

    // Module 10: Public Business Config Overview in Settings
    const cfgSummary = document.querySelector("[data-admin-config-summary]");
    if (cfgSummary && configRes) {
      const pairs = [
        ["Brand Name", configRes.brandName],
        ["Public Phone", configRes.phone],
        ["WhatsApp", configRes.whatsapp],
        ["Public Email", configRes.email],
        ["Office Hours", configRes.hours],
        ["LinkedIn", configRes.social?.linkedin || "—"],
      ];
      cfgSummary.replaceChildren();
      for (const [k, v] of pairs) {
        const row = document.createElement("div");
        row.className = "profile-field";
        addTextElement(row, "span", "profile-label", k);
        addTextElement(row, "strong", "profile-value", v || "—");
        cfgSummary.append(row);
      }
    }

    // Module 4: Downloads Management Module
    const dlTbody = document.querySelector("[data-admin-downloads-tbody]");
    const dlSearch = document.querySelector("[data-admin-dl-search]");
    const dlCategoryFilter = document.querySelector("[data-admin-dl-category]");
    const dlStatusFilter = document.querySelector("[data-admin-dl-status]");
    const dlUploadForm = document.querySelector("[data-admin-upload-download]");
    const dlEditModal = document.querySelector("#admin-edit-download-modal");
    const dlEditForm = dlEditModal?.querySelector("[data-admin-edit-download-form]");

    const updateDownloadStats = () => {
      const total = downloadItems.length;
      const active = downloadItems.filter((d) => d.status === "active").length;
      const inactive = downloadItems.filter((d) => d.status !== "active").length;
      const hits = downloadItems.reduce((sum, d) => sum + (Number(d.download_count) || 0), 0);
      const map = { total, active, inactive, hits };
      for (const [k, v] of Object.entries(map)) {
        const el = document.querySelector(`[data-dl-stat="${k}"]`);
        if (el) el.textContent = String(v);
      }
    };
    updateDownloadStats();

    const renderDownloadsTable = () => {
      if (!dlTbody) return;
      dlTbody.replaceChildren();
      if (downloadsRes.error || downloadsRes.migrationRequired) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 6;
        td.textContent = downloadsRes.error || downloadsRes.notice || "Downloads migration required.";
        tr.append(td);
        dlTbody.append(tr);
        return;
      }

      const q = (dlSearch?.value || "").trim().toLowerCase();
      const cat = dlCategoryFilter?.value || "all";
      const st = dlStatusFilter?.value || "all";
      const filtered = downloadItems.filter((doc) => {
        const hay = `${doc.name} ${doc.category} ${doc.description} ${doc.file_name}`.toLowerCase();
        return (!q || hay.includes(q)) && (cat === "all" || doc.category === cat) && (st === "all" || doc.status === st);
      });

      if (!filtered.length) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 6;
        td.textContent = "No documents match the current filters.";
        tr.append(td);
        dlTbody.append(tr);
        return;
      }

      for (const doc of filtered) {
        const tr = document.createElement("tr");

        const tdDoc = document.createElement("td");
        addTextElement(tdDoc, "strong", "", doc.name);
        addTextElement(tdDoc, "div", "enquiry-date", doc.description);

        const tdCat = document.createElement("td");
        addTextElement(tdCat, "span", "product-category", doc.category);

        const tdMeta = document.createElement("td");
        addTextElement(tdMeta, "strong", "", `${doc.file_type} · ${formatBytes(doc.file_size)}`);
        const dt = new Date(doc.created_at);
        if (!Number.isNaN(dt.getTime())) addTextElement(tdMeta, "div", "enquiry-date", dt.toLocaleDateString());

        const tdHits = document.createElement("td");
        addTextElement(tdHits, "strong", "", String(doc.download_count || 0));
        if (doc.last_downloaded_at) {
          addTextElement(tdHits, "div", "enquiry-date", `Last: ${new Date(doc.last_downloaded_at).toLocaleDateString()}`);
        }

        const tdStatus = document.createElement("td");
        const pill = addTextElement(tdStatus, "span", "status-pill", doc.status);
        pill.dataset.status = doc.status === "active" ? "active" : "hidden";

        const tdActions = document.createElement("td");
        tdActions.style.whiteSpace = "nowrap";

        const dlBtn = document.createElement("button");
        dlBtn.type = "button";
        dlBtn.className = "button button-outline button-sm";
        dlBtn.textContent = "Download";
        dlBtn.style.marginRight = "6px";
        dlBtn.addEventListener("click", () => {
          triggerSecureDownload(doc.id, dlBtn).catch((err) => showStatus(status, err.message, "error"));
        });

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "button button-outline button-sm";
        editBtn.textContent = "Edit";
        editBtn.style.marginRight = "6px";
        editBtn.addEventListener("click", () => {
          if (!dlEditModal || !dlEditForm) return;
          dlEditForm.querySelector('[name="id"]').value = doc.id;
          dlEditForm.querySelector('[name="name"]').value = doc.name;
          dlEditForm.querySelector('[name="category"]').value = doc.category;
          dlEditForm.querySelector('[name="status"]').value = doc.status;
          dlEditForm.querySelector('[name="description"]').value = doc.description;
          if (typeof window.leoitOpenModal === "function") window.leoitOpenModal(dlEditModal);
          else dlEditModal.hidden = false;
        });

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "button button-sm";
        toggleBtn.textContent = doc.status === "active" ? "Deactivate" : "Activate";
        toggleBtn.style.marginRight = "6px";
        toggleBtn.addEventListener("click", async () => {
          const nextStatus = doc.status === "active" ? "inactive" : "active";
          toggleBtn.disabled = true;
          try {
            const res = await apiRequest("/api/downloads", {
              method: "PATCH",
              body: JSON.stringify({ id: doc.id, status: nextStatus }),
            });
            doc.status = res.download.status;
            updateDownloadStats();
            refreshDerivedViews();
            renderDownloadsTable();
            showStatus(status, `Updated "${doc.name}" to ${doc.status}.`, "success");
            notifyToast(`Document ${doc.status}.`, "success");
          } catch (error) {
            showStatus(status, error.message, "error");
            notifyToast(error.message, "error");
          } finally {
            toggleBtn.disabled = false;
          }
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "button button-danger button-sm";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", () => {
          openConfirmDialog(
            "Delete document permanently?",
            `This removes "${doc.name}" (${doc.file_name}) from both the database and Supabase Storage. Continue?`,
            async () => {
              delBtn.disabled = true;
              showStatus(status, `Deleting ${doc.name}…`, "loading");
              try {
                await apiRequest(`/api/downloads?id=${encodeURIComponent(doc.id)}`, { method: "DELETE" });
                const idx = downloadItems.findIndex((d) => d.id === doc.id);
                if (idx >= 0) downloadItems.splice(idx, 1);
                updateDownloadStats();
                refreshDerivedViews();
                renderDownloadsTable();
                showStatus(status, `Deleted "${doc.name}".`, "success");
                notifyToast("Document deleted.", "success");
              } catch (error) {
                showStatus(status, error.message, "error");
                notifyToast(error.message, "error");
              } finally {
                delBtn.disabled = false;
              }
            },
          );
        });

        tdActions.append(dlBtn, editBtn, toggleBtn, delBtn);
        tr.append(tdDoc, tdCat, tdMeta, tdHits, tdStatus, tdActions);
        dlTbody.append(tr);
      }
    };

    dlSearch?.addEventListener("input", renderDownloadsTable);
    dlCategoryFilter?.addEventListener("change", renderDownloadsTable);
    dlStatusFilter?.addEventListener("change", renderDownloadsTable);
    renderDownloadsTable();

    if (dlUploadForm) {
      dlUploadForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const fileInput = dlUploadForm.querySelector('[name="file"]');
        const file = fileInput?.files?.[0];
        if (!file) {
          showStatus(status, "Select a file to upload.", "error");
          return;
        }
        if (file.size > 4 * 1024 * 1024) {
          showStatus(status, "File exceeds the 4 MB upload limit.", "error");
          notifyToast("File exceeds the 4 MB limit.", "error");
          return;
        }

        const btn = dlUploadForm.querySelector('[type="submit"]');
        btn.disabled = true;
        showStatus(status, `Uploading ${file.name} to Supabase Storage…`, "loading");
        try {
          const response = await fetch("/api/downloads", {
            method: "POST",
            credentials: "same-origin",
            body: new FormData(dlUploadForm),
          });
          let res;
          try {
            res = await response.json();
          } catch {
            res = { error: "The server returned an unreadable response. Please try again." };
          }
          if (!response.ok) throw new Error(res.error || "Upload failed.");
          downloadItems.unshift(res.download);
          updateDownloadStats();
          refreshDerivedViews();
          renderDownloadsTable();
          dlUploadForm.reset();
          showStatus(status, res.message || "Document uploaded.", "success");
          notifyToast("Document uploaded.", "success");
        } catch (error) {
          showStatus(status, error.message, "error");
          notifyToast(error.message, "error");
        } finally {
          btn.disabled = false;
        }
      });
    }

    if (dlEditForm && dlEditModal) {
      dlEditForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const fd = new FormData(dlEditForm);
        const id = String(fd.get("id") || "");
        const payload = {
          id,
          name: String(fd.get("name") || "").trim(),
          category: String(fd.get("category") || ""),
          status: String(fd.get("status") || "active"),
          description: String(fd.get("description") || "").trim(),
        };
        const btn = dlEditForm.querySelector('[type="submit"]');
        btn.disabled = true;
        showStatus(status, "Saving document updates…", "loading");
        try {
          const res = await apiRequest("/api/downloads", { method: "PATCH", body: JSON.stringify(payload) });
          const target = downloadItems.find((d) => d.id === id);
          if (target && res.download) Object.assign(target, res.download);
          updateDownloadStats();
          refreshDerivedViews();
          renderDownloadsTable();
          if (typeof window.leoitCloseModal === "function") window.leoitCloseModal(dlEditModal);
          else dlEditModal.hidden = true;
          showStatus(status, "Document updated.", "success");
          notifyToast("Document updated.", "success");
        } catch (error) {
          showStatus(status, error.message, "error");
          notifyToast(error.message, "error");
        } finally {
          btn.disabled = false;
        }
      });
    }

    showStatus(status, "Admin workspace ready.", "success");
  } catch (error) {
    showStatus(status, error.message, "error");
  }
}

const DOWNLOAD_CATEGORIES = [
  "Company Profile",
  "Product Brochures",
  "Service Brochures",
  "Software Downloads",
  "User Manuals",
  "Technical Documentation",
  "Product Guides",
];

function formatBytes(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return "0 B";
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

async function triggerSecureDownload(id, button) {
  if (button) button.disabled = true;
  try {
    const res = await apiRequest(`/api/downloads?download=${encodeURIComponent(id)}&format=json`);
    if (!res.url) throw new Error("Download link unavailable.");
    const anchor = document.createElement("a");
    anchor.href = res.url;
    anchor.download = res.file_name || "download";
    anchor.rel = "noopener noreferrer";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    notifyToast(`Downloading ${res.file_name || "document"}…`, "success");
  } catch (error) {
    notifyToast(error.message, "error");
    throw error;
  } finally {
    if (button) button.disabled = false;
  }
}

async function initializePublicDownloads() {
  const root = document.querySelector("[data-downloads-catalog]");
  if (!root) return;

  const grid = root.querySelector("[data-downloads-grid]");
  const filtersWrap = root.querySelector("[data-downloads-filters]");
  const searchInput = root.querySelector("[data-downloads-search]");
  const statusEl = root.querySelector("[data-downloads-status]");
  const emptyEl = root.querySelector("[data-downloads-empty]");

  showStatus(statusEl, "Loading documents…", "loading");
  try {
    const result = await apiRequest("/api/downloads");
    const items = result.downloads || [];
    let activeCategory = "All";
    let searchQuery = "";

    const renderFilters = () => {
      if (!filtersWrap) return;
      filtersWrap.replaceChildren();
      for (const cat of ["All", ...DOWNLOAD_CATEGORIES]) {
        const count = cat === "All" ? items.length : items.filter((d) => d.category === cat).length;
        const btn = document.createElement("button");
        btn.type = "button";
        const active = activeCategory === cat;
        btn.className = `filter-pill${active ? " is-active" : ""}`;
        btn.setAttribute("aria-pressed", String(active));
        btn.textContent = `${cat} (${count})`;
        btn.addEventListener("click", () => {
          activeCategory = cat;
          renderFilters();
          renderGrid();
        });
        filtersWrap.append(btn);
      }
    };

    const renderGrid = () => {
      grid.replaceChildren();
      const filtered = items.filter((doc) => {
        const mCat = activeCategory === "All" || doc.category === activeCategory;
        const hay = `${doc.name} ${doc.category} ${doc.description} ${doc.file_type}`.toLowerCase();
        const mQ = !searchQuery || hay.includes(searchQuery);
        return mCat && mQ;
      });

      if (emptyEl) emptyEl.hidden = filtered.length > 0;
      for (const doc of filtered) {
        const card = document.createElement("article");
        card.className = "product-card";

        const head = document.createElement("div");
        head.className = "product-card-head";
        addTextElement(head, "span", "product-category", doc.category);
        addTextElement(head, "span", "product-icon-pill", doc.file_type || "FILE");

        addTextElement(card, "h3", "", doc.name);
        addTextElement(card, "p", "", doc.description);

        const dateStr = doc.created_at && !Number.isNaN(new Date(doc.created_at).getTime())
          ? new Date(doc.created_at).toLocaleDateString()
          : "—";
        addTextElement(
          card,
          "p",
          "enquiry-date",
          `${doc.file_type} · ${formatBytes(doc.file_size)} · Uploaded ${dateStr}`,
        );

        const actions = document.createElement("div");
        actions.className = "product-card-actions";
        const dlBtn = document.createElement("button");
        dlBtn.type = "button";
        dlBtn.className = "button button-sm";
        dlBtn.textContent = "Download";
        dlBtn.addEventListener("click", () => {
          triggerSecureDownload(doc.id, dlBtn).catch((err) => showStatus(statusEl, err.message, "error"));
        });
        actions.append(dlBtn);
        card.append(head, actions);
        grid.append(card);
      }
    };

    searchInput?.addEventListener("input", () => {
      searchQuery = searchInput.value.trim().toLowerCase();
      renderGrid();
    });

    renderFilters();
    renderGrid();
    if (result.migrationRequired) {
      showStatus(statusEl, result.notice || "Downloads database migration pending.", "error");
    } else if (!items.length) {
      showStatus(statusEl, "No documents have been published yet.", "");
    } else {
      showStatus(statusEl, `${items.length} downloadable document${items.length === 1 ? "" : "s"} available.`, "success");
    }
  } catch (error) {
    grid?.replaceChildren();
    showStatus(statusEl, `Unable to load downloads: ${error.message}`, "error");
    notifyToast(error.message, "error");
  }
}

initializeDynamicCatalogViews();
initializePublicDownloads();
initializeCatalogSelects();
initializeRegistration();
initializeLogin();
initializeAdminLogin();
loadCustomerPortal();
initializeEnquiryForm();
initializeProfileSettingsForm();
initializeLogout();
initializeAdmin();
