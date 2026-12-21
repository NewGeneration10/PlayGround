(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);
  const ui = { title:$('title-screen'), end:$('end-screen'), pause:$('pause-screen'), top:$('topbar'), status:$('status-panel'), objective:$('objective'), hint:$('controls-hint'), mobile:$('mobile-controls'), bottom:$('bottom-note'), toast:$('toast') };
  const rand = (a,b) => a + Math.random()*(b-a);
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
  // Solid map structures, in world coordinates. Rects cover the drawn footprint
  // (roof overhang + porch/steps included) so the player can never clip through.
  const CABIN={x:-112,y:-48};
  const SHACK={x:40,y:160};
  const CARS=[{x:137,y:104,flip:false},{x:183,y:-114,flip:false}];
  const LANDMARKS=[{x:CABIN.x,y:CABIN.y,type:'cabin'},{x:SHACK.x,y:SHACK.y,type:'shack'},...CARS.map(c=>({x:c.x,y:c.y,type:'car',flip:c.flip}))];
  function solidRects(){
    return [
      {x:CABIN.x-34,y:CABIN.y-34,w:68,h:50},
      // shack drawn at 0.72: roof x±21.6, top -22.3, step bottom +9.4
      {x:SHACK.x-22,y:SHACK.y-23,w:44,h:33},
      // car drawn at sx 1.45 / sy 1.15: x -29..+29, y ±11.5 (covers either flip)
      ...CARS.map(c=>({x:c.x-29,y:c.y-12,w:58,h:24})),
    ];
  }
  // Entities are solid boxes matching their drawn sprite (hair top at -13,
  // shadow bottom at +11, arms at ±7) so a character can never visually
  // enter a structure — a small centre circle let the head clip through.
  const BODY={hw:7,top:13,bot:11};
  function resolveSolid(e){
    if(!game)return;
    for(const s of game.solids){
      const l=e.x-BODY.hw,r=e.x+BODY.hw,t=e.y-BODY.top,b=e.y+BODY.bot;
      if(r<=s.x||l>=s.x+s.w||b<=s.y||t>=s.y+s.h)continue; // no overlap
      // Push out along the axis of least penetration (keeps wall sliding).
      const pl=r-s.x,pr=s.x+s.w-l,pt=b-s.y,pb=s.y+s.h-t;
      const m=Math.min(pl,pr,pt,pb);
      if(m===pl)e.x-=m;else if(m===pr)e.x+=m;else if(m===pt)e.y-=m;else e.y+=m;
    }
  }
  function inSolid(x,y,pad){return game.solids.some(s=>x>s.x-pad&&x<s.x+s.w+pad&&y>s.y-pad&&y<s.y+s.h+pad);}
  const keys = new Set();
  let W=480,H=270,last=0,game=null,toastTimer=0;
  const TILE=16;
  // The world is drawn one world-unit per canvas pixel, then the canvas is
  // stretched to the screen. VIEW is how many CSS pixels one world pixel
  // occupies. It is derived from the window alone, so the game renders at the
  // same physical size everywhere — devicePixelRatio used to multiply the
  // backing store, which halved every sprite on HiDPI phones and laptops.
  function viewScale(){
    const w=Math.max(320,innerWidth),h=Math.max(240,innerHeight);
    // Zoom in on wide screens so sprites stay readable, but never so far that
    // the play area drops below ~360 world pixels tall (the HUD eats the top
    // and bottom of short windows, e.g. a phone held sideways).
    return Math.min(Math.max(w/880,1.6),4.5,h/360);
  }
  function resize(){
    const view=viewScale();
    canvas.width=Math.max(240,Math.round(innerWidth/view));
    canvas.height=Math.max(160,Math.round(innerHeight/view));
    W=canvas.width; H=canvas.height;
    ctx.imageSmoothingEnabled=false;
  }
  addEventListener('resize',resize,{passive:true}); resize();

  function newGame(){
    game={running:true,paused:false,over:false,won:false,elapsed:0,duration:180,kills:0,wave:1,spawnClock:2,shake:0,
      player:{x:0,y:0,dx:0,dy:1,hp:100,stamina:100,swing:0,cooldown:0,invuln:0,step:0},
      zombies:[],loot:[],particles:[],decor:[],solids:solidRects(),joy:{x:0,y:0},sprinting:false,swings:0,sprintHeld:false,attackHeld:false};
    for(let i=0;i<38;i++){
      const x=rand(-470,470),y=rand(-350,350);
      // Trees now draw up to ~55px across at their largest, so keep decor
      // clear of structures and of the spawn point by a matching margin.
      if(Math.hypot(x,y)<90||inSolid(x,y,30))continue;
      const kind=Math.random()<.58?'tree':Math.random()<.7?'shrub':'rock';
      game.decor.push({x,y,kind,seed:Math.random(),size:rand(.8,1.35)});
    }
    for(let i=0;i<3;i++) spawnLoot(rand(-230,230),rand(-170,170));
    ui.title.hidden=true;ui.end.hidden=true;ui.pause.hidden=true;ui.top.hidden=false;ui.status.hidden=false;ui.objective.hidden=false;ui.hint.hidden=coarse();ui.mobile.hidden=false;ui.bottom.hidden=true;
    $('pause-hint').textContent=coarse()?'TAP BACK TO IT TO RESUME':'PRESS ESC TO RESUME';
    resetInput();
    updateHud(); toast('THE RADIO GOES QUIET. HOLD UNTIL DAWN.');
  }
  function isTouch(){return ('ontouchstart'in window)||navigator.maxTouchPoints>0;}
  // Primary input device: a finger (phones/tablets/touchscreens), not a mouse.
  function coarse(){return matchMedia('(pointer:coarse)').matches;}
  function spawnLoot(x,y){for(let i=0;i<6&&inSolid(x,y,8);i++){x+=rand(-30,30);y+=rand(-30,30);}if(inSolid(x,y,8))return;game.loot.push({x,y,phase:rand(0,6.2),taken:false});}
  function spawnZombie(){
    const angle=rand(0,Math.PI*2),dist=Math.max(W,H)*.65+rand(25,95);
    const health=game.wave>=4?3:2;
    game.zombies.push({x:game.player.x+Math.cos(angle)*dist,y:game.player.y+Math.sin(angle)*dist,hp:health,maxHp:health,speed:rand(11,17)+game.wave*1.1,attack:rand(.5,1.5),phase:rand(0,6),hit:0,dead:false});
  }
  function updateHud(){
    if(!game)return;
    const remain=Math.max(0,Math.ceil(game.duration-game.elapsed));
    $('time-left').textContent=`${String(Math.floor(remain/60)).padStart(2,'0')}:${String(remain%60).padStart(2,'0')}`;
    $('wave-number').textContent=String(game.wave).padStart(2,'0');
    $('health-bar').style.width=`${game.player.hp}%`;$('health-value').textContent=Math.ceil(game.player.hp);
    $('stamina-bar').style.width=`${game.player.stamina}%`;$('stamina-value').textContent=Math.ceil(game.player.stamina);
    $('kills').textContent=game.kills;
  }
  function toast(message){ui.toast.textContent=message;ui.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>ui.toast.classList.remove('show'),2100);}
  // A toast must never sit on top of an overlay card (visible in landscape,
  // where the pause card reaches up into the toast's row).
  function hideToast(){clearTimeout(toastTimer);ui.toast.classList.remove('show');}

  function update(dt){
    if(!game||!game.running||game.paused)return;
    game.elapsed+=dt;game.wave=1+Math.floor(game.elapsed/35);
    const p=game.player;
    let ix=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)+game.joy.x;
    let iy=(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0)+game.joy.y;
    const mag=Math.hypot(ix,iy);if(mag>1){ix/=mag;iy/=mag;}
    // sprintHeld is the raw input intent (RUN button or Shift). Keeping it
    // separate from game.sprinting means pausing movement mid-hold no longer
    // destroys the held state — it resumes as soon as you move again.
    game.sprinting=(game.sprintHeld||keys.has('shift'))&&p.stamina>2&&mag>.1;
    if(game.sprinting){p.stamina=Math.max(0,p.stamina-25*dt);}else p.stamina=Math.min(100,p.stamina+14*dt);
    const speed=game.sprinting?58:37;
    p.x+=ix*speed*dt;p.y+=iy*speed*dt;p.step+=Math.hypot(ix,iy)*dt*(game.sprinting?15:10);
    resolveSolid(p);
    if(mag>.1){p.dx=ix;p.dy=iy;}
    p.cooldown=Math.max(0,p.cooldown-dt);p.swing=Math.max(0,p.swing-dt);p.invuln=Math.max(0,p.invuln-dt);
    // Holding SWING (button or Space) re-fires at the cooldown rate.
    if(game.attackHeld)attack();
    game.spawnClock-=dt;
    const maxAlive=Math.min(18,4+game.wave*2);
    if(game.spawnClock<=0&&game.zombies.filter(z=>!z.dead).length<maxAlive){spawnZombie();game.spawnClock=Math.max(.65,2.1-game.wave*.12);}
    for(const z of game.zombies){
      if(z.dead)continue;
      z.phase+=dt*5;z.hit=Math.max(0,z.hit-dt);z.attack-=dt;
      const dx=p.x-z.x,dy=p.y-z.y,d=Math.hypot(dx,dy)||1;
      if(d>11){z.x+=dx/d*z.speed*dt;z.y+=dy/d*z.speed*dt;resolveSolid(z);}
      if(d<15&&z.attack<=0&&p.invuln<=0){p.hp-=7+game.wave*.6;p.invuln=.8;game.shake=5;z.attack=1.15;burst(p.x,p.y,'#bd5949',5);if(p.hp<=0){p.hp=0;finish(false);}}
    }
    for(const l of game.loot){l.phase+=dt*2;if(!l.taken&&Math.hypot(l.x-p.x,l.y-p.y)<13){l.taken=true;p.hp=Math.min(100,p.hp+28);p.stamina=Math.min(100,p.stamina+30);toast('SUPPLIES FOUND · +28 HEALTH');burst(l.x,l.y,'#dfba68',9);}}
    game.loot=game.loot.filter(l=>!l.taken);
    game.particles.forEach(a=>{a.x+=a.vx*dt;a.y+=a.vy*dt;a.life-=dt;a.vx*=.96;a.vy*=.96;});game.particles=game.particles.filter(a=>a.life>0);
    game.shake=Math.max(0,game.shake-dt*18);
    if(game.elapsed>=game.duration){finish(true);}
    if(Math.floor(game.elapsed)%35===0&&Math.floor(game.elapsed-dt)%35!==0&&game.elapsed>1){toast(`WAVE ${String(game.wave).padStart(2,'0')} · THEY HEARD YOU`);}
    if(Math.floor(game.elapsed)%8===0&&Math.floor(game.elapsed-dt)%8!==0)spawnLoot(p.x+rand(-110,110),p.y+rand(-90,90));
    if(Math.floor(game.elapsed)!==Math.floor(game.elapsed-dt))updateHud();
  }
  function attack(){
    if(!game||game.paused||game.over)return;
    const p=game.player;if(p.cooldown>0)return;
    p.cooldown=.42;p.swing=.22;game.swings=(game.swings||0)+1;
    let hit=false;
    for(const z of game.zombies){if(z.dead)continue;const dx=z.x-p.x,dy=z.y-p.y,d=Math.hypot(dx,dy);const dot=(dx*p.dx+dy*p.dy)/(d||1);
      if(d<27&&dot>-.22){z.hp--;z.hit=.14;hit=true;burst(z.x,z.y,'#cb7455',5);if(z.hp<=0){z.dead=true;game.kills++;if(game.kills%4===0)spawnLoot(z.x,z.y);}}}
    if(hit){game.shake=2;}
  }
  function burst(x,y,color,n){for(let i=0;i<n;i++){const a=rand(0,Math.PI*2),v=rand(8,38);game.particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,color,life:rand(.14,.42),max:.42});}}
  function finish(won){game.running=false;game.over=true;game.won=won;resetInput();hideToast();ui.end.hidden=false;ui.top.hidden=true;ui.status.hidden=true;ui.objective.hidden=true;ui.mobile.hidden=true;ui.hint.hidden=true;ui.bottom.hidden=true;
    $('end-title').innerHTML=won?'YOU MADE IT<br /><em>TO THE LIGHT</em>':'THE NIGHT<br /><em>CLAIMS YOU</em>';
    $('end-copy').textContent=won?'The rescue flare burns over Black Creek. You are still breathing.':'There are no more radio calls.';
    $('final-kills').textContent=game.kills;const sec=Math.floor(game.elapsed);$('final-time').textContent=`${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;
  }
  function togglePause(){if(!game||game.over)return;game.paused=!game.paused;ui.pause.hidden=!game.paused;if(game.paused)hideToast();}

  function hash(x,y){let n=(x*374761393+y*668265263)|0;n=(n^(n>>>13))*1274126177;return((n^(n>>>16))>>>0)/4294967295;}
  function box(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),Math.max(1,Math.round(w)),Math.max(1,Math.round(h)));}
  function drawGround(camX,camY){
    box(0,0,W,H,'#29362b');
    const x0=Math.floor((camX-W/2)/TILE),x1=x0+Math.ceil(W/TILE)+2,y0=Math.floor((camY-H/2)/TILE),y1=y0+Math.ceil(H/TILE)+2;
    for(let ty=y0;ty<=y1;ty++)for(let tx=x0;tx<=x1;tx++){
      const sx=tx*TILE-camX+W/2,sy=ty*TILE-camY+H/2,r=hash(tx,ty);
      box(sx,sy,TILE,TILE,r>.54?'#2d392d':r>.18?'#303b2e':'#29362b');
      if(r>.76){box(sx+hash(tx+2,ty)*11,sy+hash(tx,ty+3)*11,2,1,'#46503a');}
      if(r<.1){box(sx+4,sy+9,1,1,'#586044');box(sx+10,sy+3,1,1,'#4b553c');}
      // A broken county road cuts through the clearing.
      const wx=tx*TILE+TILE/2,wy=ty*TILE+TILE/2;
      if(Math.abs(wy-46)<22||Math.abs(wx+105)<20){
        box(sx,sy,TILE,TILE,'#46463a');if(Math.abs(wy-46)<22&&Math.abs(wy-46)<5)box(sx,sy,TILE,TILE,'#b1a77d');
        if(r>.48){box(sx+3,sy+5,5,1,'#575547');box(sx+12,sy+11,2,2,'#363a30');}
      }
    }
  }
  function drawTree(x,y,size,kind,seed){
    // Proportion pass: a tree must tower over the 1.75m survivor (6.5m ≈ 3.7x),
    // not sit at barely 1.4x. At size 1 a tree now draws ~71px tall with a
    // ~41px canopy; shrubs (~15px) and boulders (~10px) scale too so ground
    // clutter stays smaller than the character instead of matching them.
    const s=size*(kind==='tree'?2.3:kind==='shrub'?1.7:1.6),ox=x,oy=y;
    box(ox-6*s,oy+3*s,13*s,4*s,'rgba(9,13,9,.35)');
    if(kind==='tree'){
      box(ox-2*s,oy-5*s,5*s,11*s,'#594b36');box(ox-1*s,oy-5*s,2*s,8*s,'#806344');
      box(ox-9*s,oy-16*s,18*s,10*s,'#233127');box(ox-7*s,oy-21*s,14*s,8*s,'#2d3d2e');box(ox-4*s,oy-25*s,9*s,6*s,'#394735');
      box(ox-6*s,oy-17*s,3*s,3*s,'#46523a');box(ox+4*s,oy-12*s,3*s,3*s,'#394735');
    }else if(kind==='shrub'){
      box(ox-7*s,oy-3*s,14*s,6*s,'#3b4835');box(ox-4*s,oy-6*s,8*s,4*s,'#49543a');
      box(ox-4*s,oy-2*s,2*s,2*s,'#7c7950');if(seed>.5)box(ox+3*s,oy-4*s,2*s,2*s,'#85734b');
    }else{
      box(ox-6*s,oy-3*s,12*s,6*s,'#666253');box(ox-3*s,oy-5*s,7*s,3*s,'#77715d');box(ox-4*s,oy-2*s,3*s,2*s,'#8a8066');
    }
  }
  function drawCabin(x,y){
    box(x-32,y-23,64,45,'rgba(6,10,8,.35)');box(x-30,y-24,60,37,'#584735');box(x-27,y-21,54,31,'#69533a');
    box(x-34,y-29,68,11,'#382f28');box(x-29,y-34,58,8,'#45392c');box(x-31,y-27,7,5,'#786044');
    box(x-20,y-12,13,10,'#b89359');box(x-18,y-10,9,7,'#e1bd73');box(x+9,y-14,11,27,'#40352a');box(x+12,y-11,6,23,'#806044');box(x+14,y+3,2,2,'#d7b765');
    box(x-25,y+9,52,3,'#493b2c');box(x-27,y+13,54,3,'#392f25');
  }
  function drawShack(x,y){
    // Drawn at 0.72 so it reads as the smaller outbuilding it is (3.4m wide)
    // instead of being nearly cabin-sized (60 vs 68).
    const s=.72,b=(dx,dy,w,h,c)=>box(x+dx*s,y+dy*s,w*s,h*s,c);
    b(-28,4,56,4,'rgba(6,10,8,.35)');b(-25,-22,50,32,'#5c4a35');b(-22,-19,44,26,'#6b563d');
    b(-30,-27,60,8,'#3a3029');b(-24,-31,48,6,'#473a2d');
    b(-8,4,16,6,'#463a2c');b(-6,-16,11,9,'#b9945c');b(-4,-14,7,6,'#dfbb74');
    b(9,-15,8,14,'#4a3c2d');b(11,-13,4,10,'#7d6244');
    b(-27,10,54,3,'#493b2c');
  }
  function drawLoot(l,x,y){const bob=Math.sin(l.phase)*2;box(x-5,y+5,11,3,'rgba(6,10,8,.4)');box(x-5,y-3+bob,10,8,'#806441');box(x-6,y-5+bob,12,3,'#b1884e');box(x-1,y-4+bob,2,2,'#e4cb7c');box(x-4,y+1+bob,8,2,'#574832');}
  function drawPerson(x,y,dirX,dirY,step,type,hit,swing){
    const walk=Math.sin(step*8),ox=Math.round(x),oy=Math.round(y),flip=dirX<-.25;
    box(ox-6,oy+7,12,4,'rgba(7,11,8,.45)');
    if(type==='hero'){
      const pants='#343e3b',shirt='#bd7950',skin='#c69c6d',hair='#493c30';
      box(ox-4,oy+2,3,6+Math.max(0,walk)*1.5,pants);box(ox+1,oy+2,3,6+Math.max(0,-walk)*1.5,pants);
      box(ox-5,oy+7,4,2,'#242b28');box(ox+1,oy+7,5,2,'#242b28');
      box(ox-5,oy-5,10,8,shirt);box(ox-6,oy-4,2,5,shirt);box(ox+4,oy-4,2,5,shirt);
      box(ox-4,oy-11,8,7,skin);box(ox-5,oy-13,10,4,hair);box(ox-5,oy-10,2,4,hair);
      box(ox+(flip?-4:2),oy-9,2,1,'#272a24');box(ox-5,oy-2,10,2,'#8e593e');
      if(swing>0){ctx.strokeStyle='rgba(232,208,156,.7)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(ox,oy-1,18,flip?Math.PI*.95:-.15,flip?Math.PI*1.65:Math.PI*.72);ctx.stroke();box(ox+(flip?-16:12),oy-11,11,2,'#9b7952');}
      else{box(ox+(flip?-9:5),oy-3,7,2,'#9b7952');}
    }else{
      const tunic=hit>0?'#dca17b':'#75805c';
      box(ox-4,oy+2,3,7,'#45443a');box(ox+1,oy+2,3,7,'#46453a');box(ox-6,oy+7,5,2,'#302f2a');box(ox+1,oy+7,5,2,'#302f2a');
      box(ox-5,oy-5,10,8,tunic);box(ox-7,oy-4,3,7,'#677151');box(ox+4,oy-3,3,6,'#677151');
      box(ox-4,oy-11,8,7,'#8b8064');box(ox-5,oy-12,10,4,'#aaa080');box(ox-4,oy-7,3,2,'#493c32');
      box(ox+(dirX>0?1:-3),oy-8,2,2,'#ca5844');box(ox-4,oy-2,3,2,'#934b42');
    }
  }
  function render(){
    if(!game){drawMenuScene();requestAnimationFrame(render);return;}
    const p=game.player;
    const shake=game.shake>0?rand(-game.shake,game.shake):0;
    const camX=p.x+shake,camY=p.y;
    drawGround(camX,camY);
    // Cabin and roadside wrecks give the clearing a readable landmark.
    const landmarks=LANDMARKS;
    for(const o of landmarks){const x=o.x-camX+W/2,y=o.y-camY+H/2;if(x>-70&&x<W+70&&y>-50&&y<H+60){if(o.type==='cabin')drawCabin(x,y);else if(o.type==='shack')drawShack(x,y);else drawCar(x,y,o.flip);}}
    const things=[];
    for(const d of game.decor){const x=d.x-camX+W/2,y=d.y-camY+H/2;if(x>-40&&x<W+40&&y>-50&&y<H+40)things.push({y,type:'decor',obj:d,x,y});}
    for(const l of game.loot){const x=l.x-camX+W/2,y=l.y-camY+H/2;things.push({y,type:'loot',obj:l,x,y});}
    for(const z of game.zombies){if(z.dead)continue;const x=z.x-camX+W/2,y=z.y-camY+H/2;things.push({y,type:'zombie',obj:z,x,y});}
    things.push({y:H/2,type:'hero',x:W/2,y:H/2,obj:p});things.sort((a,b)=>a.y-b.y);
    for(const t of things){if(t.type==='decor')drawTree(t.x,t.y,t.obj.size,t.obj.kind,t.obj.seed);else if(t.type==='loot')drawLoot(t.obj,t.x,t.y);else if(t.type==='zombie')drawPerson(t.x,t.y,p.x-t.obj.x,p.y-t.obj.y,t.obj.phase,'zombie',t.obj.hit,0);else drawPerson(t.x,t.y,p.dx,p.dy,p.step,'hero',0,p.swing);}
    for(const a of game.particles){ctx.globalAlpha=clamp(a.life/a.max,0,1);box(a.x-camX+W/2,a.y-camY+H/2,2,2,a.color);}ctx.globalAlpha=1;
    // The handheld lantern is a soft, limited pool of warm light in the dark.
    const radius=Math.min(W,H)*(.43+(game?Math.sin(game.elapsed*1.7)*.012:0));
    const g=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.08,W/2,H/2,radius);g.addColorStop(0,'rgba(10,12,9,0)');g.addColorStop(.58,'rgba(9,12,10,.08)');g.addColorStop(1,'rgba(5,9,8,.66)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    // A restrained fog layer adds depth without obscuring the silhouettes.
    ctx.fillStyle='rgba(184,174,132,.025)';ctx.fillRect(0,0,W,H);
    if(game&&game.paused){ctx.fillStyle='rgba(7,10,8,.16)';ctx.fillRect(0,0,W,H);}
    requestAnimationFrame(render);
  }
  function drawCar(x,y,flip){
    // A wreck is 4.5m long against a 1.75m person (2.6x), but was drawn at
    // only 1.8x — a stubby box. Lengthen more than height so it lands at
    // ~57 x 23 (2.5:1, like a real car) instead of 39 x 20 (1.95:1).
    const sx=1.45,sy=1.15,b=(dx,dy,w,h,c)=>box(x+dx*sx,y+dy*sy,w*sx,h*sy,c);
    ctx.save();if(flip){ctx.translate(x*2,0);ctx.scale(-1,1);}
    b(-19,-7,39,15,'#343c37');b(-16,-10,29,5,'#434a41');b(-11,-8,8,4,'#6d7565');b(1,-8,9,4,'#6d7565');
    b(-13,7,7,3,'#171c19');b(8,7,7,3,'#171c19');b(15,-2,3,3,'#a7644a');b(-18,-2,3,3,'#b7a56e');
    ctx.restore();
  }
  function drawMenuScene(){
    const camX=0,camY=0;drawGround(camX,camY);
    drawCabin(W*.25,H*.45);drawCar(W*.73,H*.6,false);
    drawTree(W*.76,H*.34,1.3,'tree',.3);drawTree(W*.88,H*.77,1.2,'tree',.4);drawTree(W*.14,H*.78,1.4,'tree',.8);
    // Heading back toward the orange window light.
    drawPerson(W*.54,H*.59,1,0,0,'hero',0,0);
    const g=ctx.createRadialGradient(W*.5,H*.55,Math.min(W,H)*.08,W*.5,H*.55,Math.min(W,H)*.58);g.addColorStop(0,'rgba(10,12,9,0)');g.addColorStop(.7,'rgba(6,9,8,.28)');g.addColorStop(1,'rgba(4,7,6,.78)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    box(W*.25,H*.45-12,12,7,'rgba(234,167,87,.23)');
  }

  // ---------- input layer ----------
  // Pointer Events drive every modern browser; the Touch Events branch keeps
  // older mobile WebKit (no window.PointerEvent) working as a real fallback.
  const hasPE=!!window.PointerEvent;
  let atkPointer=null,sprintPointer=null;

  document.addEventListener('keydown',e=>{const k=e.key.toLowerCase();keys.add(k);if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();if(k===' '){if(game)game.attackHeld=true;attack();}if(k==='escape')togglePause();});
  document.addEventListener('keyup',e=>{keys.delete(e.key.toLowerCase());if(e.key===' '&&game)game.attackHeld=false;});

  $('start-btn').addEventListener('click',newGame);$('restart-btn').addEventListener('click',newGame);$('resume-btn').addEventListener('click',togglePause);
  $('pause-btn').addEventListener('click',togglePause);

  // Hold-to-activate helper. Releasing is tracked by pointer id so lifting one
  // finger never releases an action another finger is still holding.
  function bindHold(el,down,up){
    if(hasPE){
      el.addEventListener('pointerdown',e=>{e.preventDefault();down(e.pointerId);});
      const end=e=>up(e.pointerId);
      ['pointerup','pointercancel','lostpointercapture'].forEach(t=>el.addEventListener(t,end));
      // Lifted outside the button (or outside the window) must still release.
      document.addEventListener('pointerup',end);document.addEventListener('pointercancel',end);
    }else{
      let id=null;
      el.addEventListener('touchstart',e=>{e.preventDefault();const t=e.changedTouches[0];id=t.identifier;down(id);},{passive:false});
      const end=e=>{for(const t of e.changedTouches)if(t.identifier===id){const was=id;id=null;up(was);}};
      document.addEventListener('touchend',end);document.addEventListener('touchcancel',end);
    }
  }
  function releaseAttack(id){if(atkPointer!==null&&id===atkPointer){atkPointer=null;if(game)game.attackHeld=false;}}
  function releaseSprint(id){if(sprintPointer!==null&&id===sprintPointer){sprintPointer=null;if(game)game.sprintHeld=false;}}

  // SWING: first press swings at once, holding keeps swinging on cooldown.
  bindHold($('attack-btn'),id=>{atkPointer=id;if(game)game.attackHeld=true;attack();},releaseAttack);
  bindHold($('sprint-btn'),id=>{sprintPointer=id;if(game)game.sprintHeld=true;},releaseSprint);

  const joy=$('joystick'),knob=$('joy-knob');let joyPointer=null;
  function moveJoy(e){const r=joy.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,dx=e.clientX-cx,dy=e.clientY-cy,max=r.width*.34,d=Math.hypot(dx,dy),scale=d>max?max/d:1;const x=dx*scale,y=dy*scale;knob.style.transform=`translate(${x}px,${y}px)`;if(game)game.joy={x:x/max,y:y/max};}
  function releaseJoy(){joyPointer=null;knob.style.transform='';if(game)game.joy={x:0,y:0};}
  if(hasPE){
    joy.addEventListener('pointerdown',e=>{e.preventDefault();joyPointer=e.pointerId;try{joy.setPointerCapture(e.pointerId);}catch(_){}moveJoy(e);});
    const end=e=>{if(joyPointer!==null&&e.pointerId===joyPointer)releaseJoy();};
    joy.addEventListener('pointerup',end);joy.addEventListener('pointercancel',end);joy.addEventListener('lostpointercapture',end);
    document.addEventListener('pointerup',end);document.addEventListener('pointercancel',end);
    // Document-level move keeps the stick tracking if pointer capture is lost.
    document.addEventListener('pointermove',e=>{if(joyPointer!==null&&e.pointerId===joyPointer)moveJoy(e);});
  }else{
    joy.addEventListener('touchstart',e=>{e.preventDefault();const t=e.changedTouches[0];joyPointer=t.identifier;moveJoy(t);},{passive:false});
    document.addEventListener('touchmove',e=>{if(joyPointer===null)return;for(const t of e.changedTouches)if(t.identifier===joyPointer)moveJoy(t);},{passive:false});
    const end=e=>{for(const t of e.changedTouches)if(t.identifier===joyPointer)releaseJoy();};
    document.addEventListener('touchend',end);document.addEventListener('touchcancel',end);
  }

  // Losing focus mid-game (app switch, tab change, alt-tab) would otherwise
  // leave keys and buttons stuck down.
  function resetInput(){keys.clear();atkPointer=null;sprintPointer=null;if(game){game.attackHeld=false;game.sprintHeld=false;game.sprinting=false;}releaseJoy();}
  addEventListener('blur',resetInput,{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){resetInput();if(game&&game.running&&!game.over&&!game.paused)togglePause();}});

  // Long-press on a touch screen pops the browser's context menu over the HUD.
  document.querySelector('.game-shell').addEventListener('contextmenu',e=>e.preventDefault());
  let previous=performance.now();
  function frame(now){const dt=Math.min(.05,(now-previous)/1000);previous=now;update(dt);requestAnimationFrame(frame);}
  requestAnimationFrame(frame);render();
  // Read-only state hook for automated smoke tests / debugging.
  Object.defineProperty(window,'__lastLight',{get:()=>game?{player:{x:game.player.x,y:game.player.y,hp:game.player.hp,stamina:game.player.stamina},solids:game.solids.map(s=>({...s})),zombies:game.zombies.map(z=>({x:z.x,y:z.y})),kills:game.kills,sprinting:game.sprinting,swings:game.swings||0,paused:game.paused,joy:{...game.joy}}:null});
})();
