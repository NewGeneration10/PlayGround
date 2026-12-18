(() => {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;
  const $ = (id) => document.getElementById(id);
  const screens = ['main-menu', 'character-select', 'settings-panel', 'pause-panel', 'inventory-panel'];
  const keys = new Set(), heldTouch = new Set();
  const lastDirectionTap = Object.create(null);
  let sprintDirection = null;
  const directionForKey = {arrowup:'up',w:'up',arrowdown:'down',s:'down',arrowleft:'left',a:'left',arrowright:'right',d:'right'};
  const doubleTapWindow = 450;
  const player = { x: 1030, y: 680, speed: 94, facing: 'down', moving: false, walk: 0, character: 'male', health: 100, maxHealth: 100 };
  const camera = { x: 0, y: 0 };
  let viewW = 480, viewH = 270, scale = 1, started = false, paused = false, selected = 'male', touchEnabled = true, audioEnabled = true;
  let interiorBuilding = null;
  let toastTimer = 0, audioCtx = null, windGain = null;

  const buildings = [
    {x:825,y:480,w:174,h:126,iw:260,ih:190,type:'home'}, {x:1195,y:360,w:212,h:146,iw:330,ih:230,type:'store'},
    {x:1260,y:790,w:170,h:123,iw:250,ih:180,type:'shed'}, {x:670,y:850,w:195,h:132,iw:280,ih:200,type:'home'},
    {x:1555,y:620,w:190,h:138,iw:280,ih:200,type:'home'}, {x:420,y:510,w:168,h:124,iw:250,ih:180,type:'shed'},
    {x:940,y:1060,w:238,h:150,iw:360,ih:240,type:'store'}
  ];
  const cars = [
    {x:940,y:638,angle:0,color:'#6e5140',rust:'#b5764d'}, {x:1110,y:718,angle:1,color:'#586458',rust:'#9d6243'},
    {x:1468,y:575,angle:0,color:'#5b5c4d',rust:'#ad7150'}, {x:594,y:683,angle:1,color:'#665748',rust:'#b67a4d'}
  ];
  const trees = [];
  let seed = 19377;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  for (let i=0;i<145;i++) {
    const x=70+rnd()*1850, y=70+rnd()*1450;
    if (Math.abs(y-650)<75 || Math.abs(x-1050)<58) continue;
    if (buildings.some(b=>x>b.x-40&&x<b.x+b.w+40&&y>b.y-40&&y<b.y+b.h+40)) continue;
    trees.push({x,y,r:15+Math.floor(rnd()*8),tone:Math.floor(rnd()*3),seed:rnd()});
  }
  const rubble = [];
  for(let i=0;i<130;i++){const x=rnd()*2000,y=rnd()*1600;if(Math.abs(y-650)>55 && Math.abs(x-1050)>50) rubble.push({x,y,c:Math.floor(rnd()*4),s:2+Math.floor(rnd()*4)});}

  function resize(){
    const dpr=Math.min(window.devicePixelRatio||1,2), w=canvas.clientWidth,h=canvas.clientHeight;
    canvas.width=Math.max(1,Math.floor(w*dpr)); canvas.height=Math.max(1,Math.floor(h*dpr));
    scale=Math.min(canvas.width/480,canvas.height/270); viewW=canvas.width/scale; viewH=canvas.height/scale;
    ctx.imageSmoothingEnabled=false;
  }
  new ResizeObserver(resize).observe(canvas); resize();

  function showScreen(id){ screens.forEach(s=>$(s).hidden=s!==id); }
  function notify(text){const t=$('toast');t.textContent=text;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2100);}
  function setGameUI(on){$('topbar').hidden=!on;$('touch-controls').hidden=!(on&&touchEnabled);}
  function nearbyBuilding(){
    if(interiorBuilding)return interiorBuilding;
    let nearest=null, nearestDistance=Infinity;
    for(const b of buildings){
      const doorX=b.x+b.w/2;
      // Doorways live in the steps just below the footprint.  The larger,
      // vertical interaction zone is forgiving on touch screens and is not
      // blocked by the player's 7-unit collision radius.
      const doorY=b.y+b.h+18;
      const dx=player.x-doorX, dy=player.y-doorY;
      if(Math.abs(dx)<=b.w*.28&&dy>=-18&&dy<=68){
        const distance=Math.hypot(dx,dy);
        if(distance<nearestDistance){nearest=b;nearestDistance=distance;}
      }
    }
    return nearest;
  }
  function enterBuilding(b){
    if(!b)return;
    interiorBuilding=b;
    const cx=b.x+b.w/2, cy=b.y+b.h/2;
    b.ix=cx-b.iw/2; b.iy=cy-b.ih/2;
    player.x=cx;
    player.y=b.iy+b.ih-38;
    camera.x=Math.max(0,Math.min(2000-viewW,cx-viewW/2));
    camera.y=Math.max(0,Math.min(1600-viewH,cy-viewH/2));
    player.facing='up';
    player.moving=false;
    $('door-prompt').hidden=false;
    $('door-prompt').innerHTML='EXIT <b>E</b>';
    notify(b.type==='store'?'STORE INTERIOR':'HOUSE INTERIOR');
    updateDoorPrompt();
  }
  function exitBuilding(){
    if(!interiorBuilding)return;
    const b=interiorBuilding;
    player.x=b.x+b.w/2;
    // Spawn clearly outside the house collision and away from its door so
    // exiting cannot immediately trap or re-enter the building.
    player.y=b.y+b.h+58;
    player.facing='down';
    interiorBuilding=null;
    updateDoorPrompt();
    notify('BACK OUTSIDE');
  }
  function toggleBuilding(){if(interiorBuilding)exitBuilding();else enterBuilding(nearbyBuilding());}
  function updateDoorPrompt(){
    const prompt=$('door-prompt'), interact=$('interact-button');
    const nearby=!!nearbyBuilding(), relevant=started&&!paused&&(nearby||interiorBuilding);
    prompt.hidden=!relevant;
    interact.hidden=!relevant;
    // Keep the contextual control visible without relying on CSS pointer
    // detection: coarse pointers and narrow touch layouts use the same state.
    interact.setAttribute('aria-hidden',String(!relevant));
    if(!interiorBuilding){
      prompt.innerHTML='ENTER <b>E</b>';prompt.setAttribute('aria-label','Enter building');
      interact.innerHTML='<span>ENTER</span>';interact.setAttribute('aria-label','Enter building');
    }else{
      prompt.innerHTML='EXIT <b>E</b>';prompt.setAttribute('aria-label','Exit building');
      interact.innerHTML='<span>EXIT</span>';interact.setAttribute('aria-label','Exit building');
    }
  }
  function updateHealth(){
    const health=Math.max(0,Math.min(player.maxHealth,player.health));
    const percent=player.maxHealth>0?(health/player.maxHealth)*100:0;
    $('health-fill').style.width=`${percent}%`;
    $('health-value').textContent=Math.ceil(health);
    const status=document.querySelector('.health-status');
    status.setAttribute('aria-label',`Health: ${Math.ceil(health)} out of ${player.maxHealth}`);
    status.classList.toggle('low',percent<=30);
  }
  function saveJourney(){try{localStorage.setItem('lastlight-save',JSON.stringify({x:player.x,y:player.y,character:player.character,health:player.health,maxHealth:player.maxHealth}));}catch(e){}}
  function beginGame(){started=true;paused=false;player.x=1030;player.y=680;player.health=player.maxHealth;player.walk=0;camera.x=player.x-viewW/2;camera.y=player.y-viewH/2;showScreen(null);setGameUI(true);updateHealth();updateDoorPrompt();saveJourney();}
  $('new-game').onclick=()=>showScreen('character-select');
  $('continue-game').onclick=()=>{
    if(started){paused=false;showScreen(null);setGameUI(true);return;}
    try{const save=JSON.parse(localStorage.getItem('lastlight-save')||'null');if(save&&Number.isFinite(save.x)&&Number.isFinite(save.y)){player.x=save.x;player.y=save.y;player.character=save.character==='female'?'female':'male';player.maxHealth=Number.isFinite(save.maxHealth)?Math.max(1,save.maxHealth):100;player.health=Number.isFinite(save.health)?Math.max(0,Math.min(player.maxHealth,save.health)):player.maxHealth;selected=player.character;started=true;paused=false;camera.x=player.x-viewW/2;camera.y=player.y-viewH/2;showScreen(null);setGameUI(true);updateHealth();startWind();return;}}catch(e){}
    notify('NO SAVED JOURNEY YET');
  };
  $('settings-button').onclick=()=>showScreen('settings-panel');
  $('back-to-menu').onclick=()=>showScreen('main-menu'); $('close-settings').onclick=()=>showScreen('main-menu');
  $('start-survival').onclick=()=>{player.character=selected;beginGame();startWind();};
  $('pause-button').onclick=()=>togglePause(); $('resume-game').onclick=()=>togglePause(false);
  $('inventory-button').onclick=()=>{if(!started||paused)return;paused=true;showScreen('inventory-panel');setGameUI(false);};
  $('close-inventory').onclick=()=>{if(!started)return;paused=false;showScreen(null);setGameUI(true);};
  $('return-menu').onclick=()=>{started=false;paused=false;setGameUI(false);showScreen('main-menu');};
  $('quit-button').onclick=()=>{try{window.close();}catch(e){}notify('YOU CAN CLOSE THIS TAB TO LEAVE');};
  $('door-prompt').onclick=toggleBuilding;
  $('interact-button').onclick=toggleBuilding;
  document.querySelectorAll('.character-card').forEach(card=>card.addEventListener('click',()=>{selected=card.dataset.character;document.querySelectorAll('.character-card').forEach(c=>{const on=c.dataset.character===selected;c.classList.toggle('selected',on);c.setAttribute('aria-pressed',String(on));});}));
  function togglePause(force){if(!started)return;paused=typeof force==='boolean'?force:!paused;showScreen(paused?'pause-panel':null);setGameUI(!paused);}
  function flip(button, enabled){button.classList.toggle('on',enabled);button.setAttribute('aria-pressed',String(enabled));button.querySelector('span').textContent=enabled?'ON':'OFF';}
  function directionHeld(direction){return [...keys].some(key=>directionForKey[key]===direction)||heldTouch.has(direction);}
  function recordDirectionTap(direction){const now=performance.now(),last=lastDirectionTap[direction];if(last!==undefined&&now-last<=doubleTapWindow)sprintDirection=direction;lastDirectionTap[direction]=now;}
  function clearSprintIfReleased(){if(sprintDirection&&!directionHeld(sprintDirection))sprintDirection=null;}
  $('audio-toggle').onclick=()=>{audioEnabled=!audioEnabled;flip($('audio-toggle'),audioEnabled);if(!audioEnabled&&audioCtx)windGain.gain.setTargetAtTime(0,audioCtx.currentTime,.25);else if(audioEnabled)startWind();};
  $('touch-toggle').onclick=()=>{touchEnabled=!touchEnabled;flip($('touch-toggle'),touchEnabled);setGameUI(started&&!paused);};
  window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();if(!e.repeat&&directionForKey[k])recordDirectionTap(directionForKey[k]);keys.add(k);if(k==='escape'||k==='p'){if(started)togglePause();}if(k==='e'&&!e.repeat&&started&&!paused)toggleBuilding();});
  window.addEventListener('keyup',e=>{keys.delete(e.key.toLowerCase());clearSprintIfReleased();});
  window.addEventListener('blur',()=>{keys.clear();heldTouch.clear();sprintDirection=null;document.querySelectorAll('.dpad.pressed').forEach(button=>button.classList.remove('pressed'));});
  document.querySelectorAll('.dpad[data-dir]').forEach(button=>{
    const down=e=>{e.preventDefault();const direction=button.dataset.dir;if(!heldTouch.has(direction))recordDirectionTap(direction);heldTouch.add(direction);button.classList.add('pressed');button.setPointerCapture?.(e.pointerId);};
    const up=e=>{e.preventDefault();heldTouch.delete(button.dataset.dir);button.classList.remove('pressed');clearSprintIfReleased();};
    button.addEventListener('pointerdown',down);button.addEventListener('pointerup',up);button.addEventListener('pointercancel',up);button.addEventListener('lostpointercapture',up);
  });

  function startWind(){if(!audioEnabled||audioCtx)return;try{audioCtx=new (window.AudioContext||window.webkitAudioContext)();const buffer=audioCtx.createBuffer(1,audioCtx.sampleRate*2,audioCtx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.12;const source=audioCtx.createBufferSource();source.buffer=buffer;source.loop=true;const filter=audioCtx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=320;windGain=audioCtx.createGain();windGain.gain.value=.035;source.connect(filter).connect(windGain).connect(audioCtx.destination);source.start();}catch(e){audioCtx=null;}}

  function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h);}
  function poly(points,color){ctx.beginPath();ctx.moveTo(Math.round(points[0][0]),Math.round(points[0][1]));for(let i=1;i<points.length;i++)ctx.lineTo(Math.round(points[i][0]),Math.round(points[i][1]));ctx.closePath();ctx.fillStyle=color;ctx.fill();}
  function ellipse(x,y,w,h,color){ctx.beginPath();ctx.ellipse(Math.round(x),Math.round(y),w,h,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
  function drawTerrain(camX,camY){
    rect(0,0,viewW,viewH,'#3f5540');
    const left=Math.floor(camX/32)-1, top=Math.floor(camY/32)-1, right=Math.ceil((camX+viewW)/32)+1,bottom=Math.ceil((camY+viewH)/32)+1;
    for(let ty=top;ty<bottom;ty++)for(let tx=left;tx<right;tx++){
      const x=tx*32-camX,y=ty*32-camY;let hash=(tx*73856093^ty*19349663)>>>0;
      const road=Math.abs(ty*32+16-650)<30 || Math.abs(tx*32+16-1050)<27;
      if(road){rect(x,y,32,32,'#7f7658');rect(x+2,y+2,28,28,'#9a8a63');rect(x+3,y+29,26,2,'#68604b');for(let i=0;i<3;i++){const px=(hash>>(i*7))%27,py=(hash>>(i*5+4))%25;rect(x+px,y+py,2+(hash+i)%3,1,'#b09a69');}}
      else{const base=['#405943','#465f48','#4a624a','#3d5540'][hash%4];rect(x,y,32,32,base);for(let j=0;j<4;j++){let px=(hash>>(j*5)%28),py=(hash>>(j*4+8)%27);ellipse(x+px+1,y+py+1,2,1,j%2?'#718358':'#36503a');}if(hash%9===0)poly([[x+11,y+10],[x+16,y+10],[x+15,y+12],[x+11,y+12]],'#a4a66a');if(hash%13===0){ellipse(x+21,y+21,2,2,'#ca7653');rect(x+21,y+19,1,1,'#dfb96d');}}
    }
    // worn central road verge and lane marks
    rect(0,617-camY,viewW,3,'#9a8159');rect(0,680-camY,viewW,3,'#5e6047');rect(1020-camX,0,3,viewH,'#9b8157');
    for(const r of rubble){if(r.x<camX-10||r.x>camX+viewW+10||r.y<camY-10||r.y>camY+viewH+10)continue;const x=r.x-camX,y=r.y-camY;rect(x,y,r.s,r.s,['#a89a70','#59634a','#b47752','#c1aa78'][r.c]);}
  }
  function drawTree(t,camX,camY){const x=Math.round(t.x-camX),y=Math.round(t.y-camY),r=t.r;const palettes=[['#20382d','#365943','#557b4a','#7e9a5a'],['#263c30','#41634a','#668850','#91a56a'],['#2b4033','#4b694f','#71915a','#9aa96a']][t.tone];
    ellipse(x+r*.12,y+r*.34,r*.95,3,'#29392f');ellipse(x-r*.12,y+r*.38,r*.62,2,'#35473a');
    rect(x-5,y+4,10,11,'#5b4b35');rect(x-8,y+9,16,4,'#30412f');poly([[x-5,y+8],[x-8,y+15],[x-3,y+13],[x+1,y+8]],'#493e30');
    ellipse(x,y-r*.18,r*.96,r*.82,palettes[0]);ellipse(x-r*.16,y-r*.42,r*.68,r*.58,palettes[1]);ellipse(x+r*.18,y-r*.34,r*.62,r*.54,palettes[1]);ellipse(x-r*.05,y-r*.58,r*.72,r*.48,palettes[2]);
    ellipse(x-r*.34,y-r*.18,5,4,palettes[3]);ellipse(x+r*.28,y-r*.52,6,4,palettes[3]);ellipse(x+r*.06,y-r*.16,5,3,palettes[2]);
    if(t.seed>.5)ellipse(x-r*.42,y+r*.01,3,2,'#8b9d61');if(t.seed>.73)ellipse(x+r*.38,y-r*.12,3,2,'#294331');
  }
  function drawInterior(b,camX,camY){const x=Math.round(b.ix-camX),y=Math.round(b.iy-camY),w=b.iw,h=b.ih;
    rect(x,y,w,h,'#282d27');rect(x+10,y+10,w-20,h-20,'#5f604d');
    rect(x+14,y+14,w-28,8,'#7b755b');rect(x+14,y+h-20,w-28,8,'#45483b');
    rect(x+14,y+22,7,h-42,'#44483d');rect(x+w-21,y+22,7,h-42,'#44483d');
    // wider floorboards
    for(let py=y+28;py<y+h-22;py+=20){rect(x+21,py,w-42,2,'#6b6852');rect(x+21,py+8,w-42,1,'#4f503f');}
    // window, table, chairs, cabinet, and door
    rect(x+32,y+32,44,28,'#343b34');rect(x+35,y+35,38,22,'#718176');rect(x+53,y+35,3,22,'#41483f');rect(x+35,y+46,38,3,'#41483f');
    rect(x+w-82,y+38,50,24,'#4b4033');rect(x+w-76,y+44,38,12,'#75684f');rect(x+w-70,y+37,4,7,'#b29b69');
    rect(x+w/2-42,y+h/2-18,84,36,'#6c5138');rect(x+w/2-37,y+h/2-13,74,26,'#80603e');rect(x+w/2-31,y+h/2-7,62,4,'#9a7952');
    rect(x+w/2-52,y+h/2-12,12,30,'#4c4032');rect(x+w/2+40,y+h/2-12,12,30,'#4c4032');
    rect(x+w/2-11,y+h-38,22,29,'#292d28');rect(x+w/2-7,y+h-34,14,25,'#76583d');rect(x+w/2+5,y+h-23,3,3,'#cbb275');
    rect(x+w/2-18,y+h-9,36,6,'#9a8b69');
  }
  function drawBuilding(b,camX,camY){const x=Math.round(b.x-camX),y=Math.round(b.y-camY),{w,h}=b;
    ellipse(x+w*.58,y+h+9,w*.58,7,'#26352b');
    poly([[x+5,y+12],[x+w-4,y+12],[x+w+3,y+h-3],[x+10,y+h]],'#304137');
    rect(x+6,y+8,w-12,h-10,'#b2a27a');rect(x+10,y+13,w-20,h-20,b.type==='store'?'#7b7964':'#806f58');
    rect(x+4,y+4,w-8,12,'#8a8062');poly([[x,y+5],[x+18,y-5],[x+w-18,y-5],[x+w,y+5],[x+w-5,y+15],[x+5,y+15]],'#aaa07e');
    for(let px=12;px<w-12;px+=31){rect(x+px,y+12,24,17,px%62?'#746d55':'#81785b');rect(x+px+3,y+14,18,2,'#9a9070');rect(x+px+2,y+27,21,2,'#5f5a49');}
    for(let py=39;py<h-15;py+=29){rect(x+10,y+py,w-20,2,'#665e49');rect(x+12,y+py+3,w-24,1,'#998967');}
    const count=Math.floor(w/62);for(let i=0;i<count;i++){const wx=x+24+i*57;ellipse(wx+8,y+43,12,12,'#313934');rect(wx,y+34,18,21,'#39463e');rect(wx+2,y+36,14,17,'#87988a');rect(wx+8,y+36,2,17,'#4d5d51');rect(wx+2,y+44,14,2,'#4d5d51');rect(wx-2,y+31,22,3,'#b9aa80');}
    const dx=x+w/2-10;rect(dx,y+h-34,20,27,'#34392f');rect(dx+3,y+h-31,14,24,'#715940');rect(dx+14,y+h-20,2,3,'#dac27e');poly([[dx-7,y+h-7],[dx+27,y+h-7],[dx+31,y+h-2],[dx-11,y+h-2]],'#a1926e');
    if(b.type==='store'){rect(x+w-48,y+h-22,36,10,'#504735');rect(x+w-45,y+h-19,30,5,'#b77a50');rect(x+w-40,y+h-17,4,2,'#e1bd7b');}
    rect(x+14,y+72,23,4,'#976e48');rect(x+17,y+76,18,3,'#aa804e');rect(x+w-29,y+63,7,4,'#bbaa80');
  }
  function drawCar(car,camX,camY){ctx.save();ctx.translate(Math.round(car.x-camX),Math.round(car.y-camY));if(car.angle)ctx.rotate(Math.PI/2);ctx.scale(1.65,1.65);
    ellipse(2,2,24,11,'#26372c');poly([[-20,-7],[16,-8],[23,-3],[21,7],[14,10],[-18,8],[-24,3]],'#29362e');
    poly([[-19,-7],[13,-8],[20,-4],[18,6],[12,9],[-17,8],[-21,3]],car.color);poly([[-16,-6],[10,-7],[15,-3],[13,5],[8,7],[-14,7],[-18,2]],car.rust);
    poly([[-11,-5],[7,-5],[11,-2],[9,4],[5,6],[-9,5],[-13,2]],car.color);poly([[-7,-5],[7,-5],[8,-2],[7,4],[3,5],[-6,4],[-9,2]],'#52665b');
    rect(-16,-8,7,3,'#243027');rect(9,-8,7,3,'#243027');rect(-16,5,7,3,'#243027');rect(9,5,7,3,'#243027');
    rect(-21,-4,3,3,'#d5c184');rect(-21,3,3,2,'#98634a');rect(18,-4,3,3,'#b76a4d');rect(18,3,3,2,'#d3b479');ellipse(-2,-2,3,2,'#9b7955');ellipse(6,3,3,2,'#a56543');ellipse(-12,0,3,2,'#b0794e');ctx.restore();
  }
  function drawPlayer(x,y,time){
    const walk=player.moving?Math.sin(time*12):0;
    const stride=Math.round(walk*3);
    const bob=player.moving?Math.abs(Math.round(walk)):0;
    const pants=player.character==='female'?'#454b43':'#4a4b40';
    const jacket=player.character==='female'?'#8f5b49':'#526b55';
    const jacketLight=player.character==='female'?'#a56b53':'#698364';
    const hair=player.character==='female'?'#382d27':'#433a2b';
    const hairShade=player.character==='female'?'#493228':'#594732';
    const skin='#c49a70';

    // Softer, layered ground shadow keeps the pixel silhouette readable.
    ellipse(x,y+10,10,4,'#2a3a30');ellipse(x,y+12,7,2,'#35473a');

    if(player.facing==='up'){
      // Back view: backpack, head silhouette, and alternating rear legs.
      rect(x-7,y+2+stride,5,7,'#302f2a');rect(x+2,y+2-stride,5,7,'#302f2a');
      rect(x-6,y-2+stride,4,7,pants);rect(x+2,y-2-stride,4,7,pants);
      rect(x-9,y-12+bob,5,12,'#74543a');rect(x-8,y-11+bob,3,8,'#98714a');
      rect(x-7,y-14+bob,14,16,jacket);rect(x-5,y-12+bob,10,3,jacketLight);rect(x-1,y-10+bob,2,10,'#c2a876');
      rect(x-9,y-11+bob,3,8,jacket);rect(x+6,y-11+bob,3,8,jacket);
      rect(x-3,y-17+bob,6,4,skin);
      rect(x-6,y-25+bob,12,10,hair);rect(x-7,y-26+bob,14,5,hairShade);
      rect(x-5,y-22+bob,10,3,hair);
      if(player.character==='female'){rect(x-7,y-22+bob,3,9,hair);rect(x+4,y-22+bob,3,9,hair);}
    }else if(player.facing==='left'||player.facing==='right'){
      const west=player.facing==='left';
      const legFar=west?stride:-stride;
      const legNear=west?-stride:stride;
      // Side profile: mirrored torso and narrow profile in exactly the facing direction.
      rect(x-6,y+2+legFar,5,7,'#302f2a');rect(x+1,y+2+legNear,5,7,'#302f2a');
      rect(x-5,y-2+legFar,4,7,pants);rect(x+1,y-2+legNear,4,7,pants);
      rect(x-7,y-14+bob,14,16,jacket);rect(x-5,y-12+bob,10,3,jacketLight);rect(x-1,y-10+bob,2,10,'#c2a876');
      rect(west?x+6:x-9,y-11+bob,3,8,jacket);
      rect(x-3,y-17+bob,6,4,skin);
      if(west){
        rect(x-8,y-25+bob,10,10,skin);rect(x-9,y-26+bob,12,5,hairShade);rect(x-8,y-23+bob,3,8,hair);rect(x-6,y-21+bob,8,2,skin);
        rect(x-7,y-19+bob,2,1,'#292a24');rect(x-10,y-17+bob,3,1,'#9b674d');
        if(player.character==='female')rect(x-9,y-22+bob,3,10,hair);
      }else{
        rect(x-2,y-25+bob,10,10,skin);rect(x-3,y-26+bob,12,5,hairShade);rect(x+5,y-23+bob,3,8,hair);rect(x-2,y-21+bob,8,2,skin);
        rect(x+5,y-19+bob,2,1,'#292a24');rect(x+7,y-17+bob,3,1,'#9b674d');
        if(player.character==='female')rect(x+6,y-22+bob,3,10,hair);
      }
    }else{
      // Front view remains the familiar base pose.
      rect(x-7,y+2+stride,5,7,'#302f2a');rect(x+2,y+2-stride,5,7,'#302f2a');
      rect(x-6,y-2+stride,4,7,pants);rect(x+2,y-2-stride,4,7,pants);
      rect(x-9,y-12+bob,5,12,'#74543a');rect(x-8,y-11+bob,3,8,'#98714a');
      rect(x-7,y-14+bob,14,16,jacket);rect(x-5,y-12+bob,10,3,jacketLight);rect(x-1,y-10+bob,2,10,'#c2a876');
      rect(x-9,y-11+bob,3,8,jacket);rect(x+6,y-11+bob,3,8,jacket);
      rect(x-3,y-17+bob,6,4,skin);rect(x-6,y-25+bob,12,10,skin);
      rect(x-7,y-26+bob,14,5,hair);rect(x-6,y-22+bob,12,3,hairShade);
      if(player.character==='female'){rect(x-7,y-22+bob,3,7,hair);rect(x+4,y-22+bob,3,7,hair);}
      rect(x-4,y-20+bob,2,1,'#292a24');rect(x+2,y-20+bob,2,1,'#292a24');rect(x-2,y-17+bob,4,1,'#9b674d');
    }
  }

  function collides(x,y){const radius=7;
    if(interiorBuilding){
      const b=interiorBuilding, left=b.ix+21, right=b.ix+b.iw-21, top=b.iy+24, bottom=b.iy+b.ih-21;
      if(x-radius<left||x+radius>right||y-radius<top||y+radius>bottom)return true;
      return false;
    }
    if(x<18||y<18||x>1982||y>1582)return true;
    for(const b of buildings){if(x+radius>b.x+5&&x-radius<b.x+b.w-5&&y+radius>b.y+8&&y-radius<b.y+b.h-5)return true;}
    for(const t of trees){const dx=x-t.x,dy=y-t.y;if(dx*dx+dy*dy<(t.r*.72+radius)*(t.r*.72+radius))return true;}
    for(const c of cars){const dx=x-c.x,dy=y-c.y;if(Math.abs(dx)<(c.angle?15:36)+radius&&Math.abs(dy)<(c.angle?36:15)+radius)return true;}
    return false;
  }
  function update(dt,time){if(!started||paused)return;let dx=0,dy=0;if(keys.has('w')||keys.has('arrowup')||heldTouch.has('up'))dy--;if(keys.has('s')||keys.has('arrowdown')||heldTouch.has('down'))dy++;if(keys.has('a')||keys.has('arrowleft')||heldTouch.has('left'))dx--;if(keys.has('d')||keys.has('arrowright')||heldTouch.has('right'))dx++;
    const len=Math.hypot(dx,dy);player.moving=len>0;if(len){dx/=len;dy/=len;const facing=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down');if(sprintDirection&&facing!==sprintDirection)sprintDirection=null;const sprinting=sprintDirection===facing;const speed=player.speed*(sprinting?1.75:1);const nx=player.x+dx*speed*dt,ny=player.y+dy*speed*dt;if(!collides(nx,player.y))player.x=nx;if(!collides(player.x,ny))player.y=ny;player.walk+=dt*(sprinting?1.65:1);player.facing=facing;saveJourney();}
    const tx=player.x-viewW/2,ty=player.y-viewH/2;camera.x+=(tx-camera.x)*Math.min(1,dt*4);camera.y+=(ty-camera.y)*Math.min(1,dt*4);
    if(interiorBuilding){const b=interiorBuilding;camera.x=Math.max(0,Math.min(2000-viewW,b.x+b.w/2-viewW/2));camera.y=Math.max(0,Math.min(1600-viewH,b.y+b.h/2-viewH/2));}
    else{camera.x=Math.max(0,Math.min(2000-viewW,camera.x));camera.y=Math.max(0,Math.min(1600-viewH,camera.y));}
    updateDoorPrompt();
  }
  function render(time){ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#283c2d';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.setTransform(scale,0,0,scale,0,0);
    const cx=started?camera.x:760,cy=started?camera.y:470;
    drawTerrain(cx,cy);
    const things=[];
    if(interiorBuilding){drawInterior(interiorBuilding,cx,cy);if(started)things.push({y:player.y,draw:()=>drawPlayer(Math.round(player.x-cx),Math.round(player.y-cy),player.walk)});}
    else{trees.forEach(t=>things.push({y:t.y,draw:()=>drawTree(t,cx,cy)}));buildings.forEach(b=>things.push({y:b.y+b.h,draw:()=>drawBuilding(b,cx,cy)}));cars.forEach(c=>things.push({y:c.y+12,draw:()=>drawCar(c,cx,cy)}));if(started)things.push({y:player.y,draw:()=>drawPlayer(Math.round(player.x-cx),Math.round(player.y-cy),player.walk)});else things.push({y:690,draw:()=>drawPlayer(Math.round(1030-cx),Math.round(690-cy),time*.35)});}
    things.sort((a,b)=>a.y-b.y);for(const thing of things){if(thing.y<cy-100||thing.y>cy+viewH+100)continue;thing.draw();}
    // warm atmospheric haze, cool edge shade and stronger corner depth
    const haze=ctx.createLinearGradient(0,0,0,viewH);haze.addColorStop(0,'rgba(173,183,120,.10)');haze.addColorStop(.55,'rgba(91,112,74,.02)');haze.addColorStop(1,'rgba(20,31,25,.12)');ctx.fillStyle=haze;ctx.fillRect(0,0,viewW,viewH);
    const grad=ctx.createRadialGradient(viewW*.5,viewH*.45,viewH*.15,viewW*.5,viewH*.45,Math.max(viewW,viewH)*.75);grad.addColorStop(0,'rgba(20,25,17,0)');grad.addColorStop(.72,'rgba(12,18,15,.07)');grad.addColorStop(1,'rgba(8,16,12,.32)');ctx.fillStyle=grad;ctx.fillRect(0,0,viewW,viewH);
  }
  let previous=performance.now();function frame(now){const dt=Math.min(.04,(now-previous)/1000);previous=now;update(dt,now/1000);render(now/1000);requestAnimationFrame(frame);}requestAnimationFrame(frame);

  // Draw crisp preview portraits using the same readable survivor palette.
  document.querySelectorAll('.portrait canvas').forEach((c)=>{const p=c.getContext('2d');p.imageSmoothingEnabled=false;p.fillStyle='#202e25';p.fillRect(0,0,64,88);for(let i=0;i<9;i++){p.fillStyle=i%2?'#304432':'#27392b';p.fillRect(i*9,0,3,88);}p.fillStyle='#17251d';p.fillRect(9,65,46,16);p.fillStyle='#75553b';p.fillRect(10,27,8,35);p.fillStyle=c.parentElement.classList.contains('female-portrait')?'#8f5b49':'#526b55';p.fillRect(20,37,25,29);p.fillRect(16,40,7,20);p.fillRect(43,40,7,20);p.fillStyle='#4b4c40';p.fillRect(22,64,8,15);p.fillRect(35,64,8,15);p.fillStyle='#c49a70';p.fillRect(25,18,17,20);p.fillStyle=c.parentElement.classList.contains('female-portrait')?'#382d27':'#433a2b';p.fillRect(23,16,21,8);p.fillRect(24,22,4,12);p.fillRect(40,22,4,12);p.fillStyle='#292a24';p.fillRect(28,27,3,2);p.fillRect(36,27,3,2);p.fillStyle='#b8a574';p.fillRect(30,40,4,23);p.fillStyle='#c8d58a';p.fillRect(28,52,8,2);});
})();
