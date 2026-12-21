(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  let W = 640, H = 360;
  function resizeCanvas() {
    W = window.innerWidth <= 680 ? 480 : 640;
    H = 360;
    canvas.width = W; canvas.height = H;
    ctx.imageSmoothingEnabled = false;
  }
  resizeCanvas();

  const world = { w: 1088, h: 816 };
  const player = { x: 544, y: 408, direction: 'down', gender: 'male', moving: false, walk: 0, speed: 112 };
  const camera = { x: player.x - W / 2, y: player.y - H / 2 };
  const keys = new Set();
  const joy = { x: 0, y: 0, active: false, pointer: null };
  const stick = document.getElementById('joyStick');
  const joystick = document.getElementById('joystick');
  const coordsEl = document.getElementById('coords');
  let lastTime = performance.now();
  window.addEventListener('resize', resizeCanvas);

  // A repeatable, quiet clearing: all the scene dressing is scenery, not gameplay.
  let seed = 19371;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const obstacles = [];
  const trees = [];
  const rocks = [];
  const flowers = [];
  const path = (x, y) => (x > 310 && x < 780 && y > 340 && y < 475) || (x > 480 && x < 615 && y > 190 && y < 620);

  for (let i = 0; i < 215; i++) {
    const x = 35 + rand() * (world.w - 70), y = 35 + rand() * (world.h - 70);
    if (Math.abs(x - player.x) < 125 && Math.abs(y - player.y) < 100) continue;
    if (path(x, y)) continue;
    const radius = 12 + rand() * 5;
    trees.push({ x, y, radius, tone: Math.floor(rand() * 8), size: rand() < .22 ? 1.16 : 1 });
    obstacles.push({ type: 'circle', x, y: y + 1, r: radius * .55 });
  }
  for (let i = 0; i < 31; i++) {
    const x = 40 + rand() * (world.w - 80), y = 40 + rand() * (world.h - 80);
    if (path(x, y) || (Math.abs(x - player.x) < 105 && Math.abs(y - player.y) < 85)) continue;
    const r = 4 + rand() * 5;
    rocks.push({ x, y, r, tone: Math.floor(rand() * 8) });
    obstacles.push({ type: 'circle', x, y: y + 1, r: r * .8 });
  }
  // Small outpost props along the far edges of the clearing.
  const benches = [
    { x: 376, y: 321, w: 58, h: 12, kind: 'bench' }, { x: 664, y: 493, w: 58, h: 12, kind: 'bench' },
    { x: 742, y: 382, w: 32, h: 24, kind: 'planter' }, { x: 333, y: 443, w: 28, h: 25, kind: 'planter' },
    { x: 560, y: 262, w: 40, h: 25, kind: 'crate' }, { x: 404, y: 540, w: 42, h: 27, kind: 'crate' }
  ];
  benches.forEach(o => obstacles.push({ type: 'rect', x: o.x, y: o.y, w: o.w, h: o.h }));
  for (let i = 0; i < 250; i++) {
    const x = 20 + rand() * (world.w - 40), y = 20 + rand() * (world.h - 40);
    if (path(x, y)) continue;
    flowers.push({ x, y, color: ['#e7c86d', '#db9675', '#d2ded0', '#f4a7b9', '#7fd4c7', '#f6cf71', '#b3a1ec', '#ff6b8b'][Math.floor(rand() * 8)], tall: rand() < .32 });
  }

  function rect(x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function drawGround() {
    rect(0, 0, world.w, world.h, '#56734d');
    // Patchy, lightly grained grass tiles.
    for (let y = 0; y < world.h; y += 32) for (let x = 0; x < world.w; x += 32) {
      const v = ((x * 17 + y * 31) % 7);
      rect(x, y, 32, 32, ['#587650', '#5a7650', '#54714c', '#597750', '#56734d', '#5a754f', '#55724b'][v]);
      if ((x * 3 + y * 5) % 11 < 3) { rect(x + 5 + (v * 3) % 19, y + 7 + (v * 5) % 18, 3, 2, '#688452'); rect(x + 18, y + 24, 2, 3, '#4d6c49'); }
      if ((x + y * 2) % 13 === 0) rect(x + 24, y + 7, 2, 2, '#789054');
    }
    // Warm, worn gravel paths, their blocky edge gives the clearing a readable landmark.
    rect(302, 336, 490, 146, '#8a8665'); rect(308, 342, 478, 134, '#a39971');
    rect(470, 180, 157, 451, '#898363'); rect(476, 186, 145, 439, '#a0966e');
    rect(302, 336, 490, 12, '#7b7a5e'); rect(302, 470, 490, 12, '#72775d');
    rect(470, 180, 12, 451, '#76785c'); rect(615, 180, 12, 451, '#77795d');
    // Distinct paving pieces, cracks and tiny tufts.
    for (let y = 350; y < 470; y += 19) for (let x = 316 + ((y / 19 | 0) % 2) * 13; x < 785; x += 48) {
      rect(x, y, 1, 13, '#857f61'); rect(x + 4, y + 4, 2, 1, '#b4a77b');
    }
    for (let y = 194; y < 625; y += 35) for (let x = 484 + ((y / 35 | 0) % 2) * 9; x < 615; x += 42) {
      rect(x, y, 1, 24, '#857f61'); rect(x + 5, y + 5, 2, 1, '#b4a77b');
    }
    // Boundary fence, with sun-faded posts and little shadows.
    rect(10, 10, world.w - 20, 7, '#324c3b'); rect(10, world.h - 17, world.w - 20, 7, '#324c3b');
    rect(10, 10, 7, world.h - 20, '#324c3b'); rect(world.w - 17, 10, 7, world.h - 20, '#324c3b');
    for (let x = 18; x < world.w - 15; x += 42) { rect(x, 8, 3, 12, '#927d55'); rect(x, world.h - 20, 3, 12, '#927d55'); }
    for (let y = 18; y < world.h - 15; y += 42) { rect(8, y, 12, 3, '#927d55'); rect(world.w - 20, y, 12, 3, '#927d55'); }
    // A little painted wayfinding mark, and a circular grass island around the player.
    rect(527, 213, 41, 3, '#d6c58e'); rect(527, 213, 3, 18, '#d6c58e'); rect(541, 221, 12, 2, '#d6c58e');
    // Bright stepping stones across the gravel, colorful markers of the trail.
    const stones = [[540,410,'#f4a7b9'],[562,401,'#7fd4c7'],[585,416,'#f6cf71'],[608,405,'#b3a1ec'],[496,428,'#ff6b8b'],[632,388,'#c8e36a'],[655,407,'#e8955c'],[520,398,'#7fd4c7']];
    for(const st of stones){ rect(st[0]-2,st[1]-2,5,5,st[2]); rect(st[0]-1,st[1]-1,3,3,'#fff3d4'); }
  }

  function drawTree(t) {
    const x = Math.round(t.x), y = Math.round(t.y), s = t.size;
    const palettes = [ ['#304b39','#3e6042','#4e7148','#66834e'], ['#354b3c','#42644a','#56764c','#748551'], ['#3b4e3b','#4a6544','#617849','#879052'], ['#344b41','#42634e','#527451','#6b8256'], ['#5b3a2e','#8d5a3f','#b07a4e','#d4a875'], ['#4a3c4b','#6a4f72','#9a6fa8','#c7a8d9'], ['#4b4a2e','#7a753f','#a89d4e','#d4c275'], ['#2e4b4f','#3f6a72','#5f9aa8','#8fc7d9'] ];
    const p = palettes[t.tone];
    rect(x - 9 * s + 3, y - 2 * s + 11, 19 * s, 9 * s, '#344c3a');
    rect(x - 5 * s, y + 2 * s, 10 * s, 10 * s, '#69533a');
    rect(x - 4 * s, y + 1 * s, 8 * s, 9 * s, '#8a6943');
    rect(x - 16 * s, y - 10 * s, 32 * s, 17 * s, p[0]);
    rect(x - 13 * s, y - 15 * s, 25 * s, 20 * s, p[1]);
    rect(x - 9 * s, y - 19 * s, 17 * s, 19 * s, p[2]);
    rect(x - 6 * s, y - 16 * s, 9 * s, 7 * s, p[3]);
    rect(x + 3 * s, y - 9 * s, 7 * s, 5 * s, p[3]);
    rect(x - 12 * s, y - 5 * s, 6 * s, 4 * s, p[3]);
    rect(x + 2 * s, y + 3 * s, 2 * s, 5 * s, '#b18a57');
  }
  function drawRock(r) {
    const x = Math.round(r.x), y = Math.round(r.y), s = r.r;
    const colors = [['#737765','#969781','#b5ad8b'], ['#686f67','#8b9280','#a8a88d'], ['#777565','#9d9677','#c0ad89'], ['#6d5b4b','#9d856b','#c8a878'], ['#5b4b6d','#8b759d','#b8a0c8'], ['#4b5b5b','#758b8b','#a8c8c8'], ['#6d4b4b','#9d7575','#c8a8a8'], ['#4b6d5b','#759d8b','#a8c8b8']][r.tone];
    rect(x - s + 2, y + s - 2, s * 2, 4, '#344b3b');
    rect(x - s, y - 2, s * 2, s, colors[0]); rect(x - s + 2, y - s + 1, s * 2 - 4, s, colors[1]);
    rect(x - s + 4, y - s + 1, s, 2, colors[2]);
  }
  function drawProp(o) {
    const {x,y,w,h,kind}=o;
    if (kind === 'bench') {
      rect(x+3,y+8,w,h-2,'#374735'); rect(x,y+1,w,5,'#805f3d'); rect(x+2,y,w-4,4,'#b0814e');
      rect(x+6,y+5,4,7,'#594b36'); rect(x+w-10,y+5,4,7,'#594b36'); rect(x+8,y+1,2,2,'#d0a469');
    } else if (kind === 'planter') {
      rect(x+2,y+5,w-4,h-4,'#534e3e'); rect(x,y+2,w,6,'#ad8e61'); rect(x+4,y+1,w-8,5,'#65804a');
      rect(x+7,y-2,3,7,'#8da261'); rect(x+17,y,3,6,'#aabb6a'); rect(x+12,y-3,2,3,'#e7c86d');
    } else {
      rect(x+3,y+5,w-5,h-3,'#67533d'); rect(x,y+1,w-2,h-7,'#9b7952'); rect(x+3,y+3,w-8,2,'#b89563');
      rect(x+7,y+6,2,h-5,'#795d41'); rect(x+2,y+10,w-4,2,'#795d41');
    }
  }
  function drawFlowers() {
    for (const f of flowers) {
      const x=Math.round(f.x), y=Math.round(f.y);
      if (f.tall) { rect(x,y,1,4,'#385d41'); rect(x-1,y,1,2,f.color); rect(x+1,y-1,2,2,f.color); }
      else { rect(x,y,2,1,'#3b6142'); rect(x+1,y-1,1,1,f.color); }
    }
  }

  function collision(x, y) {
    const hw=6, hh=5;
    if (x-hw < 18 || x+hw > world.w-18 || y-hh < 18 || y+hh > world.h-18) return true;
    for (const o of obstacles) {
      if (o.type === 'rect') {
        if (x+hw > o.x && x-hw < o.x+o.w && y+hh > o.y && y-hh < o.y+o.h) return true;
      } else {
        const dx=x-o.x, dy=y-o.y;
        if (dx*dx+dy*dy < (o.r+5)*(o.r+5)) return true;
      }
    }
    return false;
  }
  function move(dx,dy) {
    const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/3));
    for(let i=0;i<steps;i++){
      const sx=dx/steps, sy=dy/steps;
      if(!collision(player.x+sx,player.y)) player.x+=sx;
      if(!collision(player.x,player.y+sy)) player.y+=sy;
    }
  }

  function sprite(gender, dir, frame) {
    const female=gender==='female';
    const bob=frame ? 1 : 0;
    // Feet and trousers sit on a clean, stepped silhouette.
    rect(-8,-5+bob,6,4,'#24362f'); rect(2,-5+bob,6,4,'#24362f');
    rect(-7,-8+bob,5,4,'#566847'); rect(2,-8+bob,5,4,'#566847');
    rect(-6,-12+bob,12,6,'#68774b'); rect(-8,-18+bob,16,8,'#718c58');
    rect(-10,-17+bob,4,7,'#d4a875'); rect(6,-17+bob,4,7,'#d4a875');
    rect(-9,-18+bob,4,4,'#658150'); rect(6,-18+bob,4,4,'#658150');
    rect(-6,-19+bob,12,2,'#8ca66a'); rect(-2,-18+bob,3,6,'#d0bd86');
    // Neck, warm face, ears and hair.
    rect(-3,-22+bob,6,4,'#b9855f'); rect(-7,-29+bob,14,9,'#d9aa7d'); rect(-4,-20+bob,8,3, female?'#7fd4c7':'#f4a7b9');
    rect(-8,-27+bob,2,4,'#c28b68'); rect(6,-27+bob,2,4,'#c28b68');
    const hair=female?'#4b352d':'#473c32';
    rect(-8,-30+bob,16,4,hair); rect(-7,-32+bob,13,3,hair); rect(-8,-27+bob,3,5,hair); rect(5,-27+bob,3,4,hair);
    if(female){ rect(-8,-25+bob,3,8,hair); rect(5,-24+bob,3,8,hair); rect(-6,-31+bob,4,2,'#75503a'); }
    else { rect(-5,-33+bob,8,2,'#66513b'); rect(-6,-29+bob,3,2,hair); }
    // Face only changes with facing; eyes stay readable at native pixels.
    if(dir==='down'){
      rect(-4,-25+bob,2,2,'#35463a'); rect(3,-25+bob,2,2,'#35463a'); rect(-1,-22+bob,3,1,'#a96255');
    } else if(dir==='up'){
      rect(-8,-28+bob,16,5,hair); rect(-4,-26+bob,8,3,'#d9aa7d');
    } else {
      rect(dir==='left'?-6:4,-25+bob,2,2,'#35463a'); rect(dir==='left'?-8:5,-27+bob,3,4,hair);
    }
    // Backpack straps and a tiny stitched sleeve patch.
    rect(-5,-18+bob,2,8,'#9c704a'); rect(3,-18+bob,2,8,'#9c704a'); rect(4,-15+bob,2,2,'#d7c174');
    if(dir==='left') { rect(-10,-15+bob,3,3,'#e0b283'); rect(7,-16+bob,3,5,'#6a8553'); }
    if(dir==='right') { rect(7,-15+bob,3,3,'#e0b283'); rect(-10,-16+bob,3,5,'#6a8553'); }
  }
  function drawPlayer() {
    const sx=Math.round(player.x), sy=Math.round(player.y);
    rect(sx-11,sy-2,22,5,'#304735'); rect(sx-8,sy-3,16,5,'#3b503a');
    ctx.save(); ctx.translate(sx,sy); sprite(player.gender,player.direction,player.moving ? Math.floor(player.walk/0.14)%2 : 0); ctx.restore();
  }

  function render() {
    ctx.save(); ctx.translate(-Math.round(camera.x),-Math.round(camera.y));
    drawGround(); drawFlowers();
    const drawables = [];
    trees.forEach(t=>drawables.push({y:t.y,draw:()=>drawTree(t)}));
    rocks.forEach(r=>drawables.push({y:r.y,draw:()=>drawRock(r)}));
    benches.forEach(o=>drawables.push({y:o.y+o.h,draw:()=>drawProp(o)}));
    drawables.push({y:player.y,draw:drawPlayer});
    drawables.sort((a,b)=>a.y-b.y);
    for(const d of drawables) d.draw();
    ctx.restore();
  }

  function setGender(gender) {
    player.gender=gender;
    document.querySelectorAll('.gender-button').forEach(button=>{
      const active=button.dataset.gender===gender;
      button.classList.toggle('active',active); button.setAttribute('aria-pressed',String(active));
    });
    const female=gender==='female';
    document.getElementById('characterName').textContent=female?'JUNE PARK':'MORGAN REED';
    document.getElementById('characterBio').textContent=female?'Trail guide · light on her feet':'Ranger · steady on his feet';
    document.getElementById('miniPortrait').classList.toggle('female-portrait',female);
    document.getElementById('playerTag').setAttribute('aria-label',female?'June Park':'Morgan Reed');
  }
  document.querySelectorAll('.gender-button').forEach(button=>button.addEventListener('click',()=>setGender(button.dataset.gender)));

  function setStick(clientX,clientY) {
    const bounds=joystick.getBoundingClientRect();
    const cx=bounds.left+bounds.width/2, cy=bounds.top+bounds.height/2-9;
    const max=27, dx=clientX-cx, dy=clientY-cy, len=Math.hypot(dx,dy), scale=len>max?max/len:1;
    const px=dx*scale, py=dy*scale;
    stick.style.transform=`translate(calc(-50% + ${px}px),calc(-50% + ${py}px))`;
    if(Math.hypot(dx,dy)<8){joy.x=joy.y=0;return;}
    if(Math.abs(dx)>Math.abs(dy)){joy.x=Math.sign(dx);joy.y=0;}else{joy.x=0;joy.y=Math.sign(dy);}
  }
  joystick.addEventListener('pointerdown',e=>{
    e.preventDefault(); joystick.setPointerCapture(e.pointerId); joy.active=true; joy.pointer=e.pointerId;
    joystick.classList.add('engaged'); setStick(e.clientX,e.clientY);
  });
  joystick.addEventListener('pointermove',e=>{if(joy.active&&e.pointerId===joy.pointer){e.preventDefault();setStick(e.clientX,e.clientY);}});
  function endJoy(e){if(!joy.active||e.pointerId!==joy.pointer)return;joy.active=false;joy.pointer=null;joy.x=joy.y=0;stick.style.transform='translate(-50%,-50%)';joystick.classList.remove('engaged');}
  joystick.addEventListener('pointerup',endJoy); joystick.addEventListener('pointercancel',endJoy); joystick.addEventListener('lostpointercapture',endJoy);
  window.addEventListener('keydown',e=>{const key=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d'].includes(key)){e.preventDefault();keys.add(key);}});
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur',()=>{keys.clear();joy.x=joy.y=0;joy.active=false;stick.style.transform='translate(-50%,-50%)';joystick.classList.remove('engaged');});

  function update(now) {
    const dt=Math.min(.04,(now-lastTime)/1000); lastTime=now;
    let dx=0,dy=0;
    const left=keys.has('a')||keys.has('arrowleft'), right=keys.has('d')||keys.has('arrowright');
    const up=keys.has('w')||keys.has('arrowup'), down=keys.has('s')||keys.has('arrowdown');
    const kx=(right?1:0)-(left?1:0), ky=(down?1:0)-(up?1:0);
    if(joy.x||joy.y){dx=joy.x;dy=joy.y;} else if(kx||ky){if(Math.abs(kx)>=Math.abs(ky))dx=kx;else dy=ky;}
    player.moving=!!(dx||dy);
    if(player.moving){player.direction=dx<0?'left':dx>0?'right':dy<0?'up':'down';player.walk+=dt;move(dx*player.speed*dt,dy*player.speed*dt);}
    const targetX=Math.max(0,Math.min(world.w-W,player.x-W/2));
    const targetY=Math.max(0,Math.min(world.h-H,player.y-H/2));
    camera.x+=(targetX-camera.x)*Math.min(1,dt*7);camera.y+=(targetY-camera.y)*Math.min(1,dt*7);
    coordsEl.textContent=`X ${String(Math.round(player.x/10)).padStart(3,'0')} / Y ${String(Math.round(player.y/10)).padStart(3,'0')}`;
    render(); requestAnimationFrame(update);
  }
  function updateClock(){document.getElementById('clock').textContent=new Intl.DateTimeFormat('en-US',{hour:'2-digit',minute:'2-digit',hour12:true}).format(new Date());}
  updateClock(); setInterval(updateClock,30000); requestAnimationFrame(update);
})();
