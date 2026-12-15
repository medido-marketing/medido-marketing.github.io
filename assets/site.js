// Medido · comportamiento general. Nada se anima al hacer scroll; el anillo de lectura solo informa dónde estás.
(function () {
  var d = document, body = d.body;
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var all = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var cfgEl = $("#cfg"), cfg = cfgEl ? JSON.parse(cfgEl.textContent) : null;

  // Cambiar de idioma conserva la lectura en curso o terminada: lupa.js deja el sitio leído en data-site y la otra versión la retoma con ?site= (misma caché del Worker).
  all("[data-go]").forEach(function (b) { b.addEventListener("click", function () { var s = b.getAttribute("data-site"); location.href = b.getAttribute("data-go") + (s ? "?site=" + encodeURIComponent(s) + "&re=1" : ""); }); });

  // menú en celular: el botón abre y cierra la lista de secciones; un enlace o Escape la cierran
  var bar = $(".bar"), mb = $(".menu-btn");
  if (bar && mb) {
    var setMenu = function (on) { bar.classList.toggle("menu-open", on); mb.setAttribute("aria-expanded", on ? "true" : "false"); };
    mb.addEventListener("click", function () { setMenu(!bar.classList.contains("menu-open")); });
    all("#sitenav a").forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
    d.addEventListener("keydown", function (e) { if (e.key === "Escape" && bar.classList.contains("menu-open")) { setMenu(false); mb.focus(); } });
  }

  var ring = $("#read-ring");
  function readMeter() {
    var h = d.documentElement, max = h.scrollHeight - h.clientHeight;
    var p = max > 0 ? Math.min(100, Math.max(0, Math.round((h.scrollTop || body.scrollTop) / max * 100))) : 0;
    ring.style.setProperty("--p", p);
  }
  if (ring) { readMeter(); addEventListener("scroll", readMeter, { passive: true }); addEventListener("resize", readMeter); }

  function copyText(txt, btn, done) {
    function ok() { if (btn) { var t = btn.getAttribute("data-label") || btn.textContent; btn.setAttribute("data-label", t); btn.textContent = done || "✓"; setTimeout(function () { btn.textContent = t; }, 1800); } }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, function () { fallback(); }); else fallback();
    function fallback() { var ta = d.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0"; d.body.appendChild(ta); ta.select(); try { d.execCommand("copy"); ok(); } catch (e) {} ta.remove(); }
  }
  window.medidoCopy = copyText;

  var cp = $("#copy"); if (cp && cfg) cp.addEventListener("click", function () { copyText(cfg.email, cp, cp.getAttribute("data-done")); });
  var ck = $("#copykit"); if (ck && cfg) ck.addEventListener("click", function () {
    var lines = cfg.kit.map(function (q, i) { return (i + 1) + ". " + q; }).join("\n");
    copyText(lines, ck, cfg.js.copied);
    try { d.dispatchEvent(new CustomEvent("medido:questions_copied", { detail: { page_lang: cfg.lang, what: "kit" } })); } catch (e) {}
  });

  // calculadora de ajuste al gasto
  var sp = $("#spend"), out = $("#calc-out");
  function fmt(n) {
    var loc = { he: "he-IL", es: "es" }[cfg.lang] || "en-US";
    try { return n.toLocaleString(loc, { useGrouping: "always" }); } catch (e) { return n.toLocaleString(loc); }   // «es» no separa los miles de cuatro cifras por defecto: 5.000, no 5000
  }
  // un texto del tramo: reemplaza las cifras y pasa **así** a negrita, sin usar innerHTML
  function rich(el, s) {
    s.split("**").forEach(function (part, i) {
      if (!part) return;
      if (i % 2) { var b = d.createElement("b"); b.textContent = part; el.appendChild(b); } else el.appendChild(d.createTextNode(part));
    });
    return el;
  }
  function para(s) { var p = d.createElement("p"); p.className = "t-body"; return rich(p, s); }
  var calcTimer, calcSent = "", curSel = $("#spend-cur");
  // 14/12: la persona elige la moneda. Si el navegador dice el país (es-AR, es-MX…), se propone esa; si no, dólares.
  if (curSel && cfg && cfg.fee && cfg.fee.curs) {
    var byRegion = { AR: "ARS", MX: "MXN", CO: "COP", CL: "CLP", PE: "PEN", UY: "UYU" }, reg = ((navigator.language || "").split("-")[1] || "").toUpperCase();
    if (byRegion[reg] && cfg.fee.curs[byRegion[reg]]) curSel.value = byRegion[reg];
  }
  function money(n, c) { return c === "USD" ? "US$" + fmt(n) : fmt(n) + " " + c; }
  function calc() {
    var v = parseInt((sp.value || "").replace(/[^0-9]/g, ""), 10);
    out.textContent = "";
    if (!v) { out.appendChild(para(cfg.calc.none)); return; }
    var c = (curSel && curSel.value) || cfg.fee.cur, f = cfg.fee.curs[c], n = 1;
    while (n <= f.cuts.length && v >= f.cuts[n - 1]) n++;        // cinco etapas: t1 … t5; la etapa solo elige el texto, no filtra a nadie
    var t = cfg.calc["t" + n], nums = { s: money(v, c), d: money(Math.round(v / 10), c) };   // {d}: el 10 % del gasto, como ejemplo
    var fill = function (s) { return s.replace(/\{([sd])\}/g, function (m, k) { return nums[k]; }); };
    out.appendChild(para(fill(t.lead)));
    var ul = d.createElement("ul"); ul.className = "calc-list";
    t.items.forEach(function (it) { var li = d.createElement("li"); ul.appendChild(rich(li, fill(it))); });
    out.appendChild(ul);
    if (t.tail) out.appendChild(para(fill(t.tail)));
    if (cfg.book && cfg.calc.cta) {                               // a todas las etapas: la invitación a los 45 minutos
      var row = d.createElement("p"); row.className = "cta-row";
      var a = d.createElement("a"); a.className = "m-btn m-btn--filled"; a.href = cfg.book; a.textContent = cfg.calc.cta;
      a.addEventListener("click", function () { try { d.dispatchEvent(new CustomEvent("medido:meeting_requested", { detail: { page_lang: cfg.lang, option: "talk", via: "calc", spend_tier: "t" + n, spend_currency: c } })); } catch (e) {} });
      row.appendChild(a); out.appendChild(row);
    }
    // evento (solo llega a Analytics, Meta y Clarity si aceptaron las cookies): qué gasto escribió y en qué tramo cayó,
    // cuando deja de escribir 1,5 s y solo si el número cambió
    clearTimeout(calcTimer);
    calcTimer = setTimeout(function () {
      if (v + c === calcSent) return; calcSent = v + c;
      var lo = n > 1 ? f.cuts[n - 2] : 0, hi = n <= f.cuts.length ? f.cuts[n - 1] : null;
      // spend_usd: equivalencia aproximada con el tipo de cambio fijo del sitio, para comparar monedas; no decide nada
      try { d.dispatchEvent(new CustomEvent("medido:spend_calculated", { detail: { page_lang: cfg.lang, spend: v, spend_currency: c, spend_usd: Math.round(v / f.usd), spend_tier: "t" + n, spend_range: lo + "-" + (hi === null ? "+" : hi) } })); } catch (e) {}
    }, 1500);
  }
  if (sp && out && cfg && cfg.fee && cfg.fee.curs) {
    sp.addEventListener("input", calc);
    if (curSel) curSel.addEventListener("change", calc);
  }

  // ventanas (dialog nativo): el enlace abre la ventana; sin JS sigue llevando a la página. Cierra con la X, el botón, Escape o un toque afuera.
  all("[data-dialog]").forEach(function (a) {
    var dlg = $("#" + a.getAttribute("data-dialog"));
    if (!dlg || typeof dlg.showModal !== "function") return;
    a.addEventListener("click", function (e) { e.preventDefault(); dlg.showModal(); a.setAttribute("aria-expanded", "true"); });
    dlg.addEventListener("close", function () { a.removeAttribute("aria-expanded"); a.focus(); });
    all("[data-close]", dlg).forEach(function (b) { b.addEventListener("click", function () { dlg.close(); }); });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
  });

  // botón de leer del encabezado: en la portada se muestra solo cuando la caja de lectura salió de la vista
  var barCta = $(".bar-cta"), box = $("#reader");
  if (barCta && box) {
    if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { barCta.classList.toggle("is-on", !es[0].isIntersecting); }).observe(box);
    else barCta.classList.add("is-on");
  }

  // botón fijo del celular: aparece al pasar la portada y se va en el cierre
  var fab = $("#fab"), hero = $("#read"), end = $("#contact");
  if (fab && hero && end && "IntersectionObserver" in window) {
    var inHero = true, inEnd = false;
    var upd = function () { fab.classList.toggle("on", !inHero && !inEnd); };
    new IntersectionObserver(function (es) { inHero = es[0].isIntersecting; upd(); }).observe(hero);
    new IntersectionObserver(function (es) { inEnd = es[0].isIntersecting; upd(); }).observe(end);
  }
  // Lectura en vivo: el número dentro del anillo sigue al anillo mientras desliza (lupa.js escribe el valor al que va).
  // El anillo solo avanza cuando Lupa termina un paso de verdad; acá solo se acompaña ese avance, de a uno, hasta 100.
  var lring = $("#ring"), lpct = $("#ringpct");
  if (lring && lpct && "MutationObserver" in window) {
    var mine = "", raf = 0;
    var cur = function () { var v = parseFloat(getComputedStyle(lring).getPropertyValue("--p")); return isNaN(v) ? 0 : Math.round(v); };
    var paint = function () { var t = cur() + " %"; if (lpct.textContent !== t) { mine = t; lpct.textContent = t; } };
    var follow = function () { paint(); var goal = parseFloat(lring.style.getPropertyValue("--p")); raf = cur() !== Math.round(goal) ? requestAnimationFrame(follow) : 0; };
    new MutationObserver(function () { if (lpct.textContent !== mine) { paint(); if (!raf) raf = requestAnimationFrame(follow); } }).observe(lpct, { childList: true, characterData: true, subtree: true });
    new MutationObserver(function () { if (!raf) raf = requestAnimationFrame(follow); }).observe(lring, { attributes: true, attributeFilter: ["style"] });
  }
  // Fin de la lectura → informe: un círculo blanco se abre desde el anillo, la página baja al informe por debajo
  // y el círculo se desvanece. No se dispara con el scroll: solo cuando lupa.js muestra el informe.
  // La lectura repetida (se queda en el hero) y el movimiento reducido van directo, como antes.
  var rep = $("#result");
  if (rep && "MutationObserver" in window && !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) {
    new MutationObserver(function () {
      if (rep.hidden || $("#log .repeat")) return;
      // la caja que pide el cupón (sitio ya leído): sin círculo blanco; el hero sigue a la vista y la página baja hasta la caja
      if ($("#result-in .askcp")) { setTimeout(function () { rep.scrollIntoView({ behavior: "smooth", block: "start" }); }, 50); return; }
      var rg = $("#ring"), r = rg && rg.getBoundingClientRect(), w = d.createElement("div");
      w.className = "wipe"; w.setAttribute("aria-hidden", "true");
      if (r && r.width) { w.style.setProperty("--x", (r.left + r.width / 2) + "px"); w.style.setProperty("--y", (r.top + r.height / 2) + "px"); }
      body.appendChild(w); body.classList.add("is-wiping");
      requestAnimationFrame(function () { requestAnimationFrame(function () { w.classList.add("is-open"); }); });
      var t0 = performance.now(), last = -1, still = 0;
      (function wait() {   // espera a que el círculo cubra todo y la página termine de bajar
        var y = scrollY; still = (y === last) ? still + 1 : 0; last = y;
        if (performance.now() - t0 < 800 || (still < 6 && performance.now() - t0 < 2200)) return requestAnimationFrame(wait);
        body.classList.remove("is-wiping"); w.classList.add("is-out");
        setTimeout(function () { w.remove(); }, 500);
      })();
    }).observe(rep, { attributes: true, attributeFilter: ["hidden"] });
  }
  // Cómo leer una lectura (1/11): un botón en el encabezado del informe abre la guía de sellos y etiquetas.
  var gdlg = $("#guidedlg"), grep = $("#result");
  if (gdlg && grep && typeof gdlg.showModal === "function" && "MutationObserver" in window) {
    all("[data-close]", gdlg).forEach(function (b) { b.addEventListener("click", function () { gdlg.close(); }); });
    gdlg.addEventListener("click", function (e) { if (e.target === gdlg) gdlg.close(); });
    var addGuide = function () {
      var head = $("#result .rhead");
      if (!head || $(".guide-btn", head)) return;
      var b = d.createElement("button"); b.type = "button"; b.className = "m-btn m-btn--text guide-btn"; b.textContent = gdlg.getAttribute("data-btn");
      b.setAttribute("aria-haspopup", "dialog");
      b.addEventListener("click", function () { gdlg.showModal(); });
      gdlg.addEventListener("close", function () { b.focus(); });
      head.appendChild(b);
    };
    new MutationObserver(addGuide).observe($("#result-in") || grep, { childList: true });
  }
})();
