import type { GameDefinition } from "../schemas/game.js";

const CAT_PIZZA_HTML = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #FFF4CE; font-family: system-ui, -apple-system, sans-serif; }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<script>
(() => {
  const cv = document.getElementById("c");
  const ctx = cv.getContext("2d");
  let W = 400, H = 420;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth || 400;
    H = window.innerHeight || 420;
    cv.width = Math.floor(W * dpr);
    cv.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  let state = "play", score = 0, best = 0, hp = 3, combo = 0, timer = 0, lastT = performance.now();
  const cat = { x: W * 0.5, tx: W * 0.5, vy: 0, bounce: 0, dir: 1 };
  const items = [], sparks = [], pops = [];
  const keys = { left: false, right: false };

  function sfx(name) { if (window.GameKit && window.GameKit.sfx) window.GameKit.sfx(name); }
  function report() { if (window.GameKit && window.GameKit.reportScore) window.GameKit.reportScore(score); }

  function burst(x, y, col, n) {
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
      const sp = 60 + Math.random() * 140;
      sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, r: 3 + Math.random() * 4, col, life: 0.5 });
    }
  }

  function addPop(x, y, txt, col) {
    pops.push({ x, y, txt, col, life: 0.7 });
  }

  function reset() {
    score = 0; hp = 3; combo = 0; timer = 0;
    items.length = 0; sparks.length = 0; pops.length = 0;
    cat.x = W * 0.5; cat.tx = W * 0.5;
    state = "play";
    sfx("tap");
  }

  function movePointer(clientX) {
    const rect = cv.getBoundingClientRect();
    const nx = Math.max(36, Math.min(W - 36, clientX - rect.left));
    if (Math.abs(nx - cat.x) > 2) cat.dir = nx >= cat.x ? 1 : -1;
    cat.tx = nx;
  }

  cv.addEventListener("pointerdown", (e) => {
    if (state !== "play") { reset(); return; }
    movePointer(e.clientX);
  });
  cv.addEventListener("pointermove", (e) => {
    if (state === "play" && (e.buttons > 0 || e.pointerType === "mouse")) movePointer(e.clientX);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = true;
    if ((e.key === " " || e.key === "Enter") && state !== "play") reset();
  });
  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
  });

  function spawn() {
    const roll = Math.random();
    let kind = "pizza";
    if (roll < 0.24) kind = "broccoli";
    else if (roll > 0.88) kind = "golden";
    items.push({
      x: 34 + Math.random() * Math.max(40, W - 68),
      y: -30,
      vy: 145 + Math.min(180, score * 4) + Math.random() * 55,
      rot: Math.random() * 6,
      vrot: (Math.random() - 0.5) * 3,
      kind,
    });
  }

  function drawPizza(x, y, rot, gold) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(15, 14);
    ctx.lineTo(-15, 14);
    ctx.closePath();
    ctx.fillStyle = gold ? "#FFE45E" : "#FFD166";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#C97B2B";
    ctx.stroke();
    ctx.fillStyle = "#E08E45";
    ctx.fillRect(-15, 10, 30, 6);
    ctx.fillStyle = gold ? "#FF5E7E" : "#E84855";
    ctx.beginPath(); ctx.arc(-3, -2, 3.3, 0, 7); ctx.arc(4, 5, 3, 0, 7); ctx.fill();
    ctx.restore();
  }

  function drawBroccoli(x, y, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = "#76B041";
    ctx.fillRect(-4, 2, 8, 12);
    ctx.fillStyle = "#3E8E41";
    ctx.beginPath();
    ctx.arc(-7, -2, 8, 0, 7);
    ctx.arc(7, -2, 8, 0, 7);
    ctx.arc(0, -8, 9, 0, 7);
    ctx.fill();
    ctx.restore();
  }

  function drawCat(x, y, dir, bounce) {
    ctx.save();
    ctx.translate(x, y - bounce * 10);
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.beginPath(); ctx.ellipse(0, 26 + bounce * 8, 32, 8, 0, 0, 7); ctx.fill();
    // body
    ctx.fillStyle = "#F59E42";
    ctx.beginPath(); ctx.roundRect(-24, -14, 48, 38, 18); ctx.fill();
    // belly
    ctx.fillStyle = "#FFF0D6";
    ctx.beginPath(); ctx.ellipse(0, 8, 14, 12, 0, 0, 7); ctx.fill();
    // ears
    ctx.fillStyle = "#F59E42";
    ctx.beginPath(); ctx.moveTo(-20, -10); ctx.lineTo(-24, -28); ctx.lineTo(-8, -16); ctx.fill();
    ctx.beginPath(); ctx.moveTo(20, -10); ctx.lineTo(24, -28); ctx.lineTo(8, -16); ctx.fill();
    // eyes
    ctx.fillStyle = "#29212E";
    ctx.beginPath(); ctx.arc(-8 + dir * 2, -2, 3.3, 0, 7); ctx.arc(8 + dir * 2, -2, 3.3, 0, 7); ctx.fill();
    // nose & whiskers
    ctx.fillStyle = "#FF5E7E";
    ctx.beginPath(); ctx.arc(dir * 2, 3, 2.5, 0, 7); ctx.fill();
    // plate
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#FF5E7E";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-28, -22, 56, 8, 4); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    if (state === "play") {
      const speed = 380;
      if (keys.left) { cat.tx = Math.max(36, cat.tx - speed * dt); cat.dir = -1; }
      if (keys.right) { cat.tx = Math.min(W - 36, cat.tx + speed * dt); cat.dir = 1; }
      cat.x += (cat.tx - cat.x) * Math.min(1, dt * 15);
      cat.bounce = Math.max(0, cat.bounce - dt * 5);

      timer -= dt;
      if (timer <= 0) {
        spawn();
        timer = Math.max(0.32, 0.85 - score * 0.015);
      }

      const catY = H - 54;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.vy * dt;
        it.rot += it.vrot * dt;

        if (Math.abs(it.x - cat.x) < 42 && Math.abs(it.y - (catY - 14)) < 24) {
          if (it.kind === "broccoli") {
            hp -= 1;
            combo = 0;
            sfx("hit");
            burst(it.x, it.y, "#3E8E41", 10);
            addPop(it.x, it.y - 12, "-1 сердце", "#E84855");
            if (hp <= 0) {
              best = Math.max(best, score);
              state = "over";
              sfx("lose");
            }
          } else {
            combo += 1;
            const pts = it.kind === "golden" ? 3 : 1;
            score += pts;
            best = Math.max(best, score);
            cat.bounce = 1;
            sfx("coin");
            report();
            burst(it.x, it.y, "#FFD24C", it.kind === "golden" ? 14 : 8);
            addPop(it.x, it.y - 12, "+" + pts + (combo >= 4 ? " x" + combo : ""), "#C97B2B");
          }
          items.splice(i, 1);
          continue;
        }

        if (it.y > H + 30) {
          if (it.kind === "pizza" && combo > 0) combo = 0;
          items.splice(i, 1);
        }
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 280 * dt; s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i];
      p.y -= 38 * dt; p.life -= dt;
      if (p.life <= 0) pops.splice(i, 1);
    }

    // Background sky & checkered cafe floor
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#FFF4CE");
    g.addColorStop(1, "#F7D98B");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#E8B86D";
    ctx.fillRect(0, H - 36, W, 36);
    ctx.fillStyle = "#F7CC82";
    for (let x = 0; x < W; x += 40) ctx.fillRect(x, H - 36, 20, 18);

    for (const it of items) {
      if (it.kind === "broccoli") drawBroccoli(it.x, it.y, it.rot);
      else drawPizza(it.x, it.y, it.rot, it.kind === "golden");
    }

    drawCat(cat.x, H - 54, cat.dir, cat.bounce);

    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life * 2);
      ctx.fillStyle = s.col;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.font = "800 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    for (const p of pops) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = p.col;
      ctx.fillText(p.txt, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    // HUD pills
    ctx.fillStyle = "#29212E";
    ctx.beginPath(); ctx.roundRect(14, 14, 118, 34, 17); ctx.fill();
    ctx.fillStyle = "#FFF9F2";
    ctx.font = "800 14px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Пицца: " + score, 28, 36);

    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < hp ? "#FF5E7E" : "rgba(41,33,46,0.22)";
      ctx.beginPath(); ctx.arc(W - 26 - i * 24, 31, 9, 0, 7); ctx.fill();
    }

    if (state === "over") {
      ctx.fillStyle = "rgba(32,28,38,0.68)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#FFF7EE";
      ctx.beginPath(); ctx.roundRect(W / 2 - 125, H / 2 - 80, 250, 160, 24); ctx.fill();
      ctx.fillStyle = "#29212E";
      ctx.textAlign = "center";
      ctx.font = "800 20px system-ui, sans-serif";
      ctx.fillText("Пицца съедена!", W / 2, H / 2 - 34);
      ctx.font = "700 15px system-ui, sans-serif";
      ctx.fillText("Счёт: " + score + "  |  Рекорд: " + best, W / 2, H / 2 - 4);
      ctx.fillStyle = "#3AD197";
      ctx.beginPath(); ctx.roundRect(W / 2 - 75, H / 2 + 22, 150, 40, 20); ctx.fill();
      ctx.fillStyle = "#10291E";
      ctx.font = "800 15px system-ui, sans-serif";
      ctx.fillText("Ещё раз", W / 2, H / 2 + 47);
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
</script>
</body>
</html>`;

const DINO_SKATE_HTML = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #C8F7DC; font-family: system-ui, -apple-system, sans-serif; }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<script>
(() => {
  const cv = document.getElementById("c");
  const ctx = cv.getContext("2d");
  let W = 400, H = 420;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth || 400;
    H = window.innerHeight || 420;
    cv.width = Math.floor(W * dpr);
    cv.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  function sfx(n) { if (window.GameKit && window.GameKit.sfx) window.GameKit.sfx(n); }
  function report() { if (window.GameKit && window.GameKit.reportScore) window.GameKit.reportScore(score); }

  let state = "play", score = 0, best = 0, dist = 0, speed = 250, scrollX = 0;
  let dino = { x: 76, y: 0, vy: 0, jumps: 0 };
  const obs = [], stars = [], dust = [];
  let obsTimer = 1.1, starTimer = 0.7, lastT = performance.now();

  function groundY() { return H - 56; }

  function reset() {
    state = "play"; score = 0; dist = 0; speed = 250;
    obs.length = 0; stars.length = 0; dust.length = 0;
    dino.y = 0; dino.vy = 0; dino.jumps = 0;
    obsTimer = 0.9; starTimer = 0.6;
    sfx("tap");
  }

  function jump() {
    if (state !== "play") { reset(); return; }
    if (dino.jumps < 2) {
      dino.vy = dino.jumps === 0 ? -520 : -460;
      dino.jumps += 1;
      sfx("jump");
      for (let i = 0; i < 6; i++) {
        dust.push({ x: dino.x - 10, y: groundY() - dino.y, vx: -60 - Math.random() * 80, vy: -20 - Math.random() * 60, life: 0.4 });
      }
    }
  }

  cv.addEventListener("pointerdown", () => jump());
  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
      e.preventDefault();
      jump();
    }
  });

  function drawStar(x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "#FFD24C";
    ctx.strokeStyle = "#E08E26";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.46;
      ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawDino(x, gy) {
    ctx.save();
    ctx.translate(x, gy);
    // Skateboard
    ctx.fillStyle = "#FFD24C";
    ctx.beginPath(); ctx.roundRect(-24, -10, 48, 8, 4); ctx.fill();
    ctx.fillStyle = "#FF5E7E";
    ctx.beginPath(); ctx.arc(-14, -2, 5, 0, 7); ctx.arc(14, -2, 5, 0, 7); ctx.fill();
    // Tail & body
    ctx.fillStyle = "#43BB8B";
    ctx.beginPath(); ctx.moveTo(-12, -16); ctx.lineTo(-28, -22); ctx.lineTo(-10, -28); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-14, -42, 28, 30, 13); ctx.fill();
    // Belly
    ctx.fillStyle = "#D4F7E6";
    ctx.beginPath(); ctx.roundRect(-2, -34, 14, 18, 7); ctx.fill();
    // Head
    ctx.fillStyle = "#43BB8B";
    ctx.beginPath(); ctx.roundRect(-6, -56, 28, 22, 11); ctx.fill();
    // Spikes
    ctx.fillStyle = "#FF8C42";
    ctx.beginPath(); ctx.arc(-6, -52, 4, 0, 7); ctx.arc(-12, -43, 4, 0, 7); ctx.fill();
    // Eye
    ctx.fillStyle = "#172033";
    ctx.beginPath(); ctx.arc(13, -47, 3, 0, 7); ctx.fill();
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const gY = groundY();

    if (state === "play") {
      speed = Math.min(440, 250 + score * 4);
      scrollX += speed * dt;
      dist += dt * 4;

      dino.vy += 1350 * dt;
      dino.y -= dino.vy * dt;
      if (dino.y <= 0) { dino.y = 0; dino.vy = 0; dino.jumps = 0; }

      obsTimer -= dt;
      if (obsTimer <= 0) {
        const tall = Math.random() > 0.55;
        obs.push({ x: W + 30, w: tall ? 28 : 34, h: tall ? 42 : 28, kind: tall ? "cone" : "rock" });
        obsTimer = 1.0 + Math.random() * 0.9 - Math.min(0.35, score * 0.008);
      }

      starTimer -= dt;
      if (starTimer <= 0) {
        stars.push({ x: W + 30, y: gY - 50 - Math.random() * 75, r: 12 });
        starTimer = 0.8 + Math.random() * 0.7;
      }

      const dinoBottom = gY - dino.y;
      for (let i = obs.length - 1; i >= 0; i--) {
        const o = obs[i];
        o.x -= speed * dt;
        if (Math.abs(o.x - dino.x) < 18 + o.w * 0.35 && dinoBottom > gY - o.h + 6) {
          state = "over";
          best = Math.max(best, score);
          sfx("lose");
        }
        if (o.x < -50) {
          obs.splice(i, 1);
          score += 1;
          best = Math.max(best, score);
          report();
        }
      }

      for (let i = stars.length - 1; i >= 0; i--) {
        const st = stars[i];
        st.x -= speed * dt;
        if (Math.hypot(st.x - dino.x, st.y - (dinoBottom - 30)) < 32) {
          score += 3;
          best = Math.max(best, score);
          sfx("coin");
          report();
          for (let k = 0; k < 8; k++) {
            dust.push({ x: st.x, y: st.y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, life: 0.45, col: "#FFD24C" });
          }
          stars.splice(i, 1);
          continue;
        }
        if (st.x < -40) stars.splice(i, 1);
      }
    }

    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i];
      d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt;
      if (d.life <= 0) dust.splice(i, 1);
    }

    // Sky & hills
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#B8EEFF");
    sky.addColorStop(1, "#E5FFF0");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#A3E4C1";
    for (let i = 0; i < 4; i++) {
      const hx = ((i * 180 - scrollX * 0.25) % (W + 240)) + (W + 240);
      const wrapX = (hx % (W + 240)) - 120;
      ctx.beginPath(); ctx.arc(wrapX, gY + 12, 95, Math.PI, 0); ctx.fill();
    }

    // Road
    ctx.fillStyle = "#48C78E";
    ctx.fillRect(0, gY, W, H - gY);
    ctx.fillStyle = "#2E9A6A";
    ctx.fillRect(0, gY, W, 6);

    for (const st of stars) drawStar(st.x, st.y, st.r);

    for (const o of obs) {
      if (o.kind === "cone") {
        ctx.fillStyle = "#FF6B4A";
        ctx.beginPath();
        ctx.moveTo(o.x, gY - o.h);
        ctx.lineTo(o.x + o.w * 0.5, gY);
        ctx.lineTo(o.x - o.w * 0.5, gY);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(o.x - 7, gY - o.h * 0.55, 14, 6);
      } else {
        ctx.fillStyle = "#7D8597";
        ctx.beginPath(); ctx.roundRect(o.x - o.w / 2, gY - o.h, o.w, o.h, 12); ctx.fill();
      }
    }

    drawDino(dino.x, gY - dino.y);

    for (const d of dust) {
      ctx.globalAlpha = Math.max(0, d.life * 2);
      ctx.fillStyle = d.col || "#FFFFFF";
      ctx.beginPath(); ctx.arc(d.x, d.y, 4, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = "#172033";
    ctx.beginPath(); ctx.roundRect(14, 14, 118, 34, 17); ctx.fill();
    ctx.fillStyle = "#FFF9F2";
    ctx.font = "800 14px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Очки: " + score, 28, 36);

    if (state === "over") {
      ctx.fillStyle = "rgba(23,32,51,0.65)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#FFF7EE";
      ctx.beginPath(); ctx.roundRect(W / 2 - 125, H / 2 - 80, 250, 160, 24); ctx.fill();
      ctx.fillStyle = "#29212E";
      ctx.textAlign = "center";
      ctx.font = "800 20px system-ui, sans-serif";
      ctx.fillText("Ой, кочка!", W / 2, H / 2 - 34);
      ctx.font = "700 15px system-ui, sans-serif";
      ctx.fillText("Очки: " + score + "  |  Рекорд: " + best, W / 2, H / 2 - 4);
      ctx.fillStyle = "#43BB8B";
      ctx.beginPath(); ctx.roundRect(W / 2 - 75, H / 2 + 22, 150, 40, 20); ctx.fill();
      ctx.fillStyle = "#0F261D";
      ctx.font = "800 15px system-ui, sans-serif";
      ctx.fillText("Поехали!", W / 2, H / 2 + 47);
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
</script>
</body>
</html>`;

const TOWER_BLOCKS_HTML = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #BCE6FF; font-family: system-ui, -apple-system, sans-serif; }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<script>
(() => {
  const cv = document.getElementById("c");
  const ctx = cv.getContext("2d");
  let W = 400, H = 420;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth || 400;
    H = window.innerHeight || 420;
    cv.width = Math.floor(W * dpr);
    cv.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  function sfx(n) { if (window.GameKit && window.GameKit.sfx) window.GameKit.sfx(n); }
  function report() { if (window.GameKit && window.GameKit.reportScore) window.GameKit.reportScore(score); }

  const PAL = ["#FF5E7E", "#FFD24C", "#3AD197", "#47B5FF", "#F18D4F"];
  const BH = 28;
  let state = "play", score = 0, best = 0, camY = 0, targetCamY = 0, banner = "", bannerT = 0;
  let stack = [], active = null, falling = [], sparks = [], lastT = performance.now();

  function spawnBlock() {
    const top = stack[stack.length - 1];
    const lvl = stack.length;
    const sp = 140 + Math.min(180, lvl * 9);
    const startX = lvl % 2 === 0 ? 18 : W - top.w - 18;
    active = {
      x: startX,
      y: top.y - BH,
      w: top.w,
      vx: lvl % 2 === 0 ? sp : -sp,
      col: PAL[lvl % PAL.length],
    };
    const desired = Math.max(0, (stack.length - 4) * BH);
    targetCamY = desired;
  }

  function reset() {
    state = "play"; score = 0; camY = 0; targetCamY = 0; banner = ""; bannerT = 0;
    falling = []; sparks = [];
    const baseW = Math.min(180, W * 0.5);
    stack = [{ x: W / 2 - baseW / 2, y: H - 58, w: baseW, col: PAL[3] }];
    spawnBlock();
    sfx("tap");
  }
  reset();

  function drop() {
    if (state !== "play") { reset(); return; }
    if (!active) return;
    const prev = stack[stack.length - 1];
    const diff = active.x - prev.x;
    let nx = active.x, nw = active.w;
    if (Math.abs(diff) <= 8) {
      nx = prev.x;
      score += 2;
      banner = "ИДЕАЛЬНО! +2";
      bannerT = 0.85;
      sfx("coin");
      for (let i = 0; i < 10; i++) {
        sparks.push({ x: nx + nw * (i / 10), y: active.y, vx: (Math.random() - 0.5) * 140, vy: -80 - Math.random() * 80, life: 0.5, col: "#FFD24C" });
      }
    } else {
      const overlap = Math.min(active.x + active.w, prev.x + prev.w) - Math.max(active.x, prev.x);
      if (overlap <= 4) {
        falling.push({ x: active.x, y: active.y, w: active.w, vy: 80, col: active.col });
        active = null;
        state = "over";
        best = Math.max(best, score);
        sfx("lose");
        return;
      }
      nx = Math.max(active.x, prev.x);
      nw = overlap;
      const cutW = active.w - overlap;
      const cutX = diff > 0 ? nx + nw : active.x;
      falling.push({ x: cutX, y: active.y, w: cutW, vy: 40, col: active.col });
      score += 1;
      sfx("pop");
    }
    best = Math.max(best, score);
    report();
    stack.push({ x: nx, y: active.y, w: nw, col: active.col });
    spawnBlock();
  }

  cv.addEventListener("pointerdown", () => drop());
  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      drop();
    }
  });

  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    camY += (targetCamY - camY) * Math.min(1, dt * 6);
    if (bannerT > 0) bannerT -= dt;

    if (state === "play" && active) {
      active.x += active.vx * dt;
      if (active.x <= 8) { active.x = 8; active.vx = Math.abs(active.vx); }
      if (active.x + active.w >= W - 8) { active.x = W - 8 - active.w; active.vx = -Math.abs(active.vx); }
    }

    for (let i = falling.length - 1; i >= 0; i--) {
      falling[i].y += falling[i].vy * dt;
      falling[i].vy += 650 * dt;
      if (falling[i].y - camY > H + 100) falling.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 300 * dt; s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#76C7FF");
    sky.addColorStop(1, "#DDF3FF");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Clouds
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    for (let i = 0; i < 4; i++) {
      const cy = ((i * 115 + camY * 0.3) % (H + 60)) - 20;
      const cx = (i * 110 + 40) % W;
      ctx.beginPath(); ctx.arc(cx, cy, 22, 0, 7); ctx.arc(cx + 22, cy - 4, 26, 0, 7); ctx.arc(cx + 46, cy + 2, 18, 0, 7); ctx.fill();
    }

    ctx.save();
    ctx.translate(0, camY);
    // Ground
    ctx.fillStyle = "#3AD197";
    ctx.fillRect(0, H - 30, W, 80);

    for (const b of stack) {
      ctx.fillStyle = b.col;
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, BH - 2, 8); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fillRect(b.x + 6, b.y + 3, Math.max(0, b.w - 12), 4);
    }
    if (active) {
      ctx.fillStyle = active.col;
      ctx.beginPath(); ctx.roundRect(active.x, active.y, active.w, BH - 2, 8); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fillRect(active.x + 6, active.y + 3, Math.max(0, active.w - 12), 4);
    }
    for (const f of falling) {
      ctx.fillStyle = f.col;
      ctx.beginPath(); ctx.roundRect(f.x, f.y, f.w, BH - 2, 6); ctx.fill();
    }
    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life * 2);
      ctx.fillStyle = s.col;
      ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.fillStyle = "#0E2233";
    ctx.beginPath(); ctx.roundRect(14, 14, 130, 34, 17); ctx.fill();
    ctx.fillStyle = "#FFF9F2";
    ctx.font = "800 14px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Этажей: " + (stack.length - 1), 28, 36);

    if (bannerT > 0) {
      ctx.fillStyle = "#FFD24C";
      ctx.textAlign = "center";
      ctx.font = "900 18px system-ui, sans-serif";
      ctx.fillText(banner, W / 2, 76);
    }

    if (state === "over") {
      ctx.fillStyle = "rgba(14,34,51,0.65)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#FFF7EE";
      ctx.beginPath(); ctx.roundRect(W / 2 - 125, H / 2 - 80, 250, 160, 24); ctx.fill();
      ctx.fillStyle = "#29212E";
      ctx.textAlign = "center";
      ctx.font = "800 20px system-ui, sans-serif";
      ctx.fillText("Башня готова!", W / 2, H / 2 - 34);
      ctx.font = "700 15px system-ui, sans-serif";
      ctx.fillText("Очки: " + score + "  |  Рекорд: " + best, W / 2, H / 2 - 4);
      ctx.fillStyle = "#50B7F9";
      ctx.beginPath(); ctx.roundRect(W / 2 - 75, H / 2 + 22, 150, 40, 20); ctx.fill();
      ctx.fillStyle = "#0E2233";
      ctx.font = "800 15px system-ui, sans-serif";
      ctx.fillText("Строить ещё", W / 2, H / 2 + 47);
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
</script>
</body>
</html>`;

const SNOWBALL_CASTLE_HTML = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #2D3561; font-family: system-ui, -apple-system, sans-serif; }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<script>
(() => {
  const cv = document.getElementById("c");
  const ctx = cv.getContext("2d");
  let W = 400, H = 420;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth || 400;
    H = window.innerHeight || 420;
    cv.width = Math.floor(W * dpr);
    cv.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  function sfx(n) { if (window.GameKit && window.GameKit.sfx) window.GameKit.sfx(n); }
  function report() { if (window.GameKit && window.GameKit.reportScore) window.GameKit.reportScore(score); }

  let state = "play", score = 0, best = 0, hp = 3, spawnT = 0.8, lastT = performance.now();
  const shots = [], foes = [], puffs = [];

  function reset() {
    state = "play"; score = 0; hp = 3; spawnT = 0.8;
    shots.length = 0; foes.length = 0; puffs.length = 0;
    sfx("tap");
  }

  function shootAt(tx, ty) {
    if (state !== "play") { reset(); return; }
    const sx = 54, sy = H - 96;
    const dx = Math.max(40, tx - sx), dy = ty - sy;
    const d = Math.hypot(dx, dy) || 1;
    const sp = 560;
    shots.push({ x: sx, y: sy, vx: (dx / d) * sp, vy: (dy / d) * sp - 90 });
    sfx("jump");
  }

  cv.addEventListener("pointerdown", (e) => {
    const r = cv.getBoundingClientRect();
    shootAt(e.clientX - r.left, e.clientY - r.top);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      if (state !== "play") reset();
      else shootAt(W * 0.7, H - 72);
    }
  });

  function spawnFoe() {
    const fast = Math.random() > 0.7;
    foes.push({
      x: W + 26,
      y: H - 46,
      vx: fast ? 72 + Math.min(80, score * 1.5) : 48 + Math.min(60, score),
      hp: fast ? 1 : 2,
      col: fast ? "#FF9F43" : "#47B5FF",
      bob: Math.random() * 6,
    });
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    if (state === "play") {
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnFoe();
        spawnT = Math.max(0.75, 1.65 - score * 0.02);
      }

      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 380 * dt;

        let hit = false;
        for (let j = foes.length - 1; j >= 0; j--) {
          const f = foes[j];
          if (Math.hypot(s.x - f.x, s.y - (f.y - 24)) < 28) {
            f.hp -= 1;
            hit = true;
            for (let k = 0; k < 8; k++) {
              puffs.push({ x: s.x, y: s.y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, life: 0.4 });
            }
            if (f.hp <= 0) {
              foes.splice(j, 1);
              score += 1;
              best = Math.max(best, score);
              sfx("coin");
              report();
            } else {
              f.x += 16;
              sfx("pop");
            }
            break;
          }
        }
        if (hit || s.x > W + 30 || s.y > H + 20) shots.splice(i, 1);
      }

      for (let j = foes.length - 1; j >= 0; j--) {
        const f = foes[j];
        f.x -= f.vx * dt;
        f.bob += dt * 7;
        if (f.x <= 72) {
          foes.splice(j, 1);
          hp -= 1;
          sfx("hit");
          if (hp <= 0) {
            state = "over";
            best = Math.max(best, score);
            sfx("lose");
          }
        }
      }
    }

    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.life <= 0) puffs.splice(i, 1);
    }

    // Cozy twilight sky + snow ground
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#2F3562");
    sky.addColorStop(1, "#6274B5");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Moon
    ctx.fillStyle = "#FFF1B8";
    ctx.beginPath(); ctx.arc(W - 60, 62, 24, 0, 7); ctx.fill();

    // Snow hill
    ctx.fillStyle = "#F0F6FF";
    ctx.fillRect(0, H - 46, W, 46);

    // Castle tower on left
    ctx.fillStyle = "#F18D4F";
    ctx.beginPath(); ctx.roundRect(12, H - 140, 66, 96, 12); ctx.fill();
    ctx.fillStyle = "#FFD24C";
    ctx.beginPath(); ctx.moveTo(8, H - 140); ctx.lineTo(45, H - 178); ctx.lineTo(82, H - 140); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#FFF7EE";
    ctx.beginPath(); ctx.roundRect(30, H - 90, 28, 44, [14, 14, 0, 0]); ctx.fill();

    // Friendly cheeky snowmen
    for (const f of foes) {
      const yOff = Math.abs(Math.sin(f.bob)) * 5;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath(); ctx.arc(f.x, f.y - 14 - yOff, 16, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(f.x, f.y - 36 - yOff, 12, 0, 7); ctx.fill();
      ctx.fillStyle = f.col;
      ctx.fillRect(f.x - 11, f.y - 26 - yOff, 22, 5);
      ctx.fillStyle = "#29212E";
      ctx.beginPath(); ctx.arc(f.x - 5, f.y - 38 - yOff, 2.2, 0, 7); ctx.arc(f.x + 2, f.y - 38 - yOff, 2.2, 0, 7); ctx.fill();
      ctx.fillStyle = "#FF8C42";
      ctx.beginPath(); ctx.moveTo(f.x - 2, f.y - 35 - yOff); ctx.lineTo(f.x - 12, f.y - 34 - yOff); ctx.lineTo(f.x - 2, f.y - 32 - yOff); ctx.fill();
    }

    // Snowballs
    for (const s of shots) {
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath(); ctx.arc(s.x, s.y, 9, 0, 7); ctx.fill();
      ctx.strokeStyle = "#8ED1FC";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    for (const p of puffs) {
      ctx.globalAlpha = Math.max(0, p.life * 2.5);
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = "#201C26";
    ctx.beginPath(); ctx.roundRect(14, 14, 118, 34, 17); ctx.fill();
    ctx.fillStyle = "#FFF9F2";
    ctx.font = "800 14px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Очки: " + score, 28, 36);

    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < hp ? "#FF5E7E" : "rgba(255,255,255,0.22)";
      ctx.beginPath(); ctx.arc(W - 26 - i * 24, 31, 9, 0, 7); ctx.fill();
    }

    if (state === "over") {
      ctx.fillStyle = "rgba(32,28,38,0.68)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#FFF7EE";
      ctx.beginPath(); ctx.roundRect(W / 2 - 125, H / 2 - 80, 250, 160, 24); ctx.fill();
      ctx.fillStyle = "#29212E";
      ctx.textAlign = "center";
      ctx.font = "800 20px system-ui, sans-serif";
      ctx.fillText("Замок засыпало!", W / 2, H / 2 - 34);
      ctx.font = "700 15px system-ui, sans-serif";
      ctx.fillText("Очки: " + score + "  |  Рекорд: " + best, W / 2, H / 2 - 4);
      ctx.fillStyle = "#F18D4F";
      ctx.beginPath(); ctx.roundRect(W / 2 - 75, H / 2 + 22, 150, 40, 20); ctx.fill();
      ctx.fillStyle = "#2D180A";
      ctx.font = "800 15px system-ui, sans-serif";
      ctx.fillText("Ещё раз", W / 2, H / 2 + 47);
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
</script>
</body>
</html>`;

export const SAMPLE_GAMES: GameDefinition[] = [
  {
    mode: "html5",
    title: "Кот и пицца",
    summary: "Лови кусочки вкусной пиццы рыжим котом и уворачивайся от брокколи.",
    genre: "Ловилка",
    themeId: "detectives",
    accentColor: "#F2C960",
    coverArt: "catPizza",
    controlsHint: "Двигай пальцем по экрану или стрелками влево-вправо",
    difficulty: "normal",
    htmlCode: CAT_PIZZA_HTML,
  },
  {
    mode: "html5",
    title: "Дино-скейт",
    summary: "Гони на скейте за динозавра, перепрыгивай конусы и собирай звёзды.",
    genre: "Раннер",
    themeId: "magic-forest",
    accentColor: "#43BB8B",
    coverArt: "dino",
    controlsHint: "Нажимай на экран или Пробел (работает двойной прыжок)",
    difficulty: "normal",
    htmlCode: DINO_SKATE_HTML,
  },
  {
    mode: "html5",
    title: "Башня блоков",
    summary: "Сбрасывай цветные блоки ровно друг на друга и строй до облаков.",
    genre: "Башня",
    themeId: "space",
    accentColor: "#50B7F9",
    coverArt: "tower",
    controlsHint: "Тапни по экрану или нажми Пробел в нужный момент",
    difficulty: "normal",
    htmlCode: TOWER_BLOCKS_HTML,
  },
  {
    mode: "html5",
    title: "Снежки в замке",
    summary: "Кидай снежки со стены уютного замка в озорных снеговиков.",
    genre: "Защита",
    themeId: "pirates",
    accentColor: "#F18D4F",
    coverArt: "castle",
    controlsHint: "Нажми в сторону снеговика, чтобы кинуть снежок",
    difficulty: "normal",
    htmlCode: SNOWBALL_CASTLE_HTML,
  },
];
