const menuToggle = document.querySelector(".menu-toggle");
const mainNav = document.querySelector(".main-nav");
const siteHeader = document.querySelector(".site-header");
const modal = document.querySelector("#schedule-modal");
const toTop = document.querySelector(".to-top");
const previousFocus = { element: null };

function ensureToastStack() {
  let stack = document.querySelector(".toast-stack");
  if (!stack) {
    stack = document.createElement("div");
    stack.className = "toast-stack";
    stack.setAttribute("aria-live", "polite");
    document.body.append(stack);
  }
  return stack;
}

window.leoitToast = function leoitToast(message, state = "info") {
  if (!message) return;
  const stack = ensureToastStack();
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.dataset.state = state;
  toast.textContent = message;
  stack.append(toast);
  window.setTimeout(() => {
    toast.remove();
  }, 4200);
};

function applySiteConfig(config) {
  if (!config || typeof config !== "object") return;
  const phone = config.phone || "";
  const phoneHref = phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : "";
  const email = config.email || "";
  const whatsapp = String(config.whatsapp || "").replace(/\D/g, "");
  const hours = config.hours || "";
  const social = config.social || {};

  document.querySelectorAll("[data-config-phone]").forEach((el) => {
    if (el.dataset.configHrefOnly === undefined) {
      const prefix = el.dataset.configPrefix || "";
      el.textContent = `${prefix}${phone}`;
    }
    if (el.tagName === "A" && phoneHref) el.setAttribute("href", phoneHref);
  });

  document.querySelectorAll("[data-config-email]").forEach((el) => {
    const prefix = el.dataset.configPrefix || "";
    el.textContent = `${prefix}${email}`;
    if (el.tagName === "A" && email) el.setAttribute("href", `mailto:${email}`);
  });

  document.querySelectorAll("[data-config-hours]").forEach((el) => {
    if (hours) el.textContent = hours;
  });

  document.querySelectorAll("[data-config-whatsapp]").forEach((el) => {
    if (whatsapp) el.setAttribute("href", `https://wa.me/${whatsapp}`);
  });

  if (social.linkedin) {
    document.querySelectorAll("[data-config-linkedin]").forEach((el) => el.setAttribute("href", social.linkedin));
  }
  if (social.instagram) {
    document.querySelectorAll("[data-config-instagram]").forEach((el) => el.setAttribute("href", social.instagram));
  }
  if (social.facebook) {
    document.querySelectorAll("[data-config-facebook]").forEach((el) => el.setAttribute("href", social.facebook));
  }
}

if (window.LEOIT_CONFIG) applySiteConfig(window.LEOIT_CONFIG);
fetch("/api/config")
  .then((res) => (res.ok ? res.json() : null))
  .then((cfg) => {
    if (cfg) applySiteConfig(cfg);
  })
  .catch(() => {});

if (siteHeader) {
  const syncScrollHeader = () => {
    siteHeader.classList.toggle("is-scrolled", window.scrollY > 36);
  };
  syncScrollHeader();
  window.addEventListener("scroll", syncScrollHeader, { passive: true });
}

document.querySelectorAll("[data-current-year]").forEach((element) => {
  element.textContent = new Date().getFullYear();
});

const contactMessage = document.querySelector("#contact-message");
const contactSubject = document.querySelector("#contact-subject");
const productName = new URLSearchParams(window.location.search).get("product")?.trim();
if (productName && productName.length <= 100) {
  if (contactSubject && !contactSubject.value) {
    contactSubject.value = `Enquiry: ${productName}`;
  }
  if (contactMessage && !contactMessage.value) {
    contactMessage.value = `I'm interested in ${productName}. Please share pricing, timeline, and next steps.`;
  }
}

if (menuToggle && mainNav) {
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    mainNav.classList.toggle("is-open", !isOpen);
  });

  mainNav.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      menuToggle.setAttribute("aria-expanded", "false");
      mainNav.classList.remove("is-open");
    }
  });
}

function openModal(targetModal = modal) {
  if (!targetModal) return;
  previousFocus.element = document.activeElement;
  targetModal.hidden = false;
  document.body.classList.add("modal-open");
  (targetModal.querySelector("input, button, a") || targetModal).focus();
}

function closeModal(targetModal = modal) {
  if (!targetModal) return;
  targetModal.hidden = true;
  document.body.classList.remove("modal-open");
  previousFocus.element?.focus();
}

window.leoitOpenModal = openModal;
window.leoitCloseModal = closeModal;

document.querySelectorAll("[data-open-schedule]").forEach((button) => {
  button.addEventListener("click", () => openModal(modal));
});

document.querySelectorAll(".modal").forEach((m) => {
  m.querySelectorAll("[data-close-modal]").forEach((element) => {
    element.addEventListener("click", () => closeModal(m));
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  const openDialog = [...document.querySelectorAll(".modal")].find((m) => !m.hidden);
  if (openDialog) closeModal(openDialog);
});

if (toTop) {
  window.addEventListener("scroll", () => {
    toTop.classList.toggle("is-visible", window.scrollY > 420);
  }, { passive: true });

  toTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

document.querySelectorAll("[data-password-toggle]").forEach((toggle) => {
  toggle.addEventListener("click", () => {
    const input = toggle.closest(".password-wrap")?.querySelector("input");
    if (!input) return;
    const revealing = input.type === "password";
    input.type = revealing ? "text" : "password";
    toggle.setAttribute("aria-pressed", String(revealing));
    toggle.textContent = revealing ? "Hide" : "Show";
  });
});

const revealElements = [...document.querySelectorAll(".reveal")];
if (revealElements.length) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion || typeof IntersectionObserver !== "function") {
    revealElements.forEach((el) => el.classList.add("is-revealed"));
  } else {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-revealed");
          observer.unobserve(entry.target);
        }
      }
    }, { threshold: 0.08 });
    revealElements.forEach((el) => observer.observe(el));
  }
}

function clearFormFieldErrors(form) {
  form.querySelectorAll("[aria-invalid]").forEach((input) => {
    input.removeAttribute("aria-invalid");
  });
  form.querySelectorAll(".field-error").forEach((note) => note.remove());
}

function applyFormFieldErrors(form, fields) {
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

let lastSubmittedSignature = "";
let lastSubmittedAt = 0;

document.querySelectorAll("form[data-contact-form]").forEach((form) => {
  form.addEventListener("input", (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.hasAttribute("aria-invalid")) {
      target.removeAttribute("aria-invalid");
      target.closest(".field")?.querySelector(".field-error")?.remove();
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = form.querySelector('button[type="submit"]');
    const status = form.querySelector(".form-status");
    const data = Object.fromEntries(new FormData(form).entries());

    const signature = JSON.stringify(data);
    if (signature === lastSubmittedSignature && Date.now() - lastSubmittedAt < 10000) {
      status.textContent = "This message was already submitted moments ago.";
      status.dataset.state = "info";
      window.leoitToast("Already submitted — please wait before sending the exact same message.", "info");
      return;
    }

    clearFormFieldErrors(form);
    submitButton.disabled = true;
    status.textContent = "Sending your message…";
    status.dataset.state = "loading";
    status.setAttribute("role", "status");

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: signature,
      });
      let result;
      try {
        result = await response.json();
      } catch {
        result = { error: "The server returned an unreadable response. Please try again." };
      }

      if (!response.ok) {
        applyFormFieldErrors(form, result.fields);
        throw new Error(result.error || "We couldn't send your message. Please try again.");
      }

      lastSubmittedSignature = signature;
      lastSubmittedAt = Date.now();
      status.textContent = result.message || "Thanks! Your message has been received.";
      status.dataset.state = "success";
      window.leoitToast(status.textContent, "success");
      form.reset();
    } catch (error) {
      status.textContent = error.message || "A connection error occurred. Please try again.";
      status.dataset.state = "error";
      window.leoitToast(status.textContent, "error");
    } finally {
      submitButton.disabled = false;
    }
  });
});
