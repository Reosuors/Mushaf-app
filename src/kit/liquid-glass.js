/* Liquid Glass v6 — vanilla JS. No dependencies.
   v6: LIVE page switching while dragging the tab capsule (page follows
   the tab underneath, like the reference), travelling specular shine on
   the capsule while it moves (highlight band + edge light shift with
   finger position and velocity), and gooey merged buttons that truly
   merge/split like liquid (metaball silhouette regenerated per frame;
   icons ride their circle, never distort/ghost).
   v5: slider glass-lens morph while dragging + page switch without
   ghost overlap (outgoing page fixed in place, fades fast, incoming
   delayed a beat). v4: interactive capsule drag (long-press or press-and-slide on the tab
   bar / segmented control: the glass follows your finger, highlights the
   item underneath, and springs into place with fling velocity on release,
   like iOS) + native-press feel (no tap highlight / focus ring / callout;
   see CSS). Motion fixes vs v2 (from Ahmad's screen recordings):
   - ONE persistent spring per animated value: retargeting carries velocity
     instead of spawning competing springs that fought over the transform
     (tab capsule / segmented thumb glitching & overlapping).
   - Capsule width is spring-animated too -> liquid stretch, no width jump.
   - init() is idempotent: v2 re-bound press/control listeners on every tab
     switch, stacking duplicate springs + ripples each time.
   - Overlays (sheet / action sheet / alert / popover / menu) are driven by
     interruptible JS springs, not CSS cubic-bezier + visibility, so open /
     close / re-open mid-flight is continuous, never abrupt.
   - Page switching crossfades (outgoing page stays rendered underneath)
     instead of display:none + opacity:0 keyframe = blank flash.
   - Press squish starts from the element's CURRENT scale with velocity
     carry, and CSS :active scale is disabled under .lg-js so the two no
     longer double-smooth / fight.
   Respects reduced motion. RTL-aware. */
(function (global) {
  "use strict";
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rtl = () => document.documentElement.dir === "rtl" ||
    getComputedStyle(document.documentElement).direction === "rtl";
  document.documentElement.classList.add("lg-js");

  /* ---- Spring presets: stiffness k, damping c, mass m ----
     iOS response ≈ 2π√(m/k), dampingRatio = c/(2√(km)).
     Tuned v3: indicator/sheet slightly more damped (no overshoot glitch
     past the target tab), press fast-in / soft-out. */
  /* Tuned against Ahmad's reference recording: capsule crosses a tab in
     ~0.35s with a whisper of overshoot (zeta ~0.8), sheets settle ~0.45s
     near-critically damped, alert pops with ~6% overshoot. */
  const PRESETS = {
    snappy:  { stiffness: 460, damping: 34, mass: 1 }, // segmented thumb
    capsule: { stiffness: 380, damping: 31, mass: 1 }, // tab indicator glide
    bouncy:  { stiffness: 340, damping: 24, mass: 1 }, // alert/popover pop
    soft:    { stiffness: 210, damping: 28, mass: 1 }, // sheet, morph
    page:    { stiffness: 300, damping: 34, mass: 1 }, // page enter
    pageOut: { stiffness: 560, damping: 44, mass: 1 }, // page exit: gone before enter peaks (no ghost overlap)
    lens:    { stiffness: 380, damping: 26, mass: 1 }, // slider pill -> glass lens morph
    gentle:  { stiffness: 140, damping: 24, mass: 1 }, // slow morphs
    stiff:   { stiffness: 700, damping: 44, mass: 1 }, // press-in
    release: { stiffness: 420, damping: 25, mass: 1 }, // press-out overshoot
  };

  /* Spring engine: semi-implicit Euler substeps, rAF driven.
     Retarget with setTarget() — position AND velocity carry over, exactly
     like UIKit. precision is relative to the value's scale so px springs
     and 0..1 springs both settle cleanly without a long tail. */
  function spring(opts) {
    let x = opts.from ?? 0, v = opts.velocity ?? 0, target = opts.to ?? 1;
    const p = { ...PRESETS[opts.preset || "snappy"], ...opts };
    let k = p.stiffness, c = p.damping; const m = p.mass || 1;
    const eps = opts.precision ?? Math.max(0.0008, Math.abs(target - x) * 0.0025);
    let raf = 0, last = 0, running = false, rested = false;
    function frame(now) {
      if (!last) last = now;
      let dt = Math.min((now - last) / 1000, 0.05); last = now;
      const steps = Math.max(1, Math.ceil(dt / (1 / 120))); dt /= steps; // substep: stable for k<=700
      for (let i = 0; i < steps; i++) {
        const F = -k * (x - target) - c * v;
        v += (F / m) * dt; x += v * dt;
      }
      opts.onUpdate?.(x, v);
      if (Math.abs(x - target) < eps && Math.abs(v) < eps * 12) {
        running = false; rested = true; v = 0;
        opts.onUpdate?.(target, 0); opts.onRest?.(); return;
      }
      raf = requestAnimationFrame(frame);
    }
    function kick() {
      if (running) return;
      if (reduced()) { x = target; v = 0; rested = true;
        opts.onUpdate?.(x, 0); opts.onRest?.(); return; }
      running = true; rested = false; last = 0;
      raf = requestAnimationFrame(frame);
    }
    kick();
    return {
      stop() { cancelAnimationFrame(raf); running = false; },
      setTarget(t, vel) { target = t; if (vel != null) v = vel; kick(); },
      jump(t) { target = t; x = t; v = 0; opts.onUpdate?.(x, 0); },
      setPreset(name) { const pr = PRESETS[name]; if (pr) { k = pr.stiffness; c = pr.damping; } },
      get value() { return x; }, get velocity() { return v; },
      get target() { return target; }, get atRest() { return rested; },
    };
  }
  /* Persistent per-element spring: reuse + retarget, never respawn.
     If the value was moved outside the spring (capsule drag), resync the
     spring to `from` first or release would jump back to the pre-drag
     position. `velocity` (px/s) seeds a fling on release. */
  function springTo(el, key, from, to, preset, apply, onRest, velocity) {
    const slot = "_lgSpring_" + key;
    if (el[slot]) { el[slot]._apply = apply; el[slot]._onRest = onRest;
      if (Math.abs(el[slot].value - from) > 0.01) el[slot].jump(from);
      el[slot].setPreset(preset); el[slot].setTarget(to, velocity); return el[slot]; }
    el[slot] = spring({ from, to, preset, velocity,
      onUpdate: (v, vel) => el[slot]._apply(el, v, vel),
      onRest: () => el[slot]._onRest?.() });
    el[slot]._apply = apply; el[slot]._onRest = onRest;
    return el[slot];
  }

  /* ---- Haptics ---- */
  let hapticsOn = true;
  const haptic = (pattern = 8) => { if (hapticsOn) try { navigator.vibrate?.(pattern); } catch {} };

  /* ---- Theme / glass mode: smooth, no colour flash ----
     CSS @property registers --lg-blur/--lg-saturate/--lg-opacity so the
     material crossfades; .lg-animating enables colour transitions only
     during the switch (permanent transitions would lag every press). */
  let themeTimer = 0;
  function smoothSwitch() {
    const h = document.documentElement;
    h.classList.add("lg-animating");
    clearTimeout(themeTimer);
    themeTimer = setTimeout(() => h.classList.remove("lg-animating"), 520);
  }
  function setTheme(t) {
    smoothSwitch();
    if (t === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.dataset.theme = t;
    try { localStorage.setItem("lg-theme", t); } catch {}
    document.dispatchEvent(new CustomEvent("lg:theme", { detail: t }));
  }
  function toggleTheme() {
    const cur = document.documentElement.dataset.theme ||
      (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    setTheme(cur === "dark" ? "light" : "dark"); haptic(10);
  }
  function setGlassMode(m) { smoothSwitch();
    document.documentElement.dataset.glassMode = m; haptic(6); }

  /* ---- Adaptive tint / intensity / contrast ---- */
  function hexToRgb(hex) {
    const h = hex.replace("#", ""); const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function setTint(color, mix = 0.35) {
    const [r, g, b] = Array.isArray(color) ? color : hexToRgb(color);
    const base = [255, 255, 255];
    const out = [r, g, b].map((v, i) => Math.round(base[i] + (v - base[i]) * mix));
    document.documentElement.style.setProperty("--lg-tint", out.join(" "));
    document.documentElement.style.setProperty("--lg-accent", `rgb(${r},${g},${b})`);
  }
  function sampleTint(source, mix = 0.4) {
    try {
      const c = document.createElement("canvas"); c.width = c.height = 16;
      const ctx = c.getContext("2d"); ctx.drawImage(source, 0, 0, 16, 16);
      const d = ctx.getImageData(0, 0, 16, 16).data; let r=0,g=0,b=0,n=0;
      for (let i = 0; i < d.length; i += 4) { r+=d[i]; g+=d[i+1]; b+=d[i+2]; n++; }
      setTint([r/n, g/n, b/n], mix); return true;
    } catch { return false; }
  }
  function setIntensity({ blur, opacity, saturate } = {}) {
    const s = document.documentElement.style;
    if (blur != null) s.setProperty("--lg-blur", blur + "px");
    if (opacity != null) s.setProperty("--lg-opacity", opacity);
    if (saturate != null) s.setProperty("--lg-saturate", saturate + "%");
  }
  function setContrast(on) {
    smoothSwitch();
    if (on) document.documentElement.dataset.contrast = "high";
    else document.documentElement.removeAttribute("data-contrast");
  }

  /* ---- Overlays: interruptible spring presentation ----
     progress p: 0 closed -> 1 open, one persistent spring per element.
     Closing then re-opening mid-flight reverses with velocity, like iOS. */
  const q = s => typeof s === "string" ? document.querySelector(s) : s;
  function backdrop() {
    let b = document.querySelector(".lg-backdrop");
    if (!b) { b = document.createElement("div"); b.className = "lg-backdrop";
      b.addEventListener("click", closeAll); document.body.append(b); }
    return b;
  }
  function overlayKind(el) {
    if (el.matches(".lg-alert")) return "alert";
    if (el.matches(".lg-popover,.lg-menu")) return "popover";
    return "sheet"; // sheet + action sheet
  }
  function applyOverlay(el, p) {
    el._lgP = p;
    const kind = overlayKind(el);
    const clamped = Math.max(0, Math.min(1, p));
    if (kind === "sheet") {
      el.style.transform = `translateY(${((1 - p) * 104).toFixed(3)}%)`;
      el.style.opacity = "";
      const b = document.querySelector(".lg-backdrop");
      if (b && el._lgBackdrop) b.style.opacity = (clamped * 1).toFixed(3);
    } else if (kind === "alert") {
      const s = 0.86 + 0.14 * p;
      el.style.transform = `translate(-50%,-50%) scale(${s.toFixed(4)})`;
      el.style.opacity = clamped.toFixed(3);
      const b = document.querySelector(".lg-backdrop");
      if (b && el._lgBackdrop) b.style.opacity = clamped.toFixed(3);
    } else { // popover / menu: grow from anchor edge
      const fromBottom = el.style.bottom && el.style.bottom !== "auto";
      el.style.transformOrigin = fromBottom ? "bottom center" : "top center";
      const s = 0.88 + 0.12 * p, dy = (fromBottom ? 6 : -6) * (1 - p);
      el.style.transform = `translateY(${dy.toFixed(2)}px) scale(${s.toFixed(4)})`;
      el.style.opacity = clamped.toFixed(3);
    }
  }
  function animateOverlay(el, to) {
    const preset = overlayKind(el) === "sheet" ? "soft" : "bouncy";
    if (!el._lgOverlaySpring) {
      el._lgOverlaySpring = spring({ from: el._lgP ?? 0, to, preset,
        precision: 0.0008,
        onUpdate: p => applyOverlay(el, p),
        onRest: () => {
          if ((el._lgP ?? 0) <= 0.001) {
            el.classList.remove("is-open", "is-closing");
            el.setAttribute("aria-hidden", "true");
            el.style.transform = ""; el.style.opacity = "";
            const b = document.querySelector(".lg-backdrop");
            if (b && !document.querySelector(".lg-sheet.is-open,.lg-alert.is-open,.lg-actionsheet.is-open"))
              { b.classList.remove("is-open"); b.style.opacity = ""; }
          } else el.classList.remove("is-closing");
        } });
    } else el._lgOverlaySpring.setTarget(to);
  }
  function openSheet(sel) {
    const el = q(sel); if (!el) return;
    const floating = overlayKind(el) === "popover";
    if (floating && el.classList.contains("is-open") && !el.classList.contains("is-closing")) {
      closeAll(); return;
    }
    document.querySelectorAll(".lg-sheet.is-open,.lg-alert.is-open,.lg-actionsheet.is-open,.lg-popover.is-open,.lg-menu.is-open")
      .forEach(o => { if (o !== el) closeOverlay(o); });
    el._lgBackdrop = !floating;
    if (!floating) { const b = backdrop(); b.classList.add("is-open"); }
    el.classList.add("is-open"); el.classList.remove("is-closing");
    el.setAttribute("aria-hidden", "false"); haptic(12);
    applyOverlay(el, el._lgP ?? 0);
    animateOverlay(el, 1);
    if (!floating) el.querySelector("[autofocus],button,input")?.focus({ preventScroll: true });
  }
  function closeOverlay(el) {
    if (!el.classList.contains("is-open")) return;
    el.classList.add("is-closing");
    animateOverlay(el, 0);
  }
  function openAlert(sel) { openSheet(sel); }
  function closeAll() {
    document.querySelectorAll(".lg-sheet.is-open,.lg-alert.is-open,.lg-actionsheet.is-open,.lg-popover.is-open,.lg-menu.is-open")
      .forEach(closeOverlay);
  }
  document.addEventListener("pointerdown", e => {
    document.querySelectorAll(".lg-popover.is-open,.lg-menu.is-open").forEach(el => {
      if (!el.contains(e.target) && !e.target.closest("[data-lg-open]")) closeAll(); });
  });
  addEventListener("keydown", e => { if (e.key === "Escape") closeAll(); });

  /* ---- Page crossfade: no blank flash ----
     Incoming page enters flow first; outgoing is lifted to absolute and
     faded underneath it, then hidden. Scroll is the caller's job. */
  function transitionPages(fromEl, toEl) {
    if (!toEl || fromEl === toEl) { toEl?.classList.add("is-active"); return; }
    toEl.classList.add("is-active");
    // Rapid re-tap back to a page still fading out: cancel its exit so the
    // exit spring's onRest cannot hide the now-current page (v3 test bug).
    toEl._lgPageGen = (toEl._lgPageGen || 0) + 1;
    if (toEl.classList.contains("is-leaving")) {
      toEl._lgSpring_pageOut?.stop();
      toEl.classList.remove("is-leaving");
      toEl.style.cssText = toEl.style.cssText.replace(/position:[^;]+;?|left:[^;]+;?|width:[^;]+;?|top:[^;]+;?/g, "");
    }
    if (reduced() || !fromEl) { fromEl?.classList.remove("is-active"); return; }
    // v5: pin the outgoing page FIXED at its current viewport rect. In v4
    // it was absolute inside <main>, so the caller's scrollTo() for the new
    // tab dragged the fading ghost to a wrong offset and its text overlapped
    // the incoming page. It also fades out fast (pageOut) while the incoming
    // page waits a beat, so the two are never both readable at once.
    const rect = fromEl.getBoundingClientRect();
    const gen = (fromEl._lgPageGen = (fromEl._lgPageGen || 0) + 1);
    fromEl._lgSpring_pageIn?.stop();
    fromEl.classList.add("is-leaving");
    fromEl.style.position = "fixed";
    fromEl.style.left = rect.left + "px";
    fromEl.style.width = rect.width + "px";
    fromEl.style.top = rect.top + "px";
    fromEl.style.maxHeight = Math.max(0, innerHeight - rect.top) + "px";
    fromEl.style.overflow = "hidden";
    fromEl.style.margin = "0";
    springTo(fromEl, "pageOut", parseFloat(fromEl.style.opacity || 1), 0, "pageOut", (n, p) => {
      n.style.opacity = Math.max(0, Math.min(1, p)).toFixed(3);
      n.style.transform = `translate3d(0,${((1 - p) * -8).toFixed(2)}px,0) scale(${(1 - (1 - p) * 0.012).toFixed(4)})`;
    }, () => {
      if (fromEl._lgPageGen !== gen) return; // superseded by a newer switch
      fromEl.classList.remove("is-active", "is-leaving");
      fromEl.style.opacity = ""; fromEl.style.transform = "";
      fromEl.style.position = ""; fromEl.style.left = ""; fromEl.style.width = "";
      fromEl.style.top = ""; fromEl.style.maxHeight = ""; fromEl.style.overflow = "";
      fromEl.style.margin = "";
    });
    const toGen = toEl._lgPageGen;
    toEl.style.opacity = "0";
    toEl.style.transform = "translate3d(0,14px,0)";
    setTimeout(() => {
      if (toEl._lgPageGen !== toGen || !toEl.classList.contains("is-active")) return;
      springTo(toEl, "pageIn", 0, 1, "page", (n, p) => {
        const c = Math.max(0, Math.min(1, p));
        n.style.opacity = c.toFixed(3);
        n.style.transform = `translate3d(0,${((1 - p) * 14).toFixed(2)}px,0)`;
      }, () => { toEl.style.opacity = ""; toEl.style.transform = ""; });
    }, 95);
  }

  /* ---- Segmented + Tabbar: liquid capsule ----
     x and width each have ONE persistent spring; width overshoot while
     travelling = the liquid stretch. Velocity carries on rapid re-taps. */
  function renderThumb(thumb) {
    const base = thumb._lgBaseW || thumb._lgW || 1;
    // Liquid elongation from speed, centred, like the reference morph:
    // the capsule stretches while travelling and relaxes as it settles.
    const stretch = Math.min(30, Math.abs(thumb._lgVel || 0) * 0.018);
    const w = Math.max(1, (thumb._lgW || base) + stretch);
    const x = (thumb._lgX || 0) - stretch / 2;
    thumb.style.transform =
      `translate3d(${(rtl() ? -1 : 1) * x}px,0,0) scaleX(${(w / base).toFixed(4)}) scaleY(${(thumb._lgLift || 1).toFixed(4)})`;
  }
  function slideThumb(container, thumbSel, active, instant = false, velocity = 0) {
    // While the capsule is being dragged the drag loop owns the thumb.
    // Live page switching re-runs init() mid-drag; without this guard its
    // slideThumb spring would fight the finger (v6 live-switch bug).
    if (!instant && container.classList.contains("is-dragging")) return;
    let thumb = container.querySelector(thumbSel);
    if (!thumb) { thumb = document.createElement("span");
      thumb.className = thumbSel.slice(1); container.prepend(thumb); }
    const dir = rtl() ? -1 : 1;
    const x = dir === 1 ? active.offsetLeft
      : container.clientWidth - active.offsetLeft - active.offsetWidth;
    const w = active.offsetWidth;
    const preset = thumbSel.includes("tabbar") ? "capsule" : "snappy";
    if (instant || reduced() || thumb._lgX === undefined || !thumb._lgW) { // was in a hidden page: snap, don't fly in from 0
      thumb._lgSpring_x?.jump(x); thumb._lgSpring_w?.jump(w);
      thumb._lgX = x; thumb._lgW = w; thumb._lgBaseW = w; thumb._lgVel = 0;
      thumb.style.width = w + "px"; // base width only; motion is scaleX
      renderThumb(thumb);
      if (!thumb._lgSpring_x) { // prime springs at rest for later retargets
        springTo(thumb, "x", x, x, preset, (n, v, vel) => {
          n._lgX = v; n._lgVel = vel; renderThumb(n); });
        springTo(thumb, "w", w, w, preset, (n, v) => {
          n._lgW = v; renderThumb(n); });
      }
      return;
    }
    springTo(thumb, "x", thumb._lgX, x, preset, (n, v, vel) => {
      n._lgX = v; n._lgVel = vel; renderThumb(n); },
      () => { thumb._lgVel = 0; renderThumb(thumb); }, velocity);
    springTo(thumb, "w", thumb._lgW, w, preset, (n, v) => {
      n._lgW = Math.max(1, v); renderThumb(n); });
  }

  /* ---- Interactive capsule drag (iOS-style) ----
     Press-and-slide, or long-press then drag: the glass capsule lifts,
     follows the finger (centre under the finger, preserving the grab
     offset when you grab the capsule itself), stretches slightly with
     speed, highlights the item underneath, and on release springs into
     the nearest item carrying the fling velocity. lg:change fires once,
     on release, only if the selection actually changed. A plain tap
     still goes through the normal click path. Coordinates are in
     "distance from inline-start" space, same as slideThumb, so RTL
     drags mirror correctly. */
  function capsuleDrag(container, items, thumbSel, { current, highlight, select, live }) {
    let st = null, suppressClickUntil = 0;
    const geom = () => items.map(el => {
      const x = rtl() ? container.clientWidth - el.offsetLeft - el.offsetWidth : el.offsetLeft;
      return { el, x, w: el.offsetWidth, c: x + el.offsetWidth / 2 };
    });
    const posX = e => { const r = container.getBoundingClientRect();
      return rtl() ? r.right - e.clientX : e.clientX - r.left; };
    const widthAt = (g, c) => {
      if (c <= g[0].c) return g[0].w;
      for (let i = 1; i < g.length; i++) if (c <= g[i].c) {
        const t = (c - g[i - 1].c) / Math.max(1, g[i].c - g[i - 1].c);
        return g[i - 1].w + (g[i].w - g[i - 1].w) * t;
      }
      return g[g.length - 1].w;
    };
    const nearest = (g, c) => g.reduce((a, b) => Math.abs(b.c - c) < Math.abs(a.c - c) ? b : a);
    function activate() {
      if (!st || st.active) return;
      st.active = true;
      clearTimeout(st.timer);
      const thumb = container.querySelector(thumbSel);
      thumb._lgSpring_x?.stop(); thumb._lgSpring_w?.stop();
      st.center = (thumb._lgX ?? st.g[0].x) + (thumb._lgW ?? st.g[0].w) / 2;
      // Grabbing the capsule itself keeps the finger's offset inside it;
      // pressing elsewhere glides the capsule centre under the finger.
      const tx = thumb._lgX ?? 0, tw = thumb._lgW ?? 0;
      // Offset from where the finger FIRST landed, not where it is when
      // the drag activates (slide-activation is already ~20px in, which
      // left the thumb trailing the finger by that much).
      st.offset = (st.startPx >= tx && st.startPx <= tx + tw) ? st.startPx - st.center : 0;
      st.target = clampCenter(st.px - st.offset);
      st.samples = [{ t: performance.now(), c: st.target }];
      container.classList.add("is-dragging");
      // Lift = scaleY spring (GPU), not top/bottom layout animation.
      springTo(thumb, "lift", thumb._lgLift || 1,
        thumbSel.includes("tabbar") ? 1.09 : 1.14, "snappy",
        (n, v) => { n._lgLift = v; renderThumb(n); });
      try { container.setPointerCapture(st.id); } catch {}
      haptic(10);
      st.lastT = performance.now();
      const loop = now => {
        if (!st || !st.active) return;
        const dt = Math.min(0.05, (now - st.lastT) / 1000); st.lastT = now;
        const prev = st.center;
        // Tight chase (~30/s): 1:1 under the finger with a liquid lag,
        // and no jump when the press started away from the capsule.
        st.center = reduced() ? st.target
          : st.center + (st.target - st.center) * (1 - Math.exp(-dt * 38));
        const vel = dt > 0 ? (st.center - prev) / dt : 0;
        const w = widthAt(st.g, st.center);
        thumb._lgX = st.center - w / 2; thumb._lgW = w; thumb._lgVel = vel;
        renderThumb(thumb); // transform only, no layout per frame
        // Travelling specular shine (reference): the highlight band sits
        // under the finger inside the capsule and leans against the drag
        // direction with speed; edge light brightens the faster it moves.
        const rel = Math.max(-15, Math.min(115,
          (st.px - (st.center - w / 2)) / Math.max(1, w) * 100));
        // Band rides ahead of centre in the drag direction and swings
        // across the glass when direction/speed changes (travelling shine).
        const shineX = Math.max(-10, Math.min(110,
          50 + (rel - 50) * 0.6 + Math.max(-38, Math.min(38, vel * 0.045))));
        thumb.style.setProperty("--lg-shine-x", shineX.toFixed(1) + "%");
        thumb.style.setProperty("--lg-shine-shift",
          Math.max(-40, Math.min(40, -vel * 0.05)).toFixed(1) + "px");
        thumb.style.setProperty("--lg-shine-o",
          Math.min(1, 0.55 + Math.abs(vel) / 1100).toFixed(3));
        const under = nearest(st.g, st.center).el;
        if (under !== st.under) { st.under = under; highlight(under); haptic(5);
          // LIVE switch: page content follows the tab underneath while
          // still dragging, exactly like the reference recording.
          if (live && under !== st.liveEl) { st.liveEl = under; live(under); } }
        st.raf = requestAnimationFrame(loop);
      };
      st.raf = requestAnimationFrame(loop);
    }
    const clampCenter = (c, g = st?.g) => Math.max(g[0].c, Math.min(g[g.length - 1].c, c));
    function endDrag(cancelled) {
      const s = st; st = null;
      clearTimeout(s.timer);
      if (!s.active) return;
      cancelAnimationFrame(s.raf);
      container.classList.remove("is-dragging");
      const thumb = container.querySelector(thumbSel);
      if (thumb) springTo(thumb, "lift", thumb._lgLift || 1, 1, "release",
        (n, v) => { n._lgLift = v; renderThumb(n); });
      thumb?.style.setProperty("--lg-shine-o", "0"); // shine fades out (CSS @property transition)
      suppressClickUntil = performance.now() + 180; // eat the synthetic click
      if (document.activeElement?.blur && container.contains(document.activeElement))
        document.activeElement.blur(); // no lingering focus ring after touch
      if (cancelled) { highlight(s.original);
        // If live switching already moved the page, revert it for real.
        select(s.original, 0, s.liveEl !== s.original); return; }
      // Fling velocity from the finger's recent movement (x-space px/s).
      const now = performance.now();
      const recent = s.samples.filter(p => now - p.t <= 120);
      let v = 0;
      if (recent.length > 1 && now - recent[recent.length - 1].t <= 80) {
        const a = recent[0], b = recent[recent.length - 1];
        if (b.t > a.t) v = (b.c - a.c) / ((b.t - a.t) / 1000);
      }
      v = Math.max(-2500, Math.min(2500, v));
      const dest = nearest(s.g, clampCenter(s.center + v * 0.09, s.g)).el;
      haptic(8);
      // Page already switched live to s.liveEl; only dispatch if the
      // fling lands somewhere else.
      select(dest, v, dest !== (s.liveEl || s.original));
    }
    container.addEventListener("pointerdown", e => {
      if (!e.isPrimary || e.button > 0 || st) return;
      if (e.target.closest("input,textarea,select")) return;
      st = { id: e.pointerId, active: false, g: geom(), original: current(),
        under: current(), liveEl: current(), startX: e.clientX, startY: e.clientY, px: posX(e), startPx: posX(e),
        samples: [], timer: 0, raf: 0 };
      // Long-press lifts the glass even before moving, like iOS.
      st.timer = setTimeout(activate, 170);
    });
    container.addEventListener("pointermove", e => {
      if (!st || e.pointerId !== st.id) return;
      st.px = posX(e);
      if (!st.active) {
        const dx = e.clientX - st.startX, dy = e.clientY - st.startY;
        if (Math.abs(dy) > 16 && Math.abs(dy) > Math.abs(dx) * 1.6) {
          clearTimeout(st.timer); st = null; return; // vertical scroll intent
        }
        if (Math.abs(dx) > 7) activate();
        else return;
      }
      e.preventDefault();
      st.target = clampCenter(st.px - st.offset);
      st.samples.push({ t: performance.now(), c: st.target });
      if (st.samples.length > 24) st.samples.shift();
    });
    container.addEventListener("pointerup", e => {
      if (st && e.pointerId === st.id) { if (st.active) e.preventDefault(); endDrag(false); }
    });
    container.addEventListener("pointercancel", e => {
      if (st && e.pointerId === st.id) endDrag(true);
    });
    // Long-press must never summon the browser callout / context menu.
    container.addEventListener("contextmenu", e => e.preventDefault());
    container.addEventListener("dragstart", e => e.preventDefault());
    container.addEventListener("click", e => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
  }


  /* ---- Gooey merged buttons: true liquid merge/split (v6) ----
     The metaball silhouette is regenerated every frame from three circle
     centres. At rest the necks are fat (one merged blob); on press the
     side circles spread apart and the necks pinch to a point (split),
     on release they spring back and merge with a liquid overshoot.
     Dragging pulls the pressed circle with the finger, stretching its
     neck. Icons are translated with their circle only — never scaled
     or duplicated, so they stay clean (the v5 CSS scale() on the whole
     glass + :active scale on the button distorted/ghosted them). */
  function gooeyPath(centers, r, pinch) {
    // pinch 0 = merged (fat neck), 1 = split (neck pinched to centre)
    const [a, b, c] = centers, cy = r;
    // Rest neck sits 14px in (waisted merged silhouette, like reference);
    // pinch=1 pulls it to the centre line = circles split apart.
    const neckTop = cy - r + 14 + (r - 16) * pinch;
    const neckBot = cy + r - 14 - (r - 16) * pinch;
    const mid = (x, y) => (x + y) / 2;
    const f = n => n.toFixed(1);
    return `path("M${f(a)} ${f(cy - r)} ` +
      `C${f(mid(a, b) - 8)} ${f(cy - r)} ${f(mid(a, b) - 6)} ${f(neckTop)} ${f(mid(a, b))} ${f(neckTop)} ` +
      `C${f(mid(a, b) + 6)} ${f(neckTop)} ${f(mid(a, b) + 8)} ${f(cy - r)} ${f(b)} ${f(cy - r)} ` +
      `C${f(mid(b, c) - 8)} ${f(cy - r)} ${f(mid(b, c) - 6)} ${f(neckTop)} ${f(mid(b, c))} ${f(neckTop)} ` +
      `C${f(mid(b, c) + 6)} ${f(neckTop)} ${f(mid(b, c) + 8)} ${f(cy - r)} ${f(c)} ${f(cy - r)} ` +
      `A${r} ${r} 0 0 1 ${f(c)} ${f(cy + r)} ` +
      `C${f(mid(b, c) + 8)} ${f(cy + r)} ${f(mid(b, c) + 6)} ${f(neckBot)} ${f(mid(b, c))} ${f(neckBot)} ` +
      `C${f(mid(b, c) - 6)} ${f(neckBot)} ${f(mid(b, c) - 8)} ${f(cy + r)} ${f(b)} ${f(cy + r)} ` +
      `C${f(mid(a, b) + 8)} ${f(cy + r)} ${f(mid(a, b) + 6)} ${f(neckBot)} ${f(mid(a, b))} ${f(neckBot)} ` +
      `C${f(mid(a, b) - 6)} ${f(neckBot)} ${f(mid(a, b) - 8)} ${f(cy + r)} ${f(a)} ${f(cy + r)} ` +
      `A${r} ${r} 0 0 1 ${f(a)} ${f(cy - r)} Z")`;
  }
  function initGooey(root = document) {
    root.querySelectorAll(".lg-gooey:not([data-lg-bound])").forEach(g => {
      const glass = g.querySelector(".lg-gooey__glass");
      const btns = [...g.querySelectorAll(".lg-gooey__btn")];
      if (!glass || btns.length !== 3) return;
      g.dataset.lgBound = 1;
      const R = 34, BASE = [46, 114, 182]; // centres at rest (228 wide)
      let p = 0, pull = 0, pressed = -1, startX = 0, id = null;
      const render = () => {
        const spread = 11 * Math.max(-0.25, Math.min(1.15, p));
        const centers = BASE.map((c, i) =>
          c + spread * (i - 1) + (i === pressed ? pull : 0));
        glass.style.clipPath = gooeyPath(centers, R,
          Math.max(0, Math.min(1, p)) * 0.92 + Math.min(0.08, Math.abs(pull) / 220));
        btns.forEach((b, i) => {
          const dx = centers[i] - BASE[i];
          b.style.transform = `translate3d(${dx.toFixed(1)}px,0,0)` +
            (i === pressed ? " scale(.92)" : "");
        });
      };
      const setP = to => springTo(g, "gooey", p, to, to ? "snappy" : "release",
        (n, v) => { p = v; render(); }, () => { p = to; render(); });
      render();
      g.addEventListener("pointerdown", e => {
        if (!e.isPrimary || e.button > 0) return;
        const btn = e.target.closest(".lg-gooey__btn");
        pressed = btn ? btns.indexOf(btn) : 1;
        id = e.pointerId; startX = e.clientX; pull = 0;
        g.classList.add("is-pressed");
        const r = g.getBoundingClientRect();
        g.style.setProperty("--lg-shine-x",
          ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
        g.style.setProperty("--lg-shine-o", "1");
        try { g.setPointerCapture(id); } catch {}
        haptic(8); setP(1); render();
      });
      g.addEventListener("pointermove", e => {
        if (id === null || e.pointerId !== id) return;
        // Pull the pressed circle with the finger (rubber-banded).
        const dx = e.clientX - startX;
        pull = Math.sign(dx) * Math.min(20, Math.abs(dx) * 0.55);
        const r = g.getBoundingClientRect();
        g.style.setProperty("--lg-shine-x",
          ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
        render();
      });
      const end = () => {
        if (id === null) return;
        id = null;
        const wasPressed = pressed; pressed = -1;
        // Pull springs back instead of snapping (liquid neck relaxes).
        if (pull) springTo(g, "gooeyPull", pull, 0, "release",
          (n, v) => { pull = v; pressed = wasPressed; render(); pressed = -1; },
          () => { pull = 0; render(); });
        g.classList.remove("is-pressed");
        g.style.setProperty("--lg-shine-o", "0");
        setP(0); render();
      };
      g.addEventListener("pointerup", end);
      g.addEventListener("pointercancel", end);
      g.addEventListener("contextmenu", e => e.preventDefault());
    });
  }

  function initSegmented(root = document, instant = false) {
    root.querySelectorAll(".lg-segmented").forEach(seg => {
      const btns = [...seg.querySelectorAll("button")];
      const current = () => btns.find(b => b.getAttribute("aria-selected") === "true") || btns[0];
      if (seg.dataset.lgInit) { slideThumb(seg, ".lg-segmented__thumb", current(), instant); return; }
      seg.dataset.lgInit = 1;
      const highlight = b => btns.forEach(x => x.setAttribute("aria-selected", x === b));
      const select = (b, velocity = 0, dispatch = true) => { highlight(b);
        slideThumb(seg, ".lg-segmented__thumb", b, false, velocity);
        if (dispatch) seg.dispatchEvent(new CustomEvent("lg:change", { detail: b.dataset.value ?? b.textContent.trim(), bubbles: true })); };
      btns.forEach(b => b.addEventListener("click", () => { haptic(6); select(b); }));
      slideThumb(seg, ".lg-segmented__thumb", current(), true);
      capsuleDrag(seg, btns, ".lg-segmented__thumb", { current, highlight, select });
    });
  }
  function initTabbar(root = document, instant = false) {
    root.querySelectorAll(".lg-tabbar").forEach(bar => {
      const tabs = [...bar.querySelectorAll(".lg-tab")];
      const current = () => tabs.find(t => t.getAttribute("aria-selected") === "true") || tabs[0];
      if (bar.dataset.lgInit) { slideThumb(bar, ".lg-tabbar__indicator", current(), instant); return; }
      bar.dataset.lgInit = 1;
      const highlight = t => tabs.forEach(x => x.setAttribute("aria-selected", x === t));
      const select = (t, velocity = 0, dispatch = true) => { highlight(t);
        slideThumb(bar, ".lg-tabbar__indicator", t, false, velocity);
        if (dispatch) bar.dispatchEvent(new CustomEvent("lg:change", { detail: t.dataset.value ?? t.textContent.trim(), bubbles: true })); };
      tabs.forEach(t => t.addEventListener("click", () => { haptic(8); select(t); }));
      slideThumb(bar, ".lg-tabbar__indicator", current(), true);
      // Live: dispatch lg:change the moment the capsule crosses onto a
      // new tab mid-drag so the page switches under the finger. The
      // event carries .live=true; the release dispatch (if the fling
      // lands elsewhere) is a normal lg:change.
      const live = t => { const ev = new CustomEvent("lg:change",
          { detail: t.dataset.value ?? t.textContent.trim(), bubbles: true });
        ev.live = true; bar.dispatchEvent(ev); };
      capsuleDrag(bar, tabs, ".lg-tabbar__indicator", { current, highlight, select, live });
    });
  }

  /* ---- Toggle / Slider / chips (idempotent binding) ---- */
  function initControls(root = document) {
    root.querySelectorAll(".lg-toggle input:not([data-lg-bound])").forEach(inp => {
      inp.dataset.lgBound = 1;
      inp.addEventListener("change", () => { haptic(inp.checked ? [8, 30, 12] : 8);
        inp.dispatchEvent(new CustomEvent("lg:change", { detail: inp.checked, bubbles: true })); });
    });
    root.querySelectorAll(".lg-slider").forEach(sl => {
      if (sl._lgPaint) { sl._lgPaint(); return; } // repaint after page switch (was hidden, width 0)
      sl.dataset.lgBound = 1;
      /* v5 glass-lens slider: wrap the native range input (kept, invisible,
         on top for drag/keyboard/a11y) with a custom track + lens. Rest =
         white pill; dragging springs the pill open into a transparent lens
         whose inner track replica is magnified 1.45x around the thumb
         centre (the refraction), while the real track thickens. */
      const wrap = document.createElement("span");
      wrap.className = "lg-slider-wrap";
      sl.parentNode.insertBefore(wrap, sl);
      const track = document.createElement("span"); track.className = "lg-slider__track";
      const fill = document.createElement("span"); fill.className = "lg-slider__fill";
      track.append(fill);
      const lens = document.createElement("span"); lens.className = "lg-slider__lens";
      const lensTrack = document.createElement("span"); lensTrack.className = "lg-slider__lens-track";
      lens.append(lensTrack);
      wrap.append(track, lens, sl);
      sl._lgLensP = 0;
      let queued = false;
      const paint = () => { queued = false;
        const W = wrap.clientWidth; if (!W) return;
        const f = (sl.value - sl.min) / (sl.max - sl.min);
        const isRtl = rtl();
        const travel = Math.max(0, W - 44);
        const x = isRtl ? W - 22 - f * travel : 22 + f * travel; // thumb centre px
        const p = sl._lgLensP, pc = Math.max(0, Math.min(1, p));
        wrap.style.setProperty("--lg-lens-p", pc.toFixed(3));
        // Shine: sheen band slides against drag direction, from velocity.
        const nowT = performance.now();
        if (sl._lgLastX != null && nowT > sl._lgLastT) {
          const vel = (x - sl._lgLastX) / ((nowT - sl._lgLastT) / 1000); // px/s
          const target = Math.max(-26, Math.min(26, -vel * 0.022));
          sl._lgSheen = (sl._lgSheen || 0) * 0.72 + target * 0.28;
        } else sl._lgSheen = (sl._lgSheen || 0) * 0.86;
        sl._lgLastX = x; sl._lgLastT = nowT;
        wrap.style.setProperty("--lg-sheen", (sl._lgSheen || 0).toFixed(1) + "px");
        // track + fill (fill runs to the thumb centre, like the reference)
        track.style.transform = `translateY(-50%) scaleY(${(1 + pc * 0.5).toFixed(3)})`;
        if (isRtl) { fill.style.left = "auto"; fill.style.right = "0"; fill.style.width = (W - x) + "px"; }
        else { fill.style.right = "auto"; fill.style.left = "0"; fill.style.width = x + "px"; }
        // lens: 44x28 pill -> 64x40 lens, spring overshoot grows it a touch more
        const sx = 0.6875 + 0.3125 * p, sy = 0.7 + 0.3 * p;
        lens.style.transform =
          `translate3d(${x.toFixed(2)}px,-50%,0) translateX(-50%) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
        lens.style.boxShadow = pc > 0.02
          ? "inset 0 1.5px 0 rgba(255,255,255,1),inset 0 -1px 0 rgba(255,255,255,.55)," +
            "inset 1.5px 0 0 rgba(255,255,255,.55),inset -1.5px 0 0 rgba(255,255,255,.55)," +
            "inset 0 10px 18px -10px rgba(255,255,255,.85)," +
            "0 10px 28px rgba(8,28,56,.34),0 0 0 .5px rgba(255,255,255,.35)"
          : "0 3px 11px rgba(0,0,0,.28),inset 0 1px 0 #fff";
        // magnified track replica inside the lens (refraction)
        const m = 1.45;
        lensTrack.style.width = (W * m).toFixed(1) + "px";
        lensTrack.style.left = (32 - x * m).toFixed(1) + "px";
        const fp = (x / W * 100).toFixed(2) + "%";
        lensTrack.style.background = isRtl
          ? `linear-gradient(to left,var(--lg-accent) ${(100 - x / W * 100).toFixed(2)}%,rgba(120,130,140,.40) ${(100 - x / W * 100).toFixed(2)}%)`
          : `linear-gradient(to right,var(--lg-accent) ${fp},rgba(120,130,140,.40) ${fp})`;
        const out = sl.dataset.output && document.querySelector(sl.dataset.output);
        if (out) out.textContent = sl.value + (sl.dataset.unit || ""); };
      sl._lgPaint = paint;
      const queuePaint = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
      sl.addEventListener("input", queuePaint);
      const setLens = to => springTo(sl, "lens", sl._lgLensP, to,
        to ? "lens" : "release",
        (n, v) => { n._lgLensP = v; if (!to && v <= 0.02) wrap.classList.remove("is-dragging"); paint(); },
        () => { if (!to) wrap.classList.remove("is-dragging"); paint(); });
      sl.addEventListener("pointerdown", e => {
        if (e.button > 0) return;
        wrap.classList.add("is-dragging"); haptic(6); setLens(1); queuePaint();
      });
      const releaseLens = () => { if (sl._lgLensP > 0 || wrap.classList.contains("is-dragging")) setLens(0); };
      sl.addEventListener("pointerup", releaseLens);
      sl.addEventListener("pointercancel", releaseLens);
      sl.addEventListener("blur", releaseLens);
      sl.addEventListener("keydown", e => {
        if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End") {
          wrap.classList.add("is-dragging"); setLens(1); } });
      sl.addEventListener("keyup", releaseLens);
      if (window.ResizeObserver) new ResizeObserver(queuePaint).observe(wrap);
      paint();
    });
    root.querySelectorAll(".lg-chip:not([data-lg-bound])").forEach(ch => {
      ch.dataset.lgBound = 1;
      ch.addEventListener("click", () => {
        ch.setAttribute("aria-pressed", ch.getAttribute("aria-pressed") !== "true"); haptic(6); });
    });
    root.querySelectorAll(".lg-progress").forEach(pr => {
      const bar = pr.querySelector(".lg-progress__bar");
      if (bar && pr.dataset.value) requestAnimationFrame(() => bar.style.transform = `scaleX(${pr.dataset.value / 100})`); });
  }

  /* ---- Press squish: from current scale, velocity carry, no CSS fight ---- */
  function initPress(root = document) {
    root.querySelectorAll(".lg-btn,.lg-icon-btn,.lg-chip,.lg-list-item,.lg-menu-btn,.lg-spec").forEach(el => {
      if (el.dataset.lgPress) return;
      el.dataset.lgPress = 1;
      el._lgScale = 1;
      el.addEventListener("pointermove", e => {
        if (e.pointerType === "touch") return;
        const r = el.getBoundingClientRect();
        el.style.setProperty("--lg-spec-x", ((e.clientX - r.left) / r.width * 100) + "%");
        el.style.setProperty("--lg-spec-y", ((e.clientY - r.top) / r.height * 100) + "%");
      }, { passive: true });
      const apply = (n, v) => { n._lgScale = v;
        n.style.transform = Math.abs(v - 1) < 0.0005 ? "" : `scale(${v.toFixed(4)})`; };
      el.addEventListener("pointerdown", e => {
        if (el.matches("input,textarea") || e.button > 0) return;
        springTo(el, "press", el._lgScale, 0.94, "stiff", apply);
        ripple(el, e);
      });
      const release = () => {
        if (el._lgScale === 1 && !el._lgSpring_press) return;
        springTo(el, "press", el._lgScale, 1, "release", apply);
      };
      el.addEventListener("pointerup", release);
      el.addEventListener("pointerleave", release);
      el.addEventListener("pointercancel", release);
    });
  }
  function ripple(el, e) {
    if (reduced()) return;
    el.classList.add("lg-ripple-host");
    const r = el.getBoundingClientRect(), s = document.createElement("span");
    const d = Math.max(r.width, r.height) * 2.2;
    s.className = "lg-ripple"; s.style.width = s.style.height = d + "px";
    s.style.left = (e.clientX - r.left) + "px"; s.style.top = (e.clientY - r.top) + "px";
    el.append(s); setTimeout(() => s.remove(), 600);
  }

  function morph(el, expand) {
    el = q(el); el.classList.toggle("is-expanded", expand);
    springTo(el, "morph", el._lgMorph ?? 1, expand ? 1.015 : 0.985, "soft",
      (n, v) => { n._lgMorph = v; n.style.transform = `scale(${v.toFixed(4)})`; },
      () => { el.style.transform = ""; el._lgMorph = 1; });
    // settle back to 1 with the same spring (velocity carry)
    setTimeout(() => el._lgSpring_morph?.setTarget(1), 90);
    haptic(10);
  }

  let resizeBound = false;
  // Native-app press feel: long-pressing glass must not summon the browser
  // callout / context menu / text selection (the "I'm on a website" tells).
  document.addEventListener("contextmenu", e => {
    if (e.target.closest?.(".lg-btn,.lg-icon-btn,.lg-chip,.lg-tabbar,.lg-segmented," +
      ".lg-list-item,.lg-menu-btn,.lg-gooey,.lg-pillbar,.lg-playbar,.lg-alert," +
      ".lg-actionsheet,.lg-menu,.lg-toggle,.lg-slider")) e.preventDefault();
  });
  function init(root = document) {
    try { const t = localStorage.getItem("lg-theme"); if (t && t !== "auto") setTheme(t); } catch {}
    initSegmented(root); initTabbar(root); initControls(root); initPress(root); initGooey(root);
    root.querySelectorAll("[data-lg-open]:not([data-lg-bound])").forEach(b => {
      b.dataset.lgBound = 1;
      b.addEventListener("click", () => openSheet(b.dataset.lgOpen)); });
    root.querySelectorAll("[data-lg-close]:not([data-lg-bound])").forEach(b => {
      b.dataset.lgBound = 1;
      b.addEventListener("click", closeAll); });
    root.querySelectorAll("[data-lg-theme-toggle]:not([data-lg-bound])").forEach(b => {
      b.dataset.lgBound = 1;
      b.addEventListener("click", toggleTheme); });
    if (!resizeBound) { resizeBound = true;
      let rt = 0;
      addEventListener("resize", () => { clearTimeout(rt);
        rt = setTimeout(() => { initSegmented(document, true); initTabbar(document, true); }, 60); });
    }
  }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", () => init());
  else init();

  global.LiquidGlass = { spring, PRESETS, setTheme, toggleTheme, openSheet, openAlert,
    setGlassMode, closeAll, setTint, sampleTint, setIntensity, setContrast,
    morph, transitionPages, haptic, setHaptics: v => hapticsOn = !!v, init };
})(window);
