/* window.Broker — спільна поведінка для стартової сторінки й трьох варіантів.
   Мова, i18n, плейсхолдери, прапорці, ціна, валідація, заглушка відправки, акордеон,
   FAQ JSON-LD і плаваючий перемикач варіантів (Shadow DOM).
   Без модулів і збірки: працює з file://. Контракт — interfaces.md. */
(function (window) {
  "use strict";

  var SITE = window.SITE;
  var document = window.document;
  var LANGS = ["ua", "ru"];
  var HTML_LANG = { ua: "uk", ru: "ru" };
  var KEY_LANG = "broker.lang";
  var KEY_PH = "broker.ph"; // "on" — значення-припущення червоні; інакше виглядають як звичайний текст
  var FILE_EXT = ["pdf", "xls", "xlsx", "csv", "jpg", "jpeg", "png", "heic", "webp"];
  var FILE_MIME = /^(application\/pdf|application\/vnd\.ms-excel|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|text\/csv|image\/(jpeg|png|heic|heif|webp))$/;
  var PH_RE = /\[[^\[\]]+\]/g;
  // Атрибути, з яких маркер [дужок] знімається (на сторінці значення без дужок, посилання робочі).
  var PH_ATTRS = ["href", "placeholder", "aria-label", "aria-valuetext", "title", "alt", "value", "content"];

  // ---------- сховище (може бути недоступне: приватний режим, file:// у деяких браузерах) ----------
  function store(key, value) {
    try {
      if (value === undefined) return window.localStorage ? window.localStorage.getItem(key) : null;
      if (window.localStorage) window.localStorage.setItem(key, value);
    } catch (e) { /* немає сховища — працюємо без запам'ятовування */ }
    return null;
  }
  function queryParam(name) {
    var search = (window.location && window.location.search) || "";
    var m = search.match(new RegExp("[?&]" + name + "=([^&#]*)"));
    return m ? decodeURIComponent(m[1]) : null;
  }

  // ---------- мова ----------
  function detectLang() {
    var q = queryParam("lang");
    if (LANGS.indexOf(q) >= 0) { store(KEY_LANG, q); return q; }
    var s = store(KEY_LANG);
    return LANGS.indexOf(s) >= 0 ? s : "ua";
  }

  function resolve(obj, path) {
    var parts = String(path).split(".");
    for (var i = 0; i < parts.length; i++) {
      if (obj == null) return undefined;
      obj = obj[parts[i]];
    }
    return obj;
  }

  // ---------- прапорці ----------
  function loadFlags() {
    var flags = {};
    var k;
    for (k in SITE.flags) flags[k] = SITE.flags[k];
    return flags;
  }

  var langCbs = [];
  var flagCbs = [];

  var Broker = {
    lang: "ua",
    c: null,
    flags: null,

    t: function (path) {
      var v = resolve(Broker.c, path);
      if (v === undefined) {
        if (window.console) window.console.warn("[Broker.t] немає тексту: " + path);
        return "[" + path + "]";
      }
      return v;
    },

    setLang: function (lang) {
      if (LANGS.indexOf(lang) < 0) return;
      Broker.lang = lang;
      Broker.c = SITE.content[lang];
      store(KEY_LANG, lang);
      if (!document || !document.querySelectorAll) return;
      updateUrlLang(lang);
      applyMeta();
      Broker.applyI18n(document);
      langCbs.forEach(function (cb) { try { cb(lang); } catch (e) { window.console && window.console.error(e); } });
      applyFlags();
      Broker.markPlaceholders(document.body);
      Broker.faqJsonLd();
      syncLangButtons();
      syncPhToggle();
    },
    onLang: function (cb) { langCbs.push(cb); },

    applyI18n: function (root) {
      root = root || document;
      each(root, "[data-i18n]", function (el) {
        var v = Broker.t(el.getAttribute("data-i18n"));
        el.textContent = typeof v === "string" ? v : String(v);
      });
      each(root, "[data-i18n-attr]", function (el) {
        el.getAttribute("data-i18n-attr").split(";").forEach(function (pair) {
          var i = pair.indexOf(":");
          if (i < 0) return;
          var attr = pair.slice(0, i).trim(), path = pair.slice(i + 1).trim();
          if (attr && path) el.setAttribute(attr, Broker.stripPh(Broker.t(path)));
        });
      });
    },

    // Значення-припущення в content.js стоять у [дужках] (ADR 0006). На сторінці дужок не видно:
    // у тексті вміст обгортається в <span class="ph"> (варіант фарбує його червоним), в атрибутах дужки знімаються.
    stripPh: function (str) {
      return String(str == null ? "" : str).replace(PH_RE, function (m) { return m.slice(1, -1); });
    },

    markPlaceholders: function (root) {
      if (!root || !document.createTreeWalker) return;
      stripPhAttrs(root);
      var skip = /^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|NOSCRIPT)$/;
      var plain = /^(OPTION|TITLE)$/; // тут span неможливий — лише знімаємо дужки
      var walker = document.createTreeWalker(root, 4 /* SHOW_TEXT */, {
        acceptNode: function (node) {
          var p = node.parentNode;
          if (!p || skip.test(p.nodeName)) return 2;
          if (p.closest && p.closest(".ph, [data-no-ph]")) return 2;
          PH_RE.lastIndex = 0;
          if (!PH_RE.test(node.nodeValue)) return 2;
          if (plain.test(p.nodeName)) { node.nodeValue = Broker.stripPh(node.nodeValue); return 2; }
          return 1;
        },
      });
      var nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(function (node) {
        var text = node.nodeValue, frag = document.createDocumentFragment(), last = 0, m;
        PH_RE.lastIndex = 0;
        while ((m = PH_RE.exec(text))) {
          if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
          var span = document.createElement("span");
          span.className = "ph";
          span.textContent = m[0].slice(1, -1);
          frag.appendChild(span);
          last = m.index + m[0].length;
        }
        if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
        node.parentNode.replaceChild(frag, node);
      });
    },

    setFlag: function (name, value) {
      if (!(name in SITE.flags)) return;
      Broker.flags[name] = value;
      applyFlags();
      flagCbs.forEach(function (cb) { try { cb(Broker.flags); } catch (e) { window.console && window.console.error(e); } });
      if (document && document.body) Broker.markPlaceholders(document.body);
    },
    onFlags: function (cb) { flagCbs.push(cb); },
    boardTitle: function () {
      return Broker.flags.boardMode === "weekly" ? Broker.c.board.titleWeekly : Broker.c.board.title;
    },

    priceTier: function (n) {
      n = Math.round(Number(n));
      var tiers = SITE.priceTiers;
      if (!(n >= tiers[0].min)) return 0;
      for (var i = 0; i < tiers.length; i++) if (n >= tiers[i].min && n <= tiers[i].max) return i;
      return tiers.length;
    },
    priceText: function (n) {
      var i = Broker.priceTier(n);
      return i < Broker.c.price.tiers.length ? Broker.c.price.tiers[i] : Broker.c.price.over;
    },

    // Пошук бібліотеки: індекси статей, у яких запит (або основа хоча б одного слова запиту)
    // трапляється в коді, назві чи ключових словах (keywords). Порожній запит — усі статті.
    searchArticles: function (articles, query) {
      var q = String(query == null ? "" : query).trim().toLowerCase();
      var words = q.split(/\s+/).filter(function (w) { return w.length > 2; });
      var out = [];
      (articles || []).forEach(function (a, i) {
        var hay = Broker.stripPh([a.code, a.title].concat(a.keywords || []).join(" ")).toLowerCase();
        var hit = !q || hay.indexOf(q) >= 0 || words.some(function (w) { return hay.indexOf(w.slice(0, Math.max(4, w.length - 2))) >= 0; });
        if (hit) out.push(i);
      });
      return out;
    },

    // opts.email: true — дозволити ще й email (лід-магніт); інакше лише телефон/Telegram.
    validateContact: function (str, opts) {
      var s = String(str == null ? "" : str).trim();
      if (!s) return { ok: false, error: "empty" };
      if (opts && opts.email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return { ok: true, kind: "email" };
      if (/^@[A-Za-z0-9_]{5,32}$/.test(s) || /^(https?:\/\/)?(t\.me|telegram\.me)\/[A-Za-z0-9_]{5,32}\/?$/i.test(s)) return { ok: true, kind: "telegram" };
      if (/^\+?[\d\s()\-]+$/.test(s)) {
        var digits = s.replace(/\D/g, "").length;
        if (digits >= 10 && digits <= 15) return { ok: true, kind: "phone" };
      }
      return { ok: false, error: "invalid" };
    },
    validateFile: function (file) {
      if (!file) return { ok: false, error: "empty" };
      var m = /\.([A-Za-z0-9]+)$/.exec(file.name || "");
      if (m && FILE_EXT.indexOf(m[1].toLowerCase()) >= 0) return { ok: true };
      if (!m && file.type && FILE_MIME.test(file.type)) return { ok: true };
      return { ok: false, error: "type" };
    },

    // Адаптер відправки. Підключення Telegram-бота/CRM — замінити тіло цього методу.
    lead: {
      _pending: {},
      submit: function (payload) {
        var key = (payload && payload.source) || "default";
        var pending = Broker.lead._pending;
        if (pending[key]) return pending[key]; // повторне натискання не дублює заявку
        if (window.console) window.console.info("[Broker.lead] demo submit", payload);
        pending[key] = new Promise(function (resolve) {
          window.setTimeout(function () { delete pending[key]; resolve({ ok: true, demo: true }); }, 600);
        });
        return pending[key];
      },
    },

    reducedMotion: function () {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    },

    initAccordion: function (root) {
      each(root || document, "[data-accordion-trigger]", function (btn) {
        var panel = document.getElementById(btn.getAttribute("aria-controls"));
        if (!panel || btn.__accordion) return;
        btn.__accordion = true;
        if (!btn.hasAttribute("aria-expanded")) btn.setAttribute("aria-expanded", "false");
        // відкритий пункт позначається класом is-open на [data-accordion-item] — замість :has() (Safari < 15.4)
        var item = btn.closest ? btn.closest("[data-accordion-item]") : null;
        function sync(open) {
          panel.hidden = !open;
          if (item) item.classList.toggle("is-open", open);
        }
        sync(btn.getAttribute("aria-expanded") === "true");
        function toggle() {
          var open = btn.getAttribute("aria-expanded") !== "true";
          btn.setAttribute("aria-expanded", String(open));
          sync(open);
        }
        btn.addEventListener("click", toggle);
        if (btn.nodeName !== "BUTTON") {
          if (!btn.hasAttribute("tabindex")) btn.setAttribute("tabindex", "0");
          if (!btn.hasAttribute("role")) btn.setAttribute("role", "button");
          btn.addEventListener("keydown", function (e) {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
          });
        }
      });
    },

    faqJsonLd: function () {
      if (!document || !document.head) return;
      var el = document.getElementById("faq-jsonld");
      if (!el) {
        el = document.createElement("script");
        el.type = "application/ld+json";
        el.id = "faq-jsonld";
        document.head.appendChild(el);
      }
      el.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        inLanguage: HTML_LANG[Broker.lang],
        mainEntity: Broker.c.faq.items.map(function (it) {
          return { "@type": "Question", name: Broker.stripPh(it.q), acceptedAnswer: { "@type": "Answer", text: Broker.stripPh(it.a) } };
        }),
      });
    },
  };

  function stripPhAttrs(root) {
    var sel = PH_ATTRS.map(function (a) { return "[" + a + '*="["]'; }).join(",");
    var list = root.querySelectorAll ? Array.prototype.slice.call(root.querySelectorAll(sel)) : [];
    if (root.getAttribute) list.push(root);
    list.forEach(function (el) {
      PH_ATTRS.forEach(function (a) {
        var v = el.getAttribute(a);
        if (v && v.indexOf("[") >= 0) el.setAttribute(a, Broker.stripPh(v));
      });
      if (el.nodeName === "INPUT" && el.value && el.value.indexOf("[") >= 0) el.value = Broker.stripPh(el.value);
    });
  }

  function each(root, sel, fn) {
    if (!root || !root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll(sel), fn);
  }

  function applyMeta() {
    var html = document.documentElement;
    html.setAttribute("lang", HTML_LANG[Broker.lang]);
    if (!html.hasAttribute("data-no-meta")) {
      document.title = Broker.stripPh(Broker.c.meta.title);
      var d = document.querySelector('meta[name="description"]');
      if (d) d.setAttribute("content", Broker.stripPh(Broker.c.meta.description));
    }
  }

  function updateUrlLang(lang) {
    if (!queryParam("lang")) return;
    try {
      var url = window.location.pathname + window.location.search.replace(/([?&]lang=)[^&#]*/, "$1" + lang) + window.location.hash;
      window.history.replaceState(window.history.state, "", url);
    } catch (e) { /* file:// у деяких браузерах — не критично, мова вже в localStorage */ }
  }

  function applyFlags() {
    var f = Broker.flags;
    var html = document.documentElement;
    each(document, "[data-flag]", function (el) { el.hidden = !f[el.getAttribute("data-flag")]; });
    each(document, "[data-flag-not]", function (el) { el.hidden = !!f[el.getAttribute("data-flag-not")]; });
    html.setAttribute("data-board-mode", f.boardMode);
    html.setAttribute("data-carrier-partner", String(!!f.carrierPartner));
    each(document, "[data-board-title]", function (el) { el.textContent = Broker.boardTitle(); });
  }

  // Кнопки мови в шапці варіанта: <button data-set-lang="ru">RU</button>
  function syncLangButtons() {
    each(document, "[data-set-lang]", function (b) {
      var on = b.getAttribute("data-set-lang") === Broker.lang;
      b.setAttribute("aria-pressed", String(on));
    });
  }
  function bindLangButtons() {
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-set-lang]");
      if (!b) return;
      e.preventDefault();
      Broker.setLang(b.getAttribute("data-set-lang"));
    });
  }

  // ---------- перемикач підсвітки припущень ----------
  var phBtn = null;
  function phOn() { return document.documentElement.getAttribute("data-ph") === "on"; }
  function setPh(on, save) {
    document.documentElement.setAttribute("data-ph", on ? "on" : "off");
    if (save) store(KEY_PH, on ? "on" : "off");
    syncPhToggle();
  }
  // компактний круглий перемикач з іконкою ока: підпис — aria-label і підказка при наведенні/фокусі
  function syncPhToggle() {
    if (!phBtn) return;
    var t = Broker.c.ui.phToggle, on = phOn();
    var label = on ? t.hide : t.show;
    phBtn.setAttribute("aria-pressed", String(on));
    phBtn.setAttribute("aria-label", label);
    phBtn.lastChild.textContent = label;
  }
  var EYE = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
    '<circle class="ph-toggle__pupil" cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  function createPhToggle() {
    phBtn = document.createElement("button");
    phBtn.type = "button";
    phBtn.className = "ph-toggle";
    phBtn.setAttribute("data-no-ph", "");
    phBtn.innerHTML = EYE;
    var tip = document.createElement("span");
    tip.className = "ph-toggle__tip";
    tip.setAttribute("aria-hidden", "true");
    phBtn.appendChild(tip);
    phBtn.addEventListener("click", function () { setPh(!phOn(), true); });
    document.body.appendChild(phBtn);
  }

  // ---------- ініціалізація ----------
  Broker.lang = detectLang();
  Broker.c = SITE.content[Broker.lang];
  Broker.flags = loadFlags();

  function init() {
    applyMeta();
    Broker.applyI18n(document);
    Broker.markPlaceholders(document.body);
    applyFlags();
    // підсвітка припущень: за замовчуванням вимкнена — видно чистий дизайн
    setPh(store(KEY_PH) === "on" && !!SITE.flags.placeholderToggle, false);
    if (SITE.flags.placeholderToggle && document.createElement) { createPhToggle(); syncPhToggle(); }
    Broker.faqJsonLd.call(Broker);
    syncLangButtons();
    bindLangButtons();
    try { document.dispatchEvent(new window.CustomEvent("broker:ready", { detail: { lang: Broker.lang } })); } catch (e) { /* старі браузери */ }
  }

  window.Broker = Broker;
  // При <script defer> readyState уже "interactive", але main.js варіанта ще не виконано:
  // DOM-частину init запускаємо лише на DOMContentLoaded (він настає після всіх defer-скриптів).
  // "load" — запасний шлях, якщо core.js підключили динамічно вже після DOMContentLoaded.
  var started = false;
  function initOnce() { if (started) return; started = true; init(); }
  if (document && document.addEventListener) {
    if (document.readyState === "complete") initOnce();
    else {
      document.addEventListener("DOMContentLoaded", initOnce);
      window.addEventListener && window.addEventListener("load", initOnce);
    }
  }
})(window);
