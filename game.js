(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));

  // UI
  const scoreEl = document.getElementById('score');
  const pauseBtn = document.getElementById('pauseBtn');
  const startScreen = document.getElementById('startScreen');
  const gameOverScreen = document.getElementById('gameOverScreen');
  const playBtn = document.getElementById('playBtn');
  const retryBtn = document.getElementById('retryBtn');
  const finalScoreEl = document.getElementById('finalScore');

  // Game state
  let W = 0, H = 0, running = false, paused = false, rafId = 0;
  let t = 0, score = 0;
  const player = { x: 0, y: 0, w: 36, h: 36, vx: 0, speed: 5 };
  const obstacles = [];
  const stars = [];
  const input = { left: false, right: false, touchX: null };

  // Resize and scale for DPR
  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.floor(rect.width * dpr);
    H = Math.floor(rect.height * dpr);
    canvas.width = W;
    canvas.height = H;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.scale(dpr, dpr);
  }
  function fit() {
    canvas.style.width = '100vw';
    canvas.style.height = '100vh';
    resize();
  }
  window.addEventListener('resize', fit);
  fit();

  function reset() {
    score = 0;
    t = 0;
    obstacles.length = 0;
    stars.length = 0;
    player.w = 36;
    player.h = 36;
    player.x = (W/dpr)/2 - player.w/2;
    player.y = (H/dpr) - player.h - 24;
    player.vx = 0;
    paused = false;
    updateScore(0);
  }

  function updateScore(delta) {
    score += delta;
    scoreEl.textContent = String(score);
  }

  function spawnObstacle() {
    const cw = W/dpr;
    const width = 24 + Math.random()*48;
    const speed = 2.5 + Math.random()*2 + Math.min(3, Math.floor(score/50)*0.4);
    obstacles.push({
      x: Math.random()*(cw - width),
      y: -40,
      w: width,
      h: 18 + Math.random()*20,
      vy: speed
    });
  }

  function spawnStar() {
    const cw = W/dpr;
    stars.push({
      x: 12 + Math.random()*(cw - 24),
      y: -20,
      r: 8,
      vy: 2 + Math.random()*2
    });
  }

  function rectsIntersect(a, b) {
    return (a.x < b.x + b.w) && (a.x + a.w > b.x) && (a.y < b.y + b.h) && (a.y + a.h > b.y);
  }

  function circleRectCollide(cx, cy, r, rx, ry, rw, rh) {
    const nearestX = Math.max(rx, Math.min(cx, rx + rw));
    const nearestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - nearestX;
    const dy = cy - nearestY;
    return (dx*dx + dy*dy) <= r*r;
  }

  function drawBackground() {
    const cw = W/dpr, ch = H/dpr;
    // gradient sky
    const g = ctx.createLinearGradient(0,0,0,ch);
    g.addColorStop(0, '#10163a');
    g.addColorStop(1, '#070a17');
    ctx.fillStyle = g;
    ctx.fillRect(0,0,cw,ch);
    // stars parallax
    ctx.globalAlpha = 0.5;
    for (let i=0;i<40;i++) {
      const x = (i*97 + t*0.05) % cw;
      const y = (i*i*13 + t*0.1) % ch;
      ctx.fillStyle = 'white';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlayer() {
    ctx.save();
    ctx.shadowColor = '#4f7cff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#7aa2ff';
    roundRect(ctx, player.x, player.y, player.w, player.h, 8);
    ctx.fill();
    ctx.restore();
  }

  function drawObstacles() {
    ctx.fillStyle = '#ff5d5d';
    obstacles.forEach(o => {
      roundRect(ctx, o.x, o.y, o.w, o.h, 6);
      ctx.fill();
    });
  }

  function drawStars() {
    ctx.save();
    ctx.fillStyle = '#ffd166';
    stars.forEach(s => {
      drawStar(ctx, s.x, s.y, 5, s.r, s.r/2);
    });
    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w/2, h/2);
    c.beginPath();
    c.moveTo(x+r, y);
    c.arcTo(x+w, y, x+w, y+h, r);
    c.arcTo(x+w, y+h, x, y+h, r);
    c.arcTo(x, y+h, x, y, r);
    c.arcTo(x, y, x+w, y, r);
    c.closePath();
  }

  function drawStar(c, x, y, spikes, outerR, innerR) {
    let rot = Math.PI / 2 * 3;
    let cx = x, cy = y;
    let step = Math.PI / spikes;
    c.beginPath();
    c.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      cx = x + Math.cos(rot) * outerR;
      cy = y + Math.sin(rot) * outerR;
      c.lineTo(cx, cy);
      rot += step;

      cx = x + Math.cos(rot) * innerR;
      cy = y + Math.sin(rot) * innerR;
      c.lineTo(cx, cy);
      rot += step;
    }
    c.lineTo(x, y - outerR);
    c.closePath();
    c.fill();
  }

  function update(dt) {
    if (!running || paused) return;

    t += dt;
    // spawn logic
    if (t % 0.6 < dt) spawnObstacle();
    if (t % 1.8 < dt) spawnStar();

    // player input
    const cw = W/dpr, ch = H/dpr;
    if (input.left && !input.right) player.vx = -player.speed;
    else if (input.right && !input.left) player.vx = player.speed;
    else player.vx = 0;

    player.x += player.vx;
    player.x = Math.max(0, Math.min(cw - player.w, player.x));

    // move obstacles
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.y += o.vy;
      if (o.y > ch + 40) obstacles.splice(i, 1);
      else if (rectsIntersect(player, o)) {
        gameOver();
        return;
      }
    }

    // move stars and collect
    for (let i = stars.length - 1; i >= 0; i--) {
      const s = stars[i];
      s.y += s.vy;
      if (s.y > ch + 30) stars.splice(i, 1);
      else if (circleRectCollide(s.x, s.y, s.r, player.x, player.y, player.w, player.h)) {
        stars.splice(i, 1);
        updateScore(10);
      }
    }
  }

  function render() {
    drawBackground();
    drawObstacles();
    drawStars();
    drawPlayer();
  }

  let last = 0;
  function loop(ts) {
    rafId = requestAnimationFrame(loop);
    if (!last) last = ts;
    const dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;
    if (running && !paused) update(dt);
    render();
  }

  function start() {
    reset();
    startScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    running = true;
    paused = false;
  }

  function gameOver() {
    running = false;
    finalScoreEl.textContent = String(score);
    gameOverScreen.classList.remove('hidden');
  }

  function togglePause() {
    if (!running) return;
    paused = !paused;
    pauseBtn.textContent = paused ? '▶︎' : '⏸';
  }

  // Input handlers
  function onTouch(e) {
    const touch = e.touches[0] || e.changedTouches[0];
    if (!touch) return;
    const x = touch.clientX;
    const half = window.innerWidth / 2;
    input.left = x < half;
    input.right = x >= half;
  }
  function onEnd() {
    input.left = input.right = false;
  }
  canvas.addEventListener('touchstart', (e) => { e.preventDefault(); onTouch(e); }, { passive: false });
  canvas.addEventListener('touchmove', (e) => { e.preventDefault(); onTouch(e); }, { passive: false });
  canvas.addEventListener('touchend', (e) => { e.preventDefault(); onEnd(); }, { passive: false });
  canvas.addEventListener('touchcancel', onEnd);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a') input.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd') input.right = true;
    if (e.key === ' ' || e.key === 'Escape') togglePause();
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a') input.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd') input.right = false;
  });

  playBtn.addEventListener('click', start);
  retryBtn.addEventListener('click', start);
  pauseBtn.addEventListener('click', togglePause);

  // Start loop
  loop();
  // Show start screen
  startScreen.classList.remove('hidden');
})();
