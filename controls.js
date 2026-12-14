(() => {
  window.tiltSteer = 0;
  let tiltActive = false, listenerBound = false;
  const ui = document.getElementById("touch-ui");
  const hud = document.getElementById("hud");
  const isTouch = navigator.maxTouchPoints > 0 || matchMedia("(pointer: coarse)").matches;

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

  function enableTilt() {
    tiltActive = true;
    if (listenerBound) return;
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      DeviceOrientationEvent.requestPermission().then(res => {
        if (res === "granted") { addEventListener("deviceorientation", onTilt); listenerBound = true; }
      }).catch(() => {});
    } else {
      addEventListener("deviceorientation", onTilt);
      listenerBound = true;
    }
  }

  function setTouchMode(on) {
    ui.style.display = on ? "block" : "none";
    hud.style.paddingBottom = on ? "clamp(155px, 27vh, 205px)" : "16px";
    if (on) enableTilt();
    else { tiltActive = false; window.tiltSteer = 0; }
  }

  if (isTouch) setTouchMode(true);
  addEventListener("blur", () => { window.tiltSteer = 0; });
  document.addEventListener("visibilitychange", () => { if (document.hidden) window.tiltSteer = 0; });
  addEventListener("keydown", e => { if (e.isTrusted && ui.style.display !== "none") setTouchMode(false); });
  addEventListener("touchstart", () => { if (ui.style.display === "none") setTouchMode(true); }, { passive: true });

  ui.querySelectorAll("button[data-k]").forEach(btn => {
    const code = btn.dataset.k;
    const fire = type => dispatchEvent(new KeyboardEvent(type, { code }));
    btn.addEventListener("touchstart", e => { e.preventDefault(); e.stopPropagation(); enableTilt(); fire("keydown"); }, { passive: false });
    btn.addEventListener("touchend", e => { e.preventDefault(); e.stopPropagation(); fire("keyup"); }, { passive: false });
    btn.addEventListener("touchcancel", e => { e.preventDefault(); fire("keyup"); }, { passive: false });
  });

  ui.querySelectorAll("button[data-tap]").forEach(btn => {
    btn.addEventListener("touchstart", e => {
      e.preventDefault(); e.stopPropagation();
      dispatchEvent(new KeyboardEvent("keydown", { code: btn.dataset.tap }));
      setTimeout(() => dispatchEvent(new KeyboardEvent("keyup", { code: btn.dataset.tap })), 60);
    }, { passive: false });
  });
})();
