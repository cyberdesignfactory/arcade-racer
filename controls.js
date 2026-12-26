(() => {
  window.tiltSteer = 0;
  let tiltActive = false, listenerBound = false, permRequested = false;
  const ui = document.getElementById("touch-ui");
  const hud = document.getElementById("hud");
  const kbHint = document.getElementById("kb-hint");
  const isTouch = navigator.maxTouchPoints > 0 || matchMedia("(pointer: coarse)").matches;
  const needsPermission = typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function";

  function onTilt(e) {
    if (!tiltActive || e.beta === null || e.gamma === null) return;
    const angle = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let raw = 0;
    if (angle === 90) raw = e.beta;
    else if (angle === -90 || angle === 270) raw = -e.beta;
    else if (angle === 180) raw = -e.gamma;
    else raw = e.gamma;
    const dead = 4, maxTilt = 28;
    if (Math.abs(raw) < dead) { window.tiltSteer = 0; return; }
    const norm = Math.max(-1, Math.min(1, (Math.abs(raw) - dead) / (maxTilt - dead)));
    window.tiltSteer = -Math.sign(raw) * norm;
  }

  function enableTilt(fromGesture = false) {
    tiltActive = true;
    if (listenerBound) return;
    if (needsPermission) {
      if (!fromGesture || permRequested) return;
      permRequested = true;
      DeviceOrientationEvent.requestPermission().then(res => {
        if (res === "granted") {
          addEventListener("deviceorientation", onTilt);
          listenerBound = true;
        }
      }).catch(() => {
        permRequested = false;
      });
    } else {
      addEventListener("deviceorientation", onTilt);
      listenerBound = true;
    }
  }

  function setTouchMode(on) {
    ui.style.display = on ? "block" : "none";
    if (kbHint) kbHint.style.display = on ? "none" : "block";
    hud.style.paddingBottom = on ? "clamp(155px, 27vh, 205px)" : "max(16px, env(safe-area-inset-bottom))";
    if (on) enableTilt(false);
    else { tiltActive = false; window.tiltSteer = 0; }
  }

  const requestTiltOnGesture = () => {
    if (tiltActive && needsPermission && !listenerBound) enableTilt(true);
  };
  addEventListener("touchstart", requestTiltOnGesture, { passive: true });
  addEventListener("touchend", requestTiltOnGesture, { passive: true });
  addEventListener("pointerdown", requestTiltOnGesture, { passive: true });
  addEventListener("click", requestTiltOnGesture, { passive: true });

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
      requestTiltOnGesture();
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
