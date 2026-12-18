(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const characters = {
    mara: { name: 'Mara Voss', role: 'SCOUT · AGE 29', quote: '“Keep the sun at your back. Keep your eyes open.”', trait: '04', coat: '#718a62', coatDark: '#4d674d', scarf: '#d48756', hair: '#382d2a', skin: '#e5b184', pack: '#a44f39' },
    eli: { name: 'Eli Mercer', role: 'RUNNER · AGE 32', quote: '“If the road ends, make another one.”', trait: '05', coat: '#557c83', coatDark: '#355a62', scarf: '#d3a44d', hair: '#40342e', skin: '#ca906a', pack: '#9b6244' }
  };
  let selected = 'mara';
  let active = false;
  let lastTime = 0;
  let walkTime = 0;
  let steps = 0;
  let soundOn = false;
  let audio = null;
  let lastFootstep = 0;
  const keys = new Set();
  const held = new Set();
  const world = { width: 1600, height: 1120 };
  const player = { x: 790, y: 513, vx: 0, vy: 0, face: 'down', moving: false };
  const camera = { x: 550, y: 353 };
  const obstacles = [];
  const rand = (n) => { let x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const worldToScreen = (x, y) => [Math.round(x - camera.x), Math.round(y - camera.y)];

  function makeWorld() {
    let seed = 1;
    for (let y = 55; y < world.height - 65; y += 1) {
      for (let x = 55; x < world.width - 65; x += 1) {
        const roadY = 565 + Math.sin(x / 190) * 66 + Math.sin(x / 87) * 13;
        if (Math.abs(y - roadY) < 54 && x > 110 && x < 1510) continue;
        const r = rand(seed++);
        if (r > .91) {
          const kind = r > .978 ? 'tree' : (r > .95 ? 'rock' : 'scrap');
          const size = kind === 'tree' ? 1 : (kind === 'rock' ? .8 : .7);
          obstacles.push({ x, y, kind, size });
          x += kind === 'tree' ? 37 : 27;
        }
      }
      y += 25;
    }
    // Landmarks and readable path-side props, placed away from the spawn clearing.
    [[430,442,'crate'],[1040,686,'barrel'],[1120,404,'crate'],[1320,598,'rock'],[360,744,'barrel'],[910,335,'scrap'],[1470,790,'crate'],[690,850,'rock'],[1230,860,'barrel']].forEach(([x,y,kind]) => obstacles.push({x,y,kind,size:1}));
  }
  makeWorld();

  function drawGround() {
    const tile = 16;
    const left = Math.floor(camera.x / tile) - 1;
    const top = Math.floor(camera.y / tile) - 1;
    const cols = Math.ceil(canvas.width / tile) + 2;
    const rows = Math.ceil(canvas.height / tile) + 2;
    for (let ty = top; ty < top + rows; ty++) {
      for (let tx = left; tx < left + cols; tx++) {
        const wx = tx * tile, wy = ty * tile;
        if (wx < 0 || wy < 0 || wx >= world.width || wy >= world.height) {
          ctx.fillStyle = '#1c2a21'; ctx.fillRect(wx - camera.x, wy - camera.y, tile, tile); continue;
        }
        const id = (tx + 47) * 91 + (ty + 83) * 179;
        const n = rand(id);
        const roadY = 565 + Math.sin(wx / 190) * 66 + Math.sin(wx / 87) * 13;
        const d = Math.abs(wy + 8 - roadY);
        let color = n > .79 ? '#526543' : n > .45 ? '#4b6040' : '#455b3d';
        if (d < 52) color = n > .8 ? '#8a7952' : n > .47 ? '#82734c' : '#776b47';
        if (d < 39) color = n > .72 ? '#927f57' : n > .34 ? '#897650' : '#806f4c';
        ctx.fillStyle = color;
        ctx.fillRect(wx - camera.x, wy - camera.y, tile, tile);
        // Tiny moss, weeds and gravel flecks keep the ground richly pixelated without noise overload.
        if (n > .70) {
          ctx.fillStyle = d < 50 ? '#a28c5e' : '#65794a';
          ctx.fillRect(wx - camera.x + Math.floor(n * 11), wy - camera.y + Math.floor(rand(id + 4) * 11), n > .94 ? 3 : 2, 2);
        }
        if (d < 48 && n < .13) {
          ctx.fillStyle = '#655d42'; ctx.fillRect(wx - camera.x + 3, wy - camera.y + 9, 4, 2);
        }
        if (d > 57 && n > .965) {
          ctx.fillStyle = '#a48a55'; ctx.fillRect(wx - camera.x + 5, wy - camera.y + 6, 2, 3);
          ctx.fillStyle = '#bd9a5c'; ctx.fillRect(wx - camera.x + 7, wy - camera.y + 4, 2, 3);
        }
      }
    }
    // Broken route markings.
    for (let x = Math.floor(camera.x / 16) * 16; x < camera.x + canvas.width; x += 80) {
      const y = 565 + Math.sin(x / 190) * 66 + Math.sin(x / 87) * 13;
      if (rand(Math.floor(x / 80) + 82) > .42) {
        ctx.fillStyle = '#c4ae74'; ctx.fillRect(x - camera.x + 20, y - camera.y, 13, 2);
      }
    }
  }

  function drawObstacle(o) {
    const [sx, sy] = worldToScreen(o.x, o.y);
    if (sx < -60 || sy < -70 || sx > 540 || sy > 370) return;
    const scale = o.size || 1;
    if (o.kind === 'tree') {
      ctx.fillStyle = '#27382b'; ctx.fillRect(sx - 11 * scale, sy + 3 * scale, 26 * scale, 7 * scale);
      ctx.fillStyle = '#594a35'; ctx.fillRect(sx - 4 * scale, sy - 1 * scale, 9 * scale, 14 * scale);
      ctx.fillStyle = '#31452f'; ctx.fillRect(sx - 14 * scale, sy - 13 * scale, 29 * scale, 21 * scale);
      ctx.fillStyle = '#3d5838'; ctx.fillRect(sx - 18 * scale, sy - 19 * scale, 22 * scale, 14 * scale);
      ctx.fillRect(sx - 7 * scale, sy - 25 * scale, 18 * scale, 12 * scale);
      ctx.fillStyle = '#587345'; ctx.fillRect(sx - 13 * scale, sy - 18 * scale, 11 * scale, 7 * scale);
      ctx.fillRect(sx + 2 * scale, sy - 10 * scale, 8 * scale, 5 * scale);
      ctx.fillStyle = '#73804a'; ctx.fillRect(sx - 6 * scale, sy - 22 * scale, 4 * scale, 3 * scale);
      ctx.fillStyle = '#243328'; ctx.fillRect(sx - 16 * scale, sy + 7 * scale, 29 * scale, 3 * scale);
    } else if (o.kind === 'rock') {
      ctx.fillStyle = '#303d34'; ctx.fillRect(sx - 9, sy - 2, 20, 8);
      ctx.fillStyle = '#777c69'; ctx.fillRect(sx - 7, sy - 8, 15, 10);
      ctx.fillStyle = '#96937a'; ctx.fillRect(sx - 4, sy - 10, 7, 4);
      ctx.fillStyle = '#596653'; ctx.fillRect(sx + 4, sy - 5, 3, 5);
    } else if (o.kind === 'crate') {
      ctx.fillStyle = '#26352b'; ctx.fillRect(sx - 10, sy + 7, 23, 4);
      ctx.fillStyle = '#956342'; ctx.fillRect(sx - 9, sy - 9, 18, 17);
      ctx.fillStyle = '#bd8753'; ctx.fillRect(sx - 7, sy - 7, 14, 3);
      ctx.fillStyle = '#684b35'; ctx.fillRect(sx - 2, sy - 6, 3, 13); ctx.fillRect(sx - 8, sy + 1, 16, 2);
      ctx.fillStyle = '#d09a5a'; ctx.fillRect(sx - 8, sy - 8, 2, 2);
    } else if (o.kind === 'barrel') {
      ctx.fillStyle = '#26352b'; ctx.fillRect(sx - 8, sy + 7, 18, 4);
      ctx.fillStyle = '#a04d38'; ctx.fillRect(sx - 7, sy - 8, 14, 16);
      ctx.fillStyle = '#c26943'; ctx.fillRect(sx - 6, sy - 7, 12, 3);
      ctx.fillStyle = '#653d31'; ctx.fillRect(sx - 7, sy - 2, 14, 2); ctx.fillRect(sx - 7, sy + 4, 14, 2);
    } else {
      ctx.fillStyle = '#29392d'; ctx.fillRect(sx - 12, sy + 5, 24, 4);
      ctx.fillStyle = '#585a47'; ctx.fillRect(sx - 10, sy - 3, 19, 9);
      ctx.fillStyle = '#8b7854'; ctx.fillRect(sx - 8, sy - 6, 14, 7);
      ctx.fillStyle = '#a38a5d'; ctx.fillRect(sx - 5, sy - 8, 5, 3);
      ctx.fillStyle = '#3d4837'; ctx.fillRect(sx + 2, sy - 1, 7, 4);
    }
  }

  function drawPerson(x, y, character, face = 'down', phase = 0, scale = 1) {
    const c = characters[character];
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(scale, scale);
    const p = (px, py, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(px * 2, py * 2, w * 2, h * 2); };
    // grounded shadow
    p(-5, 8, 10, 2, '#26352b'); p(-4, 7, 8, 2, '#344230');
    const stride = phase ? 1 : 0;
    // legs and boots animate with a two-frame pixel step
    p(-3, 5, 3, 4, '#323b32'); p(1, 5, 3, 4, '#323b32');
    if (phase) { p(-4, 8, 3, 2, '#282f2a'); p(2, 7, 3, 2, '#282f2a'); }
    else { p(-3, 7, 3, 2, '#282f2a'); p(1, 8, 3, 2, '#282f2a'); }
    p(-4, 9 + (phase ? 0 : 1), 4, 2, '#262d28'); p(1, 9 + (phase ? 1 : 0), 4, 2, '#262d28');
    // backpack and shoulders
    if (face !== 'up') { p(4, -1, 3, 6, c.pack); p(5, 0, 2, 2, '#d08b53'); }
    else { p(-5, -1, 3, 6, c.pack); p(-5, 0, 2, 2, '#d08b53'); }
    p(-5, -2, 10, 8, c.coatDark); p(-4, -3, 8, 8, c.coat);
    p(-6, -2, 2, 5, c.coat); p(4, -2, 2, 5, c.coat);
    p(-1, -2, 2, 7, c.coatDark);
    p(-4, 1, 2, 2, c.scarf); p(2, 1, 2, 2, c.scarf);
    // head and hair silhouette varies by facing and survivor
    p(-4, -9, 8, 7, c.skin); p(-5, -8, 2, 5, c.skin); p(3, -8, 2, 5, c.skin);
    if (face === 'up') {
      p(-5, -11, 10, 4, c.hair); p(-4, -13, 8, 3, c.hair);
      if (character === 'mara') { p(3, -10, 2, 5, '#53372e'); p(4, -6, 2, 3, '#53372e'); }
    } else {
      p(-5, -11, 10, 4, c.hair); p(-4, -13, 8, 3, c.hair);
      if (character === 'mara') { p(-5, -9, 2, 5, '#53372e'); p(3, -9, 2, 4, '#53372e'); }
      if (face === 'down') {
        p(-3, -8, 1, 1, '#3a3028'); p(2, -8, 1, 1, '#3a3028');
        p(-1, -6, 2, 1, '#ba795c');
      } else {
        const side = face === 'left' ? -1 : 1;
        p(side * 2, -8, 1, 1, '#352f28'); p(side * 3, -6, 1, 1, '#bd7958');
      }
      // head wrap / clipped detail
      p(-5, -11, 10, 2, character === 'mara' ? '#b6754d' : '#697c70');
    }
    // jacket stitch and collar highlight
    p(-3, -1, 1, 1, '#b3b37a'); p(2, 3, 1, 1, '#d6c27b');
    ctx.restore();
  }

  function updateCamera() {
    camera.x = clamp(player.x - canvas.width / 2, 0, world.width - canvas.width);
    camera.y = clamp(player.y - canvas.height / 2, 0, world.height - canvas.height);
  }
  function collides(x, y) {
    if (x < 22 || y < 22 || x > world.width - 22 || y > world.height - 22) return true;
    for (const o of obstacles) {
      const r = o.kind === 'tree' ? 13 : o.kind === 'crate' ? 11 : o.kind === 'barrel' ? 9 : o.kind === 'rock' ? 10 : 9;
      if (Math.abs(o.x - x) < r + 7 && Math.abs(o.y - y) < r + 7) return true;
    }
    return false;
  }
  function inputVector() {
    const up = keys.has('ArrowUp') || keys.has('w') || held.has('up');
    const down = keys.has('ArrowDown') || keys.has('s') || held.has('down');
    const left = keys.has('ArrowLeft') || keys.has('a') || held.has('left');
    const right = keys.has('ArrowRight') || keys.has('d') || held.has('right');
    return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
  }
  function update(dt, now) {
    if (!active) return;
    const input = inputVector();
    const length = Math.hypot(input.x, input.y) || 1;
    const speed = 76;
    const targetX = input.x / length * speed;
    const targetY = input.y / length * speed;
    const smoothing = 1 - Math.exp(-dt * 13);
    player.vx += (targetX - player.vx) * smoothing;
    player.vy += (targetY - player.vy) * smoothing;
    if (!input.x) player.vx *= Math.exp(-dt * 7);
    if (!input.y) player.vy *= Math.exp(-dt * 7);
    player.moving = Math.hypot(player.vx, player.vy) > 13;
    if (player.moving) {
      if (Math.abs(input.x) > Math.abs(input.y) && input.x) player.face = input.x < 0 ? 'left' : 'right';
      else if (input.y) player.face = input.y < 0 ? 'up' : 'down';
      walkTime += dt * (input.x && input.y ? 9 : 7.4);
      const nextX = player.x + player.vx * dt;
      const nextY = player.y + player.vy * dt;
      // Resolve each axis independently to slide smoothly along walls and props.
      if (!collides(nextX, player.y)) player.x = nextX; else player.vx = 0;
      if (!collides(player.x, nextY)) player.y = nextY; else player.vy = 0;
      steps += Math.hypot(player.vx, player.vy) * dt * .044;
      if (soundOn && now - lastFootstep > 360) { playFootstep(); lastFootstep = now; }
    }
    updateCamera();
    document.getElementById('stepCount').textContent = String(Math.floor(steps)).padStart(4, '0');
    document.getElementById('pace').textContent = player.moving ? (Math.hypot(player.vx,player.vy) > 62 ? 'BRISK' : 'EASY') : 'IDLE';
    document.getElementById('coords').textContent = `GRID ${String(Math.floor(player.x / 100)).padStart(2,'0')} : ${String(Math.floor(player.y / 100)).padStart(2,'0')}`;
  }
  function render() {
    drawGround();
    // Props are rendered by foot point so the survivor can pass behind canopies.
    const visible = obstacles.filter(o => o.x > camera.x - 50 && o.x < camera.x + 530 && o.y > camera.y - 60 && o.y < camera.y + 380).sort((a,b) => a.y - b.y);
    let personDone = false;
    for (const o of visible) {
      if (!personDone && o.y > player.y) { const [px,py] = worldToScreen(player.x, player.y); drawPerson(px, py, selected, player.face, Math.floor(walkTime) % 2); personDone = true; }
      drawObstacle(o);
    }
    if (!personDone) { const [px,py] = worldToScreen(player.x, player.y); drawPerson(px, py, selected, player.face, Math.floor(walkTime) % 2); }
    // Vignette and mild warm edge tint add atmosphere without muddying the pixels.
    const grad = ctx.createRadialGradient(240, 150, 100, 240, 150, 300);
    grad.addColorStop(0, 'rgba(17,26,19,0)'); grad.addColorStop(1, 'rgba(12,21,16,.22)');
    ctx.fillStyle = grad; ctx.fillRect(0,0,480,320);
    if (!active) {
      ctx.fillStyle = '#13221a28'; ctx.fillRect(0,0,480,320);
      drawPerson(240, 169, selected, 'down', 0, 1.15);
    }
  }
  function frame(now) {
    const dt = Math.min((now - (lastTime || now)) / 1000, .04); lastTime = now;
    update(dt, now); render(); requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function showCharacter(id) {
    selected = id;
    document.querySelectorAll('.character-card').forEach(button => {
      const chosen = button.dataset.character === id;
      button.classList.toggle('selected', chosen); button.setAttribute('aria-pressed', String(chosen));
    });
    const c = characters[id];
    document.getElementById('dossierName').textContent = c.name;
    document.getElementById('dossierRole').textContent = c.role;
    document.getElementById('dossierQuote').textContent = c.quote;
    document.getElementById('traitValue').textContent = c.trait;
    document.getElementById('miniAvatar').textContent = id === 'mara' ? 'M' : 'E';
  }
  function startGame() {
    active = true; steps = 0; player.x = 790; player.y = 513; player.vx = player.vy = 0; player.face = 'down'; walkTime = 0;
    updateCamera();
    document.getElementById('startScreen').classList.add('hidden');
    document.getElementById('playHud').classList.add('visible');
    document.getElementById('dpad').classList.add('visible');
    document.getElementById('restartButton').classList.add('visible');
    document.getElementById('gameStatus').textContent = 'ON THE MOVE';
    document.getElementById('gameFrame').classList.add('playing');
    document.getElementById('stepCount').textContent = '0000';
    canvas.focus?.();
  }
  function resetGame() {
    active = false; held.clear(); keys.clear();
    document.getElementById('startScreen').classList.remove('hidden');
    document.getElementById('playHud').classList.remove('visible');
    document.getElementById('dpad').classList.remove('visible');
    document.getElementById('restartButton').classList.remove('visible');
    document.getElementById('gameStatus').textContent = 'AWAITING SURVIVOR';
    document.querySelectorAll('.dpad-key').forEach(b => b.classList.remove('pressed'));
  }
  document.querySelectorAll('.character-card').forEach(button => button.addEventListener('click', () => showCharacter(button.dataset.character)));
  document.getElementById('startButton').addEventListener('click', startGame);
  document.getElementById('restartButton').addEventListener('click', resetGame);
  document.querySelectorAll('.dpad-key').forEach(button => {
    const direction = button.dataset.dir;
    const down = e => { e.preventDefault(); if (!active) return; held.add(direction); button.classList.add('pressed'); button.setPointerCapture?.(e.pointerId); };
    const up = e => { e.preventDefault(); held.delete(direction); button.classList.remove('pressed'); };
    button.addEventListener('pointerdown', down); button.addEventListener('pointerup', up); button.addEventListener('pointercancel', up); button.addEventListener('lostpointercapture', up);
    button.addEventListener('contextmenu', e => e.preventDefault());
  });
  window.addEventListener('keydown', e => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d',' '].includes(key)) e.preventDefault();
    if (key === ' ' && !active) { startGame(); return; }
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(key)) keys.add(key);
  }, { passive: false });
  window.addEventListener('keyup', e => { const key = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys.delete(key); });
  window.addEventListener('blur', () => { keys.clear(); held.clear(); document.querySelectorAll('.dpad-key').forEach(b => b.classList.remove('pressed')); });

  document.querySelectorAll('[data-portrait]').forEach(el => {
    const pctx = el.getContext('2d'); pctx.imageSmoothingEnabled = false; pctx.fillStyle = '#344a3b'; pctx.fillRect(0,0,64,76);
    // portrait uses the same pixel-art sprite, enlarged crisply
    pctx.save(); pctx.translate(32, 38); pctx.scale(1.42, 1.42);
    const old = ctx; // drawPerson targets the main canvas context; render an isolated miniature via temporary swap.
    const original = window.__pixelCtx; window.__pixelCtx = pctx;
    drawPersonTo(pctx, el.dataset.portrait, old);
    window.__pixelCtx = original; pctx.restore();
  });

  function drawPersonTo(target, id) {
    const c = characters[id];
    const p = (x,y,w,h,color) => { target.fillStyle=color; target.fillRect(x*2,y*2,w*2,h*2); };
    target.save(); target.translate(0, 0);
    p(-5,8,10,2,'#26352b'); p(-3,5,3,5,'#323b32'); p(1,5,3,5,'#323b32'); p(-4,9,4,2,'#262d28'); p(1,9,4,2,'#262d28');
    p(4,-1,3,6,c.pack); p(-5,-2,10,8,c.coatDark); p(-4,-3,8,8,c.coat); p(-6,-2,2,5,c.coat); p(4,-2,2,5,c.coat); p(-1,-2,2,7,c.coatDark); p(-4,1,2,2,c.scarf); p(2,1,2,2,c.scarf);
    p(-4,-9,8,7,c.skin); p(-5,-8,2,5,c.skin); p(3,-8,2,5,c.skin); p(-5,-11,10,4,c.hair); p(-4,-13,8,3,c.hair);
    if(id==='mara'){p(-5,-9,2,5,'#53372e');p(3,-9,2,4,'#53372e');}p(-3,-8,1,1,'#3a3028');p(2,-8,1,1,'#3a3028');p(-5,-11,10,2,id==='mara'?'#b6754d':'#697c70');
    target.restore();
  }

  function playFootstep() {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = 'triangle'; osc.frequency.setValueAtTime(82 + Math.random()*20, audio.currentTime); osc.frequency.exponentialRampToValueAtTime(48, audio.currentTime + .07);
      gain.gain.setValueAtTime(.035, audio.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .08);
      osc.connect(gain); gain.connect(audio.destination); osc.start(); osc.stop(audio.currentTime + .09);
    } catch (_) { /* audio is optional */ }
  }
  document.getElementById('soundToggle').addEventListener('click', async () => {
    soundOn = !soundOn;
    document.getElementById('soundState').textContent = soundOn ? 'ON' : 'OFF';
    document.getElementById('soundToggle').setAttribute('aria-pressed', String(soundOn));
    if (soundOn) playFootstep();
    else if (audio && audio.state === 'running') await audio.suspend();
  });
})();
