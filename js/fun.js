/* fun.js — small things to find: a discoveries counter, Vladimir wandering off,
   and the page quantized to 2 bits. No libraries. Exposes window.fun. */
(function () {
  "use strict";
  var reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
  var $ = function (id) { return document.getElementById(id); };

  /* ---------------- discoveries ---------------- */
  var LIST = {
    palette: ["Opened the command palette", "Press / anywhere."],
    theme: ["Switched the theme", "The moon, top right."],
    ascii: ["Looked closer at the portrait", "Move across the ASCII portrait in About."],
    vladimir: ["Made friends with Vladimir", "Give Vladimir a treat. He's mid-page."],
    stray: ["Caught Vladimir wandering", "Sit still for a while. Someone wanders in."],
    quantize: ["Quantized the page to 2 bits", "The llama.cpp card has a button."],
    secret: ["Found a secret command", "The palette knows more than help admits. Try sudo."],
    koi: ["Changed the visitors", "Contact has visitors. Swap them."]
  };
  var KEYS = Object.keys(LIST), got = {};
  try { got = JSON.parse(localStorage.getItem("found") || "{}") || {}; } catch (e) {}
  var counter = $("found");
  var toastEl = document.createElement("div");
  toastEl.className = "toast"; toastEl.setAttribute("role", "status");
  document.body.appendChild(toastEl);

  function count() { return KEYS.filter(function (k) { return got[k]; }).length; }
  function paint() { if (counter) counter.textContent = count() + " / " + KEYS.length + " found"; }
  var toastT;
  function toast(t, ms) {
    toastEl.textContent = t; toastEl.classList.add("is-on");
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove("is-on"); }, ms || 3600);
  }
  function found(k) {
    if (!LIST[k] || got[k]) return;
    got[k] = 1;
    try { localStorage.setItem("found", JSON.stringify(got)); } catch (e) {}
    paint();
    var n = count();
    toast(n + " / " + KEYS.length + " · " + LIST[k][0] + (n === KEYS.length ? ". That's all of them. The email's in Contact." : ""));
  }
  if (counter) counter.addEventListener("click", function () {
    var left = KEYS.filter(function (k) { return !got[k]; });
    toast(left.length ? "Hint: " + LIST[left[0]][1] : "All " + KEYS.length + " found. You're thorough; I like that.");
  });
  paint();

  // hooks into what's already on the page
  var dlg = $("cmdk");
  if (dlg) new MutationObserver(function () { if (dlg.open) found("palette"); }).observe(dlg, { attributes: true, attributeFilter: ["open"] });
  addEventListener("themechange", function () { found("theme"); });
  var st = $("asciiStage"); if (st) st.addEventListener("pointermove", function () { found("ascii"); });
  ["catTreat", "catPlay", "catPet"].forEach(function (id) { var b = $(id); if (b) b.addEventListener("click", function () { found("vladimir"); }); });
  var cf = $("catForm"); if (cf) cf.addEventListener("submit", function () { found("vladimir"); });
  var kb = $("critterBtn"); if (kb) kb.addEventListener("click", function () { found("koi"); });

  /* ---------------- 2-bit page ----------------
     Pixelate + snap to four greys. Only the pieces on screen get the filter:
     filtering all of <main> froze a throttled CPU for 2.5 s; on-screen pieces cost ~nothing. */
  document.body.insertAdjacentHTML("beforeend",
    '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">' +
    '<filter id="q2" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">' +
    '<feFlood x="3" y="3" width="2" height="2"/><feComposite width="8" height="8"/><feTile result="g"/>' +
    '<feComposite in="SourceGraphic" in2="g" operator="in"/><feMorphology operator="dilate" radius="4"/>' +
    '<feColorMatrix type="saturate" values="0"/><feComponentTransfer>' +
    '<feFuncR type="discrete" tableValues="0 .33 .67 1"/><feFuncG type="discrete" tableValues="0 .33 .67 1"/>' +
    '<feFuncB type="discrete" tableValues="0 .33 .67 1"/></feComponentTransfer></filter></svg>');
  var qOn = false, qEls = [];
  function onScreen(root) {
    (function pick(el) {
      for (var i = 0; i < el.children.length; i++) {
        var c = el.children[i], r = c.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= innerHeight || !r.height || qEls.indexOf(c) >= 0) continue;
        if (r.height <= innerHeight * 1.5 || !c.children.length) { c.style.filter = "url(#q2)"; qEls.push(c); }
        else pick(c);
      }
    })(root);
  }
  function onScroll() { onScreen(document.querySelector("main")); }
  function quantize() {
    if (qOn) return; qOn = true;
    onScroll(); addEventListener("scroll", onScroll, { passive: true });
    found("quantize");
    toast("Q2_0 · 2 bits per weight · about 16× smaller. Restoring float32 in 3…", 3200);
    setTimeout(function () {
      removeEventListener("scroll", onScroll);
      qEls.forEach(function (el) { el.style.filter = ""; }); qEls = []; qOn = false;
    }, 3400);
  }
  var qb = $("q2Btn"); if (qb) qb.addEventListener("click", quantize);

  /* ---------------- Vladimir wanders ----------------
     After 20 s of no input he walks in along the bottom edge, knocks a letter off
     a heading on screen, sits, then trots off. Click him to go to his yard. */
  var SHEET = new Image(); SHEET.src = "assets/cat_sprites.png";
  var stray = null, sctx, sayEl, idleT, walks = 0, busy = false, phase = "", x = 0, target = 0, sitUntil = 0, last = 0;
  var LINES = ["Oops.", "That letter was bourgeois.", "Psst. My yard is mid-page. Click me.", "I'm not lost. I'm touring."];

  function idle() { clearTimeout(idleT); if (!busy && walks < 3) idleT = setTimeout(wander, 20000); }
  ["scroll", "pointermove", "keydown", "touchstart"].forEach(function (e) { addEventListener(e, idle, { passive: true }); });

  function yardOnScreen() {
    var y = $("catyard"); if (!y) return true;
    var r = y.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight;
  }
  function make() {
    stray = document.createElement("button");
    stray.type = "button"; stray.className = "stray";
    stray.setAttribute("aria-label", "Vladimir wandered off. Take him back to his yard");
    stray.innerHTML = '<span class="stray__say" aria-hidden="true"></span><canvas width="60" height="51" aria-hidden="true"></canvas>';
    document.body.appendChild(stray);
    sayEl = stray.firstChild; sctx = stray.lastChild.getContext("2d"); sctx.imageSmoothingEnabled = false;
    stray.addEventListener("click", function () {
      found("stray");
      var y = $("catyard"); if (y) y.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
      phase = "out"; sayEl.textContent = "";
    });
  }
  function knock() {
    var hs = document.querySelectorAll(".hero__title, .sec-head__title, .about__h, .catyard__nap, .contact__big");
    for (var i = 0; i < hs.length; i++) {
      var hb = hs[i].getBoundingClientRect();
      if (hb.top < 70 || hb.bottom > innerHeight - 90) continue;
      var tw = document.createTreeWalker(hs[i], NodeFilter.SHOW_TEXT), n, spots = [];
      while ((n = tw.nextNode())) for (var j = 0; j < n.data.length; j++) if (/[a-z]/i.test(n.data[j])) spots.push([n, j]);
      if (!spots.length) continue;
      var s = spots[Math.floor(Math.random() * spots.length)], rg = document.createRange();
      rg.setStart(s[0], s[1]); rg.setEnd(s[0], s[1] + 1);
      var hole = document.createElement("span"); rg.surroundContents(hole);
      var b = hole.getBoundingClientRect(), cs = getComputedStyle(hole);
      var fall = document.createElement("span");
      fall.className = "stray__letter"; fall.setAttribute("aria-hidden", "true"); fall.textContent = hole.textContent;
      ["fontFamily", "fontSize", "fontStyle", "fontWeight", "fontVariationSettings", "letterSpacing"].forEach(function (p) { fall.style[p] = cs[p]; });
      fall.style.left = b.left + "px"; fall.style.top = b.top + "px"; fall.style.lineHeight = b.height + "px";
      document.body.appendChild(fall);
      hole.style.visibility = "hidden";
      var dy = innerHeight - 24 - b.bottom, dx = (x - 10) - b.right; // land just left of him, clear of his speech bubble
      fall.animate([
        { transform: "translate(0,0) rotate(0deg)" },
        { transform: "translate(" + dx * 0.8 + "px," + dy + "px) rotate(80deg)", offset: 0.7 },
        { transform: "translate(" + dx * 0.9 + "px," + (dy - 26) + "px) rotate(110deg)", offset: 0.85 },
        { transform: "translate(" + dx + "px," + dy + "px) rotate(130deg)" }
      ], { duration: 1100, easing: "cubic-bezier(.45,0,.9,.6)", fill: "forwards" });
      setTimeout(function () { fall.remove(); hole.style.visibility = ""; }, 9000); // the letter climbs back
      return true;
    }
    return false;
  }
  function draw(now) {
    var run = phase === "out", fi = phase === "sit" ? 0 : Math.floor(now / (run ? 100 : 200)) % 6;
    sctx.clearRect(0, 0, 60, 51);
    if (SHEET.complete) sctx.drawImage(SHEET, fi * 20, (run ? 1 : 0) * 17, 20, 17, 0, 0, 60, 51);
    stray.style.transform = "translateX(" + Math.round(x) + "px)";
  }
  function step(now) {
    var dt = Math.min(50, now - (last || now)); last = now;
    if (phase === "in") {
      x += dt * 0.09;
      if (x >= target) { phase = "sit"; sitUntil = now + 7000; var flip = x > innerWidth / 2; stray.classList.toggle("is-left", flip); sayEl.style.maxWidth = Math.min(300, (flip ? x + 30 : innerWidth - x - 30) - 12) + "px"; sayEl.textContent = knock() ? LINES[Math.floor(Math.random() * 2)] : LINES[2 + Math.floor(Math.random() * 2)]; }
    } else if (phase === "sit") {
      if (now > sitUntil) { phase = "out"; sayEl.textContent = ""; }
    } else if (phase === "out") {
      x += dt * (reduce ? 99 : 0.28);
      if (x > innerWidth + 10) { stray.hidden = true; busy = false; last = 0; idle(); return; }
    }
    draw(now);
    requestAnimationFrame(step);
  }
  function wander() {
    if (busy || !SHEET.complete || yardOnScreen() || (dlg && dlg.open) || document.hidden) { idle(); return; }
    if (!stray) make();
    busy = true; walks++;
    target = innerWidth * (0.22 + Math.random() * 0.3);
    x = reduce ? target : -70; phase = "in"; last = 0; sayEl.textContent = "";
    stray.hidden = false;
    requestAnimationFrame(step);
  }
  idle();

  window.fun = { found: found, quantize: quantize, wander: wander };
})();
