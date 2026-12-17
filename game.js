(() => {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  const W = canvas.width, H = canvas.height, TILE = 16;
  const status = document.getElementById('sr-status');
  const colors = { ink:'#e8e4d4', muted:'#a7ad9c', gold:'#e1b866', dark:'#121a16', panel:'#18221c', line:'#55634f' };
  const state = { screen:'menu', player:null, camera:{x:0,y:0}, time:0, keys:new Set(), touch:new Set(), controls:true, ambient:true, toast:'', toastUntil:0, audio:null };
  const characters = [
    { name:'MALE SURVIVOR', id:'male', coat:'#486c59', skin:'#d9a77d', hair:'#49382f' },
    { name:'FEMALE SURVIVOR', id:'female', coat:'#9a5d50', skin:'#d9a77d', hair:'#392c2b' }
  ];
  const map = { w:1800, h:1300 };
  const buildings = [
    {x:265,y:220,w:138,h:94,type:0}, {x:477,y:195,w:102,h:116,type:1},
    {x:1040,y:208,w:160,h:104,type:2}, {x:1320,y:240,w:125,h:90,type:0},
    {x:245,y:745,w:144,h:114,type:2}, {x:475,y:770,w:102,h:90,type:0},
    {x:1045,y:735,w:162,h:112,type:1}, {x:1320,y:750,w:130,h:104,type:2},
    {x:690,y:350,w:100,h:78,type:1}, {x:880,y:920,w:122,h:84,type:0}
  ];
  buildings.push({x:1000,y:620,w:116,h:82,type:0});
  const trees=[{x:727,y:486,r:11,seed:202},{x:959,y:486,r:12,seed:203},{x:724,y:633,r:10,seed:204},{x:972,y:660,r:12,seed:205}];
  for(let i=0;i<130;i++){
    const x=36+((i*197+83)%1710), y=28+((i*283+117)%1230);
    if(buildings.some(b=>x>b.x-28&&x<b.x+b.w+28&&y>b.y-28&&y<b.y+b.h+28)) continue;
    if(Math.abs(y-560)<58 || Math.abs(x-830)<48) continue;
    trees.push({x,y,r:8+((i*7)%7),seed:i});
  }
  const hash=(x,y)=>{let n=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
  const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
  function text(str,x,y,size=9,color=colors.ink,align='left',font='monospace') {ctx.fillStyle=color;ctx.font=`${size}px ${font}`;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(str,x,y);}
  function panel(x,y,w,h){rect(x+2,y+2,w,h,'#101510');rect(x,y,w,h,'#1b261f');rect(x,y,w,1,'#60705a');rect(x,y+h-1,w,1,'#354337');rect(x,y,1,h,'#354337');rect(x+w-1,y,1,h,'#354337');}
  function button(x,y,w,h,label,hot=false,small=false){
    rect(x+1,y+2,w,h,'#0d130f');rect(x,y,w,h,hot?'#d8ae62':'#29372d');rect(x,y,w,1,hot?'#f0d08a':'#65755f');rect(x,y+h-1,w,1,hot?'#99713e':'#19231c');
    text(label,x+w/2,y+h/2+1,small?8:9,hot?'#20251b':'#e4e6d9','center');
  }
  function drawGround(camX,camY){
    rect(0,0,W,H,'#526943');
    const startX=Math.floor(camX/TILE), startY=Math.floor(camY/TILE);
    for(let ty=startY;ty<startY+Math.ceil(H/TILE)+1;ty++) for(let tx=startX;tx<startX+Math.ceil(W/TILE)+1;tx++){
      const x=tx*TILE-camX,y=ty*TILE-camY,h=hash(tx,ty);
      rect(x,y,TILE,TILE,h>.7?'#586e46':h>.35?'#536a43':'#4e6640');
      if(h>.48) rect(x+((h*13)|0)%13,y+((h*19)|0)%13,1,2,h>.75?'#79905a':'#718552');
      if(h<.13) rect(x+3,y+10,1,1,'#9b9b66');
    }
    drawRoad(0,525,1800,70,camX,camY);
    drawRoad(796,0,68,1300,camX,camY);
    // worn lane markings
    for(let i=0;i<15;i++) rect(20+i*128-camX,558-camY,34,2,'#b4a779');
    for(let i=0;i<10;i++) rect(828-camX,25+i*126-camY,2,28,'#b4a779');
  }
  function drawRoad(x,y,w,h,cx,cy){
    rect(x-cx,y-cy,w,h,'#806e50');rect(x-cx,y-cy,w,h,'#766549');
    for(let i=0;i<180;i++){
      const px=x+hash(i+201,Math.floor(y/10))*w,py=y+hash(i+77,Math.floor(x/10))*h;
      if(px>x&&px<x+w&&py>y&&py<y+h) rect(px-cx,py-cy,1+(i%3),1,'#927d59');
    }
    // cracked and overgrown road edge
    for(let i=0;i<w;i+=17){rect(x+i-cx,y-2-cy,5,2,'#667548');rect(x+i+7-cx,y+h-cy,4,2,'#637548');}
  }
  function drawBuilding(b,cx,cy){
    let x=b.x-cx,y=b.y-cy; if(x+b.w<-10||y+b.h<-25||x>W+10||y>H+20)return;
    const wall=['#827d68','#7b806b','#877963'][b.type], roof=['#514d43','#495447','#5a5145'][b.type];
    rect(x+7,y+b.h-3,b.w-2,7,'#29352a');
    rect(x-4,y+5,b.w+8,b.h-3,'#574f40');rect(x,y,b.w,b.h-8,wall);
    rect(x+3,y+3,b.w-6,b.h-14,roof);
    // damaged roof panels
    for(let py=0;py<b.h-24;py+=14) for(let px=0;px<b.w-14;px+=19){
      const q=hash((b.x+px)|0,(b.y+py)|0);if(q>.18)rect(x+7+px,y+7+py,15,9,q>.82?'#6c634f':q>.5?'#5c5a4b':'#4c5145');
    }
    rect(x+b.w/2-5,y+b.h-24,10,16,'#3b3d32');rect(x+b.w/2-3,y+b.h-22,6,14,'#5c5746');
    rect(x+10,y+13,13,9,'#292f2a');rect(x+12,y+15,9,5,'#879078');rect(x+b.w-25,y+13,13,9,'#292f2a');rect(x+b.w-23,y+15,9,5,'#879078');
    rect(x-2,y+b.h-8,b.w+5,3,'#b3a68a');
    if(b.type===2){rect(x+b.w-22,y+b.h-34,18,8,'#393b31');rect(x+b.w-18,y+b.h-32,3,4,'#c7aa69');}
  }
  function drawTree(t,cx,cy){
    const x=t.x-cx,y=t.y-cy,r=t.r;if(x+r<-8||y+r<-8||x-r>W+8||y-r>H+8)return;
    rect(x-3,y+2,7,9,'#423b2c');rect(x-6,y+5,13,3,'#283627');
    rect(x-r+4,y-r+4,r*2-4,r*2-3,'#263b2b');
    rect(x-r+3,y-r+2,r*2-7,r*2-5,t.seed%3===0?'#344d32':'#395538');
    rect(x-r+5,y-r+1,r*2-11,4,'#4e6940');rect(x-r+4,y-r+6,4,5,'#587246');
    rect(x+2,y-r+5,4,3,'#48633a');
    if(t.seed%4===0)rect(x+4,y+4,3,2,'#77804c');
  }
  function drawWorld(camX,camY){
    drawGround(camX,camY);
    const items=[...buildings.map(b=>({y:b.y+b.h-8,type:'b',o:b})),...trees.map(t=>({y:t.y+8,type:'t',o:t}))];
    if(state.player) items.push({y:state.player.y+7,type:'p',o:state.player});
    items.sort((a,b)=>a.y-b.y);
    for(const item of items){if(item.type==='b')drawBuilding(item.o,camX,camY);else if(item.type==='t')drawTree(item.o,camX,camY);else drawPlayer(item.o,camX,camY);}
    // scattered weeds and debris
    for(let i=0;i<35;i++){const x=((i*173+31)%map.w)-camX,y=((i*239+47)%map.h)-camY;if(x>-4&&x<W&&y>-4&&y<H){rect(x,y,2,1,'#344e32');if(i%3===0)rect(x+2,y+1,1,2,'#9a8057');}}
  }
  function drawPlayer(p,cx,cy){
    const x=Math.round(p.x-cx),y=Math.round(p.y-cy),walk=(p.moving?Math.floor(state.time*9)%2:0);
    // shadow, legs, backpack and jacket are deliberately low-res
    rect(x-6,y+5,13,4,'#27332b');rect(x-4,y+3,3,5,walk?'#353b36':'#41413a');rect(x+2,y+3,3,5,walk?'#41413a':'#353b36');
    rect(x-5,y-3,10,9,p.coat);rect(x-7,y-1,3,6,p.coat);rect(x+4,y-1,3,6,p.coat);
    rect(x-6,y-3,3,6,'#3a453c');rect(x-4,y-7,8,6,p.skin);rect(x-4,y-9,8,3,p.hair);rect(x-5,y-6,2,4,p.hair);rect(x+3,y-6,2,3,p.hair);
    rect(x-1,y-2,2,7,'#d1bf93');rect(x+2,y-5,1,1,'#302b25');
  }
  function startGame(character,continuing=false){
    const saved=localStorage.getItem('lastlight-save');
    let data=null;try{data=saved?JSON.parse(saved):null;}catch{}
    const ch=characters.find(c=>c.id===character)||characters[0];
    state.player={x:continuing&&data?data.x:890,y:continuing&&data?data.y:553,coat:ch.coat,skin:ch.skin,hair:ch.hair,character:ch.id,moving:false};
    state.camera={x:state.player.x-W/2,y:state.player.y-H/2};state.screen='game';say(continuing?'Welcome back.':'Stay on the road. The town is quiet.');
  }
  function saveGame(){if(state.player)localStorage.setItem('lastlight-save',JSON.stringify({x:state.player.x,y:state.player.y,character:state.player.character}));}
  function say(message){status.textContent=message;state.toast=message;state.toastUntil=state.time+3;}
  function drawMenu(){
    drawWorld(530,420);rect(0,0,W,H,'#101813aa');
    // atmospheric vignette and warm ruined-sky light
    rect(0,0,W,28,'#10181355');rect(0,H-34,W,34,'#10181377');rect(314,38,2,20,'#d5a85b');
    text('A SMALL TOWN. A LONG NIGHT.',326,47,7,'#d8c99e');
    text('LAST',34,68,36,'#eee9d9','left','monospace');text('LIGHT',34,104,36,'#e1b866','left','monospace');
    text('THE WORLD WENT QUIET.',37,128,8,'#d0d2c2');text('YOU DIDN’T.',37,140,8,'#d0d2c2');
    panel(31,169,184,81);text('A PIXEL-ART SURVIVAL BEGINNING',41,184,7,'#bdc1ad');
    text('Explore the abandoned edge of town.',41,201,7,'#9da795');text('Find your footing. Keep moving.',41,213,7,'#9da795');
    text('NO MUSIC  /  ENVIRONMENT ONLY',41,237,6,'#778674');
    button(330,89,116,24,'NEW GAME',true);button(330,120,116,21,'CONTINUE',false);
    button(330,148,116,21,'SETTINGS',false);button(330,176,116,21,'QUIT',false);
    if(state.toast&&state.time<state.toastUntil){rect(321,207,134,25,'#101813dc');text(state.toast,W/2+68,219,6,'#e3dcc7','center');}
    text('BUILD 01  ·  OUTSKIRTS',W/2,258,6,'#859080','center');
  }
  function drawSelection(){
    drawWorld(530,420);rect(0,0,W,H,'#111812cc');text('CHOOSE YOUR SURVIVOR',W/2,37,14,'#f0ead9','center');
    text('Same abilities. Same chance. Pick the face you want to see.',W/2,57,7,'#aeb5a3','center');
    const cards=[{x:69,ch:characters[0]},{x:257,ch:characters[1]}];
    for(const {x,ch} of cards){panel(x,78,154,139);rect(x+1,79,152,74,'#2c3c2d');
      // illustrated portrait uses same survivor sprite language
      rect(x+10,89,134,54,ch.id==='male'?'#41553f':'#54413a');rect(x+20,121,112,22,'#66734b');
      drawPlayer({x:x+77,y:119,coat:ch.coat,skin:ch.skin,hair:ch.hair,moving:false},0,0);
      text(ch.name,x+77,167,8,'#ece8d9','center');text('BALANCED  ·  SURVIVOR',x+77,184,6,'#a4ad9c','center');button(x+29,194,96,16,'SELECT',true,true);
    }
    button(17,17,67,17,'← BACK',false,true);text('TWO SURVIVORS. ONE START.',W/2,239,7,'#b6ad91','center');
  }
  function drawSettings(){
    drawWorld(530,420);rect(0,0,W,H,'#111812d9');panel(105,34,270,205);
    text('SETTINGS',W/2,54,15,'#f0ead9','center');text('A quieter way through the end of the world.',W/2,73,7,'#aab2a0','center');
    text('AMBIENT SOUND',129,111,8);text('No music — environmental sounds only',129,126,6,'#9ea797');
    button(288,101,67,22,state.ambient?'ON':'OFF',state.ambient,true);
    text('TOUCH CONTROLS',129,158,8);text('Show the on-screen movement pad',129,173,6,'#9ea797');
    button(288,148,67,22,state.controls?'ON':'OFF',state.controls,true);
    text('KEYBOARD: WASD OR ARROW KEYS',W/2,198,7,'#b4b8a8','center');button(17,17,67,17,'← BACK',false,true);
  }
  function drawPad(){
    if(!state.controls)return;
    const cx=51,cy=211;
    const cells=[{x:cx,y:cy-23,t:'↑',d:'up'},{x:cx-23,y:cy,t:'←',d:'left'},{x:cx,y:cy,t:'↓',d:'down'},{x:cx+23,y:cy,t:'→',d:'right'}];
    for(const c of cells){const on=state.touch.has(c.d);rect(c.x-10,c.y-10,20,20,on?'#d7ad61cc':'#18221dbb');rect(c.x-10,c.y-10,20,1,'#c1b586aa');rect(c.x-10,c.y+9,20,1,'#53614faa');text(c.t,c.x,c.y+1,11,on?'#192019':'#e0e0cb','center');}
  }
  function drawGame(){
    const p=state.player;if(!p)return;
    drawWorld(state.camera.x,state.camera.y);
    rect(0,0,W,22,'#121a16dd');text('LAST LIGHT',10,11,8,'#e1b866');text('OUTSKIRTS  /  DAY 01',W/2,11,7,'#c4c6b6','center');
    button(W-49,3,39,15,'PAUSE',false,true);
    rect(7,H-28,132,19,'#101813bb');text('MOVE',14,H-18,6,'#b9c0ad');text('WASD / ARROWS',43,H-18,6,'#d9d4c2');
    drawPad();if(state.toast&&state.time<state.toastUntil){rect(164,235,152,19,'#101813dc');text(state.toast,W/2,244,6,'#e3dcc7','center');}
  }
  function drawPaused(){drawGame();rect(0,0,W,H,'#101510aa');panel(158,66,164,139);text('PAUSED',W/2,89,15,'#eee9d9','center');button(192,111,96,20,'RESUME',true);button(192,138,96,18,'SETTINGS',false,true);button(192,162,96,18,'MAIN MENU',false,true);}
  function drawQuit(){drawWorld(530,420);rect(0,0,W,H,'#111812d9');panel(111,66,258,139);text('THE ROAD CAN WAIT.',W/2,96,14,'#eee9d9','center');text('You can close this tab to leave the game.',W/2,120,7,'#aab2a0','center');text('Your progress is saved automatically.',W/2,134,7,'#aab2a0','center');button(192,158,96,20,'BACK TO MENU',true);}
  function render(){ctx.clearRect(0,0,W,H);if(state.screen==='menu')drawMenu();else if(state.screen==='select')drawSelection();else if(state.screen==='settings')drawSettings();else if(state.screen==='game')drawGame();else if(state.screen==='paused')drawPaused();else if(state.screen==='quit')drawQuit();}
  function point(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};}
  function inside(p,x,y,w,h){return p.x>=x&&p.x<x+w&&p.y>=y&&p.y<y+h;}
  function startAmbient(){
    if(!state.ambient||state.audio||!window.AudioContext)return;
    try{const a=new AudioContext(),n=2*a.sampleRate,b=a.createBuffer(1,n,a.sampleRate),d=b.getChannelData(0);let v=0;for(let i=0;i<n;i++){v=v*.985+(Math.random()*2-1)*.015;d[i]=v*3;}
      const src=a.createBufferSource(),filter=a.createBiquadFilter(),gain=a.createGain(),lfo=a.createOscillator(),depth=a.createGain();
      src.buffer=b;src.loop=true;filter.type='lowpass';filter.frequency.value=430;gain.gain.value=.018;lfo.frequency.value=.11;depth.gain.value=110;
      lfo.connect(depth);depth.connect(filter.frequency);src.connect(filter);filter.connect(gain);gain.connect(a.destination);src.start();lfo.start();state.audio={a,gain};
    }catch{}
  }
  function setAmbient(enabled){state.ambient=enabled;localStorage.setItem('lastlight-ambient',String(enabled));if(enabled){startAmbient();if(state.audio)state.audio.gain.gain.setTargetAtTime(.018,state.audio.a.currentTime,.25);}else if(state.audio){state.audio.gain.gain.setTargetAtTime(0,state.audio.a.currentTime,.15);}}
  function activate(p){
    startAmbient();
    if(state.screen==='menu'){
      if(inside(p,330,89,116,24)){state.screen='select';say('Choose a survivor.');}
      else if(inside(p,330,120,116,21)){if(localStorage.getItem('lastlight-save'))startGame(null,true);else say('No journey saved yet. Start a new game.');}
      else if(inside(p,330,148,116,21))state.screen='settings';
      else if(inside(p,330,176,116,21)){state.screen='quit';saveGame();}
    }else if(state.screen==='select'){
      if(inside(p,17,17,67,17)){state.screen='menu';return;}
      if(inside(p,98,194,96,16))startGame('male');else if(inside(p,286,194,96,16))startGame('female');
    }else if(state.screen==='settings'){
      if(inside(p,17,17,67,17)){state.screen=state.player?'paused':'menu';return;}
      if(inside(p,288,101,67,22))setAmbient(!state.ambient);
      if(inside(p,288,148,67,22)){state.controls=!state.controls;localStorage.setItem('lastlight-controls',String(state.controls));}
    }else if(state.screen==='game'){
      if(inside(p,W-49,3,39,15)){saveGame();state.screen='paused';state.touch.clear();}
      else if(state.controls){const d=padDirection(p);if(d)state.touch.add(d);}
    }else if(state.screen==='paused'){
      if(inside(p,192,111,96,20)){state.screen='game';}
      else if(inside(p,192,138,96,18))state.screen='settings';
      else if(inside(p,192,162,96,18)){saveGame();state.screen='menu';}
    }else if(state.screen==='quit'&&inside(p,192,158,96,20))state.screen='menu';
  }
  function padDirection(p){
    const buttons=[['up',41,178,20,20],['left',18,201,20,20],['down',41,201,20,20],['right',64,201,20,20]];
    for(const [d,x,y,w,h] of buttons)if(inside(p,x,y,w,h))return d;return null;
  }
  let pointerId=null;
  canvas.addEventListener('pointerdown',e=>{e.preventDefault();try{canvas.setPointerCapture(e.pointerId);}catch{}pointerId=e.pointerId;const p=point(e);if(state.screen==='game'&&state.controls&&p.x<100&&p.y>174){state.touch.clear();const d=padDirection(p);if(d)state.touch.add(d);}else activate(p);});
  canvas.addEventListener('pointermove',e=>{if(pointerId!==e.pointerId||state.screen!=='game'||!state.controls)return;const p=point(e);if(p.x<105&&p.y>170){state.touch.clear();const d=padDirection(p);if(d)state.touch.add(d);}});
  function pointerEnd(e){if(pointerId===e.pointerId){pointerId=null;state.touch.clear();}}
  canvas.addEventListener('pointerup',pointerEnd);canvas.addEventListener('pointercancel',pointerEnd);canvas.addEventListener('lostpointercapture',()=>{pointerId=null;state.touch.clear();});
  const keyDirection={ArrowUp:'up',w:'up',W:'up',ArrowDown:'down',s:'down',S:'down',ArrowLeft:'left',a:'left',A:'left',ArrowRight:'right',d:'right',D:'right'};
  window.addEventListener('keydown',e=>{if(keyDirection[e.key]){e.preventDefault();state.keys.add(keyDirection[e.key]);}if(e.key==='Escape'||e.key==='Backspace'){e.preventDefault();if(state.screen==='game'){saveGame();state.screen='paused';state.touch.clear();}else if(state.screen==='paused')state.screen='game';else if(state.screen==='select'||state.screen==='settings')state.screen=state.player?'paused':'menu';}});
  window.addEventListener('keyup',e=>{if(keyDirection[e.key])state.keys.delete(keyDirection[e.key]);});
  window.addEventListener('blur',()=>{state.keys.clear();state.touch.clear();if(state.screen==='game'){saveGame();state.screen='paused';}});
  function blocked(x,y){
    const l=x-4,r=x+4,t=y-5,b=y+5;
    if(l<8||t<8||r>map.w-8||b>map.h-8)return true;
    for(const o of buildings)if(r>o.x-2&&l<o.x+o.w+2&&b>o.y-2&&t<o.y+o.h-5)return true;
    for(const tr of trees)if(Math.abs(x-tr.x)<tr.r*.58+4&&Math.abs(y-(tr.y+4))<tr.r*.58+4)return true;
    return false;
  }
  function update(dt){
    state.time+=dt;
    if(state.screen!=='game'||!state.player)return;
    const dirs=new Set([...state.keys,...state.touch]);let dx=(dirs.has('right')?1:0)-(dirs.has('left')?1:0),dy=(dirs.has('down')?1:0)-(dirs.has('up')?1:0);const mag=Math.hypot(dx,dy);if(mag){dx/=mag;dy/=mag;}
    const speed=76, nx=state.player.x+dx*speed*dt,ny=state.player.y+dy*speed*dt;
    if(!blocked(nx,state.player.y))state.player.x=nx;
    if(!blocked(state.player.x,ny))state.player.y=ny;
    state.player.moving=mag>0;
    const targetX=Math.max(0,Math.min(map.w-W,state.player.x-W/2)),targetY=Math.max(0,Math.min(map.h-H,state.player.y-H/2));
    const smooth=1-Math.exp(-dt*6);state.camera.x+=(targetX-state.camera.x)*smooth;state.camera.y+=(targetY-state.camera.y)*smooth;
    if(Math.floor(state.time*2)!==Math.floor((state.time-dt)*2))saveGame();
  }
  let last=performance.now();
  function frame(now){const dt=Math.min(.05,(now-last)/1000);last=now;update(dt);render();requestAnimationFrame(frame);}
  try{const savedControls=localStorage.getItem('lastlight-controls');if(savedControls!==null)state.controls=savedControls==='true';const savedAmbient=localStorage.getItem('lastlight-ambient');if(savedAmbient!==null)state.ambient=savedAmbient==='true';}catch{}
  document.addEventListener('visibilitychange',()=>{if(document.hidden){saveGame();state.keys.clear();state.touch.clear();}});
  requestAnimationFrame(frame);
})();
