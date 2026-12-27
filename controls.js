(() => {
  window.tiltSteer = 0;
  let tiltActive = false, listenerBound = false, permRequested = false, permDenied = false;
  const ui = document.getElementById("touch-ui");
  const hud = document.getElementById("hud");
  const kbHint = document.getElementById("kb-hint");
  const tiltHint = document.getElementById("tilt-hint");
  const isTouch = navigator.maxTouchPoints > 0 || matchMedia("(pointer: coarse)").matches;
  const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const needsPermission = typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function";

  function getOrientationAngle() {
    if (screen.orientation && typeof screen.orientation.angle === "number") return screen.orientation.angle;
    return window.orientation || 0;
  }

  function isLandscapeView() {
    if (screen.orientation && typeof screen.orientation.type === "string" && screen.orientation.type) {
      return screen.orientation.type.startsWith("landscape");
    }
    if (typeof window.orientation === "number") return Math.abs(window.orientation) === 90;
    return window.innerWidth > window.innerHeight;
  }

  function applyTiltDeg(deg) {
    const dead = 4, maxTilt = 28;
    if (Math.abs(deg) < dead) { window.tiltSteer = 0; return; }
    const norm = Math.max(-1, Math.min(1, (Math.abs(deg) - dead) / (maxTilt - dead)));
    window.tiltSteer = -Math.sign(deg) * norm;
  }

  function onMotion(e) {
    const g = e.accelerationIncludingGravity;
    if (!tiltActive || !g || g.x === null || g.y === null) return;
    const s = isAppleMobile ? 1 : -1;
    const gx = g.x * s, gy = g.y * s;
    const angle = getOrientationAngle();
    const oType = screen.orientation && screen.orientation.type;
    let lat = 0;
    if (isLandscapeView()) {
      const flipped = Math.abs(gx) > 1.5 ? gx > 0 : (oType === "landscape-secondary" || angle === -90 || angle === 270);
      lat = flipped ? gy : -gy;
    } else {
      const upsideDown = Math.abs(gy) > 1.5 ? gy > 0 : (oType === "portrait-secondary" || angle === 180);
      lat = upsideDown ? -gx : gx;
    }
    const deg = Math.asin(Math.max(-1, Math.min(1, lat / 9.81))) * (180 / Math.PI);
    applyTiltDeg(deg);
  }

  function updateTiltHint() {
    if (!tiltHint) return;
    tiltHint.style.display = (tiltActive && needsPermission && !listenerBound && !permDenied) ? "block" : "none";
  }

  function enableTilt(fromGesture = false) {
    tiltActive = true;
    if (listenerBound) { updateTiltHint(); return; }
    if (needsPermission) {
      updateTiltHint();
      if (!fromGesture || permRequested || permDenied) return;
      permRequested = true;
      DeviceMotionEvent.requestPermission().then(res => {
        permRequested = false;
        if (res === "granted") {
          addEventListener("devicemotion", onMotion);
          listenerBound = true;
        } else if (res === "denied") {
          permDenied = true;
        }
        updateTiltHint();
      }).catch(() => {
        permRequested = false;
        updateTiltHint();
      });
    } else {
      addEventListener("devicemotion", onMotion);
      listenerBound = true;
      updateTiltHint();
    }
  }

  function setTouchMode(on) {
    ui.style.display = on ? "block" : "none";
    if (kbHint) kbHint.style.display = on ? "none" : "block";
    hud.style.paddingBottom = on ? "calc(max(16px, env(safe-area-inset-bottom)) + clamp(140px, 24vh, 195px))" : "max(16px, env(safe-area-inset-bottom))";
    if (on) enableTilt(false);
    else { tiltActive = false; window.tiltSteer = 0; updateTiltHint(); }
  }

  const requestTiltOnGesture = () => {
    if (tiltActive && needsPermission && !listenerBound && !permDenied) enableTilt(true);
  };
  addEventListener("touchstart", requestTiltOnGesture, { capture: true, passive: true });
  addEventListener("touchend", requestTiltOnGesture, { capture: true, passive: true });
  addEventListener("click", requestTiltOnGesture, { capture: true, passive: true });

  if (isTouch) setTouchMode(true);
  addEventListener("blur", () => { window.tiltSteer = 0; });
  document.addEventListener("visibilitychange", () => { if (document.hidden) window.tiltSteer = 0; });
  addEventListener("keydown", e => { if (e.isTrusted && ui.style.display !== "none") setTouchMode(false); });
  addEventListener("touchstart", () => { if (ui.style.display === "none") setTouchMode(true); }, { passive: true });

  const heldCodes = new Map();
  const fire = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
  addEventListener("blur", () => {
    heldCodes.clear();
    ui.querySelectorAll("button.active").forEach(b => b.classList.remove("active"));
  });

  function setPressed(btn, code, on) {
    const prev = heldCodes.get(code) || 0;
    const next = Math.max(0, prev + (on ? 1 : -1));
    heldCodes.set(code, next);
    btn.classList.toggle("active", next > 0);
    if (prev === 0 && next > 0) fire("keydown", code);
    else if (prev > 0 && next === 0) fire("keyup", code);
  }

  ui.querySelectorAll("button[data-k]").forEach(btn => {
    const code = btn.dataset.k;
    const activeTouches = new Set();

    btn.addEventListener("touchstart", e => {
      e.preventDefault();
      e.stopPropagation();
      for (const t of e.changedTouches) {
        if (!activeTouches.has(t.identifier)) {
          activeTouches.add(t.identifier);
          setPressed(btn, code, true);
        }
      }
    }, { passive: false });

    const releaseTouch = e => {
      requestTiltOnGesture();
      e.preventDefault();
      e.stopPropagation();
      for (const t of e.changedTouches) {
        if (activeTouches.delete(t.identifier)) {
          setPressed(btn, code, false);
        }
      }
    };
    btn.addEventListener("touchend", releaseTouch, { passive: false });
    btn.addEventListener("touchcancel", releaseTouch, { passive: false });

    btn.addEventListener("pointerdown", e => {
      if (e.pointerType === "touch") return;
      e.preventDefault();
      setPressed(btn, code, true);
    });
    const releasePointer = e => {
      if (e.pointerType === "touch") return;
      e.preventDefault();
      setPressed(btn, code, false);
    };
    btn.addEventListener("pointerup", releasePointer);
    btn.addEventListener("pointercancel", releasePointer);
  });

  ui.querySelectorAll("button[data-tap]").forEach(btn => {
    let lastTap = 0;
    const triggerTap = e => {
      requestTiltOnGesture();
      e.preventDefault();
      e.stopPropagation();
      const now = performance.now();
      if (now - lastTap < 150) return;
      lastTap = now;
      btn.classList.add("active");
      fire("keydown", btn.dataset.tap);
      setTimeout(() => {
        fire("keyup", btn.dataset.tap);
        btn.classList.remove("active");
      }, 60);
    };
    btn.addEventListener("touchend", triggerTap, { passive: false });
    btn.addEventListener("click", triggerTap);
  });
})();
