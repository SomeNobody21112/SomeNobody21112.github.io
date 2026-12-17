/* Sri Ramaanuja Dasan — portfolio
   Progressive enhancement. Nothing stays hidden without JS:
   the loader and image clips are gated behind html.js, and this
   script always ends with everything visible. */
/* theme toggle — dark (default) <-> light, persisted; pre-set in <head> to avoid flash */
(function () {
  var root = document.documentElement, btn = document.getElementById("themeBtn");
  function light() { return root.getAttribute("data-theme") === "light"; }
  function sync() { if (btn) { btn.setAttribute("aria-pressed", light() ? "true" : "false"); btn.setAttribute("aria-label", light() ? "Switch to dark theme" : "Switch to light theme"); } }
  sync();
  function flip() {
    if (light()) root.removeAttribute("data-theme"); else root.setAttribute("data-theme", "light");
    try { localStorage.setItem("theme", light() ? "light" : "dark"); } catch (e) {}
    sync();
    window.dispatchEvent(new Event("themechange"));
  }
  /* Ink-bleed switch, after codemure-official/ink-bleed-theme-changer (MIT).
     The browser snapshots the old page; the new theme spreads over it through
     an ink-blot mask from the click point (css: ::view-transition-new). */
  if (btn) btn.addEventListener("click", function (e) {
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return flip();
    var r = btn.getBoundingClientRect();
    var x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top + r.height / 2;
    var far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.style.setProperty("--ink-x", x + "px");
    root.style.setProperty("--ink-y", y + "px");
    root.style.setProperty("--ink-d", Math.ceil(far * 3.4) + "px"); // blot's inner edge sits at ~30% of its box
    root.classList.add("ink");
    document.startViewTransition(flip).finished.finally(function () { root.classList.remove("ink"); });
  });
})();

(function () {
  "use strict";

  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = matchMedia("(hover:hover) and (pointer:fine)").matches;
  var MONO = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
  var G = window.gsap;
  var ST = window.ScrollTrigger;
  try { if ("scrollRestoration" in history) history.scrollRestoration = "manual"; window.scrollTo(0, 0); } catch (e) {}
  var loader = document.getElementById("loader");
  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  var menuBtn = document.getElementById("menuBtn"), nav = document.getElementById("nav");
  if (menuBtn && nav) {
    var setMenu = function (open) { nav.classList.toggle("is-open", open); menuBtn.setAttribute("aria-expanded", open ? "true" : "false"); menuBtn.textContent = open ? "Close" : "Menu"; };
    menuBtn.addEventListener("click", function () { setMenu(!nav.classList.contains("is-open")); });
    document.querySelectorAll("#menu a").forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") setMenu(false); });
  }

  function showImages() {
    document.querySelectorAll(".loader__img, .hero__fig img").forEach(function (im) {
      im.style.clipPath = "inset(0 0 0 0)";
    });
  }

  /* ---- no GSAP / reduced motion: reveal statically ---- */
  if (!G || reduce) {
    showImages();
    if (loader) loader.parentNode.removeChild(loader);
    initLenis(); // harmless if it bails
    initCursor();
    initShell();
    initTerminalType();
    initWork();
    initLens(); initAscii();
    initQuant();
    initGithub();
    return;
  }

  G.registerPlugin(ST);
  initShell();

  /* ================= LENIS smooth scroll ================= */
  var lenis = null;
  function initLenis() {
    if (typeof window.Lenis === "undefined" || reduce) return;
    lenis = new window.Lenis({ duration: 1.1, smoothWheel: true,
      easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); } });
    if (ST) lenis.on("scroll", ST.update);
    G.ticker.add(function (time) { lenis.raf(time * 1000); });
    G.ticker.lagSmoothing(0);
    // anchor links through Lenis
    document.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener("click", function (e) {
        var t = document.querySelector(a.getAttribute("href"));
        if (t) { e.preventDefault(); lenis.scrollTo(t, { offset: 0 }); }
      });
    });
  }

  /* ================= LOADER sequence ================= */
  var numEl = document.getElementById("loaderNum");
  var fillEl = document.getElementById("loaderFill");
  var statusEl = document.getElementById("loaderStatus");
  var counter = { v: 0 }, lastStatus = "";
  // boot log mapped to his real stack — reads like a system coming up
  var STATUS = [[0, "booting srd.os"], [14, "loading model weights"], [31, "quantizing · fp32 → 2-bit"],
    [48, "spinning up RAWRS"], [66, "decoding the signal"], [83, "compiling the next one"], [100, "ready."]];
  function statusFor(v) { var s = STATUS[0][1]; for (var i = 0; i < STATUS.length; i++) if (v >= STATUS[i][0]) s = STATUS[i][1]; return s; }

  var tl = G.timeline();
  tl.to(counter, { v: 100, duration: 1.7, ease: "power1.inOut",
      onUpdate: function () {
        var v = Math.round(counter.v);
        if (numEl) numEl.textContent = String(v).padStart(3, "0");
        if (statusEl) { var s = statusFor(v); if (s !== lastStatus) { statusEl.textContent = s; lastStatus = s; } }
      } }, 0)
    .to(fillEl, { width: "100%", duration: 1.7, ease: "power1.inOut" }, 0)
    .to(".loader__img", { clipPath: "inset(0% 0 0 0)", duration: 1.1, ease: "power3.out" }, 0.3)
    .to(".loader__meta, .loader__bar, .loader__count, .loader__frame",
        { opacity: 0, duration: 0.5, ease: "power2.in" }, 1.8)
    .to(loader, { yPercent: -100, duration: 0.9, ease: "power4.inOut" }, 2.0)
    .add(startHero, 2.2)
    .set(loader, { display: "none" });
  // coming back from a case study: skip the boot sequence, keep it one continuous site
  if (document.referrer.indexOf(location.origin) === 0) tl.progress(1);

  function startHero() {
    var h = G.timeline({ defaults: { ease: "power4.out" } });
    h.from(".hero__title .w", { yPercent: 118, duration: 1.1, stagger: 0.09 })
      .from(".eyebrow span, .hero__index", { y: 14, opacity: 0, duration: 0.6, stagger: 0.05 }, "-=0.7")
      .to(".hero__fig img", { clipPath: "inset(0 0 0% 0)", scale: 1, duration: 1.2, ease: "power3.out" }, "-=0.8")
      .from(".hero__fig figcaption", { opacity: 0, duration: 0.6 }, "-=0.4")
      .from(".hero__say > *", { y: 20, opacity: 0, duration: 0.7, stagger: 0.1 }, "-=0.9")
      .add(function () { if (ST) ST.refresh(); });
  }

  initLenis();

  /* ================= scroll reveals ================= */
  G.utils.toArray("[data-reveal], .sec-head__title, .about__h, .catyard__nap").forEach(function (el) {
    G.from(el, { y: 24, opacity: 0, duration: 0.7, ease: "expo.out",
      scrollTrigger: { trigger: el, start: "top 90%" } });
  });

  G.utils.toArray(".contact__big .w").forEach(function (el) {
    G.from(el, { yPercent: 118, duration: 1.1, ease: "power4.out",
      scrollTrigger: { trigger: el, start: "top 92%" } });
  });

  /* ================= count-up ================= */
  G.utils.toArray(".stat__num").forEach(function (el) {
    var target = parseFloat(el.getAttribute("data-count"));
    var suffix = el.getAttribute("data-suffix") || "";
    if (isNaN(target)) return;
    var o = { v: 0 };
    G.to(o, { v: target, duration: 1.8, ease: "power2.out",
      scrollTrigger: { trigger: el, start: "top 92%" },
      onUpdate: function () { el.textContent = Math.round(o.v).toLocaleString("en-US") + suffix; } });
  });

  /* ================= custom cursor ================= */
  function initCursor() {
    if (!fine || reduce) return;
    document.body.classList.add("has-cursor");
    var cur = document.querySelector(".cursor");
    var x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
    addEventListener("mousemove", function (e) { x = e.clientX; y = e.clientY; });
    (window.gsap ? window.gsap.ticker.add : requestAnimationFrame)(tick);
    function tick() {
      cx += (x - cx) * 0.2; cy += (y - cy) * 0.2;
      cur.style.transform = "translate(" + cx + "px," + cy + "px)";
      if (!window.gsap) requestAnimationFrame(tick);
    }
    document.querySelectorAll("[data-cursor]").forEach(function (el) {
      var view = el.getAttribute("data-cursor") === "view";
      el.addEventListener("mouseenter", function () {
        cur.classList.add(view ? "is-view" : "is-hover"); });
      el.addEventListener("mouseleave", function () {
        cur.classList.remove("is-view", "is-hover"); });
    });
  }
  initCursor();
  initWork();
  initLens(); initAscii();
  initQuant();
  initGithub();

  /* ================= code terminal typewriter ================= */
  initTerminalType();
  function initTerminalType() {
    var code = document.getElementById("termCode");
    if (!code) return;
    // The code is real text in the HTML (readable with no JS, by screen readers,
    // and by link previews). The typewriter replays it from those spans.
    var toks = Array.prototype.map.call(code.children, function (s) {
      return [s.textContent, s.className];
    });
    if (reduce || !toks.length) return;
    var ti = 0, ci = 0, span = null;
    var run = { started: false };
    function step() {
      if (ti === 0 && ci === 0) code.textContent = "";
      if (ti >= toks.length) return;
      var t = toks[ti];
      if (ci === 0) { span = document.createElement("span"); if (t[1]) span.className = t[1]; code.appendChild(span); }
      span.textContent += t[0][ci];
      ci++;
      if (ci >= t[0].length) { ti++; ci = 0; }
      var ch = t[0][ci - 1];
      setTimeout(step, ch === "\n" ? 180 : 15 + Math.random() * 25);
    }
    // start when scrolled into view
    if (ST) {
      ST.create({ trigger: ".term", start: "top 80%", once: true,
        onEnter: function () { if (!run.started) { run.started = true; step(); } } });
    } else { step(); }
  }

  addEventListener("load", function () { if (ST) ST.refresh(); });

  /* ================= interactive shell ================= */
  function initShell() {
    var screen = document.getElementById("cliScreen");
    var form = document.getElementById("cliForm");
    var input = document.getElementById("cliInput");
    var cli = document.getElementById("cli");
    if (!screen || !form || !input) return;
    var hist = [], hi = -1;

    function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }
    function pad(s, n) { s = String(s); return s.length >= n ? s : s + new Array(n - s.length + 1).join(" "); }
    function out(html, cls) { var d = document.createElement("pre"); d.className = "row" + (cls ? " " + cls : ""); d.innerHTML = html; screen.appendChild(d); screen.scrollTop = screen.scrollHeight; }
    function prompt(cmd) { out('<span class="mut">visitor@srd:~$</span> <span class="cmd">' + esc(cmd) + "</span>"); }

    var projects = {
      rawrs: ["RAWRS", "document AI and reviewer tools · WinVinaya internship", "work/rawrs.html"],
      teekay: ["Teekay Non Woven", "customer catalogue, quote flow and owner admin", "work/teekay.html"],
      alfred: ["Alfred", "Linux voice agent with approval controls and resumable research", "work/alfred.html"],
      thadam: ["Thadam", "audit intelligence over 476,781 lifecycle events", "work/thadam.html"],
      ichnova: ["ICHNOVA", "blind radio-signal decoder tested on real broadcasts", "work/ichnova.html"],
      llama: ["llama.cpp #30630", "merged NumPy Q1_0/Q2_0 GGUF quantization", "https://github.com/ggml-org/llama.cpp/pull/30630"]
    };
    function go(url) { if (/^work\//.test(url)) { location.href = url; return; } try { window.open(url, "_blank", "noopener"); } catch (e) {} }

    function neofetch() {
      var art = ["   ____  ____  ____", "  / ___||  _ \\|  _ \\", "  \\___ \\| |_) | | | |", "   ___) |  _ <| |_| |", "  |____/|_| \\_\\____/"];
      var info = ["visitor@srd", "-----------", "host: St. Joseph's Inst. of Tech", "focus: Forward Deployed Engineering", "shell: zsh", "editor: VS Code · nvim", "stack: Python · TS · FastAPI · React", "merged: llama.cpp #30630", "education: B.E. CSE student"];
      var n = Math.max(art.length, info.length), rows = [];
      for (var i = 0; i < n; i++) rows.push('<span class="asc">' + esc(pad(art[i] || "", 24)) + '</span><span class="mut">' + esc(info[i] || "") + "</span>");
      return rows.join("\n");
    }

    var commands = {
      help: function () {
        return ['<span class="hd">commands</span>',
          '  <span class="cmd">whoami</span>     who I am',
          '  <span class="cmd">about</span>      the longer version',
          '  <span class="cmd">ls</span>         list projects',
          '  <span class="cmd">open</span> &lt;x&gt;   open a project from ls',
          '  <span class="cmd">skills</span>     the toolkit',
          '  <span class="cmd">contact</span>    where to find me',
          '  <span class="cmd">goto</span> &lt;x&gt;   jump to work · about · path · oss · cat · contact',
          '  <span class="cmd">theme</span>      switch light / dark',
          '  <span class="cmd">neofetch</span>   system info',
          '  <span class="cmd">clear</span>      clear the screen',
          '<span class="mut">  …and a few it won’t tell you about.</span>'].join("\n");
      },
      whoami: function () { return "sri ramaanuja dasan — 2nd-yr CSE, Chennai. builds &amp; ships AI end to end."; },
      about: function () { return "I build AI software around real workflows, from customer delivery to evaluation and open-source systems work. I measure against benchmarks and keep systems reviewable and reversible. Long game: found my own company."; },
      ls: function () { return Object.keys(projects).map(function (k) { var p = projects[k]; return '<span class="cmd">' + pad(k, 10) + '</span><span class="mut">' + esc(p[1]) + "</span>"; }).join("\n"); },
      open: function (a) {
        if (!a) return "usage: open &lt;project&gt; — run ls to see projects";
        var p = projects[a.toLowerCase()];
        if (!p) return "not found: " + esc(a) + " — try: " + Object.keys(projects).join(", ");
        go(p[2]); return 'opening <a href="' + p[2] + '">' + esc(p[0]) + "</a> …";
      },
      skills: function () {
        return ['<span class="mut">ml   </span> Qwen2.5-VL · embeddings · anomaly/survival · GGUF quant',
          '<span class="mut">lang </span> Python · TypeScript · React · FastAPI',
          '<span class="mut">ops  </span> Docker · CI · pytest · git'].join("\n");
      },
      contact: function () {
        return ['email    <a href="mailto:sriramaanujadasan2007@gmail.com">sriramaanujadasan2007@gmail.com</a>',
          'phone    <a href="tel:+917305289070">+91 73052 89070</a>',
          'github   <a href="https://github.com/SomeNobody21112" target="_blank" rel="noopener">@SomeNobody21112</a>',
          'linkedin <a href="https://linkedin.com/in/sri-ramaanuja-dasan" target="_blank" rel="noopener">in/sri-ramaanuja-dasan</a>',
          'site     <a href="https://somenobody21112.github.io" target="_blank" rel="noopener">somenobody21112.github.io</a>'].join("\n");
      },
      email: function () { go("mailto:sriramaanujadasan2007@gmail.com"); return 'opening mail to <a href="mailto:sriramaanujadasan2007@gmail.com">sriramaanujadasan2007@gmail.com</a> …'; },
      call: function () { return 'phone <a href="tel:+917305289070">+91 73052 89070</a>'; },
      github: function () { go("https://github.com/SomeNobody21112"); return "opening GitHub …"; },
      linkedin: function () { go("https://linkedin.com/in/sri-ramaanuja-dasan"); return "opening LinkedIn …"; },
      neofetch: function () { return neofetch(); },
      goto: function (a) {
        var ids = { work: "work", about: "about", path: "experience", oss: "opensource", cat: "catyard", contact: "contact" };
        var el = document.getElementById(ids[(a || "").toLowerCase()]);
        if (!el) return "usage: goto &lt;" + Object.keys(ids).join("|") + "&gt;";
        var dlg = document.getElementById("cmdk"); if (dlg && dlg.open) dlg.close();
        if (lenis) lenis.scrollTo(el); else el.scrollIntoView();
        return "→ " + esc(a);
      },
      theme: function () { var b = document.getElementById("themeBtn"); if (b) b.click(); return "theme switched."; },
      echo: function (a) { return esc(a || ""); },
      date: function () { return esc(new Date().toString()); },
      sudo: function (a) {
        if (/^hire\s+sri/i.test(a || "")) {
          secret(); setTimeout(function () { location.href = "mailto:sriramaanujadasan2007@gmail.com?subject=Let%27s%20talk"; }, 1600);
          return "[sudo] password for recruiter: ********\nchecking sudoers … recruiter is in the sudoers file.\naccess granted. opening mail …";
        }
        return "nice try. this incident will be reported. (try: sudo hire sri)";
      },
      rm: function (a) { if (/-\w*r\w*f|-\w*f\w*r/.test(a || "")) { secret(); return "Vladimir is sitting on the keyboard. nothing was deleted."; } return "rm: refusing. this site is append-only."; },
      coffee: function () { secret(); return "418 I'm a teapot.\n(Chennai runs on filter coffee. come by.)"; },
      cat: function (a) { if (/vlad|pawtin/i.test(a || "")) { secret(); return "meow. he's in his yard, mid-page. try <span class=\"cmd\">goto cat</span>"; } return "cat: " + esc(a || "") + ": no such file. (try: cat vladimir)"; },
      vim: function () { secret(); return "you are now in vim. there is no escape.\n(kidding. Esc closes this.)"; },
      quantize: function () {
        var dlg = document.getElementById("cmdk"); if (dlg && dlg.open) dlg.close();
        if (window.fun) { secret(); window.fun.quantize(); } return "quantizing page → Q2_0 …";
      },
      history: function () { return hist.length ? hist.map(function (h, i) { return "  " + (i + 1) + "  " + esc(h); }).join("\n") : "(empty)"; },
      clear: function () { screen.innerHTML = ""; return null; }
    };
    function secret() { if (window.fun) window.fun.found("secret"); }
    commands.projects = commands.ls;
    commands.man = commands.help;

    function run(line) {
      prompt(line);
      var parts = line.trim().split(/\s+/);
      var name = (parts.shift() || "").toLowerCase();
      if (!name) return;
      hist.push(line); hi = hist.length;
      var fn = commands[name];
      if (!fn) { out('command not found: ' + esc(name) + ' — type <span class="cmd">help</span>'); return; }
      var r = fn(parts.join(" "));
      if (r != null) out(r);
    }

    form.addEventListener("submit", function (e) { e.preventDefault(); var v = input.value; input.value = ""; run(v); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowUp") { e.preventDefault(); if (hi > 0) { hi--; input.value = hist[hi] || ""; } }
      else if (e.key === "ArrowDown") { e.preventDefault(); if (hi < hist.length - 1) { hi++; input.value = hist[hi] || ""; } else { hi = hist.length; input.value = ""; } }
      else if (e.key === "Tab") {
        e.preventDefault();
        var pre = input.value.trim().toLowerCase();
        if (pre) { var m = Object.keys(commands).filter(function (k) { return k.indexOf(pre) === 0; }); if (m.length === 1) input.value = m[0] + " "; }
      }
    });
    // terminal captures scroll ONLY after you click into it; click outside / Esc releases it.
    if (cli) {
      cli.addEventListener("click", function (e) {
        if (e.target.tagName !== "A") input.focus();
        screen.setAttribute("data-lenis-prevent", ""); cli.classList.add("cli--active");
      });
      document.addEventListener("click", function (e) {
        if (!cli.contains(e.target)) { screen.removeAttribute("data-lenis-prevent"); cli.classList.remove("cli--active"); }
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") { screen.removeAttribute("data-lenis-prevent"); cli.classList.remove("cli--active"); input.blur(); }
      });
    }

    out('<span class="mut"># srd.sh — interactive shell. type </span><span class="cmd">help</span><span class="mut"> to begin.</span>');

    // the shell lives in a native <dialog>: focus trap, Esc and top layer for free
    var dlg = document.getElementById("cmdk"), btn = document.getElementById("cmdBtn");
    if (!dlg || !dlg.showModal) return;
    function openCmd() { if (!dlg.open) { dlg.showModal(); input.focus(); } }
    if (btn) btn.addEventListener("click", openCmd);
    document.addEventListener("keydown", function (e) {
      var t = e.target, typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if (e.key === "/" && !typing && !dlg.open) { e.preventDefault(); openCmd(); }
    });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); }); // backdrop
  }

  /* ================= work — horizontal gallery ================= */
  function initWork() {
    var sec = document.querySelector(".work"),
        track = document.getElementById("workTrack"),
        vp = document.getElementById("workViewport");
    if (!sec || !track || !vp) return;
    if (!G || !ST || reduce || !matchMedia("(min-width:760px)").matches) {
      sec.classList.add("work--native");
      return;
    }
    var amount = function () { return Math.max(0, track.scrollWidth - vp.offsetWidth); };
    G.to(track, { x: function () { return -amount(); }, ease: "none",
      scrollTrigger: { trigger: sec, start: "top top",
        end: function () { return "+=" + (amount() * 1.7 + 1); },
        pin: true, scrub: 0.6, anticipatePin: 1, invalidateOnRefresh: true } });
  }

  /* ================= interactive ASCII portrait ================= */
  function initAscii() {
    var cv = document.getElementById("asciiCanvas"),
        stage = document.getElementById("asciiStage"),
        src = document.getElementById("asciiSrc");
    if (!cv || !cv.getContext || !stage || !src) return;
    var ctx = cv.getContext("2d");
    var ramp = " .:-=+*#%@";
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var cols = 0, rows = 0, cw = 0, ch = 0, data = null, W = 0, H = 0, ready = false;
    var mouse = { x: -1e4, y: -1e4, on: false };

    function lum(i) { return (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255; }
    function sample() {
      if (!src.naturalWidth) return false;
      var oc = document.createElement("canvas"); oc.width = cols; oc.height = rows;
      var o = oc.getContext("2d");
      var ir = src.naturalWidth / src.naturalHeight, gr = cols / rows, sw, sh, sx, sy;
      if (ir > gr) { sh = src.naturalHeight; sw = sh * gr; sx = (src.naturalWidth - sw) / 2; sy = 0; }
      else { sw = src.naturalWidth; sh = sw / gr; sx = 0; sy = (src.naturalHeight - sh) / 2; }
      o.drawImage(src, sx, sy, sw, sh, 0, 0, cols, rows);
      data = o.getImageData(0, 0, cols, rows).data; return true;
    }
    function size() {
      var r = stage.getBoundingClientRect(); W = r.width; H = r.height;
      if (!W || !H) return;
      cv.width = Math.floor(W * dpr); cv.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var cell = W < 420 ? 5.4 : 6.2;
      cols = Math.max(36, Math.floor(W / cell));
      rows = Math.max(44, Math.floor(H / (cell * 1.32)));
      cw = W / cols; ch = H / rows;
      ready = sample();
    }
    var frame = 0, raf = 0, running = false;
    function render(full) {
      if (!ready && !sample()) return;
      var lt = document.documentElement.getAttribute("data-theme") === "light";
      ctx.fillStyle = lt ? "#e7e4db" : "#0a0a0a"; ctx.fillRect(0, 0, W, H);
      ctx.textBaseline = "top"; ctx.textAlign = "left";
      ctx.font = "700 " + (ch * 1.05).toFixed(1) + "px " + MONO;
      var iR = lt ? 20 : 236, iG = lt ? 17 : 233, iB = lt ? 13 : 227;
      for (var y = 0; y < rows; y++) {
        for (var x = 0; x < cols; x++) {
          var v = lum((y * cols + x) * 4); if (lt) v = 1 - v;
          v = Math.pow(v, 0.92); // gentle lift so shadowed face cells still read
          var cx = x * cw, cy = y * ch, near = 0;
          if (mouse.on) { var dx = cx - mouse.x, dy = cy - mouse.y, d = Math.sqrt(dx * dx + dy * dy); near = d < 160 ? 1 - d / 160 : 0; }
          var shim = full ? 0 : 0.018 * Math.sin(x * 0.55 + y * 0.5 + frame * 0.05);
          var L = Math.min(1, Math.max(0, v + shim * (1 - near)));
          var idx = Math.round(L * (ramp.length - 1));
          if (near > 0) idx = Math.min(ramp.length - 1, idx + Math.round(near * 2.2));
          if (idx <= 0 && near <= 0) continue;
          var a = 0.3 + 0.66 * L;
          if (near > 0) {
            a = Math.min(1, a + near * 0.5);
            var rr = Math.round(iR + (255 - iR) * near), gg = Math.round(iG + (40 - iG) * near * 0.9), bb = Math.round(iB + (52 - iB) * near * 0.9);
            ctx.fillStyle = "rgba(" + rr + "," + gg + "," + bb + "," + a.toFixed(3) + ")";
          } else ctx.fillStyle = "rgba(" + iR + "," + iG + "," + iB + "," + a.toFixed(3) + ")";
          ctx.fillText(ramp[idx], cx, cy);
        }
      }
    }
    function loop() { if (!running) return; frame++; render(false); raf = requestAnimationFrame(loop); }
    function start() { if (!running && ready) { running = true; loop(); } }
    function stop() { running = false; cancelAnimationFrame(raf); }
    stage.addEventListener("mousemove", function (e) { var r = stage.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.on = true; });
    stage.addEventListener("mouseleave", function () { mouse.on = false; });
    window.addEventListener("themechange", function () { if (!running) render(true); });
    function boot() {
      size();
      if (reduce) { render(true); return; }
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(function (en) { en.forEach(function (e) { e.isIntersecting ? start() : stop(); }); }, { threshold: 0.05 }).observe(stage);
      } else start();
    }
    if (src.complete && src.naturalWidth) boot(); else src.addEventListener("load", boot);
    var rt; addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { size(); if (reduce || !running) render(true); }, 200); });
  }

  /* ================= hero ASCII lens =================
     The photo stays a still image. Under the cursor, a soft circle of it turns into
     characters (brightness -> glyph), with a thin red rim. Raw WebGL, no library;
     renders only while the lens is open. Off for touch, reduced motion, no WebGL. */
  function initLens() {
    var cv = document.getElementById("heroLens"), fig = cv && cv.parentNode, img = fig && fig.querySelector("img");
    if (!cv || !img || !fine || reduce) return;
    var gl = cv.getContext("webgl", { premultipliedAlpha: false, antialias: false });
    if (!gl) return;
    var CH = " .:-=+*#%@", CELL = 9, RAD = 150, N = CH.length;
    var VS = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
    var FS = [
      "precision mediump float;",
      "uniform sampler2D uImg,uGlyph;uniform vec2 uRes,uMouse,uScale,uOff;uniform float uR,uCell,uN;",
      "vec3 photo(vec2 uv){return texture2D(uImg,uOff+uv*uScale).rgb;}",
      "void main(){",
      " vec2 f=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);",
      " float d=distance(f,uMouse), m=1.-smoothstep(uR*.55,uR,d);",
      " vec3 base=photo(f/uRes);",
      " if(m<=0.){gl_FragColor=vec4(base,1.);return;}",
      " vec2 cell=floor(f/uCell), c=(cell+.5)*uCell;",
      " float l=pow(dot(photo(c/uRes),vec3(.299,.587,.114)),.6);",  // lift the dark photo's midtones
      " float i=floor(clamp(l,0.,.999)*uN); vec2 q=fract(f/uCell);",
      " float a=texture2D(uGlyph,vec2((i+q.x)/uN,q.y)).a;",
      " vec3 ink=vec3(.925,.914,.89), bg=vec3(.04);",
      " float rim=smoothstep(uR*.6,uR*.86,d)*(1.-smoothstep(uR*.86,uR,d));",
      " vec3 asc=mix(bg,mix(ink,vec3(.9,.14,.23),rim),a);",
      " gl_FragColor=vec4(mix(base,asc,m),1.);",
      "}"].join("\n");
    function sh(t, src) { var o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; }
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    function U(n) { return gl.getUniformLocation(pr, n); }
    function tex(unit, src) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); });
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    }
    // glyph atlas: the ten characters side by side, white on transparent
    var at = document.createElement("canvas"), G2 = 48; at.width = G2 * N; at.height = G2;
    var ax = at.getContext("2d"); ax.fillStyle = "#fff"; ax.textAlign = "center"; ax.textBaseline = "middle";
    ax.font = "500 " + Math.round(G2 * 0.82) + "px " + MONO;
    for (var k = 0; k < N; k++) ax.fillText(CH[k], k * G2 + G2 / 2, G2 / 2 + 2);
    var ready = false;
    function load() { if (ready || !img.naturalWidth) return; tex(0, img); tex(1, at); gl.uniform1i(U("uImg"), 0); gl.uniform1i(U("uGlyph"), 1); ready = true; size(); }
    var W = 0, H = 0, dpr = Math.min(2, window.devicePixelRatio || 1);
    function size() {
      var r = fig.getBoundingClientRect(); W = r.width; H = r.height; if (!W || !H) return;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); gl.viewport(0, 0, cv.width, cv.height);
      // reproduce object-fit:cover + object-position of the <img>
      var A = W / H, B = img.naturalWidth / img.naturalHeight, pos = getComputedStyle(img).objectPosition.split(" ").map(parseFloat);
      var sx = 1, sy = 1; if (A > B) sy = B / A; else sx = A / B;
      gl.uniform2f(U("uScale"), sx, sy); gl.uniform2f(U("uOff"), (1 - sx) * (pos[0] / 100), (1 - sy) * ((isNaN(pos[1]) ? 50 : pos[1]) / 100));
      gl.uniform2f(U("uRes"), cv.width, cv.height); gl.uniform1f(U("uCell"), CELL * dpr); gl.uniform1f(U("uN"), N);
    }
    var mx = 0, my = 0, r = 0, tr = 0, raf = 0;
    function frame() {
      r += (tr - r) * 0.14;
      if (r < 0.5 && tr === 0) { r = 0; cv.classList.remove("is-on"); raf = 0; return; }
      gl.uniform2f(U("uMouse"), mx * dpr, my * dpr); gl.uniform1f(U("uR"), r * dpr);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(frame);
    }
    fig.addEventListener("pointermove", function (e) {
      if (!ready) return;
      var b = fig.getBoundingClientRect(); mx = e.clientX - b.left; my = e.clientY - b.top; tr = RAD;
      cv.classList.add("is-on"); if (!raf) raf = requestAnimationFrame(frame);
    });
    fig.addEventListener("pointerleave", function () { tr = 0; });
    if (img.complete) load(); else img.addEventListener("load", load);
    addEventListener("resize", function () { if (ready) size(); });
  }

  /* ================= live quantization (float32 -> 2-bit) ================= */
  function initQuant() {
    var stage = document.getElementById("quantStage"),
        cv = document.getElementById("quantCv");
    if (!stage || !cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var W = 0, H = 0, C = 0, R = 0;
    var RED = "rgba(255,40,52,", FG = "236,233,227";
    var LV = [0, 1 / 3, 2 / 3, 1], CODE = ["00", "01", "10", "11"]; // 2-bit levels

    function size() {
      var r = stage.getBoundingClientRect(); W = Math.round(r.width); H = Math.round(r.height);
      if (!W || !H) return;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      C = W < 560 ? 12 : 18; R = W < 560 ? 6 : 7;
    }
    function px(n) { return Math.round(n) + 0.5; } // crisp 1px strokes
    function field(c, r, t) {
      return 0.5 + 0.5 * (0.6 * Math.sin(c * 0.5 + r * 0.4 + t * 0.7) + 0.4 * Math.sin(c * 0.9 - r * 0.3 + t * 1.1 + 1.3));
    }
    function pdf(x, t) { // wobbling weight-value distribution
      return (Math.exp(-Math.pow((x - 0.46) / 0.17, 2)) + 0.5 * Math.exp(-Math.pow((x - 0.68) / 0.12, 2))) * (0.9 + 0.1 * Math.sin(t * 0.9));
    }

    function draw(t) {
      var phase = (t % 7) / 7;
      var front = phase * (R + 2);                       // sweep rows then hold
      var q = Math.max(0, Math.min(1, front / R)); q = q * q * (3 - 2 * q);
      ctx.fillStyle = "#060606"; ctx.fillRect(0, 0, W, H);
      var padX = Math.max(20, W * 0.05), mW = W - padX * 2;

      /* ---- weight matrix (top) ---- */
      var mTop = H * 0.17, mH = H * 0.4, tw = mW / C, th = mH / R;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      var codeFont = "700 " + Math.max(9, Math.min(15, th * 0.34)).toFixed(0) + "px " + MONO;
      for (var r = 0; r < R; r++) {
        var rq = Math.max(0, Math.min(1, front - r));    // this row's collapse 0..1
        for (var c = 0; c < C; c++) {
          var v = field(c, r, t), lv = Math.round(v * 3), qv = LV[lv];
          var g = Math.round(14 + (v + (qv - v) * rq) * 224);
          var x0 = Math.round(padX + c * tw), y0 = Math.round(mTop + r * th);
          var x1 = Math.round(padX + (c + 1) * tw), y1 = Math.round(mTop + (r + 1) * th);
          ctx.fillStyle = "rgb(" + g + "," + g + "," + g + ")";
          ctx.fillRect(x0 + 1, y0 + 1, (x1 - x0) - 2, (y1 - y0) - 2);   // crisp tile, 1px gutter
          if (rq >= 1) {
            ctx.fillStyle = g > 130 ? "rgba(6,6,6,.82)" : "rgba(" + FG + ",.92)";
            ctx.font = codeFont; ctx.fillText(CODE[lv], (x0 + x1) / 2, (y0 + y1) / 2 + 1);
          }
        }
      }
      if (front > 0 && front < R) {                      // red sweep line
        var fy = mTop + Math.min(R, front) * th;
        ctx.strokeStyle = RED + ".95)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(padX, px(fy)); ctx.lineTo(padX + mW, px(fy)); ctx.stroke();
      }
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.fillStyle = RED + ".95)"; ctx.font = "600 11px " + MONO;
      ctx.fillText("weight matrix  ·  " + Math.max(0, Math.min(R, Math.floor(front))) + "/" + R + " rows quantized", padX, mTop - 12);
      ctx.fillStyle = "rgba(" + FG + ",.42)"; ctx.font = "500 10.5px " + MONO;
      ctx.fillText("32-bit float", padX, mTop + mH + 18);
      ctx.textAlign = "right"; ctx.fillStyle = q > 0.5 ? RED + ".9)" : "rgba(" + FG + ",.42)";
      ctx.fillText("2-bit · 4 levels", padX + mW, mTop + mH + 18); ctx.textAlign = "left";

      /* ---- value distribution (bottom): continuous → 4 spikes ---- */
      var hTop = H * 0.68, hH = H * 0.2, hBase = hTop + hH, hW = mW, NB = 80;
      ctx.strokeStyle = "rgba(" + FG + ",.18)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padX, px(hBase)); ctx.lineTo(padX + hW, px(hBase)); ctx.stroke();
      var vals = [], peak = 0, total = 0, mass = [0, 0, 0, 0];
      for (var i = 0; i <= NB; i++) { var xv = i / NB, p = pdf(xv, t); vals.push(p); if (p > peak) peak = p; total += p; mass[Math.round(xv * 3)] += p; }
      if (q < 1) {                                       // continuous area, fades out
        ctx.fillStyle = "rgba(" + FG + "," + (0.15 * (1 - q)).toFixed(3) + ")";
        ctx.beginPath(); ctx.moveTo(padX, hBase);
        for (var i2 = 0; i2 <= NB; i2++) ctx.lineTo(padX + (i2 / NB) * hW, hBase - (vals[i2] / peak) * hH);
        ctx.lineTo(padX + hW, hBase); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(" + FG + "," + (0.5 * (1 - q)).toFixed(3) + ")"; ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (var i3 = 0; i3 <= NB; i3++) { var xx = padX + (i3 / NB) * hW, yy = hBase - (vals[i3] / peak) * hH; i3 ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
        ctx.stroke();
      }
      var bw = Math.max(8, hW * 0.05);                   // 4 collapsed bars, fade in
      for (var k = 0; k < 4; k++) {
        var bx = Math.max(padX + bw / 2, Math.min(padX + hW - bw / 2, padX + LV[k] * hW));
        var bh = Math.min(hH, (mass[k] / total) * hH * 3.2 * q);
        if (q > 0.02) { ctx.fillStyle = q > 0.6 ? "rgb(224,224,224)" : "rgba(" + FG + "," + q.toFixed(3) + ")"; ctx.fillRect(Math.round(bx - bw / 2), Math.round(hBase - bh), Math.round(bw), Math.round(bh)); }
        ctx.fillStyle = "rgba(" + FG + ",.5)"; ctx.font = "500 9px " + MONO; ctx.textAlign = "center";
        ctx.fillText(CODE[k], bx, hBase + 13);
      }
      ctx.textAlign = "left";
      ctx.strokeStyle = "rgba(" + FG + ",.16)"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; // decision boundaries
      [1 / 6, 0.5, 5 / 6].forEach(function (b) { var X = padX + b * hW; ctx.beginPath(); ctx.moveTo(px(X), hTop - 6); ctx.lineTo(px(X), hBase); ctx.stroke(); });
      ctx.setLineDash([]);
      var scanX = padX + (phase % 1) * hW;               // red decision marker, swept
      ctx.strokeStyle = RED + ".85)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px(scanX), hTop - 6); ctx.lineTo(px(scanX), hBase); ctx.stroke();
      ctx.fillStyle = "rgba(" + FG + ",.45)"; ctx.font = "500 10.5px " + MONO; ctx.fillText("Δ = block scale / 3", padX, hTop - 6);
      ctx.textAlign = "right"; ctx.fillStyle = RED + ".9)"; ctx.fillText("weight distribution → four levels", padX + hW, hTop - 6); ctx.textAlign = "left";
    }

    var raf = 0, running = false;
    function loop(now) { if (!running) return; draw(now * 0.001 * 2.2); raf = requestAnimationFrame(loop); }
    function start() { if (!running) { running = true; raf = requestAnimationFrame(loop); } }
    function stop() { running = false; cancelAnimationFrame(raf); }

    size();
    if (reduce) { draw(3.2); }
    else if ("IntersectionObserver" in window) { new IntersectionObserver(function (en) { en.forEach(function (e) { e.isIntersecting ? start() : stop(); }); }, { threshold: 0.05 }).observe(stage); }
    else start();
    window.addEventListener("themechange", function () { if (!running) draw(3.2); });
    var rt2; addEventListener("resize", function () { clearTimeout(rt2); rt2 = setTimeout(function () { size(); if (reduce) draw(3.2); }, 200); });
  }

  /* ================= live GitHub stats ================= */
  function initGithub() {
    var wrap = document.getElementById("ghStats"),
        list = document.getElementById("ghRepos"),
        note = document.getElementById("ghNote");
    if (!wrap) return;
    var U = "SomeNobody21112";
    function set(k, v) { var el = wrap.querySelector('[data-gh="' + k + '"]'); if (el) el.textContent = v; }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    function mon(d) { return new Date(d).toLocaleDateString("en-US", { month: "short", year: "numeric" }); }
    function fail() { if (note) note.textContent = "GitHub is rate-limited right now — see github.com/" + U; }

    fetch("https://api.github.com/users/" + U)
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (u) {
        set("repos", u.public_repos);
        set("since", new Date(u.created_at).getFullYear());
        return fetch("https://api.github.com/users/" + U + "/repos?per_page=100&sort=pushed");
      })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (repos) {
        if (!Array.isArray(repos)) throw 0;
        var own = repos.filter(function (x) { return !x.fork; });
        var langs = {}; own.forEach(function (x) { if (x.language) langs[x.language] = 1; });
        set("langs", Object.keys(langs).length);
        var last = own.reduce(function (m, x) { var d = new Date(x.pushed_at); return d > m ? d : m; }, new Date(0));
        set("active", last > new Date(0) ? mon(last) : "—");
        var SKIP = { "somenobody21112": 1, "iot-maintenance": 1 };
        var top = own.filter(function (x) { return !SKIP[x.name.toLowerCase()] && !/inai[\s_-]?aram/i.test(x.name); })
          .sort(function (a, b) {
            return ((b.description ? 1 : 0) - (a.description ? 1 : 0)) ||
                   (b.stargazers_count - a.stargazers_count) ||
                   (new Date(b.pushed_at) - new Date(a.pushed_at));
          })
          .slice(0, 6);
        if (top.length % 2) top.pop();  // ponytail: keep the receipts grid even
        if (list) list.innerHTML = top.map(function (x) {
          var star = x.stargazers_count > 0 ? "  ·  ★ " + x.stargazers_count : "";
          // ponytail: tiny fallback map for repos with no GitHub description
          var DESC = { ichnova: "Blind radio-signal decoder tested on real broadcasts and synthetic Doppler captures." };
          var d = x.description || DESC[x.name.toLowerCase()] || "";
          return '<li class="gh__repo"><a href="' + esc(x.html_url) + '" target="_blank" rel="noopener" data-cursor>' + esc(x.name) + ' ↗</a>' +
            '<p>' + (d ? esc(d) : "—") + '</p>' +
            '<span class="gh__meta">' + (x.language ? esc(x.language) : "—") + star + '  ·  ' + mon(x.pushed_at) + '</span></li>';
        }).join("");
        if (note) note.textContent = "live · api.github.com/users/" + U;
      })
      .catch(fail);
  }
})();
