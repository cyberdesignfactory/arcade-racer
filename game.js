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
      if (actx.state === "suspended") actx.resume();
    }

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(innerWidth, innerHeight);
    document.body.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2b193d);
    scene.fog = new THREE.FogExp2(0x3a1f47, 0.0045);
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 800);
    addEventListener("resize", () => {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(innerWidth, innerHeight);
    });
    scene.add(new THREE.HemisphereLight(0xffb38a, 0x2c1b47, 1.1));
    const sun = new THREE.DirectionalLight(0xff8c5a, 2.0); sun.position.set(90, 55, -80); scene.add(sun);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), new THREE.MeshStandardMaterial({ color: 0x3b2448, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.1; scene.add(ground);

    const pts = [[0,0,0],[0,0,-75],[45,0,-135],[125,0,-120],[155,0,-45],[105,0,25],[145,0,95],[85,0,145],[5,0,110],[-15,0,50]].map(p => new THREE.Vector3(...p));
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const halfW = 9.5, segs = 260, pos = [], idx = [], samples = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs, p = curve.getPointAt(t), tan = curve.getTangentAt(t).normalize();
      if (i < segs) samples.push({ t, p, tan });
      const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
      const l = p.clone().addScaledVector(right, -halfW), r = p.clone().addScaledVector(right, halfW);
      pos.push(l.x, 0.02, l.z, r.x, 0.02, r.z);
      if (i < segs) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    roadGeo.setIndex(idx); roadGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({ color: 0x23202e, roughness: 0.75 })));

    const postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.85, 0.45), new THREE.MeshStandardMaterial({ color: 0xff7b54 }), 140);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 140; i++) {
      const t = i / 140, p = curve.getPointAt(t), tan = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
      dummy.position.copy(p).addScaledVector(right, (i % 2 ? 1 : -1) * (halfW + 1.8)).setY(0.42);
      dummy.rotation.set(0, Math.atan2(tan.x, tan.z), 0); dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    }
    scene.add(postInst);

    const startLine = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, 2.2), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    startLine.rotation.x = -Math.PI / 2; startLine.position.copy(curve.getPointAt(0)).setY(0.04);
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
    addEventListener("pointerdown", initAudio, { passive: true });
    addEventListener("touchstart", initAudio, { passive: true });
    addEventListener("blur", () => { for (const k in keys) keys[k] = false; });
    addEventListener("keydown", e => {
      if (e.isTrusted) initAudio();
      keys[e.code] = true;
      if (e.code === "KeyR") reset();
      if (e.code === "KeyM") muted = !muted;
    });
    addEventListener("keyup", e => { keys[e.code] = false; });

    const car = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), head: 0, yaw: 0, charge: 0, boost: 0, drift: false, score: 0, time: 0, best: null, lap: 1, lastT: 0.01, passedHalf: false };
    function reset() {
      const p = curve.getPointAt(0.01), tan = curve.getTangentAt(0.01).normalize();
      car.pos.copy(p); car.vel.set(0, 0, 0); car.head = Math.atan2(-tan.x, -tan.z);
      car.yaw = car.charge = car.boost = car.time = car.score = 0;
      car.lap = 1; car.lastT = 0.01; car.passedHalf = false; car.drift = false;
      rivals.forEach((rv, i) => { rv.t = rivalStarts[i]; rv.lap = 1; });
    }
    reset();

    function nearestTrack(p) {
      let best = samples[0], minD = Infinity;
      for (const s of samples) { const d = p.distanceToSquared(s.p); if (d < minD) { minD = d; best = s; } }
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

      playerMesh.body.rotation.z = THREE.MathUtils.lerp(playerMesh.body.rotation.z, THREE.MathUtils.clamp(-str * 0.12 - lSpd * 0.009, -0.16, 0.16), 1 - Math.exp(-10 * dt));
      playerMesh.root.position.copy(car.pos); playerMesh.root.rotation.set(0, car.head, 0);

      flameL.visible = flameR.visible = car.boost > 0;
      if (car.drift && spd > 8) {
        [-1.04, 1.04].forEach(sx => {
          dummy.position.set(sx, 0.04, 1.25).applyMatrix4(playerMesh.root.matrixWorld);
          dummy.rotation.set(0, car.head, 0); dummy.updateMatrix();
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
        const rright = new THREE.Vector3().crossVectors(rtan, new THREE.Vector3(0, 1, 0)).normalize();
        rv.root.position.copy(rp).addScaledVector(rright, rv.lane);
        rv.root.rotation.set(0, Math.atan2(-rtan.x, -rtan.z), 0);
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

      camera.fov = THREE.MathUtils.lerp(camera.fov, car.boost > 0 ? 78 : 62 + Math.min(spd * 0.24, 11), 1 - Math.exp(-6 * dt));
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
