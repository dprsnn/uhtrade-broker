/* Варіант C · Модулі — рендер блоків із window.SITE через window.Broker.
   Тексти лише з контенту; розмітка списків перебудовується при зміні мови й прапорців. */
(function (window, document) {
  "use strict";

  var B = window.Broker;
  if (!B) return;

  // ---------- helpers ----------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === "text") el.textContent = attrs[k];
      else if (k === "class") el.className = attrs[k];
      else el.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    }
    (children || []).forEach(function (c) {
      if (c == null) return;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return el;
  }
  function slot(name) { return $('[data-render="' + name + '"]'); }
  function fill(name, nodes) {
    var el = slot(name);
    if (!el) return;
    el.textContent = "";
    nodes.forEach(function (n) { if (n != null) el.appendChild(n); });
  }
  function arrow() { return h("span", { class: "pill__arrow", "aria-hidden": "true" }); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  var c = function () { return B.c; };

  // ---------- рендер ----------
  // у тижневому режимі пункт «Табло» називається як блок («Тиждень на митниці» → «Тиждень»)
  function navLabel(m) {
    return m.href === "#board" && B.flags.boardMode === "weekly" ? c().board.navWeekly : m.label;
  }
  function renderHeader() {
    fill("menu", c().header.menu.map(function (m) {
      var li = h("li", m.href === "#board" ? { "data-flag": "boardEnabled" } : null, [h("a", { href: m.href, text: navLabel(m) })]);
      if (m.href === "#board" && !B.flags.boardEnabled) li.hidden = true;
      return li;
    }));
  }

  function renderHero() {
    fill("facts", c().hero.facts.map(function (f, i) {
      return h("li", { class: "fact" }, [h("span", { text: f })]);
    }));
  }

  // Табло C — без колонки «Статус» (G04): останню колонку не показуємо, дані в content лишаються для A і B.
  function renderBoard() {
    var b = c().board;
    var w = B.flags.boardMode === "weekly" ? b.weekly : null; // тижневий режим: день замість часу, усі рядки — завершені випуски
    var cols = b.columns.slice(0, 4);
    if (w) cols[0] = w.firstColumn;
    $$("[data-board-sub]").forEach(function (el) { el.textContent = w ? w.subtitle : b.subtitle; });
    fill("boardHead", cols.map(function (col) { return h("th", { scope: "col", text: col }); }));
    fill("boardRows", b.rows.map(function (r, i) {
      return h("tr", { style: "--i:" + i }, [
        h("td", { class: "mono", "data-label": cols[0], text: w ? w.rows[i].day : r.time }),
        h("td", { "data-label": cols[1], text: r.cargo }),
        h("td", { class: "mono", "data-label": cols[2], text: r.route }),
        h("td", { class: "mono", "data-label": cols[3], text: w ? w.rows[i].duration : r.duration }),
      ]);
    }));
    fill("boardCounters", b.counters.map(function (k, i) {
      return h("div", { class: "card counter" + (i === 2 ? " counter--worst" : "") }, [
        h("p", { class: "counter__value mono", text: k.value }),
        h("p", { class: "counter__label", text: k.label }),
      ]);
    }));
    $$("[data-board-title]").forEach(function (el) { el.textContent = B.boardTitle(); });
  }

  // предмет у кутку кожної картки ситуації (декоративний, без підпису)
  // предмети лише в першій і четвертій картці — великі, у правому нижньому куті, де вільно
  var SIT_IMG = ["sit-supplier", null, null, "sit-regular"];
  var MISTAKE_IMG = ["mistake-code", "mistake-permit", "mistake-price", "mistake-docs"];
  function renderSituations() {
    var s = c().situations;
    fill("situations", s.items.map(function (it, i) {
      var urgent = !!it.urgent;
      return h("article", { class: "card sit" + (urgent ? " sit--urgent" : "") + (i === 0 ? " sit--wide" : "") + (SIT_IMG[i] ? " sit--img-bottom" : ""), id: "sit-" + it.id }, [
        SIT_IMG[i] ? h("img", { class: "sit__img", src: "img/" + SIT_IMG[i] + ".webp", alt: "", width: "180", height: "180", loading: "lazy", decoding: "async" }) : null,
        h("h3", { class: "sit__title", text: it.title }),
        h("p", { class: "sit__lead", text: it.lead }),
        h("ul", { class: "ticks" }, it.points.map(function (p) { return h("li", { text: p }); })),
        h("p", { class: "sit__foot mono", text: it.footnote }),
        h("a", { class: "pill " + (urgent ? "pill--alert" : "pill--plum"), href: it.ctaHref }, [h("span", { text: it.cta }), arrow()]),
      ]);
    }));
    fill("also", s.also.map(function (a) { return h("li", { class: "chip", text: a }); }));
  }

  // Рукописні стрілки від підпису до суми: три форми по черзі, щоб не виглядали штампом.
  // Малюються справа (підпис) наліво (сума); наконечник — на лівому кінці.
  var HAND_ARROWS = [
    { line: "M98 30 C 82 40, 58 42, 42 32 S 20 16, 6 20", head: "M6 20 L 16 12 M6 20 L 17 25" },
    { line: "M98 24 C 82 9, 54 6, 35 12 C 23 16, 14 19, 6 20", head: "M6 20 L 15 13 M6 20 L 15 27" },
    { line: "M98 28 C 74 44, 46 38, 30 27 C 22 21, 14 20, 6 20", head: "M6 20 L 15 12 M6 20 L 16 26" },
  ];
  var SVG_NS = "http://www.w3.org/2000/svg";
  // канцелярська кнопка, встромлена до упору: широкий фланець на папері, короткий корпус, плеската шапка.
  // Колір — currentColor (фірмовий фіолетовий з CSS), об'єм — напівпрозорі світлі й темні накладки.
  function pushPin() {
    var s = document.createElementNS(SVG_NS, "svg");
    s.setAttribute("class", "mistake__pin");
    s.setAttribute("viewBox", "0 0 40 40");
    s.setAttribute("aria-hidden", "true");
    s.setAttribute("focusable", "false");
    [
      ["ellipse", { cx: 20, cy: 33, rx: 12, ry: 3.6, class: "pin-body" }],
      ["ellipse", { cx: 20, cy: 33.6, rx: 12, ry: 3, class: "pin-dark" }],
      ["path", { d: "M15 32.5 C 16.6 27.5, 16.6 23, 15.4 19 L 24.6 19 C 23.4 23, 23.4 27.5, 25 32.5 Z", class: "pin-body" }],
      ["path", { d: "M21.4 32.5 C 20.8 27.5, 20.8 23, 22 19 L 24.6 19 C 23.4 23, 23.4 27.5, 25 32.5 Z", class: "pin-dark" }],
      ["path", { d: "M9 19 L9 13 A 11 4 0 0 1 31 13 L31 19 A 11 4 0 0 1 9 19 Z", class: "pin-body" }],
      ["path", { d: "M24 22.6 A 11 4 0 0 0 31 19 L31 13 A 11 4 0 0 0 24 9.4 Z", class: "pin-dark" }],
      ["ellipse", { cx: 20, cy: 13, rx: 11, ry: 4, class: "pin-body" }],
      ["ellipse", { cx: 20, cy: 13, rx: 11, ry: 4, class: "pin-top" }],
      ["path", { d: "M11.4 15 L11.4 18.6", class: "pin-shine" }],
    ].forEach(function (d) {
      var el = document.createElementNS(SVG_NS, d[0]);
      for (var k in d[1]) el.setAttribute(k, d[1][k]);
      s.appendChild(el);
    });
    return s;
  }
  function circleSvg() {
    var c = svg("calc-row__circle", "0 0 120 40", ["M60 3 C 92 2, 117 9, 116 20 C 115 32, 86 38, 56 37 C 26 36, 4 30, 5 19 C 6 9, 30 3, 66 5"]);
    c.setAttribute("preserveAspectRatio", "none");
    return c;
  }
  function svg(cls, viewBox, paths) {
    var s = document.createElementNS(SVG_NS, "svg");
    s.setAttribute("class", cls);
    s.setAttribute("viewBox", viewBox);
    s.setAttribute("aria-hidden", "true");
    s.setAttribute("focusable", "false");
    paths.forEach(function (d) {
      var p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("d", d);
      s.appendChild(p);
    });
    return s;
  }

  function renderCalc() {
    var k = c().calc;
    var notesByRow = {};
    k.notes.forEach(function (n, i) { notesByRow[n.row] = { text: n.text, i: i }; });
    var head = h("div", { class: "calc-row calc-row--head", role: "row" }, [
      h("span", { role: "columnheader", text: k.columns[0] }),
      h("span", { role: "columnheader", class: "calc-row__v", text: k.columns[1] }),
    ]);
    fill("calcRows", [head].concat(k.rows.map(function (r, i) {
      var note = notesByRow[i];
      var arrow = note && HAND_ARROWS[note.i % HAND_ARROWS.length];
      return h("div", { class: "calc-row" + (r.total ? " calc-row--total" : "") + (note ? " calc-row--noted" : ""), role: "row", style: note ? "--i:" + note.i : null }, [
        h("span", { class: "calc-row__l", role: "cell", text: r.label }),
        h("span", { class: "calc-row__v mono", role: "cell" }, [
          // обведення всередині самого числа — завжди рівно по ньому, незалежно від ширини колонки
          h("mark", null, [r.value, note ? circleSvg() : null]),
        ]),
        note ? h("aside", { class: "calc-note" }, [
          svg("calc-note__arrow", "0 0 104 48", [arrow.line, arrow.head]),
          h("span", { class: "calc-note__n", text: pad(note.i + 1) }),
          h("span", { class: "calc-note__text", text: note.text }),
        ]) : null,
      ]);
    })));
  }

  function renderPrice() {
    var p = c().price;
    fill("included", p.included.items.map(function (t) { return h("li", { text: t }); }));
    fill("external", p.external.items.map(function (t) { return h("li", { text: t }); }));
    fill("extras", p.extras.map(function (t) {
      var i = t.lastIndexOf(":");
      return i > 0
        ? h("li", null, [h("span", { text: t.slice(0, i) }), h("span", { class: "mono extras__v", text: t.slice(i + 1).trim() })])
        : h("li", { text: t });
    }));
    updatePrice();
  }
  function updatePrice() {
    var input = $("#price-range");
    if (!input) return;
    var n = Number(input.value);
    var tier = B.priceTier(n);
    var p = c().price;
    // крайнє значення (max = 101) — «понад 100»: лічильник показує «100+», а не 101
    var over = tier >= p.tierRanges.length;
    var count = over ? "100+" : String(n);
    $("#price-count").textContent = count;
    $("[data-price-range]").textContent = "· " + (over ? p.overRange : p.tierRanges[tier]);
    var out = $("[data-price-value]");
    out.textContent = B.priceText(n);
    B.markPlaceholders(out);
    input.setAttribute("aria-valuetext", B.stripPh(count + " " + p.unit + " — " + B.priceText(n)));
    var min = Number(input.min) || 1, max = Number(input.max) || 101;
    input.style.setProperty("--fill", ((n - min) / (max - min) * 100).toFixed(2) + "%");
  }

  function renderMistakes() {
    var m = c().mistakes;
    fill("mistakes", m.items.map(function (it, i) {
      var t = [-1.6, 1.2, -0.8, 1.8][i];
      return h("article", { class: "card mistake", style: "--tilt:" + [-6, 4, -3, 7][i] + "deg; --t:" + t + "deg; --card-tilt:" + t + "deg; --pin-tilt:" + [6, -5, 7, -6][i] + "deg" }, [
        pushPin(),
        h("div", { class: "mistake__media" }, [
          h("img", { class: "mistake__img", src: "img/" + MISTAKE_IMG[i] + ".webp", alt: "", width: "800", height: "600", loading: "lazy", decoding: "async" }),
          h("span", { class: "mistake__stamp", "aria-hidden": "true", text: m.stamp }),
        ]),
        h("h3", { class: "mistake__title", text: it.title }),
        h("p", { class: "mistake__text", text: it.text }),
      ]);
    }));
  }

  function renderFound() {
    var f = c().foundBefore;
    fill("foundHead", f.columns.map(function (col) { return h("th", { scope: "col", text: col }); }));
    fill("foundRows", f.rows.map(function (r) {
      return h("tr", null, r.map(function (cell, j) {
        return h("td", { class: j === 2 ? "mono" : null, "data-label": f.columns[j], text: cell });
      }));
    }));
  }

  function renderBrokers() {
    var b = c().brokers;
    fill("brokers", b.items.map(function (it, i) {
      // компактна картка без фото: аватар-кружок з ініціалами (сюди стане фото) поруч з іменем
      return h("article", { class: "card idcard" }, [
        h("div", { class: "idcard__head" }, [
          // тимчасові стокові портрети (Unsplash) — замінити фото співробітників: site/img/broker-N.webp
          h("div", { class: "idcard__photo", "aria-hidden": "true" }, [h("img", { src: "img/broker-" + (i + 1) + ".webp", alt: "", width: "240", height: "240", loading: "lazy", decoding: "async" })]),
          h("div", null, [
            h("h3", { class: "idcard__name", text: it.name }),
            h("p", { class: "idcard__since", text: it.since }),
          ]),
        ]),
        h("div", { class: "idcard__body" }, [
          h("p", { class: "idcard__focus", text: it.focus }),
          h("p", { class: "idcard__count mono", text: it.count }),
          h("a", { class: "pill pill--plum", href: it.ctaHref }, [h("span", { text: it.cta }), arrow()]),
        ]),
      ]);
    }));
    fill("reviews", c().reviews.items.map(function (r, i) {
      return h("figure", { class: "card review" }, [
        h("blockquote", { class: "review__quote", text: r.quote }),
        h("figcaption", null, [h("span", { class: "review__author", text: r.author }), h("span", { class: "review__meta mono", text: r.meta })]),
      ]);
    }));
  }

  // Маршрут: вкладки-напрямки, під ними — етапи від відправлення до складу
  var activeRoute = 0;
  function renderRoutes() {
    var r = c().routes;
    fill("routeTabs", r.lines.map(function (line, i) {
      return h("button", {
        class: "route__tab", type: "button", role: "tab", id: "route-tab-" + i, text: line.tab,
        "aria-selected": String(i === activeRoute), "aria-controls": "route-panel", tabindex: i === activeRoute ? "0" : "-1",
      });
    }));
    renderRouteDetail();

    var d = c().delivery;
    fill("deliveryItems", d.items.map(function (t) { return h("li", { text: t }); }));
  }
  function renderRouteDetail() {
    var r = c().routes;
    var line = r.lines[activeRoute];
    var noPartner = line.needsPartner && !B.flags.carrierPartner;
    var panel = slot("routeDetail");
    panel.setAttribute("aria-labelledby", "route-tab-" + activeRoute);
    var last = line.stops.length - 1;
    fill("routeDetail", [
      h("ol", { class: "route__line" }, line.stops.map(function (st, i) {
        return h("li", { class: "route__stop" + (i === 0 ? " route__stop--from" : "") + (i === last ? " route__stop--to" : ""), style: "--i:" + i }, [
          h("span", { class: "route__dot", "aria-hidden": "true" }),
          h("span", { class: "route__kind", text: st.kind }),
          h("span", { class: "route__name", text: st.name }),
        ]);
      })),
      h("div", { class: "route__foot" }, [
        h("p", { class: "route__text", text: line.text }),
        h("div", { class: "route__meta" }, [
          line.term ? h("p", { class: "route__term mono", text: line.term }) : null,
          noPartner ? h("a", { class: "pill pill--plum", href: "#hero" }, [h("span", { text: r.ctaNoPartner }), arrow()]) : null,
        ]),
      ]),
    ]);
  }
  function selectRoute(i, focusTab) {
    activeRoute = i;
    $$(".route__tab").forEach(function (t, j) {
      t.setAttribute("aria-selected", String(j === i));
      t.tabIndex = j === i ? 0 : -1;
      if (j === i && focusTab) t.focus();
    });
    renderRouteDetail();
    B.markPlaceholders(slot("routeDetail"));
  }

  function renderLibrary() {
    var l = c().library;
    fill("tags", l.tags.map(function (t) { return h("li", null, [h("button", { class: "chip chip--btn", type: "button", "data-tag": t, text: t })]); }));
    fill("articles", l.articles.map(function (a, i) {
      return h("a", { class: "card article" + (i === 0 ? " article--feature" : ""), href: l.allHref }, [
        h("span", { class: "article__code mono" }, [h("mark", { text: a.code })]),
        h("span", { class: "article__title", text: a.title }),
        h("span", { class: "article__foot" }, [h("span", { class: "mono", text: a.readTime }), arrow()]),
      ]);
    }));
    filterLibrary();
  }
  function filterLibrary() {
    var q = ($("#lib-search").value || "").trim().toLowerCase();
    // збіг — по коду, назві й ключових словах статті (Broker.searchArticles)
    var hits = B.searchArticles(c().library.articles, q);
    $$(".article").forEach(function (a, i) { a.hidden = hits.indexOf(i) < 0; });
    $("[data-lib-empty]").hidden = hits.length > 0;
    $$("[data-tag]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-tag").toLowerCase() === q)); });
  }

  function renderFaq() {
    fill("faq", c().faq.items.map(function (it, i) {
      var pid = "faq-a-" + i;
      return h("div", { class: "card faq__item", "data-accordion-item": true }, [
        h("h3", { class: "faq__q" }, [
          h("button", { type: "button", "data-accordion-trigger": true, "aria-controls": pid, "aria-expanded": i === 0 ? "true" : "false", id: "faq-q-" + i }, [
            h("span", { class: "faq__text", text: it.q }),
            h("span", { class: "faq__icon", "aria-hidden": "true" }),
          ]),
        ]),
        h("div", { class: "faq__a", id: pid, role: "region", "aria-labelledby": "faq-q-" + i }, [h("p", { text: it.a })]),
      ]);
    }));
    B.initAccordion(slot("faq"));
  }

  function renderFooter() {
    var f = c().footer;
    function col(title, items) { return h("div", { class: "footer__col" }, [h("h3", { class: "footer__h", text: title }), h("ul", null, items)]); }
    fill("footer", [
      col(f.headings[0], f.legal.map(function (t) { return h("li", { text: t }); }).concat([h("li", { class: "footer__tag", text: c().header.tagline })])),
      col(f.headings[1], f.nav.map(function (n) {
        var li = h("li", n.href === "#board" ? { "data-flag": "boardEnabled" } : null, [h("a", { href: n.href, text: navLabel(n) })]);
        if (n.href === "#board" && !B.flags.boardEnabled) li.hidden = true;
        return li;
      })),
      col(f.headings[2], f.address.map(function (t) { return h("li", { text: t }); }).concat([h("li", null, [h("a", { href: f.maps.href, text: f.maps.label })])])),
      col(f.headings[3], f.contacts.map(function (k) { return h("li", null, [h("a", { href: k.href, text: k.label })]); })),
    ]);
    fill("footerBottom", [h("span", { class: "footer__hint", text: c().ui.placeholderHint })].concat(
      f.bottom.map(function (b) { return h("a", { href: b.href, text: b.label }); })));
  }

  // Квіз: 3 кроки + контакт
  var quiz = { step: 0, answers: ["", "", ""] };
  function renderQuiz() {
    var q = c().quiz;
    var total = q.steps.length + 1;
    var body = [];
    if (quiz.step < q.steps.length) {
      var st = q.steps[quiz.step];
      var fs = h("fieldset", { class: "quiz__fs" }, [h("legend", { class: "quiz__q", text: st.question })]);
      var opts = h("div", { class: "quiz__opts" });
      st.options.forEach(function (o, i) {
        var id = "qo-" + quiz.step + "-" + i;
        opts.appendChild(h("label", { class: "quiz__opt", for: id }, [
          h("input", { type: "radio", name: "q" + quiz.step, id: id, value: o, checked: quiz.answers[quiz.step] === o }),
          h("span", { text: o }),
        ]));
      });
      fs.appendChild(opts);
      if (st.freeText) {
        var isFree = quiz.answers[quiz.step] && st.options.indexOf(quiz.answers[quiz.step]) < 0;
        fs.appendChild(h("label", { class: "field quiz__free" }, [
          h("span", { class: "field__label", text: st.freeText }),
          h("input", { class: "field__input", type: "text", name: "free" + quiz.step, value: isFree ? quiz.answers[quiz.step] : null }),
        ]));
      }
      body.push(fs);
    } else {
      body.push(h("label", { class: "field" }, [
        h("span", { class: "field__label quiz__q", text: q.contactLabel }),
        h("input", { class: "field__input", type: "text", name: "contact", autocomplete: "tel", placeholder: c().hero.contact.placeholder, "aria-describedby": "quiz-err", value: quiz.contact || null }),
        h("span", { class: "field-error", id: "quiz-err", "data-contact-error": true, hidden: true }),
      ]));
    }
    fill("quizBody", body);
    $("[data-quiz-step]").textContent = q.stepOf.replace("{n}", quiz.step + 1).replace("{total}", total);
    $("[data-quiz-bar]").style.transform = "scaleX(" + ((quiz.step + 1) / total) + ")";
    $("[data-quiz-back]").disabled = quiz.step === 0;
    var last = quiz.step === q.steps.length;
    $("[data-quiz-next]").hidden = last;
    $("[data-quiz-submit]").hidden = !last;
    syncQuizNext();
  }
  // «Далі» неактивна, поки на кроці не обрано варіант і не написано свій
  function syncQuizNext() {
    var form = $("[data-quiz]");
    var answered = !!$('.quiz__body input[type="radio"]:checked', form) ||
      $$('.quiz__body input[type="text"]', form).some(function (i) { return i.name !== "contact" && i.value.trim(); });
    $("[data-quiz-next]").disabled = !answered;
  }
  function saveQuizStep() {
    var form = $("[data-quiz]");
    var q = c().quiz;
    if (quiz.step < q.steps.length) {
      var checked = $('input[name="q' + quiz.step + '"]:checked', form);
      var free = $('input[name="free' + quiz.step + '"]', form);
      quiz.answers[quiz.step] = free && free.value.trim() ? free.value.trim() : checked ? checked.value : "";
    } else {
      var ci = $('input[name="contact"]', form);
      if (ci) quiz.contact = ci.value;
    }
  }

  function renderAll() {
    renderHeader(); renderHero(); renderBoard(); renderSituations(); renderCalc(); renderPrice();
    renderMistakes(); renderFound(); renderBrokers(); renderRoutes(); renderLibrary(); renderFaq();
    renderFooter(); renderQuiz();
    var seoBtn = $("[data-seo-toggle]");
    seoBtn.textContent = seoBtn.getAttribute("aria-expanded") === "true" ? c().seo.less : c().seo.more;
  }

  // ---------- поведінка ----------
  function setError(el, text) {
    if (!el) return;
    el.textContent = text || "";
    el.hidden = !text;
  }

  function bindForms() {
    $$("[data-lead-form]").forEach(function (form) {
      var source = form.getAttribute("data-lead-form");
      var host = form.closest(".upload-card, .final__sheet, .formular") || form;
      var fileInput = $(".drop__input", host);
      var fileErr = $("[data-file-error]", host);
      var nameEl = $("[data-file-name]", host);
      var file = null;

      function takeFile(f) {
        if (!f) return;
        var res = B.validateFile(f);
        if (!res.ok) {
          file = null;
          if (nameEl) nameEl.hidden = true;
          setError(fileErr, c().hero.drop.wrongType);
          return;
        }
        file = f;
        setError(fileErr, "");
        if (nameEl) {
          nameEl.textContent = c().hero.drop.chosen.replace("{name}", f.name);
          nameEl.hidden = false;
        }
        host.classList.add("has-file");
      }
      if (fileInput) {
        fileInput.addEventListener("change", function () { takeFile(fileInput.files && fileInput.files[0]); });
        var drop = $("[data-drop]", host);
        ["dragenter", "dragover"].forEach(function (ev) {
          drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("is-over"); });
        });
        ["dragleave", "drop"].forEach(function (ev) {
          drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("is-over"); });
        });
        drop.addEventListener("drop", function (e) { takeFile(e.dataTransfer && e.dataTransfer.files[0]); });
      }

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var input = $('input[name="contact"]', form);
        var err = $("[data-contact-error]", form);
        // чекліст можна отримати й на email (поле «Email або Telegram»)
        var isLead = source === "leadMagnet";
        var res = B.validateContact(input.value, isLead ? { email: true } : null);
        if (!res.ok) {
          setError(err, isLead
            ? (res.error === "empty" ? c().ui.required : c().leadMagnet.errorInvalid)
            : (res.error === "empty" ? c().hero.contact.errorEmpty : c().hero.contact.errorInvalid));
          input.setAttribute("aria-invalid", "true");
          input.focus();
          return;
        }
        setError(err, "");
        input.removeAttribute("aria-invalid");
        var btn = $('button[type="submit"]', form);
        if (btn.disabled) return;
        btn.disabled = true;
        btn.setAttribute("aria-busy", "true");
        B.lead.submit({ source: source, contact: input.value.trim(), fileName: file ? file.name : undefined }).then(function () {
          btn.removeAttribute("aria-busy");
          var sent = $("[data-sent]", form);
          // «Інвойс у брокера» — лише коли файл справді надіслали
          var title = $(".sent__title[data-i18n]", sent);
          if (title) {
            title.setAttribute("data-i18n", file ? "hero.sent.title" : "hero.sent.titleNoFile");
            title.textContent = B.t(title.getAttribute("data-i18n"));
            B.markPlaceholders(title);
          }
          form.classList.add("is-sent");
          host.classList.add("is-sent"); // hero: ховає зону файлу в .upload-card (без :has — Safari < 15.4)
          sent.hidden = false;
          sent.focus();
        });
      });
    });
  }

  function bindQuiz() {
    var dlg = $("#quiz");
    var form = $("[data-quiz]");
    var opener = null;
    function open(e) {
      opener = e && e.currentTarget;
      quiz.step = 0;
      form.classList.remove("is-sent");
      $("[data-sent]", form).hidden = true;
      $("[data-quiz-submit]").disabled = false;
      renderQuiz();
      B.markPlaceholders(form);
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
      var first = $("input", form);
      if (first) first.focus();
    }
    function close() {
      if (dlg.close) dlg.close(); else dlg.removeAttribute("open");
    }
    dlg.addEventListener("close", function () { if (opener) opener.focus(); });
    $$("[data-open-quiz]").forEach(function (b) { b.addEventListener("click", open); });
    $("[data-quiz-close]").addEventListener("click", close);
    dlg.addEventListener("click", function (e) { if (e.target === dlg) close(); });
    form.addEventListener("input", syncQuizNext);
    form.addEventListener("change", syncQuizNext);
    $("[data-quiz-next]").addEventListener("click", function () {
      if ($("[data-quiz-next]").disabled) return;
      saveQuizStep(); quiz.step = Math.min(quiz.step + 1, c().quiz.steps.length); renderQuiz();
      var first = $(".quiz__body input", form); if (first) first.focus();
    });
    $("[data-quiz-back]").addEventListener("click", function () {
      saveQuizStep(); quiz.step = Math.max(quiz.step - 1, 0); renderQuiz();
      var first = $(".quiz__body input", form); if (first) first.focus();
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      saveQuizStep();
      var input = $('input[name="contact"]', form);
      var err = $("[data-contact-error]", form);
      var res = B.validateContact(input.value);
      if (!res.ok) {
        setError(err, res.error === "empty" ? c().hero.contact.errorEmpty : c().hero.contact.errorInvalid);
        input.setAttribute("aria-invalid", "true");
        input.focus();
        return;
      }
      var btn = $("[data-quiz-submit]");
      if (btn.disabled) return;
      btn.disabled = true;
      B.lead.submit({ source: "quiz", contact: input.value.trim(), quiz: quiz.answers.slice() }).then(function () {
        form.classList.add("is-sent");
        var sent = $("[data-sent]", form);
        sent.hidden = false;
        sent.focus();
      });
    });
  }

  function bindMisc() {
    // мобільне меню
    var mbtn = $(".menu-btn");
    var nav = $("#main-nav");
    function setMenu(open) {
      mbtn.setAttribute("aria-expanded", String(open));
      mbtn.setAttribute("aria-label", open ? c().header.menuClose : c().header.menuOpen);
      nav.classList.toggle("is-open", open);
    }
    mbtn.addEventListener("click", function () { setMenu(mbtn.getAttribute("aria-expanded") !== "true"); });
    nav.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && mbtn.getAttribute("aria-expanded") === "true") { setMenu(false); mbtn.focus(); }
    });

    $("#price-range").addEventListener("input", updatePrice);

    // маршрути: стрілки між вкладками
    slot("routeTabs").addEventListener("click", function (e) {
      var t = e.target.closest(".route__tab");
      if (t) selectRoute(Number(t.id.replace("route-tab-", "")), false);
    });
    slot("routeTabs").addEventListener("keydown", function (e) {
      var count = c().routes.lines.length;
      var map = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      if (map[e.key]) { e.preventDefault(); selectRoute((activeRoute + map[e.key] + count) % count, true); }
      else if (e.key === "Home") { e.preventDefault(); selectRoute(0, true); }
      else if (e.key === "End") { e.preventDefault(); selectRoute(count - 1, true); }
    });

    // бібліотека
    var search = $("#lib-search");
    search.addEventListener("input", filterLibrary);
    slot("tags").addEventListener("click", function (e) {
      var b = e.target.closest("[data-tag]");
      if (!b) return;
      search.value = b.getAttribute("data-tag");
      filterLibrary();
      search.focus();
    });

    // SEO
    var seoBtn = $("[data-seo-toggle]"), seoText = $("#seo-text");
    // кнопка лише тоді, коли текст справді довший за ~8 рядків
    function seoClamp() {
      if (seoBtn.getAttribute("aria-expanded") === "true") return;
      seoText.classList.remove("is-clamped");
      var lh = parseFloat(window.getComputedStyle(seoText).lineHeight) || 24;
      var long = seoText.scrollHeight > lh * 8 + 2;
      seoText.classList.toggle("is-clamped", long);
      seoBtn.hidden = !long;
    }
    seoBtn.addEventListener("click", function () {
      var open = seoBtn.getAttribute("aria-expanded") !== "true";
      seoBtn.setAttribute("aria-expanded", String(open));
      seoText.classList.toggle("is-clamped", !open);
      seoBtn.textContent = open ? c().seo.less : c().seo.more;
    });
    document.addEventListener("broker:ready", seoClamp);
    B.onLang(function () { window.requestAnimationFrame(seoClamp); });
    window.addEventListener("resize", seoClamp);

    // липка панель: після першого екрана на вузьких екранах
    var bar = $("[data-sticky]");
    var hero = $("#hero");
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        bar.classList.toggle("is-shown", !entries[0].isIntersecting);
        // на телефоні перемикач підсвітки теж з'являється після першого екрана — не лягає на форму hero
        document.documentElement.classList.toggle("is-past-hero", !entries[0].isIntersecting);
      }, { threshold: 0 }).observe(hero);
    } else {
      bar.classList.add("is-shown");
    }
  }

  // ---------- hero: сцена прокрутки (G10–G12) ----------
  // hero закріплений у доріжці .hero-pin (CSS, клас .hero-scrub): прогрес прокрутки 0→1 = кадр відео + рух камери.
  // Без автоплею: стан фону = позиція прокрутки, на старті перший кадр = фото-постер. Назад — анімація назад.
  // Лише коли рух дозволено і не Save-Data/2G; інакше — фото без закріплення (класу немає).
  var HERO_CLIPS = {
    desktop: { poster: "img/hero-bg.webp", src: "video/hero-desktop.mp4" },
    mobile: { poster: "img/hero-bg-mobile.webp", src: "video/hero-mobile.mp4" },
  };
  // камера: масштаб 1 → 1 + grow і зсув вліво на shift ширини (камера йде зліва направо);
  // shift < grow / 2 — масштаб завжди перекриває зсув, порожніх країв немає
  var CAMERA = { desktop: { grow: 0.14, shift: 0.064 }, mobile: { grow: 0.09, shift: 0.04 } };
  function heroScene() {
    var hero = $("#hero");
    var scene = hero && $(".hero__scene", hero);
    var pin = hero && hero.parentElement;
    if (!scene || !pin || !pin.classList.contains("hero-pin")) return;
    var phone = window.matchMedia("(max-width: 767.98px)");

    // Save-Data / 2G: лише фото — ні закріплення, ні відео
    var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ""))) return;
    document.documentElement.classList.add("hero-scrub");

    var video = null;
    var current = "";
    var seekPending = false;
    var shown = 0;   // прогрес, який зараз на екрані (згладжений)
    var last = "";
    var running = false;
    var lastT = 0;

    // прогрес = наскільки hero зсунувся всередині доріжки: 0 до закріплення, 1 — кінець сцени
    function progress() {
      var len = pin.offsetHeight - hero.offsetHeight;
      if (len <= 0) return 0;
      var p = (hero.getBoundingClientRect().top - pin.getBoundingClientRect().top) / len;
      return Math.min(1, Math.max(0, p));
    }
    function paint(p) {
      var cam = CAMERA[phone.matches ? "mobile" : "desktop"];
      var scale = (1 + cam.grow * p).toFixed(4);
      var x = (-cam.shift * 100 * p).toFixed(3) + "%";
      var key = scale + "|" + x;
      if (key === last) return; // значення не змінилися — не пишемо стилі
      last = key;
      scene.style.setProperty("--scene-scale", scale);
      scene.style.setProperty("--scene-x", x);
    }
    // одна перемотка за раз: поки декодер шукає кадр, нову ціль лише запам'ятовуємо
    function seek(force) {
      if (!video || !(video.duration > 0) || video.readyState < 1) return;
      if (video.seeking) { seekPending = true; return; }
      seekPending = false;
      var t = shown * Math.max(0, video.duration - 0.05);
      if (force === true || Math.abs(video.currentTime - t) > 0.02) video.currentTime = t;
    }
    // lerp: фон догоняє прокрутку за кілька кадрів — без ривків на колесі й трекпаді
    function frame(now) {
      var target = progress();
      var dt = lastT ? Math.min(64, now - lastT) : 16.7;
      lastT = now;
      shown += (target - shown) * (1 - Math.pow(1 - 0.16, dt / 16.7));
      if (Math.abs(target - shown) < 0.0008) shown = target;
      paint(shown);
      seek();
      if (shown !== target) window.requestAnimationFrame(frame);
      else { running = false; lastT = 0; }
    }
    function onScroll() {
      if (running) return;
      running = true;
      window.requestAnimationFrame(frame);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", function () { last = ""; onScroll(); });
    shown = progress();
    paint(shown);

    var probe = document.createElement("video");
    if (!probe.canPlayType || !probe.canPlayType("video/mp4")) return;

    function load() {
      var kind = phone.matches ? "mobile" : "desktop";
      if (kind === current) return;
      current = kind;
      last = "";
      onScroll();
      if (video) video.remove();
      var clip = HERO_CLIPS[kind];
      var v = video = document.createElement("video");
      v.className = "hero__video";
      v.muted = true; v.defaultMuted = true; v.playsInline = true;
      v.preload = "auto";
      v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true");
      v.setAttribute("disablepictureinpicture", ""); v.tabIndex = -1;
      v.poster = clip.poster;
      v.src = clip.src;
      v.addEventListener("loadedmetadata", function () { seek(true); });
      v.addEventListener("seeked", function () {
        if (v !== video) return;
        v.classList.add("is-ready");
        if (seekPending) seek();
      });
      scene.appendChild(v);
      // iOS/Safari без відтворення не декодує кадри: коротко play → pause, далі лише перемотка;
      // точна перемотка на поточний прогрес показує відео (seeked → is-ready)
      var pr = v.play();
      if (pr && pr.then) pr.then(function () { v.pause(); seek(true); }, function () { seek(true); });
      else { v.pause(); seek(true); }
    }
    load();
    if (phone.addEventListener) phone.addEventListener("change", load);
    else if (phone.addListener) phone.addListener(load);
  }

  // ---------- рух ----------
  function motion() {
    // ?static — статичний знімок сторінки (скріншоти перевірки), рух не запускаємо
    if (B.reducedMotion() || /[?&]static\b/.test(window.location.search)) return;
    var root = document.documentElement;
    root.classList.add("motion");
    heroScene();

    // м'яка поява модулів
    if (!("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    $$(".block .card, .block .chip, .counter").forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight) { el.classList.add("is-in"); return; }
      el.classList.add("reveal");
      io.observe(el);
    });
    // розрахунок: стрілки «прописуються» від підпису до суми, коли аркуш з'являється
    var calcRows = slot("calcRows");
    if (calcRows) {
      calcRows.classList.add("is-pending");
      new IntersectionObserver(function (entries, obs) {
        if (entries[0].isIntersecting) { calcRows.classList.remove("is-pending"); calcRows.classList.add("is-drawn"); obs.disconnect(); }
      }, { threshold: 0.35 }).observe(calcRows);
    }
    // табло: статуси перегортаються, коли табло з'являється
    var board = $(".board");
    if (board) {
      new IntersectionObserver(function (entries, obs) {
        if (entries[0].isIntersecting) { board.classList.add("is-flipping"); obs.disconnect(); }
      }, { threshold: 0.3 }).observe(board);
    }
  }

  // ---------- старт ----------
  renderAll();
  bindForms();
  bindQuiz();
  bindMisc();

  B.onLang(function () {
    renderAll();
    if (document.documentElement.classList.contains("motion")) $$(".block .card, .block .chip, .counter").forEach(function (el) { el.classList.add("is-in"); });
  });
  B.onFlags(function () {
    renderHeader(); renderBoard(); renderRoutes(); renderFooter();
  });
  document.addEventListener("broker:ready", function () {
    if (!document.documentElement.classList.contains("motion")) motion();
  });
  // якщо core вже ініціалізувався до main.js — доробити самостійно
  if (document.readyState === "complete") {
    B.applyI18n(document);
    B.markPlaceholders(document.body);
    motion();
  }
})(window, document);
