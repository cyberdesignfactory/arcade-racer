import * as THREE from "three";
    window.onerror = (m, s, l) => alert("Error: " + m + " (line " + l + ")");

    let actx, engOsc, engGain, screechGain, muted = false;
    function initAudio() {
      if (!actx) {
        actx = new (window.AudioContext || window.webkitAudioContext)();
        engOsc = actx.createOscillator(); engOsc.type = "sawtooth";
        const filter = actx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 320;
        engGain = actx.createGain(); engGain.gain.value = 0.04;
        engOsc.connect(filter); filter.connect(engGain); engGain.connect(actx.destination); engOsc.start();
        const buf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const noise = actx.createBufferSource(); noise.buffer = buf; noise.loop = true;
        const bp = actx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1100; bp.Q.value = 4;
        screechGain = actx.createGain(); screechGain.gain.value = 0;
        noise.connect(bp); bp.connect(screechGain); screechGain.connect(actx.destination); noise.start();
      }
      if (actx.state === "suspended") actx.resume().catch(() => {});
    }

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(innerWidth, innerHeight, false);
    document.body.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2b193d);
    scene.fog = new THREE.FogExp2(0x3a1f47, 0.0045);
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 800);
    const onResize = () => {
      const vv = window.visualViewport;
      const w = Math.max(1, Math.round(vv ? vv.width : window.innerWidth));
      const h = Math.max(1, Math.round(vv ? vv.height : window.innerHeight));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
    };
    addEventListener("resize", onResize);
    addEventListener("orientationchange", () => {
      onResize();
      setTimeout(onResize, 120);
      setTimeout(onResize, 350);
    });
    if (window.visualViewport) window.visualViewport.addEventListener("resize", onResize);
    if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener("change", onResize);
    scene.add(new THREE.HemisphereLight(0xffb38a, 0x2c1b47, 1.1));
    const sun = new THREE.DirectionalLight(0xff8c5a, 2.0); sun.position.set(90, 55, -80); scene.add(sun);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), new THREE.MeshStandardMaterial({ color: 0x3b2448, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.1; scene.add(ground);

    const pts = [
      [0, 0, 0], [0, 3, -75], [45, 14, -135], [125, 18, -120], [155, 8, -45],
      [105, 2, 25], [145, 12, 95], [85, 10, 145], [5, 3, 110], [-15, 0, 50]
    ].map(p => new THREE.Vector3(...p));
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const halfW = 9.5, segs = 260, pos = [], uvs = [], idx = [], samples = [];
    const skirtPos = [], skirtIdx = [];

    function getBankAngle(t) {
      const t0 = (t - 0.01 + 1) % 1, t1 = (t + 0.01) % 1;
      const tan0 = curve.getTangentAt(t0).normalize();
      const tan1 = curve.getTangentAt(t1).normalize();
      const right = new THREE.Vector3().crossVectors(tan0, new THREE.Vector3(0, 1, 0)).normalize();
      return THREE.MathUtils.clamp(tan1.sub(tan0).dot(right) * 2.2, -0.14, 0.14);
    }

    for (let i = 0; i <= segs; i++) {
      const t = i / segs, p = curve.getPointAt(t), tan = curve.getTangentAt(t).normalize();
      const bank = getBankAngle(t);
      const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize().applyAxisAngle(tan, bank);
      if (i < segs) samples.push({ t, p, tan, bank, right });
      const l = p.clone().addScaledVector(right, -halfW), r = p.clone().addScaledVector(right, halfW);
      pos.push(l.x, l.y + 0.02, l.z, r.x, r.y + 0.02, r.z);
      uvs.push(0, t * 40, 1, t * 40);
      skirtPos.push(
        l.x, l.y + 0.02, l.z, l.x, -0.2, l.z,
        r.x, r.y + 0.02, r.z, r.x, -0.2, r.z
      );
      if (i < segs) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        const sa = i * 4;
        skirtIdx.push(sa, sa + 1, sa + 4, sa + 1, sa + 5, sa + 4);
        skirtIdx.push(sa + 2, sa + 6, sa + 3, sa + 3, sa + 6, sa + 7);
      }
    }
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    roadGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(idx);
    roadGeo.computeVertexNormals();
    const normAttr = roadGeo.getAttribute("normal");
    for (let i = 0; i < normAttr.count; i++) {
      if (normAttr.getY(i) < 0) {
        normAttr.setXYZ(i, -normAttr.getX(i), -normAttr.getY(i), -normAttr.getZ(i));
      }
    }
    normAttr.needsUpdate = true;

    const roadCanvas = document.createElement("canvas");
    roadCanvas.width = 256;
    roadCanvas.height = 256;
    const rctx = roadCanvas.getContext("2d");
    rctx.fillStyle = "#191722";
    rctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      const nx = (i * 73) % 256;
      const ny = (i * 137) % 256;
      rctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.18)";
      rctx.fillRect(nx, ny, 2, 2);
    }
    rctx.fillStyle = "#e2e8f0";
    rctx.fillRect(6, 0, 8, 256);
    rctx.fillRect(242, 0, 8, 256);
    rctx.fillStyle = "#ffd166";
    rctx.fillRect(124, 24, 8, 128);

    const roadTex = new THREE.CanvasTexture(roadCanvas);
    roadTex.wrapS = THREE.ClampToEdgeWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    scene.add(new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.75, side: THREE.DoubleSide })));

    const skirtGeo = new THREE.BufferGeometry();
    skirtGeo.setAttribute("position", new THREE.Float32BufferAttribute(skirtPos, 3));
    skirtGeo.setIndex(skirtIdx);
    skirtGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(skirtGeo, new THREE.MeshStandardMaterial({ color: 0x14101d, roughness: 0.9, side: THREE.DoubleSide })));

    const postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.85, 0.45), new THREE.MeshStandardMaterial({ color: 0xff7b54 }), 140);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 140; i++) {
      const t = i / 140, p = curve.getPointAt(t), tan = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize().applyAxisAngle(tan, getBankAngle(t));
      dummy.position.copy(p).addScaledVector(right, (i % 2 ? 1 : -1) * (halfW + 1.8));
      dummy.position.y += 0.42;
      dummy.rotation.set(0, Math.atan2(tan.x, tan.z), 0); dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    }
    scene.add(postInst);

    // Low-poly Sunset Scenery (Instanced for Mobile Performance)
    const safeClearance = halfW + 4.2;
    function isSafeFromSpline(x, z, extra = 0) {
      const minSq = Math.pow(safeClearance + extra, 2);
      for (let s = 0; s < samples.length; s++) {
        const dx = x - samples[s].p.x;
        const dz = z - samples[s].p.z;
        if (dx * dx + dz * dz < minSq) return false;
      }
      return true;
    }

    let prngSeed = 98765;
    function rnd() {
      prngSeed = (prngSeed * 9301 + 49297) % 233280;
      return prngSeed / 233280;
    }

    // 1. Neon Roadside Light Poles
    const poleCount = 48;
    const poleShaftGeo = new THREE.CylinderGeometry(0.14, 0.22, 5.8, 6); poleShaftGeo.translate(0, 2.9, 0);
    const poleArmGeo = new THREE.BoxGeometry(1.4, 0.18, 0.25); poleArmGeo.translate(0.5, 5.7, 0);
    const poleGlowGeo = new THREE.BoxGeometry(1.1, 0.22, 0.32); poleGlowGeo.translate(0.5, 5.55, 0);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1d1728, roughness: 0.5, metalness: 0.8 });
    const poleGlowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const poleShaftInst = new THREE.InstancedMesh(poleShaftGeo, poleMat, poleCount);
    const poleArmInst = new THREE.InstancedMesh(poleArmGeo, poleMat, poleCount);
    const poleGlowInst = new THREE.InstancedMesh(poleGlowGeo, poleGlowMat, poleCount);

    const neonColors = [new THREE.Color(0x00f3ff), new THREE.Color(0xff007f), new THREE.Color(0xffd166)];
    let placedPoles = 0;
    for (let i = 0; i < poleCount; i++) {
      const t = i / poleCount, p = curve.getPointAt(t), tan = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
      const side = (i % 2 === 0) ? 1 : -1;
      const polePos = p.clone().addScaledVector(right, side * (halfW + 4.8));
      if (isSafeFromSpline(polePos.x, polePos.z, 0.2)) {
        const rotY = Math.atan2(-tan.x, -tan.z) + (side < 0 ? Math.PI : 0);
        dummy.position.copy(polePos); dummy.rotation.set(0, rotY, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        poleShaftInst.setMatrixAt(placedPoles, dummy.matrix);
        poleArmInst.setMatrixAt(placedPoles, dummy.matrix);
        poleGlowInst.setMatrixAt(placedPoles, dummy.matrix);
        poleGlowInst.setColorAt(placedPoles, neonColors[i % neonColors.length]);
        placedPoles++;
      }
    }
    poleShaftInst.count = placedPoles;
    poleArmInst.count = placedPoles;
    poleGlowInst.count = placedPoles;
    if (poleGlowInst.instanceColor) poleGlowInst.instanceColor.needsUpdate = true;
    scene.add(poleShaftInst, poleArmInst, poleGlowInst);

    // 2. Stylized Pine & Palm Trees
    const pineTrunkGeo = new THREE.CylinderGeometry(0.2, 0.4, 2.2, 5); pineTrunkGeo.translate(0, 1.1, 0);
    const pineTrunkMat = new THREE.MeshStandardMaterial({ color: 0x3d253b, roughness: 0.9 });
    const pineFoliageGeo = new THREE.ConeGeometry(1.8, 4.6, 5); pineFoliageGeo.translate(0, 3.8, 0);
    const pineFoliageMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.65, flatShading: true });

    const palmTrunkGeo = new THREE.CylinderGeometry(0.15, 0.35, 4.2, 5); palmTrunkGeo.translate(0, 2.1, 0);
    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4a2e38, roughness: 0.9 });
    const palmFoliageGeo = new THREE.ConeGeometry(2.4, 1.4, 6); palmFoliageGeo.translate(0, 4.4, 0);
    const palmFoliageMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.55, flatShading: true });

    const maxTrees = 120;
    const pineTrunkInst = new THREE.InstancedMesh(pineTrunkGeo, pineTrunkMat, maxTrees);
    const pineFoliageInst = new THREE.InstancedMesh(pineFoliageGeo, pineFoliageMat, maxTrees);
    const palmTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, maxTrees);
    const palmFoliageInst = new THREE.InstancedMesh(palmFoliageGeo, palmFoliageMat, maxTrees);

    let pinePlaced = 0, palmPlaced = 0;
    for (let attempts = 0; attempts < 450; attempts++) {
      const rx = (rnd() - 0.4) * 450;
      const rz = (rnd() - 0.5) * 420;
      if (isSafeFromSpline(rx, rz, 0.6)) {
        const sc = 0.75 + rnd() * 0.65;
        const ry = rnd() * Math.PI * 2;
        dummy.position.set(rx, 0, rz);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();

        if (rnd() > 0.5 && pinePlaced < maxTrees) {
          pineTrunkInst.setMatrixAt(pinePlaced, dummy.matrix);
          pineFoliageInst.setMatrixAt(pinePlaced, dummy.matrix);
          pinePlaced++;
        } else if (palmPlaced < maxTrees) {
          palmTrunkInst.setMatrixAt(palmPlaced, dummy.matrix);
          palmFoliageInst.setMatrixAt(palmPlaced, dummy.matrix);
          palmPlaced++;
        }
      }
    }
    pineTrunkInst.count = pinePlaced; pineFoliageInst.count = pinePlaced;
    palmTrunkInst.count = palmPlaced; palmFoliageInst.count = palmPlaced;
    scene.add(pineTrunkInst, pineFoliageInst, palmTrunkInst, palmFoliageInst);

    // 3. Jagged Purple Background Mountains & Rocks
    const mountainGeo = new THREE.ConeGeometry(1, 1, 5); mountainGeo.translate(0, 0.5, 0);
    const mountainMat = new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.95, flatShading: true });
    const maxMountains = 50;
    const mountainInst = new THREE.InstancedMesh(mountainGeo, mountainMat, maxMountains);
    const purpleShades = [new THREE.Color(0x381254), new THREE.Color(0x4c1d95), new THREE.Color(0x581c87), new THREE.Color(0x6b21a8), new THREE.Color(0x2e1065)];

    function isMountainSafe(mx, mz, mountainRadius) {
      const minRequiredDist = halfW + mountainRadius + 12;
      const minRequiredDistSq = minRequiredDist * minRequiredDist;
      for (let s = 0; s < samples.length; s++) {
        const dx = mx - samples[s].p.x;
        const dz = mz - samples[s].p.z;
        if (dx * dx + dz * dz < minRequiredDistSq) return false;
      }
      return true;
    }

    let mPlaced = 0;
    for (let i = 0; i < 200 && mPlaced < maxMountains; i++) {
      const ang = (i / maxMountains) * Math.PI * 2 + rnd() * 0.2;
      const dist = 150 + rnd() * 200;
      let mx = 65 + Math.cos(ang) * dist;
      let mz = Math.sin(ang) * dist;
      const sx = 25 + rnd() * 45;
      const sy = 30 + rnd() * 60;
      const sz = 25 + rnd() * 45;
      const mountainRadius = Math.max(sx, sz);

      if (!isMountainSafe(mx, mz, mountainRadius)) {
        let minDistSq = Infinity;
        let nearestP = samples[0].p;
        for (let s = 0; s < samples.length; s++) {
          const dx = mx - samples[s].p.x;
          const dz = mz - samples[s].p.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < minDistSq) { minDistSq = dSq; nearestP = samples[s].p; }
        }
        let dirX = mx - nearestP.x;
        let dirZ = mz - nearestP.z;
        let len = Math.hypot(dirX, dirZ);
        if (len < 0.001) { dirX = 1; dirZ = 0; len = 1; }
        dirX /= len; dirZ /= len;

        const reqDist = halfW + mountainRadius + 12;
        mx = nearestP.x + dirX * (reqDist + 5);
        mz = nearestP.z + dirZ * (reqDist + 5);
      }

      if (isMountainSafe(mx, mz, mountainRadius)) {
        dummy.position.set(mx, 0, mz);
        dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        mountainInst.setMatrixAt(mPlaced, dummy.matrix);
        mountainInst.setColorAt(mPlaced, purpleShades[mPlaced % purpleShades.length]);
        mPlaced++;
      }
    }
    mountainInst.count = mPlaced;
    if (mountainInst.instanceColor) mountainInst.instanceColor.needsUpdate = true;
    scene.add(mountainInst);

    const rockGeo = new THREE.DodecahedronGeometry(1, 0); rockGeo.translate(0, 0.5, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: 0.85, flatShading: true });
    const maxRocks = 75;
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, maxRocks);

    let rPlaced = 0;
    for (let attempts = 0; attempts < 250; attempts++) {
      const rx = (rnd() - 0.4) * 420;
      const rz = (rnd() - 0.5) * 400;
      if (isSafeFromSpline(rx, rz, 0.8) && rPlaced < maxRocks) {
        const sx = 2 + rnd() * 4;
        const sy = 2.5 + rnd() * 5.5;
        const sz = 2 + rnd() * 4;
        dummy.position.set(rx, 0, rz);
        dummy.rotation.set(rnd() * 0.4, rnd() * Math.PI * 2, rnd() * 0.4);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        rockInst.setMatrixAt(rPlaced, dummy.matrix);
        rockInst.setColorAt(rPlaced, purpleShades[attempts % purpleShades.length]);
        rPlaced++;
      }
    }
    rockInst.count = rPlaced;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    scene.add(rockInst);

    const startLine = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, 2.2), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    const startP = curve.getPointAt(0), startTan = curve.getTangentAt(0).normalize();
    startLine.position.copy(startP); startLine.position.y += 0.04;
    startLine.rotation.order = "YXZ";
    startLine.rotation.set(-Math.PI / 2 + Math.asin(THREE.MathUtils.clamp(startTan.y, -1, 1)), Math.atan2(-startTan.x, -startTan.z), 0);
    scene.add(startLine);
    function makeCar(color) {
      const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
      const box = (w, h, d, c, x, y, z) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c }));
        m.position.set(x, y, z); body.add(m);
      };
      box(1.9, 0.55, 4.1, color, 0, 0.65, 0);
      box(1.55, 0.48, 1.9, 0x181526, 0, 1.12, 0.15);
      box(2.05, 0.1, 0.45, 0xffd166, 0, 1.15, 1.85);
      scene.add(root); return { root, body };
    }

    const playerMesh = makeCar(0xff4d6d);
    const flameL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.1, 8), new THREE.MeshBasicMaterial({ color: 0x4ef2ff }));
    flameL.rotation.x = Math.PI / 2; flameL.position.set(-0.42, 0.52, 2.55);
    const flameR = flameL.clone(); flameR.position.x = 0.42;
    playerMesh.body.add(flameL, flameR);

    const rivalStarts = [0.03, 0.05, 0.07];
    const rivals = [
      { ...makeCar(0x4ef2ff), t: rivalStarts[0], lap: 1, lane: -3.5, spd: 0.046 },
      { ...makeCar(0xa855f7), t: rivalStarts[1], lap: 1, lane: 3.5, spd: 0.049 },
      { ...makeCar(0x22c55e), t: rivalStarts[2], lap: 1, lane: 0, spd: 0.052 }
    ];

    const maxSkids = 350, skidGeo = new THREE.PlaneGeometry(0.34, 0.85); skidGeo.rotateX(-Math.PI / 2);
    const skidInst = new THREE.InstancedMesh(skidGeo, new THREE.MeshBasicMaterial({ color: 0x0c0912, transparent: true, opacity: 0.55 }), maxSkids);
    let skidIdx = 0;
    for (let i = 0; i < maxSkids; i++) { dummy.position.set(0, -50, 0); dummy.updateMatrix(); skidInst.setMatrixAt(i, dummy.matrix); }
    scene.add(skidInst);

    const keys = {};
    addEventListener("pointerdown", initAudio, { capture: true, passive: true });
    addEventListener("touchstart", initAudio, { capture: true, passive: true });
    addEventListener("touchend", initAudio, { capture: true, passive: true });
    addEventListener("click", initAudio, { capture: true, passive: true });
    addEventListener("blur", () => { for (const k in keys) keys[k] = false; });
    addEventListener("keydown", e => {
      if (e.isTrusted) initAudio();
      keys[e.code] = true;
      if (e.code === "KeyR") reset();
      if (e.code === "KeyM") muted = !muted;
    });
    addEventListener("keyup", e => { keys[e.code] = false; });

    const car = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), head: 0, pitch: 0, yaw: 0, charge: 0, boost: 0, drift: false, score: 0, time: 0, best: null, lap: 1, lastT: 0.01, passedHalf: false };
    function reset() {
      const p = curve.getPointAt(0.01), tan = curve.getTangentAt(0.01).normalize();
      car.pos.copy(p); car.vel.set(0, 0, 0); car.head = Math.atan2(-tan.x, -tan.z);
      car.pitch = car.yaw = car.charge = car.boost = car.time = car.score = 0;
      car.lap = 1; car.lastT = 0.01; car.passedHalf = false; car.drift = false;
      rivals.forEach((rv, i) => { rv.t = rivalStarts[i]; rv.lap = 1; });
    }
    reset();

    function nearestTrack(p) {
      let best = samples[0], minD = Infinity;
      for (const s of samples) {
        const dx = p.x - s.p.x, dz = p.z - s.p.z;
        const d = dx * dx + dz * dz;
        if (d < minD) { minD = d; best = s; }
      }
      return { ...best, dist: Math.sqrt(minD) };
    }

    const $ = id => document.getElementById(id);
    const camPos = new THREE.Vector3(0, 8, 12), camLook = new THREE.Vector3();
    let last = performance.now();

    function loop(now) {
      requestAnimationFrame(loop);
      const dt = Math.min((now - last) / 1000, 0.05); last = now; car.time += dt;

      const thr = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      const keyStr = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
      const str = keyStr !== 0 ? keyStr : (window.tiltSteer || 0);
      const held = Boolean(keys.Space || keys.ShiftLeft || keys.ShiftRight);

      const fwd = new THREE.Vector3(-Math.sin(car.head), 0, -Math.cos(car.head));
      const rgt = new THREE.Vector3(Math.cos(car.head), 0, -Math.sin(car.head));
      let fSpd = car.vel.dot(fwd), lSpd = car.vel.dot(rgt), spd = car.vel.length();

      if (held && Math.abs(str) > 0 && fSpd > 9) {
        car.drift = true; car.charge = Math.min(1, car.charge + dt * 0.75);
        car.score += Math.round(dt * 140 * (1 + car.charge));
      } else {
        if (car.drift && car.charge >= 0.3) { car.boost = 0.9 + car.charge * 1.25; car.score += Math.round(car.charge * 300); }
        car.drift = false; car.charge = Math.max(0, car.charge - dt * 1.4);
      }
      car.boost = Math.max(0, car.boost - dt);

      const near = nearestTrack(car.pos);
      const offRoad = near.dist > halfW;
      if (near.dist > halfW + 1.6) {
        const inward = near.p.clone().sub(car.pos).setY(0).normalize();
        car.pos.copy(near.p).addScaledVector(inward, -(halfW + 1.5));
        const outVel = car.vel.dot(inward);
        if (outVel < 0) car.vel.addScaledVector(inward, -outVel * 1.15);
        car.vel.multiplyScalar(0.82);
      }
      if (near.t > 0.45 && near.t < 0.55) car.passedHalf = true;
      if (car.passedHalf && near.t < 0.05 && car.lastT > 0.9) {
        if (!car.best || car.time < car.best) { car.best = car.time; $("best").textContent = `Best: ${car.best.toFixed(1)}s`; }
        car.lap++; car.time = 0; car.passedHalf = false;
      }
      car.lastT = near.t;

      const bMult = (car.boost > 0 ? 1.38 : 1) * (offRoad ? 0.72 : 1);
      fSpd = THREE.MathUtils.clamp((fSpd + thr * 36 * bMult * dt + (car.boost > 0 ? 16 * dt : 0)) * Math.pow(0.45, dt), -16, 48 * bMult);
      const sFac = THREE.MathUtils.clamp(Math.abs(fSpd) / 10, 0, 1) * (fSpd >= -0.1 ? 1 : -1);
      car.yaw = THREE.MathUtils.lerp(car.yaw, str * (car.drift ? 3.35 : 2.4) * sFac, 1 - Math.exp(-12 * dt));
      car.head += car.yaw * dt;

      lSpd *= Math.exp(-(car.drift ? 1.95 : 9.8) * dt);
      if (car.drift) lSpd -= str * 7.2 * dt;

      const nFwd = new THREE.Vector3(-Math.sin(car.head), 0, -Math.cos(car.head));
      const nRgt = new THREE.Vector3(Math.cos(car.head), 0, -Math.sin(car.head));
      car.vel.copy(nFwd).multiplyScalar(fSpd).addScaledVector(nRgt, lSpd);
      car.pos.addScaledVector(car.vel, dt);
      car.pos.y = THREE.MathUtils.lerp(car.pos.y, near.p.y, 1 - Math.exp(-15 * dt));
      const forwardSlope = near.tan.y * (nFwd.x * near.tan.x + nFwd.z * near.tan.z);
      car.pitch = THREE.MathUtils.lerp(car.pitch, Math.asin(THREE.MathUtils.clamp(forwardSlope, -0.5, 0.5)), 1 - Math.exp(-12 * dt));

      playerMesh.body.rotation.z = THREE.MathUtils.lerp(playerMesh.body.rotation.z, THREE.MathUtils.clamp(-str * 0.12 - lSpd * 0.009, -0.16, 0.16), 1 - Math.exp(-10 * dt));
      playerMesh.root.position.copy(car.pos);
      playerMesh.root.rotation.order = "YXZ";
      playerMesh.root.rotation.set(car.pitch, car.head, 0);

      flameL.visible = flameR.visible = car.boost > 0;
      if (car.drift && spd > 8) {
        [-1.04, 1.04].forEach(sx => {
          dummy.position.set(sx, 0.04, 1.25).applyMatrix4(playerMesh.root.matrixWorld);
          dummy.rotation.order = "YXZ";
          dummy.rotation.set(car.pitch, car.head, 0); dummy.updateMatrix();
          skidInst.setMatrixAt(skidIdx, dummy.matrix); skidIdx = (skidIdx + 1) % maxSkids;
        });
        skidInst.instanceMatrix.needsUpdate = true;
      }

      let rank = 1;
      const playerProg = car.lap + near.t;
      for (const rv of rivals) {
        const nextT = rv.t + rv.spd * dt;
        if (nextT >= 1) rv.lap++;
        rv.t = nextT % 1;
        const rp = curve.getPointAt(rv.t), rtan = curve.getTangentAt(rv.t).normalize();
        const rbank = getBankAngle(rv.t);
        const rright = new THREE.Vector3().crossVectors(rtan, new THREE.Vector3(0, 1, 0)).normalize().applyAxisAngle(rtan, rbank);
        const rpitch = Math.asin(THREE.MathUtils.clamp(rtan.y, -0.5, 0.5));
        rv.root.position.copy(rp).addScaledVector(rright, rv.lane);
        rv.root.rotation.order = "YXZ";
        rv.root.rotation.set(rpitch, Math.atan2(-rtan.x, -rtan.z), -rbank);
        if (rv.lap + rv.t > playerProg) rank++;
        if (car.pos.distanceTo(rv.root.position) < 2.6) {
          const push = car.pos.clone().sub(rv.root.position).setY(0).normalize();
          car.pos.addScaledVector(push, 0.4); car.vel.multiplyScalar(0.85);
        }
      }

      if (actx) {
        engGain.gain.value = muted ? 0 : 0.045;
        engOsc.frequency.setTargetAtTime(55 + spd * 3.1 + (car.boost > 0 ? 45 : 0), actx.currentTime, 0.05);
        screechGain.gain.value = (!muted && car.drift && spd > 10) ? Math.min(0.06, Math.abs(lSpd) * 0.005) : 0;
      }

      const baseFov = car.boost > 0 ? 78 : 62 + Math.min(spd * 0.24, 11);
      const aspect = camera.aspect || 1;
      const targetFov = aspect < 1
        ? Math.min(92, 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov / 2)) / aspect) * (180 / Math.PI))
        : baseFov;
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-6 * dt));
      camera.updateProjectionMatrix();
      camPos.lerp(car.pos.clone().addScaledVector(nFwd, -8.5).add(new THREE.Vector3(0, 4.2, 0)), 1 - Math.exp(-7 * dt));
      camera.position.copy(camPos);
      camLook.copy(car.pos).addScaledVector(nFwd, 7).add(new THREE.Vector3(0, 1.2, 0));
      camera.lookAt(camLook);

      const ords = ["1st", "2nd", "3rd", "4th"];
      $("pos").textContent = ords[rank - 1];
      $("lap").textContent = `Lap ${car.lap}`;
      $("spd").textContent = Math.round(spd * 4.2);
      $("score").textContent = car.score.toLocaleString();
      $("time").textContent = `${car.time.toFixed(1)}s`;
      $("boost").style.width = `${Math.round(car.charge * 100)}%`;
      $("badge").classList.toggle("on", car.drift);
      renderer.render(scene, camera);
    }
    requestAnimationFrame(loop);
