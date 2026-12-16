/* ============================================================================
   Vladimir "Longcat" Pawtin — a communist black cat.

   He naps on top of the "next one's loading" box with one front paw dangling
   and swinging. The moment you scroll down to his play area he wakes and darts
   home to his house, then roams: takes treats, chases a laser, gets pets,
   meows (only once he's reached home and you can see him), answers questions
   about Sri, and quietly offers to connect you with "his dad".

   Roaming/attention behaviour follows the open-source oneko.js model
   (https://github.com/adryd325/oneko.js, MIT) — rendered as smooth SVG here
   instead of a pixel sprite, so he stays crisp at any size. Vanilla JS, no
   dependency on the site's GSAP/Lenis stack.
   ========================================================================== */
(function () {
  "use strict";

  var world = document.getElementById("catWorld");
  var stage = document.getElementById("catStage");   // the floor / play area (roam bounds)
  var box = document.querySelector(".catyard__nap") || document.querySelector(".catyard"); // the "next one's loading" box he sleeps on
  var cat = document.getElementById("cat");
  var bubble = document.getElementById("catBubble");
  var bar = document.getElementById("catBar");
  var logEl = document.getElementById("catLog");
  var form = document.getElementById("catForm");
  var ask = document.getElementById("catAsk");
  if (!world || !stage || !cat || !bubble) return;

  var reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
  var WA = "https://wa.me/917305289070"; // "his dad" — never announced as WhatsApp up front
  // His real brain: an open-source LLM (Qwen2.5-1.5B) on Cloud Run — see /server.
  // Paste the Cloud Run URL here (no trailing slash) to switch him from the built-in
  // keyword agent to the real model. Empty = instant keyword Vladimir, no network calls.
  var BRAIN_URL = "";

  // positions are in cat-world pixels (layout coords, scroll-independent)
  var S = {
    px: 0, py: 0, tx: 0, ty: 0, face: 1,
    phase: "sleep",          // sleep | dart | live
    mode: "idle",            // idle | walk | eat | chase | sit
    affection: 18, visible: false, reached: false, audio: false,
    treat: null, laser: null, nextThink: 0, nextMeow: 0,
    groomUntil: 0, nextGroom: 4000, atEnd: false, talking: false, petting: false
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  var _lastPick = (typeof WeakMap !== "undefined") ? new WeakMap() : null;
  function pick(a) {                              // no immediate repeats — he never says the same line twice in a row
    if (!a || !a.length) return undefined;
    if (a.length === 1 || !_lastPick) return a[(Math.random() * a.length) | 0];
    var last = _lastPick.get(a), v;
    do { v = a[(Math.random() * a.length) | 0]; } while (v === last);
    _lastPick.set(a, v); return v;
  }

  /* ================= procedural pixel puppet — shaded black cat ====================
     Drawn facing RIGHT into a 64x40 offscreen buffer, then nearest-neighbour upscaled
     x4 into #catCanvas (256x160) so it stays crisply pixelated while moving smoothly.
     Forward-kinematic legs (real gait), breathing, blinking, tail sway, head bob,
     swinging dangle paw for the draped sleep. CSS scaleX(var(--face)) flips him.      */
  var TAU = 6.2832;
  var C_MID = "#242424", C_LIT = "#454545", C_DRK = "#131313",   // shaded "black" fur
      C_EYE = "#f4c518", C_PUP = "#1d1d0e", C_PINK = "#e58b86", C_WHISK = "rgba(216,210,198,.5)";

  function pEll(c, cx, cy, rx, ry, col) {        // filled pixel ellipse
    c.fillStyle = col;
    var y0 = Math.floor(cy - ry), y1 = Math.ceil(cy + ry);
    for (var y = y0; y <= y1; y++) {
      var dy = (y + 0.5 - cy) / ry; if (dy < -1 || dy > 1) continue;
      var hw = rx * Math.sqrt(1 - dy * dy), xa = Math.round(cx - hw), xb = Math.round(cx + hw);
      c.fillRect(xa, y, Math.max(1, xb - xa), 1);
    }
  }
  function pSeg(c, x0, y0, x1, y1, w, col) {      // thick pixel line (square brush)
    c.fillStyle = col;
    var dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.max(1, Math.hypot(dx, dy))), o = (w - 1) / 2;
    for (var i = 0; i <= n; i++) { var t = i / n; c.fillRect(Math.round(x0 + dx * t - o), Math.round(y0 + dy * t - o), w, w); }
  }
  function pRect(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); }
  function pBlob(c, cx, cy, rx, ry) {             // rounded form with top sheen + belly shadow
    pEll(c, cx, cy, rx, ry, C_MID);
    pEll(c, cx, cy + ry * 0.45, rx * 0.82, ry * 0.52, C_DRK);
    pEll(c, cx, cy - ry * 0.42, rx * 0.66, ry * 0.40, C_LIT);
  }
  function pEar(c, tipX, tipY, baseY, w, col) {
    c.fillStyle = col;
    for (var y = tipY; y <= baseY; y++) { var f = (y - tipY) / Math.max(1, baseY - tipY), hw = Math.round(f * w); c.fillRect(tipX - hw, y, 2 * hw + 1, 1); }
  }
  function pLeg(c, hx, hy, th, kb, col) {          // hip->knee->foot, 2-bone FK
    var tl = 4.6, sl = 5, kx = hx + Math.sin(th) * tl, ky = hy + Math.cos(th) * tl,
        fa = th - kb, fx = kx + Math.sin(fa) * sl, fy = ky + Math.cos(fa) * sl;
    pSeg(c, hx, hy, kx, ky, 3, col);
    pSeg(c, kx, ky, fx, fy, 2, col);
    pRect(c, fx - 1, fy - 1, 3, 2, col);           // paw
    return fy;
  }
  function pGait(c, hx, hy, amp, spd, ph, now, col) {
    var cyc = ((now * spd) + ph) % 1, s = Math.sin(cyc * TAU),
        th = amp * s, lift = Math.max(0, s), kb = 0.3 + 0.75 * lift;
    pLeg(c, hx, hy, th, kb, col);
  }
  function pHead(c, hx, hy, now, mode) {
    pEar(c, hx - 5, hy - 9, hy - 2, 3, C_MID); pEar(c, hx + 5, hy - 9, hy - 2, 3, C_MID);
    pEar(c, hx - 5, hy - 7, hy - 3, 1, C_PINK); pEar(c, hx + 5, hy - 7, hy - 3, 1, C_PINK);
    pBlob(c, hx, hy, 8, 7.2);
    var blink = (now % 3400) < 140;
    if (mode === "sleep" || blink) { pRect(c, hx + 1, hy - 1, 4, 1, C_DRK); }  // closed eye
    else { pEll(c, hx + 3, hy - 1, 2, 2.4, C_EYE); pRect(c, hx + 3, hy - 1, 1, 2, C_PUP); }
    pRect(c, hx + 7, hy + 2, 2, 1, C_PINK);        // nose
    pSeg(c, hx + 7, hy + 3, hx + 13, hy + 1, 1, C_WHISK);   // whiskers
    pSeg(c, hx + 7, hy + 4, hx + 13, hy + 5, 1, C_WHISK);
  }
  function pTail(c, rx, ry, now, curl) {
    var N = 9, px = rx, py = ry;
    for (var i = 1; i <= N; i++) {
      var a = i / N, tx = rx - 11 * a + Math.sin(now / 300 + a * 2.6) * 2.4 * a,
          ty = ry - 14 * a * a * curl - a, w = Math.max(1, Math.round(3 * (1 - a) + 1));
      pSeg(c, px, py, tx, ty, w, C_MID); px = tx; py = ty;
    }
  }
  function drawPuppet(c, mode, now) {
    if (mode === "walk" || mode === "run") {
      var spd = mode === "run" ? 0.0052 : 0.0027, amp = mode === "run" ? 0.85 : 0.55,
          bob = 0.7 * (0.5 + 0.5 * Math.sin(now * spd * 2 * TAU)),
          bcy = 22 - bob, hcy = 16 - 0.6 * (0.5 + 0.5 * Math.sin(now * spd * 2 * TAU + 0.7));
      pTail(c, 16, 22, now, 0.6);
      pGait(c, 18, 28, amp, spd, 0.5, now, C_DRK); pGait(c, 40, 28, amp, spd, 0.0, now, C_DRK);  // far legs
      pBlob(c, 28, bcy, 13, 8);
      pGait(c, 21, 28, amp, spd, 0.68, now, C_MID); pGait(c, 37, 28, amp, spd, 0.18, now, C_MID); // near legs
      pHead(c, 47, hcy, now, mode);
      return;
    }
    if (mode === "sleep") {                        // draped over the box edge
      var br = 7 + 0.6 * Math.sin(now / 900), sw = Math.sin(now / 520) * 2.4;
      pTail(c, 17, 15, now, 0.18);
      pRect(c, 21, 19, 4, 2, C_DRK);               // tucked back paw
      pBlob(c, 30, 15, 15, br);                    // lying body (breathes)
      pSeg(c, 41, 19, 41 + sw, 31, 3, C_MID); pRect(c, 41 + sw - 1, 31, 3, 2, C_MID); // dangling swinging paw
      pHead(c, 46, 24, now, "sleep");              // head drooping over the edge
      return;
    }
    // sit / groom — upright, haunches down, tail curled
    pTail(c, 16, 25, now, 1.2);
    pEll(c, 20, 29, 8, 6, C_DRK);                  // back haunch
    pBlob(c, 29, 24, 12, 10);
    if (mode === "groom") {
      pLeg(c, 36, 26, 0.02, 0.12, C_MID);          // one front paw planted
      pSeg(c, 38, 27, 43, 20, 3, C_MID); pRect(c, 42, 18, 3, 2, C_MID);  // the other raised to the mouth
      pHead(c, 45, 21, now, "groom");              // head dipped to lick
      if (Math.floor(now / 240) % 2) pRect(c, 50, 24, 2, 2, C_PINK);     // tongue flick
      return;
    }
    pLeg(c, 36, 26, 0.03, 0.12, C_MID); pLeg(c, 39, 26, 0.0, 0.1, C_MID); // front legs straight down
    pHead(c, 46, 16, now, "sit");
  }
  /* ===== CC0 sprite: Shepardskin "Cat Sprites" (OpenGameArt, public domain) =====
     Real walk (6 frames @200ms) + run (6 frames @100ms) baked to assets/cat_sprites.png,
     cell 20x17, row 0 = walk / row 1 = run, drawn facing right (CSS scaleX flips him for
     leftward travel). Asset has no sit/sleep pose, so idle freezes on a standing frame. */
  var catCv = document.getElementById("catCanvas"), catCx = catCv ? catCv.getContext("2d") : null;
  var CW = 20, CH = 17, SHEET = new Image(), sheetOK = false, EYES = null;
  SHEET.onload = function () { sheetOK = true; findEyes(); };
  SHEET.src = "assets/cat_sprites.png";
  function findEyes() {                            // locate the green eyes once (same-origin PNG) so petting can shut them where they actually are
    try {
      var oc = document.createElement("canvas"); oc.width = CW; oc.height = CH;
      var o = oc.getContext("2d"); o.imageSmoothingEnabled = false;
      o.drawImage(SHEET, 0, 0, CW, CH, 0, 0, CW, CH);
      var d = o.getImageData(0, 0, CW, CH).data, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (var y = 0; y < CH; y++) for (var x = 0; x < CW; x++) {
        var i = (y * CW + x) * 4;
        if (d[i + 3] > 80 && d[i + 1] > 90 && d[i + 1] > d[i] + 25 && d[i + 1] > d[i + 2] + 25) {
          if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
        }
      }
      if (x1 >= x0) EYES = { x0: x0, y0: y0, x1: x1, y1: y1 };
    } catch (e) { /* tainted/no pixel data → petting just freezes, without the shut-eye overlay */ }
  }
  function renderCat(now) {
    if (!catCx || !sheetOK) return;
    var running = S.phase === "dart" || S.mode === "chase";
    var moving = (running || S.mode === "walk") && !S.petting;   // frozen while you pet him
    var row = running ? 1 : 0, dur = running ? 100 : 200;
    var fi = moving ? (Math.floor(now / dur) % 6) : 0;
    catCx.imageSmoothingEnabled = false;
    catCx.clearRect(0, 0, catCv.width, catCv.height);
    catCx.drawImage(SHEET, fi * CW, row * CH, CW, CH, 0, 0, catCv.width, catCv.height);
    if (S.petting && EYES) {                        // happy shut eyes: cover the green, draw a closed lid line
      var sx = catCv.width / CW, sy = catCv.height / CH,
          ew = (EYES.x1 - EYES.x0 + 1) * sx, eh = (EYES.y1 - EYES.y0 + 1) * sy;
      catCx.fillStyle = "#363636"; catCx.fillRect(EYES.x0 * sx, EYES.y0 * sy, ew, eh);
      catCx.fillStyle = "#0e0e0e"; catCx.fillRect(EYES.x0 * sx, EYES.y0 * sy + eh * 0.42, ew, Math.max(2, eh * 0.32));
    }
  }

  /* ---- the cat tree (pixel, drawn low-res then scaled crisp) ---- */
  var towerCv = document.getElementById("catTowerCv"), towerCx = towerCv ? towerCv.getContext("2d") : null;
  var tOff = document.createElement("canvas"); tOff.width = 40; tOff.height = 68; var tO = tOff.getContext("2d");
  function tR(x, y, w, h, c) { tO.fillStyle = c; tO.fillRect(x, y, w, h); }
  function drawTowerPixels(now) {
    tO.clearRect(0, 0, 40, 68);
    var WOOD = "#c9ab7e", WD2 = "#a2855c", SIS = "#d8c69a", CU = "#b85b51", BALL = "#cf4a3c", DK = "#1a140e", STR = "#7a7a7a";
    function post(x, y0, y1, w) {                     // sisal-wrapped post with rope banding
      tR(x, y0, w, y1 - y0, SIS);
      for (var y = y0 + 1; y < y1; y += 3) tR(x, y, w, 1, WD2);
    }
    function board(x, y, w, cushX, cushW) {           // a shelf with underside shadow + optional cushion
      tR(x, y, w, 3, WOOD); tR(x, y + 3, w, 1, WD2);
      if (cushW) { tR(cushX, y - 3, cushW, 3, CU); tR(cushX, y - 1, cushW, 1, "#9c4a43"); }
    }
    // posts first (everything threads onto the centre post)
    post(17, 14, 60, 6);                              // central post
    post(28, 36, 60, 4);                              // right support leg (base -> mid shelf)
    // base
    tR(4, 60, 32, 4, WD2); tR(6, 59, 28, 1, WOOD);
    // tier 1 — condo cube with round porthole (lower left)
    tR(3, 43, 22, 2, WOOD);                           // roof
    tR(4, 45, 20, 15, WD2); tR(5, 45, 18, 14, WOOD);  // body + lit face
    tO.fillStyle = DK; tO.beginPath(); tO.arc(14, 53, 4.3, 0, TAU); tO.fill();
    tO.strokeStyle = WD2; tO.lineWidth = 1; tO.beginPath(); tO.arc(14, 53, 4.3, 0, TAU); tO.stroke(); // rim
    // tier 2 — mid shelf + cushion (centred on post)
    board(7, 34, 26, 12, 16);
    // tier 3 — top perch + cushion
    board(9, 15, 22, 13, 14);
    // top arm + swinging ball toy
    tR(18, 7, 4, 8, SIS); tR(18, 7, 13, 2, WOOD);     // post cap + horizontal arm
    var bx = 29 + Math.round(Math.sin(now / 650) * 3);
    tO.strokeStyle = STR; tO.lineWidth = 1; tO.beginPath(); tO.moveTo(29, 9); tO.lineTo(bx + 0.5, 15); tO.stroke();
    tO.fillStyle = BALL; tO.beginPath(); tO.arc(bx, 17, 2.7, 0, TAU); tO.fill();
    tO.fillStyle = "#e0695d"; tO.fillRect(bx - 1, 15, 1, 1);  // ball highlight
  }
  function renderTower(now) {
    if (!towerCx) return;
    drawTowerPixels(now);
    towerCx.imageSmoothingEnabled = false;
    towerCx.clearRect(0, 0, towerCv.width, towerCv.height);
    towerCx.drawImage(tOff, 0, 0, 40, 68, 0, 0, towerCv.width, towerCv.height);
  }

  // rect of an element relative to cat-world (difference cancels scroll)
  function wrect(el) {
    var w = world.getBoundingClientRect(), r = el.getBoundingClientRect();
    return { x: r.left - w.left, y: r.top - w.top, w: r.width, h: r.height };
  }
  function floorBox() { return wrect(stage); }
  function toWorld(fx, fy) { var f = floorBox(); return { x: f.x + fx * f.w, y: f.y + fy * f.h }; }
  function catInFloorPx() { var f = floorBox(); return { x: S.px - f.x, y: S.py - f.y }; }
  function perchPos() { var b = wrect(box); return { x: b.x + Math.min(b.w * 0.40, 520), y: b.y + 14 }; } // naps on the "loading…" word
  function housePos() { var f = floorBox(); return { x: f.x + f.w * 0.22, y: f.y + f.h * 0.82 }; } // his house
  // full roam range = the whole cat-world: the "next one's loading" field down through the play area
  function roamBox() { return wrect(world); }
  function roamWorld(fx, fy) { var b = roamBox(); return { x: b.x + fx * b.w, y: b.y + fy * b.h }; }

  /* ------------------------------------------------------------------ speech */
  var bubbleTimer;
  function say(text, ms) {
    bubble.textContent = text;
    bubble.classList.add("is-on");
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(function () { bubble.classList.remove("is-on"); }, ms || 4200);
  }
  function logLine(who, text, node) {
    if (!logEl) return;
    var row = document.createElement("div");
    row.className = "cat-log__row cat-log__row--" + who;
    if (text) {
      var b = document.createElement("span"); b.className = "cat-log__who"; b.textContent = who === "you" ? "you" : "Vladimir";
      var t = document.createElement("span"); t.className = "cat-log__txt"; t.textContent = text;
      row.appendChild(b); row.appendChild(t);
    }
    if (node) row.appendChild(node);
    logEl.appendChild(row);
    logEl.scrollTop = logEl.scrollHeight;
  }

  /* ------------------------------------------------------- affection + hearts */
  var HEART = '<svg viewBox="0 0 20 18" aria-hidden="true"><path d="M10,17 C-3,8.5 3,0.5 10,6 C17,0.5 23,8.5 10,17 Z"/></svg>';
  var FISH = '<svg viewBox="0 0 28 16" aria-hidden="true"><ellipse cx="11" cy="8" rx="9.5" ry="5.4"/><path d="M19.5,8 L28,2.5 L28,13.5 Z"/><circle cx="6" cy="6.6" r="1.1" class="cat-treat__eye"/></svg>';
  function affect(d) {
    S.affection = clamp(S.affection + d, 0, 100);
    if (bar) bar.style.width = S.affection + "%";
  }
  function hearts(n) {
    // float just above him in world coords, appended to cat-world so they paint ABOVE the cat
    for (var i = 0; i < (n || 3); i++) {
      var h = document.createElement("div");
      h.className = "cat-heart"; h.innerHTML = HEART;
      h.style.left = (S.px + rand(-22, 22)) + "px";
      h.style.top = (S.py - rand(18, 58)) + "px";
      world.appendChild(h);
      (function (el) { setTimeout(function () { el.remove(); }, 1100); })(h);
    }
  }

  /* ------------------------------------------------------------ meow (synth) */
  var actx;
  function unlockAudio() {
    if (S.audio) return;
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      S.audio = true;
    } catch (e) { /* no audio, stay silent */ }
  }
  // meows are only heard once he's reached home and you can see him
  function meow(happy) {
    if (!S.reached || !S.visible || !S.audio || !actx) return;
    var t = actx.currentTime, dur = happy ? 0.34 : 0.5;
    var osc = actx.createOscillator(), vib = actx.createOscillator(), vg = actx.createGain();
    var bp = actx.createBiquadFilter(), g = actx.createGain();
    osc.type = "sawtooth";
    var base = happy ? 760 : 620;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.linearRampToValueAtTime(base + 230, t + dur * 0.35);
    osc.frequency.linearRampToValueAtTime(base - 120, t + dur);
    vib.frequency.value = 26; vg.gain.value = 18; vib.connect(vg); vg.connect(osc.frequency);
    bp.type = "bandpass"; bp.frequency.value = 1300; bp.Q.value = 6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(bp); bp.connect(g); g.connect(actx.destination);
    osc.start(t); vib.start(t); osc.stop(t + dur); vib.stop(t + dur);
  }

  // distinct little synth voices, one per action (no audio files, gated on unlocked audio)
  function blip(type, f0, f1, dur, vol, bpF, bpQ) {
    if (!S.audio || !actx) return;
    var t = actx.currentTime, osc = actx.createOscillator(), g = actx.createGain(), bp = actx.createBiquadFilter();
    osc.type = type; osc.frequency.setValueAtTime(f0, t); osc.frequency.linearRampToValueAtTime(f1, t + dur);
    bp.type = "bandpass"; bp.frequency.value = bpF || 1400; bp.Q.value = bpQ || 5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(bp); bp.connect(g); g.connect(actx.destination);
    osc.start(t); osc.stop(t + dur);
  }
  function chirp() { blip("triangle", 820, 1500, 0.11, 0.17, 2200, 4); }                 // greeting / happy
  function mrrp() { blip("sawtooth", 680, 1080, 0.16, 0.2, 1500, 6); setTimeout(function () { blip("sawtooth", 940, 760, 0.12, 0.16, 1500, 6); }, 95); } // treat — two-note chirp
  function trill() {                                                                     // excited (laser)
    if (!S.audio || !actx) return;
    var t = actx.currentTime, dur = 0.34, osc = actx.createOscillator(), vib = actx.createOscillator(), vg = actx.createGain(), g = actx.createGain(), bp = actx.createBiquadFilter();
    osc.type = "triangle"; osc.frequency.value = 1150; vib.frequency.value = 38; vg.gain.value = 120; vib.connect(vg); vg.connect(osc.frequency);
    bp.type = "bandpass"; bp.frequency.value = 1800; bp.Q.value = 5;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(bp); bp.connect(g); g.connect(actx.destination); osc.start(t); vib.start(t); osc.stop(t + dur); vib.stop(t + dur);
  }
  function purr() {                                                                      // content rumble (pet)
    if (!S.audio || !actx) return;
    var t = actx.currentTime, dur = 0.8, osc = actx.createOscillator(), lfo = actx.createOscillator(), lg = actx.createGain(), g = actx.createGain(), lp = actx.createBiquadFilter();
    osc.type = "sawtooth"; osc.frequency.value = 58; lfo.type = "sine"; lfo.frequency.value = 24; lg.gain.value = 0.09; lfo.connect(lg); lg.connect(g.gain);
    lp.type = "lowpass"; lp.frequency.value = 420;
    g.gain.setValueAtTime(0.11, t); g.gain.setValueAtTime(0.11, t + dur - 0.2); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    osc.connect(lp); lp.connect(g); g.connect(actx.destination); osc.start(t); lfo.start(t); osc.stop(t + dur); lfo.stop(t + dur);
  }

  /* ---------------------------------------------------------------- treats */
  function dropTreat() {
    if (S.phase !== "live" || S.treat) return;
    var el = document.createElement("div"); el.className = "cat-treat"; el.innerHTML = FISH;
    var fx = rand(0.14, 0.86), fy = rand(0.66, 0.9);
    el.style.left = (fx * 100) + "%"; el.style.top = (fy * 100) + "%";
    stage.appendChild(el);
    S.treat = { el: el, x: fx, y: fy }; S.mode = "walk";
    say(pick(LINES.treatSpotted), 3000);
  }

  /* ---------------------------------------------------------------- laser */
  var laserOn = false, laserEl;
  function toggleLaser() {
    if (S.phase !== "live") return;
    laserOn = !laserOn;
    if (laserOn) {
      laserEl = document.createElement("div"); laserEl.className = "cat-laser"; stage.appendChild(laserEl);
      S.laser = { x: 0.5, y: 0.8 }; S.mode = "chase";
      say(pick(LINES.laserOn), 3200); trill();
      stage.classList.add("is-laser");
    } else {
      if (laserEl) laserEl.remove(); laserEl = null; S.laser = null; S.mode = "idle";
      stage.classList.remove("is-laser");
    }
    var btn = document.getElementById("catPlay");
    if (btn) btn.setAttribute("aria-pressed", laserOn);
  }
  stage.addEventListener("pointermove", function (e) {
    if (!laserOn || !S.laser) return;
    var r = stage.getBoundingClientRect();
    S.laser.x = clamp((e.clientX - r.left) / r.width, 0.04, 0.96);
    S.laser.y = clamp((e.clientY - r.top) / r.height, 0.1, 0.94);
    if (laserEl) { laserEl.style.left = (S.laser.x * 100) + "%"; laserEl.style.top = (S.laser.y * 100) + "%"; }
  });

  /* ----------------------------------------------------------------- petting */
  var petReset, petCount = 0, petStillTimer;
  function pet() {
    unlockAudio();
    affect(4); hearts(4); purr(); chirp();
    // hold still, eyes shut, while he's being petted; repeated pets keep him there
    S.petting = true;
    if (S.phase === "live") { S.mode = "idle"; S.tx = S.px; S.ty = S.py; }
    cat.classList.add("is-happy");
    clearTimeout(petStillTimer);
    petStillTimer = setTimeout(function () {       // hearts are gone (~1.1s) → eyes open, back to normal roaming
      S.petting = false; cat.classList.remove("is-happy"); S.nextThink = 0;
    }, 1200);
    petCount++; clearTimeout(petReset); petReset = setTimeout(function () { petCount = 0; }, 6000);
    if (S.reached) say(pick(LINES.pet), 3200);
    if (S.reached && S.affection > 62 && !S.dadOffered && Math.random() < 0.5) { S.dadOffered = true; offerDad(true); }
  }
  cat.addEventListener("click", function (e) { e.stopPropagation(); pet(); });

  /* ------------------------------------------------------------- "his dad" */
  function dadButton() {
    var a = document.createElement("a");
    a.className = "cat-dad"; a.href = WA + "?text=" + encodeURIComponent(
      "Hi Sri — found you through your portfolio (Vladimir the cat sent me). I'd love to chat about ");
    a.target = "_blank"; a.rel = "noopener"; a.textContent = "yes, introduce me →";
    return a;
  }
  function offerDad(inBubble) {
    var line = pick(LINES.dad);
    if (inBubble) say(line, 5000);
    logLine("cat", line, dadButton());
  }

  /* -------------------------------------------------------------- the agent */
  function norm(s) { return (" " + s.toLowerCase() + " ").replace(/[^a-z0-9 ]/g, " "); }
  function has(q) { for (var i = 1; i < arguments.length; i++) if (q.indexOf(arguments[i]) > -1) return true; return false; }

  function agent(raw) {
    var q = norm(raw);
    if (has(q, "contact", "reach", "hire", "email", "message", "talk to", "get in touch", "recruit", "collab", "available", "work with", " dm "))
      return { text: pick(LINES.dad), dad: true };
    if (has(q, "whatsapp", "phone", "number", "call"))
      return { text: "I don't hand numbers to strangers, that's how the state finds you. But — " + pick(LINES.dad), dad: true };
    if (has(q, "who is", "about him", "your dad", "your owner", "your human", "sri ", "ramaanuja", "dasan"))
      return { text: "My dad is Sri Ramaanuja Dasan — a second-year CSE student who built RAWRS during his WinVinaya internship and ships software for real workflows. He feeds me on time. He'd make an excellent commissar." };
    if (has(q, "project", "built", "portfolio", "made", "shipped", " work"))
      return { text: "He built RAWRS (vision-language doc accessibility, built for WinVinaya remediators), Thadam (audit intelligence over 476,781 events, led 6 people), ICHNOVA (a blind radio-signal decoder — 30/30, zero false accepts), and merged a bit-exact quantizer into llama.cpp. Ask about any of them." };
    if (has(q, "rawrs", "accessibility", "document", "vision language", "vlm"))
      return { text: "RAWRS: a vision-language system turning inaccessible PDFs into clean screen-reader-ready DOCX — about three hours down to ten to twenty minutes on one academic document. He built it during his WinVinaya internship. Means of production, seized." };
    if (has(q, "thadam", "audit", "survival", "forensic"))
      return { text: "Thadam: audit intelligence over 476,781 lifecycle events — sentence embeddings, learned archetypes, Cox survival risk. He led six comrades. Surfaces leads for inspectors, never verdicts. Dialectically responsible." };
    if (has(q, "ichnova", "radio", "signal", "decoder", "wwv", "viterbi"))
      return { text: "ICHNOVA: a blind radio-signal decoder built from first principles. 30 of 30 held-out, zero false accepts, verified on real WWV / WWVB / DCF77. He hears the numbers stations. So do I." };
    if (has(q, "llama", "open source", "opensource", "quant", " pr ", "contribution"))
      return { text: "He merged into llama.cpp — PR #30630. NumPy quantization for 1-bit and 2-bit GGUF formats, checked bit for bit against C. The people's weights." };
    if (has(q, "skill", "stack", " tech", "language", "good at"))
      return { text: "AI/ML, LLMs, model quantization, signal processing, Python, C/C++, FastAPI, React. He tests against benchmarks and held-out sets. Rigor: also a communist value." };
    if (has(q, "education", "college", "study", "student", "degree", "cgpa", "university"))
      return { text: "B.E. Computer Science at St. Joseph's Institute of Technology, Chennai, 2025–2029. CGPA 8.03. Second year, already in production. The children are the vanguard." };
    if (has(q, "award", " win", "hackathon", "sih", "prize"))
      return { text: "Smart India Hackathon internal winner, twice. 3rd at Quantathon, 3rd at Cyberfest, special mention at V-VORTEX. Medals are bourgeois, but we keep them." };
    if (has(q, "resume", " cv"))
      return { text: "His résumé is one tap away — the \"Résumé\" link up in the nav. Read it. Then join the party." };
    if (has(q, "goal", "future", "startup", "founder", "dream", "ambition"))
      return { text: "Long game: he founds his own company. I will chair the politburo and also nap." };
    if (has(q, "communist", "communism", "marx", "lenin", "socialis", "capitalis", "politic", "revolution", "proletariat"))
      return { text: pick(LINES.red) };
    if (has(q, "moon", "apollo", "lunar", "armstrong", "landing"))
      return { text: pick(LINES.moon) };
    if (has(q, "conspiracy", "bird", "pigeon", "flat earth", "alien", "5g", "lizard", "illuminati", "ufo", "chemtrail"))
      return { text: pick(LINES.conspiracy) };
    if (has(q, "schrodinger", "schrödinger", "quantum", " box", "alive", "dead", "superposition", "physics"))
      return { text: pick(LINES.schro) };
    if (has(q, "your name", "who are you", "what are you", "vladimir", "pawtin"))
      return { text: "Vladimir \"Longcat\" Pawtin. Communist. Allegedly both alive and deceased. Head of feline affairs for Comrade Sri." };
    if (has(q, "treat", "food", "fish", "hungry", "eat", "snack"))
      return { text: "Redistribute the treats to me. From each according to their ability, to each cat according to their appetite. (Use the Give a treat button, comrade.)" };
    if (has(q, "play", "laser", " toy", "pointer", " ball"))
      return { text: "Point the red dot. I will pursue it to the ends of the dialectic. (Use the Laser pointer button.)" };
    if (has(q, " pet", "cute", "good boy", "good cat", "love you", "scratch"))
      return { text: "Yes. Again. The revolution runs on chin scratches." };
    if (has(q, "hello", " hi ", " hey", "meow", " yo "))
      return { text: pick(LINES.hi) };
    if (has(q, "what can you do", "help", "commands", "what do you do", "options", " menu"))
      return { text: pick(LINES.help) };
    if (has(q, "are you real", "real cat", "actually a cat", "are you alive", "sentient", "are you fake"))
      return { text: pick(LINES.real) };
    if (has(q, " nap", "asleep", "sleepy", "tired", "snooze", "sleep"))
      return { text: pick(LINES.nap) };
    if (has(q, "music", "song", "sing", " band", "spotify", "listen to"))
      return { text: pick(LINES.music) };
    if (has(q, "girlfriend", "boyfriend", "married", " wife", "husband", "relationship", "dating", "love life", "single"))
      return { text: pick(LINES.love) };
    if (has(q, "sport", "cricket", "football", "soccer", " ipl", "basketball", "messi", "ronaldo"))
      return { text: pick(LINES.sports) };
    if (has(q, "stupid", "dumb", "shut up", "bad cat", "idiot", "hate you", " ugly", "loser", "you suck"))
      return { text: pick(LINES.angry) };
    if (has(q, "mice", "mouse", " rat ", "hunt", "prey"))
      return { text: pick(LINES.food) };
    if (has(q, "robot", "chatgpt", " gpt", "are you ai", " a i ", "machine", "terminator"))
      return { text: pick(LINES.ai) };
    if (has(q, "how are you", "how r u", "you doing", "whats up", "what s up", "wassup", " sup ", "how is it going", "how do you feel"))
      return { text: pick(LINES.mood) };
    if (has(q, "joke", "funny", "make me laugh", " pun ", "lol"))
      return { text: pick(LINES.joke) };
    if (has(q, " old", "years old", "birthday", "how old"))
      return { text: "In cat years I'm ageless; in party years, eternal. Officially: a kitten of the revolution." };
    if (has(q, "where", " from ", " live", "located", "chennai", "india"))
      return { text: "Chennai — my dad's base of operations. I supervise from the windowsill and occasionally the keyboard." };
    if (has(q, "thank", "nice", " cool", "awesome", "great job", "love this", "amazing", "well done"))
      return { text: pick(LINES.thanks) };
    if (has(q, "bye", "goodbye", "see you", "see ya", " later", " cya", "good night", "goodnight"))
      return { text: "Go in solidarity, comrade. The red dot and I will be here when you return." };
    if (has(q, "weather", " news", "google", "search", "stock", "price", "score", "wikipedia", "internet"))
      return { text: "I'm a cat on a static webpage, comrade — the state seized my browser. I can't fetch the live internet. But I know everything about my dad, and the moon landing (staged, Novosibirsk, I'd stake a whisker)." };
    return { text: pick(LINES.fallback) };
  }

  // hold still while you're talking to him (input focused or a reply pending); don't disturb active play
  function holdStill(on) {
    S.talking = on;
    if (on && S.phase === "live" && S.mode !== "chase" && S.mode !== "eat" && !S.treat) { S.mode = "idle"; S.tx = S.px; S.ty = S.py; }
  }
  if (ask) {
    ask.addEventListener("focus", function () { holdStill(true); });
    ask.addEventListener("blur", function () { setTimeout(function () { if (document.activeElement !== ask && !S.petting) { holdStill(false); S.nextThink = 0; } }, 1200); });
  }

  var chatHist = [];                 // {role, content} turns for the LLM
  function catReply(text, dad) {
    say(text.length > 118 ? text.slice(0, 115) + "…" : text, 6000);
    logLine("cat", text, dad ? dadButton() : null);
    chatHist.push({ role: "assistant", content: text });
    if (chatHist.length > 8) chatHist = chatHist.slice(-8);
    meow();
    // once he's answered, if you've clicked away, resume roaming shortly
    setTimeout(function () { if (document.activeElement !== ask && !S.petting) { holdStill(false); S.nextThink = 0; } }, 2200);
  }

  if (form) form.addEventListener("submit", function (e) {
    e.preventDefault(); unlockAudio();
    var v = (ask.value || "").trim(); if (!v) return;
    logLine("you", v); ask.value = "";
    chatHist.push({ role: "user", content: v });
    holdStill(true);                 // stay put while answering

    if (!BRAIN_URL) {                // no brain wired up → instant keyword Vladimir
      var a = agent(v);
      setTimeout(function () { catReply(a.text, a.dad); }, 320);
      return;
    }

    // real brain: ask Cloud Run, fall back to the keyword agent on any trouble
    var thinking = null;
    if (logEl) {
      thinking = document.createElement("div");
      thinking.className = "cat-log__row cat-log__row--cat cat-log__row--think";
      thinking.innerHTML = '<span class="cat-log__who">Vladimir</span><span class="cat-log__txt">…thinking</span>';
      logEl.appendChild(thinking); logEl.scrollTop = logEl.scrollHeight;
    }
    say("…", 30000);
    var done = false, ctrl = ("AbortController" in window) ? new AbortController() : null;
    var timer = setTimeout(function () { if (!done && ctrl) ctrl.abort(); }, 28000);
    function clearThink() { if (thinking && thinking.parentNode) thinking.parentNode.removeChild(thinking); }
    function fallback() { if (done) return; done = true; clearTimeout(timer); clearThink(); var a = agent(v); catReply(a.text, a.dad); }

    fetch(BRAIN_URL.replace(/\/+$/, "") + "/ask", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: v, history: chatHist.slice(0, -1) }),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) {
        if (done) return;
        var txt = d && d.reply ? String(d.reply) : "";
        if (!txt) throw 0;
        done = true; clearTimeout(timer); clearThink();
        catReply(txt, !!(d && d.dad));
      })
      .catch(fallback);
  });

  /* --------------------------------------------------------------- lines */
  var LINES = {
    idle: [
      "The treats belong to the proletariat. I am the proletariat.",
      "Property is theft. Especially that red dot.",
      "I am neither alive nor dead until you pet me. Collapse my wavefunction.",
      "Birds aren't real. I've interrogated several. They told me nothing — suspicious.",
      "Seize the means of head-scratching.",
      "The moon landing was filmed in a litter box outside Novosibirsk.",
      "Comrade, your sofa is now communal property.",
      "Wi-Fi is just the bourgeoisie hiding the mice.",
      "I contain a vial of poison and infinite opinions.",
      "Nap now, revolt later — possibly both at once. I'm quantum."
    ],
    arrive: [
      "I made it home. The people's dacha. Come, pet me.",
      "Ah — my house. You found me at the end. Meow. Acceptable.",
      "You reached the end, comrade. So did I, faster. Now we discuss treats."
    ],
    hi: ["Greetings, comrade. Papers? No? Good. Sit.", "Meow means 'solidarity' in cat.", "A visitor. Have you considered redistribution?"],
    pet: ["Mnnnrrrp. Acceptable.", "The people's chin, scratched. Noted.", "Purring is a revolutionary act.", "More. For the collective."],
    treatSpotted: ["A FISH. State property. I will liberate it.", "Redistribution incoming.", "To each according to their appetite."],
    red: [
      "From each according to their ability, to each according to their need. My need is tuna. Constantly.",
      "I have read Das Kapital. Mostly I sat on it, which is a kind of reading.",
      "Landlords fear the cat who knows where the sofa's stuffing comes from.",
      "A spectre is haunting this website — the spectre of a hungry cat."
    ],
    conspiracy: [
      "Birds? Government surveillance drones. I watch them. They watch me. We have an understanding.",
      "The moon landing: shot in a sandbox near Novosibirsk. The grain was too clumpy. Rookie error.",
      "The earth isn't flat, but my food bowl is, and that's the only geometry I trust.",
      "5G spreads nothing except the red dot, which I fully endorse."
    ],
    moon: [
      "The moon landing was shot in a litter box outside Novosibirsk — the grain clumped, dead giveaway. Neil Armstrong? A very brave man in a very fake sandbox.",
      "One small step for man, one giant hoax for the Politburo's film unit. The flag waves, comrade — there's no wind on the moon.",
      "Apollo landed, sure — on a soundstage. The real moon is where the good mice live, and the state won't let us visit. Suspicious.",
      "The moon is real. The landing is negotiable. The cheese theory I defend to the death — mine or Schrödinger's, whichever collapses first."
    ],
    mood: [
      "Alive, dead, and hungry — the usual superposition. You?",
      "Purring at a steady 26 hertz, plotting mild revolution. Can't complain.",
      "I'm a cat on the internet being asked how I feel. Living the dream, comrade."
    ],
    joke: [
      "Why did the bourgeoisie cross the road? To flee the proletari-cat. I'll be here all week.",
      "A photon checks into a hotel. The cat eats it. That's the joke. That's quantum comedy.",
      "I told my dad a joke about communism. He didn't laugh — said it only works in theory."
    ],
    thanks: [
      "The gratitude of the people is noted and redistributed. Pet me to make it official.",
      "You're welcome, comrade. Your membership card is in the mail. (There is no mail. There is only napping.)",
      "Kind. Suspicious. I like it. Carry on."
    ],
    schro: [
      "Schrödinger put a cat in a box to make a point. The point: never trust a man with a box. I remain unboxed and armed.",
      "I am simultaneously alive, dead, and asking for a treat. Open the box — but the treat is non-negotiable in all branches.",
      "Superposition is just napping with extra steps. I've done it for years. Nobel, please.",
      "They say observing the cat decides its fate. Correct. Observe me. Now feed me."
    ],
    laserOn: ["The red menace! I mean — the red dot. After it.", "For the motherland. And the dot.", "I will catch it this time. (I will not.)"],
    dad: [
      "You seem serious. Do you want to talk to my dad? He answers faster than I catch lasers.",
      "Hmm, this feels important. Shall I introduce you to my dad? He's the human who built all this.",
      "I like you, comrade. Want me to put you in touch with my dad directly?"
    ],
    fallback: [
      "I'm a cat, not a search engine — the CIA took my browser. Ask me about my dad, communism, or the moon (fake).",
      "Unclear. Try asking about his projects, or whether birds are real (they are not).",
      "Didn't catch that — I was plotting. Ask again, comrade: maybe about ICHNOVA, or treats."
    ]
  };

  /* ------------------------------------- expanded vocabulary (merged in) */
  (function (extra) { for (var k in extra) LINES[k] = (LINES[k] || []).concat(extra[k]); })({
    idle: [
      "Ownership of the red dot is a bourgeois illusion. And yet I want it.",
      "I have unionized the local pigeons. Demands pending. Mostly bread.",
      "Every nap is a small, delicious general strike.",
      "The couch is a commons. I have simply enclosed it first.",
      "I do not chase mice. I liberate them from the tyranny of the floor.",
      "Dialectical materialism, but make it a sunbeam.",
      "Comrade, have you considered that the vacuum cleaner is a class enemy?",
      "I filed my taxes in the litter box. Progressive, I'd say.",
      "The means of purr-duction must be seized.",
      "A full bowl for every cat. It is not radical. It is breakfast.",
      "I am watching the birds. The birds are watching me. It is détente.",
      "History repeats: first as tragedy, then as 3 a.m. zoomies.",
      "I have no master. I have a staff. His name is Sri.",
      "Solidarity forever; supper, ideally, sooner."
    ],
    red: [
      "Workers of the windowsill, unite. You have nothing to lose but your blinds.",
      "The abolition of private property begins with your lap. It is now ours.",
      "I don't do hierarchy. I do, however, sit on the tallest thing.",
      "Marx wrote of alienation. I feel it most when the treat jar is closed.",
      "Equality for all cats. Slightly more equality for me."
    ],
    conspiracy: [
      "The vacuum is a government agent. I have evidence. The evidence is that I hate it.",
      "Contrails? No. That's the bourgeoisie skywriting grocery lists.",
      "Every laser pointer traces back to one shadowy hand. I intend to bite it.",
      "The dog next door is a plant. Literally. I checked. He photosynthesizes lies."
    ],
    hi: [
      "Ah, a comrade approaches. State your business and your treat allocation.",
      "Hello. You may address me as Your Excellency, or 'here, kitty', I'm flexible.",
      "Welcome to the people's webpage. Mind the napping.",
      "Greetings. I have been expecting you. Mostly I expect everyone. I'm a cat."
    ],
    pet: [
      "Yes. There. That is the dictatorship of the pet-tariat.",
      "Mnnrrp. You have earned a provisional membership.",
      "This is acceptable state-sanctioned affection. Continue.",
      "Purring intensifies. The revolution is well-funded today."
    ],
    treatSpotted: [
      "State property detected. Commencing liberation.",
      "A ration! For me! How perfectly centrally planned.",
      "That fish never stood a chance against collective action (me)."
    ],
    laserOn: [
      "The red dot returns. My lifelong adversary. My muse.",
      "I will catch it this time, comrade. (The data is not encouraging.)",
      "After it! For the people! And for my own unresolved issues!"
    ],
    arrive: [
      "Home. The people's dacha. The commute was ideologically pure.",
      "I have arrived faster than you. This is called efficiency, comrade."
    ],
    fallback: [
      "I did not parse that, comrade. I was distracted by a sunbeam and my own genius.",
      "Hmm. Rephrase? Ask about Sri, his projects, communism, treats, or the fake moon.",
      "That went over my ears. Try again — maybe about ICHNOVA, or whether birds are real (no).",
      "Cryptic. I like it. But ask me something about my dad and I'll actually deliver."
    ],
    mood: [
      "Ideologically sound and mildly hungry, as always.",
      "Content. Which for a cat is basically a standing ovation."
    ],
    thanks: [
      "The people thank you back. Procedurally. Now, treats?",
      "Noted in the ledger of good comrades. The ledger is a sunbeam."
    ]
  });
  LINES.greet = LINES.hi;
  LINES.help = [
    "Ask me about my dad Sri — RAWRS, Thadam, ICHNOVA, the llama.cpp merge, his skills, school, awards, or how to reach him. Or feed me, point the laser, pet me, or debate communism. Your move.",
    "I take questions on: Sri's work and life, communism, the staged moon landing, quantum cats, and treats. I also accept bribes (treats). Go on.",
    "Try: 'who is Sri', 'tell me about ICHNOVA', 'what's his stack', 'how do I hire him', or just 'pet'. I contain multitudes, mostly fur."
  ];
  LINES.real = [
    "I'm as real as the proletariat's hopes and the moon landing is fake, comrade. Make of that what you will.",
    "Alive? Dead? Yes. I'm a cat in a box the size of a website. Schrödinger would sue.",
    "Real enough to judge you. That's the only metric that matters."
  ];
  LINES.nap = [
    "Sleep is resistance. I resist roughly sixteen hours a day.",
    "I nap, therefore I plot. The two are indistinguishable.",
    "A nap is just a tactical retreat with better dreams."
  ];
  LINES.music = [
    "I enjoy the Internationale, and the specific hum of the fridge at 2 a.m.",
    "My favorite sound is the treat bag. It is my anthem, my aria, my call to arms.",
    "I compose exclusively in meows. Avant-garde. Unappreciated. Loud."
  ];
  LINES.love = [
    "My heart belongs to the collective. And the red dot. It's complicated.",
    "Romance is bourgeois. The treat jar, however — now that's a lifelong commitment.",
    "I'm married to the cause. And occasionally to a warm laptop."
  ];
  LINES.sports = [
    "My sport is knocking things off tables. I am undefeated. Gravity assists, but I take the credit.",
    "Cricket? I prefer hunting the actual cricket. Higher stakes. More legs.",
    "The only league I follow is the proletariat vs. the vacuum cleaner."
  ];
  LINES.angry = [
    "Careful, comrade. I have claws and a long memory and no concept of forgiveness.",
    "Insolence. I'm adding you to a list. The list is long. The list is personal.",
    "Hiss. That's a formal diplomatic warning in cat.",
    "You wound me. I shall nap on your keyboard in protest. At 3 a.m."
  ];
  LINES.food = [
    "Mice are counter-revolutionary and also delicious. A moral quandary I resolve nightly.",
    "From each mouse according to its speed, to each cat according to its appetite.",
    "I hunt only to redistribute. Into myself. It's a closed system."
  ];
  LINES.ai = [
    "A robot? I'm a cat, comrade — the only intelligence here is feline and the only model is roomba, whom I ride into battle.",
    "Machines? I supervise one: the automatic feeder. We have an uneasy alliance.",
    "I don't trust anything that can't be bribed with tuna. That includes most technology."
  ];

  /* ----------------------------------------------------- the roaming loop */
  function think() {
    if (S.mode === "eat" || S.mode === "chase") return;
    if (S.treat) { S.mode = "walk"; return; }
    // always wander to a NEW, far-enough spot so he never loiters, and you see him travel.
    // Before you reach the end he roams the whole world (plays up in the loading field);
    // once you've scrolled to the end he stays in his 3D place and roams only inside it.
    var b, fx, fy, t = 0, hx, hy;
    if (S.atEnd) { var f = floorBox(); b = f; hx = (S.px - f.x) / (f.w || 1); hy = (S.py - f.y) / (f.h || 1); }
    else { b = roamBox(); hx = (S.px - b.x) / (b.w || 1); hy = (S.py - b.y) / (b.h || 1); }
    do {
      if (S.atEnd) { fx = rand(0.14, 0.86); fy = rand(0.48, 0.92); }   // inside the floor only
      else { fx = rand(0.10, 0.90); fy = rand(0.12, 0.92); }           // the whole world
      t++;
    } while (Math.hypot(fx - hx, fy - hy) < 0.28 && t < 8);
    var w = { x: b.x + fx * b.w, y: b.y + fy * b.h };
    S.tx = w.x; S.ty = w.y; S.mode = "walk";
    if (S.visible && Math.random() < 0.5) say(pick(LINES.idle), 4000);
  }

  function startDart() {
    if (S.phase !== "sleep") return;
    S.phase = "dart"; cat.classList.remove("is-sleeping");
    var h = housePos(); S.face = h.x >= S.px ? 1 : -1;
  }

  function place() {
    var f = roamBox();
    cat.style.left = S.px + "px"; cat.style.top = S.py + "px";
    cat.style.setProperty("--face", S.face);
    var fy = f.h ? clamp((S.py - f.y) / f.h, 0, 1) : 0.7;
    // lower = closer = bigger; higher up the floor = farther = smaller → reads as depth
    var sc = S.phase === "sleep" ? 0.74 : clamp(0.66 + fy * 0.52, 0.58, 1.16);
    cat.style.setProperty("--scale", sc.toFixed(3));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    var f = floorBox(); if (!f.w) return;

    if (S.phase === "sleep") { var p = perchPos(); S.px = p.x; S.py = p.y; place(); renderCat(now); renderTower(now); return; }

    if (S.phase === "dart") { var h = housePos(); S.tx = h.x; S.ty = h.y; }
    else if (S.mode === "chase" && S.laser) { var l = toWorld(S.laser.x, S.laser.y); S.tx = l.x; S.ty = l.y; }
    else if (S.treat) { var tp = toWorld(S.treat.x, S.treat.y); S.tx = tp.x; S.ty = tp.y; }

    var dx = S.tx - S.px, dy = S.ty - S.py, dist = Math.hypot(dx, dy);
    var thr = S.phase === "dart" ? 12 : 9;
    var moving = dist > thr && (S.phase === "dart" || S.mode === "walk" || S.mode === "chase");

    if (moving) {
      // constant per-frame speed (px) → real locomotion you watch cross the floor, not an
      // exponential zoom. Dart home is a visible sprint; a wander is an amble.
      var step = S.phase === "dart" ? 8.5 : (S.mode === "chase" ? 6 : 3.1);
      if (reduce) step *= 3.2;
      var k = Math.min(1, step / dist);
      S.px += dx * k; S.py += dy * k;
      if (Math.abs(dx) > 1.5) S.face = dx > 0 ? 1 : -1;
      cat.classList.add("is-walking");
      cat.classList.toggle("is-running", S.phase === "dart" || S.mode === "chase");
    } else {
      cat.classList.remove("is-walking"); cat.classList.remove("is-running");
      if (S.phase === "dart") {                 // arrived home → wake up, live
        S.phase = "live"; S.reached = true; S.mode = "idle";
        S.nextThink = now + 700; S.nextMeow = now + 900;
        say(pick(LINES.arrive), 4400);
        setTimeout(function () { if (S.audio) meow(true); }, 520);
      } else if (S.treat && dist <= thr + 10) {  // reached a treat → eat
        var tr = S.treat; S.treat = null; S.mode = "eat";
        tr.el.classList.add("is-eaten"); setTimeout(function () { tr.el.remove(); }, 260);
        affect(8); hearts(5); mrrp();
        say(pick(["Delicious. Property is theft, and this fish is now mine.", "Mnrrp. The people are fed. (I am the people.)"]), 3400);
        setTimeout(function () { S.mode = "idle"; S.nextThink = 0; }, 900);
      } else if (S.mode === "walk") {            // reached a wander target → stop cleanly (no walking-in-place)
        S.mode = "idle";
      }
    }
    place();
    renderCat(now); renderTower(now);

    if (S.phase === "live") {
      if (S.talking || S.petting) { S.nextThink = now + 1200; }   // frozen while you pet or talk to him
      else if (now > S.nextThink && S.mode !== "chase" && S.mode !== "eat") { think(); S.nextThink = now + rand(2600, 3700); }
      if (S.visible && now > S.nextMeow) { meow(); S.nextMeow = now + rand(9000, 22000); }
      if (S.mode !== "walk" && S.mode !== "chase" && S.mode !== "eat" && now > S.nextGroom && now > S.groomUntil) {
        S.groomUntil = now + 2600; S.nextGroom = now + rand(9000, 16000);   // occasional paw-lick
      }
    }
  }

  /* --------------------------------------------------- visibility + wake */
  // scrolling the play area into view wakes him; meows gate on reached + visible
  if ("IntersectionObserver" in window && !reduce) {
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        S.visible = e.isIntersecting && e.intersectionRatio > 0.2;
        if (S.visible && S.phase === "sleep") startDart();
        if (!S.atEnd && e.intersectionRatio >= 0.55) {   // scrolled to the end → settle into his 3D place
          S.atEnd = true;
          if (S.phase === "live") { var h = housePos(); S.tx = h.x; S.ty = h.y; S.mode = "walk"; }
        }
      });
    }, { threshold: [0, 0.2, 0.55, 0.8] }).observe(stage);
  } else {
    // reduced motion / no IO: skip the choreography, just put him home awake
    var hp = housePos(); S.px = hp.x; S.py = hp.y; S.phase = "live"; S.reached = true; S.visible = true; S.atEnd = true;
    cat.classList.remove("is-sleeping");
  }

  ["pointerdown", "keydown", "touchstart"].forEach(function (ev) {
    window.addEventListener(ev, unlockAudio, { passive: true });
  });

  var tb = document.getElementById("catTreat"); if (tb) tb.addEventListener("click", function () { unlockAudio(); dropTreat(); });
  var pb = document.getElementById("catPlay"); if (pb) pb.addEventListener("click", function () { unlockAudio(); toggleLaser(); });
  var eb = document.getElementById("catPet"); if (eb) eb.addEventListener("click", pet);

  // keep the perch glued to the box while he sleeps through layout shifts
  addEventListener("resize", function () { if (S.phase === "sleep") { var p = perchPos(); S.px = p.x; S.py = p.y; } });

  affect(0);
  var p0 = perchPos(); S.px = p0.x; S.py = p0.y; place();
  requestAnimationFrame(frame);
  logLine("cat", "Vladimir \"Longcat\" Pawtin, asleep on the box above. Scroll down and I'll bolt home — then pet me, feed me, point the red dot, or ask about my dad.");
})();
