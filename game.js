(() => {
  'use strict';
  const canvas = document.querySelector('#world');
  const ctx = canvas.getContext('2d', { alpha: false });
  const game = document.querySelector('#game');
  const joystick = document.querySelector('#joystick');
  const knob = document.querySelector('#joystickKnob');
  const characterPanel = document.querySelector('#characterPanel');
  const walkPanel = document.querySelector('#walkPanel');
  const toast = document.querySelector('#toast');
  const keys = new Set();
  const butterflies = Array.from({length: 9}, (_, i) => ({x: .13 + ((i * 0.173) % .76), y: .32 + ((i * .237) % .48), phase: i * 2.21, size: i % 3 === 0 ? 2 : 1}));
  const flowers = Array.from({length: 96}, (_, i) => ({x: ((i * 0.6180339887 + .13) % 1), y: ((i * .754877666 + .2) % 1), variant: i % 7}));
  let width = 1, height = 1, dpr = 1, last = 0, accumulator = 0, frame = 0;
  let active = false, selected = 'female', faceX = 0, faceY = 1, sound = false, audioContext;
  let joyX = 0, joyY = 0, joyPointer = null, toastTimer;
  const player = { x: .5, y: .565, vx: 0, vy: 0, walk: 0, moving: false, trail: [] };
  const color = { dirt: '#958368', shadow: '#62734e', deep: '#384a37', wood: '#786249', pale: '#eee1bd', flower: '#e3c17e', leaf: '#526b43' };
  let rand = 9231;
  function random(){ rand = (rand * 16807) % 2147483647; return (rand - 1) / 2147483646; }
  function resize(){ dpr = Math.min(window.devicePixelRatio || 1, 1.5); width = window.innerWidth; height = window.innerHeight; canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); canvas.style.width = width + 'px'; canvas.style.height = height + 'px'; }
  function path(points, fill, stroke, line=1){ ctx.beginPath(); ctx.moveTo(points[0][0],points[0][1]); for(let i=1;i<points.length;i++) ctx.lineTo(points[i][0],points[i][1]); ctx.closePath(); if(fill){ctx.fillStyle=fill;ctx.fill()} if(stroke){ctx.lineWidth=line;ctx.strokeStyle=stroke;ctx.stroke()} }
  function ell(x,y,rx,ry,fill){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()}
  function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.max(1,Math.round(w)),Math.max(1,Math.round(h)))}
  function world(){
    const sx=width/480, sy=height/300;
    rect(0,0,width,height,'#82936a');
    const grad=ctx.createLinearGradient(0,0,0,height);grad.addColorStop(0,'#71845f');grad.addColorStop(.47,'#89916b');grad.addColorStop(1,'#536a4e');rect(0,0,width,height,grad);
    const unit=Math.max(2,Math.min(sx,sy)*2.3);
    const darkSpots=[[.04,.31,.11,.18],[.94,.27,.12,.19],[.08,.79,.15,.22],[.95,.72,.14,.23],[.42,.3,.15,.1],[.67,.8,.18,.12]];
    for(const [x,y,rx,ry] of darkSpots)ell(x*width,y*height,rx*width,ry*height,'#52694735');
    // Winding, worn path that remains visually separate from the character's walkable clearing.
    ctx.beginPath();ctx.moveTo(width*1.02,height*.33);ctx.bezierCurveTo(width*.76,height*.39,width*.75,height*.52,width*.56,height*.54);ctx.bezierCurveTo(width*.32,height*.56,width*.35,height*.72,width*.12,height*.73);ctx.lineWidth=Math.max(39,width*.105);ctx.lineCap='round';ctx.strokeStyle='#756c51';ctx.stroke();ctx.lineWidth=Math.max(32,width*.084);ctx.strokeStyle='#a29370';ctx.stroke();
    ctx.beginPath();ctx.moveTo(width*1.02,height*.33);ctx.bezierCurveTo(width*.76,height*.39,width*.75,height*.52,width*.56,height*.54);ctx.bezierCurveTo(width*.32,height*.56,width*.35,height*.72,width*.12,height*.73);ctx.lineWidth=Math.max(1,sx*2);ctx.setLineDash([Math.max(2,sx*3),Math.max(4,sx*4)]);ctx.strokeStyle='#c6aa7780';ctx.stroke();ctx.setLineDash([]);
    // Layered, pixel-stepped edge foliage.
    const foliageCount=Math.max(100,Math.floor(width*height/2700));
    for(let i=0;i<foliageCount;i++){const x=random()*width,y=random()*height;const edge=Math.min(x/width,1-x/width,y/height,1-y/height);const pixelX=Math.round(unit*(1+random()*1.5)),pixelY=Math.max(1,Math.round(pixelX*.55));if(edge<.075){rect(x,y,pixelX*2,pixelY,['#526448','#465a3e','#60734a','#728158','#3e533b'][i%5]);if(i%5===0)rect(x+pixelX,y-pixelY,pixelX,pixelY,'#939467')}}
    // The clearing stones.
    for(const [x,y,r] of [[.23,.40,.012],[.76,.43,.014],[.83,.61,.01],[.31,.75,.013],[.62,.33,.008],[.19,.62,.008]]){ell(x*width,y*height,r*width,r*height,'#59604a');ell(x*width-2*sx,y*height-2*sy,r*width*.72,r*height*.57,'#afa083')}
    // Old campfire, warm coals, stones, and a few cut logs.
    const fx=.78*width,fy=.675*height,fs=Math.max(1,sx);
    for(let i=0;i<9;i++){const a=i*Math.PI*2/9;ell(fx+Math.cos(a)*11*fs,fy+Math.sin(a)*5*fs,3*fs,2*sy,i%2?'#878267':'#a99b76')}
    rect(fx-8*fs,fy-3*sy,14*fs,3*sy,'#614b36');rect(fx-7*fs,fy-4*sy,12*fs,2*sy,'#967051');rect(fx-4*fs,fy-7*sy,8*fs,4*sy,'#bc8f56');rect(fx-2*fs,fy-8*sy,4*fs,3*sy,'#dfbd78');
    // Old picnic blanket: genuinely colorful focal point without adding gameplay objects.
    const bx=.205*width,by=.445*height,bw=31*sx,bh=20*sy;path([[bx,by],[bx+bw,by-3*sy],[bx+bw+5*sx,by+bh],[bx+5*sx,by+bh+2*sy]],'#ae765d','#734f42',Math.max(1,sx));for(let i=1;i<5;i++)path([[bx+i*bw/5,by-i*.6*sy],[bx+i*bw/5+4*sx,by+bh+i*.2*sy]],null,'#dbb38580',Math.max(1,sx));
    rect(bx+12*sx,by+5*sy,7*sx,5*sy,'#d6bd87');rect(bx+14*sx,by+4*sy,3*sx,7*sy,'#eee1bf');
    // High-detail little flowers, stones, and grass marks across the playable ground.
    const lightColors=['#e9d39b','#d5ae9e','#f0e5c7','#cccd92','#d6bb80','#eccda6','#e5d7ab'];
    for(let i=0;i<flowers.length;i++){const f=flowers[i],x=f.x*width,y=f.y*height;if((x/width-.5)**2/ .095 +(y/height-.56)**2/.115>.85 && i%3!==0)continue;if(y/height<.34)continue;const px=Math.round(x/unit)*unit,py=Math.round(y/unit)*unit, s=Math.max(1,Math.round(unit*.38));rect(px,py,s,2*s,color.leaf);rect(px-s,py+s,s*2,s,'#77845a');if(i%5===0){rect(px+s,py-s,s,s,'#cb9864')}else{rect(px-s,py-s,s,s,lightColors[f.variant]);rect(px+s,py-s,s,s,lightColors[f.variant]);rect(px,py-s*2,s,s,lightColors[f.variant]);rect(px,py-s,s,s,color.flower)}}
    // Scattered atmospheric pinprick pollen.
    for(let i=0;i<32;i++){const x=((i*157+29)%997)/997*width,y=((i*231+91)%991)/991*height;if(i%3===0){rect(x,y,Math.max(1,sx),Math.max(1,sy),'#f5dfae66')}}
    // Unintrusive perimeter landmark labels.
    ctx.save();ctx.font=`${Math.max(8,Math.min(10,width*.011))}px monospace`;ctx.letterSpacing='2px';ctx.fillStyle='#f4edd0b0';ctx.textAlign='center';ctx.shadowColor='#31432c99';ctx.shadowBlur=6;ctx.fillText('A PLACE TO CATCH YOUR BREATH',width*.49,height*.417);ctx.restore();
  }
  function drawPlayer(dt){
    const unit=Math.max(1,Math.round(Math.min(width/480,height/300)*1.3)),s=Math.max(2,Math.round(unit*1.45)),x=Math.round(player.x*width/unit)*unit,y=Math.round(player.y*height/unit)*unit, moving=player.moving, step=moving?Math.sin(player.walk*10):0, bounce=moving?Math.abs(Math.sin(player.walk*10))*1.5*s:0;
    // Distinct pixel-footstep prints that gently fade.
    for(const mark of player.trail){mark.life-=dt;if(mark.life>0){ell(mark.x*width,mark.y*height,3*s,1.5*s,`rgba(68,57,44,${Math.max(0,mark.life/.65)*.27})`)}}
    player.trail=player.trail.filter(m=>m.life>0);
    ell(x,y+8*s,9*s,3.5*s,'#26332263');
    const bob=y-bounce, leg=step*2*s;
    // Character silhouette and outfit are kept on a logical pixel grid.
    rect(x-5*s,bob+10*s,4*s,6*s,'#d2c5a4');rect(x+1*s,bob+10*s,4*s,6*s,'#c9b999');
    if(moving){rect(x-6*s+leg,bob+14*s,5*s,2*s,'#75664f');rect(x+1*s-leg,bob+14*s,5*s,2*s,'#75664f')}else{rect(x-6*s,bob+15*s,5*s,2*s,'#75664f');rect(x+1*s,bob+15*s,5*s,2*s,'#75664f')}
    const woman=selected==='female';
    rect(x-8*s,bob+3*s,16*s,10*s,woman?'#456e59':'#697047');
    rect(x-7*s,bob+5*s,14*s,5*s,woman?'#62836a':'#818052');
    rect(x-9*s,bob+5*s,3*s,8*s,woman?'#ddb58d':'#ce9e76');rect(x+6*s,bob+5*s,3*s,8*s,woman?'#ddb58d':'#ce9e76');
    rect(x-3*s,bob+5*s,2*s,3*s,'#e0cc98');rect(x+2*s,bob+5*s,2*s,3*s,'#e0cc98');
    // Feet-first, shadow-grounded directions for convincing top-down motion.
    if(faceY>0){rect(x-6*s,bob-5*s,12*s,10*s,woman?'#e3b78e':'#d7a77f');rect(x-7*s,bob-9*s,14*s,5*s,woman?'#352a29':'#413128');rect(x-5*s,bob-10*s,10*s,3*s,woman?'#503633':'#694a35');rect(x-4*s,bob-2*s,s,2*s,'#463633');rect(x+3*s,bob-2*s,s,2*s,'#463633');rect(x-2*s,bob+1*s,4*s,s,'#b77d68')}
    else if(faceY<0){rect(x-6*s,bob-4*s,12*s,8*s,woman?'#70493a':'#72523c');rect(x-7*s,bob-9*s,14*s,6*s,woman?'#392d2c':'#423329');rect(x+5*s,bob-3*s,3*s,8*s,woman?'#4c342e':'#533b2f')}
    else{rect(x-6*s,bob-6*s,12*s,10*s,woman?'#e1b48b':'#d7a780');rect(x+(faceX>0?4:-7)*s,bob-4*s,3*s,9*s,woman?'#442e2b':'#543d2e');rect(x+(faceX>0?3:-4)*s,bob-3*s,s,2*s,'#342e2a');rect(x-7*s,bob-9*s,14*s,5*s,woman?'#382c2a':'#413128');if(woman)rect(x-5*s,bob-10*s,9*s,3*s,'#543a35')}
    // Tiny cream-colored handmade backpack.
    rect(x+6*s,bob+4*s,3*s,5*s,'#b9a67b');rect(x+7*s,bob+5*s,s,2*s,'#e1d2a4');
    // Four delicate, restrained idle movement sparkle accents.
    if(!moving&&active){const alpha=.27+.19*Math.sin(frame*.045);ctx.fillStyle=`rgba(246,222,159,${alpha})`;ctx.font=`${Math.max(8,9*s)}px monospace`;ctx.textAlign='left';ctx.fillText('✳',x+12*s,y-13*s)}
  }
  function update(dt){let ix=joyX,iy=joyY;if(keys.has('ArrowLeft')||keys.has('a')||keys.has('A'))ix--;if(keys.has('ArrowRight')||keys.has('d')||keys.has('D'))ix++;if(keys.has('ArrowUp')||keys.has('w')||keys.has('W'))iy--;if(keys.has('ArrowDown')||keys.has('s')||keys.has('S'))iy++;const len=Math.hypot(ix,iy);if(len>1){ix/=len;iy/=len}player.moving=active&&Math.hypot(ix,iy)>.12;if(!active)player.moving=false;const response=Math.min(1,dt*12);const speed=width*.184;player.vx+=(ix*speed-player.vx)*response;player.vy+=(iy*speed-player.vy)*response;if(!player.moving){player.vx*=Math.max(0,1-dt*11);player.vy*=Math.max(0,1-dt*11)}if(player.moving){if(Math.abs(ix)>.13){faceX=Math.sign(ix);faceY=0}if(Math.abs(iy)>.13){faceY=Math.sign(iy);faceX=0}player.walk+=dt*7;const nx=player.x+player.vx*dt/width,ny=player.y+player.vy*dt/height, margin=.09;const cx=Math.max(margin,Math.min(1-margin,nx)),cy=Math.max(.345,Math.min(.91,ny));if(cx!==nx)player.vx=0;if(cy!==ny)player.vy=0;player.x=cx;player.y=cy;accumulator+=dt;if(accumulator>.18){accumulator=0;player.trail.push({x:player.x+(Math.random()-.5)*.018,y:player.y+.035,life:.65});if(player.trail.length>7)player.trail.shift()}}}
  function draw(timestamp){const dt=Math.min((timestamp-last)/1000||0,.05);last=timestamp;frame++;update(dt);ctx.setTransform(dpr,0,0,dpr,0,0);world();drawPlayer(dt);requestAnimationFrame(draw)}
  function notify(text){toast.textContent=text;toast.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('visible'),1900)}
  function selectCharacter(name){selected=name;document.querySelectorAll('.character-card').forEach(button=>{const chosen=button.dataset.character===name;button.classList.toggle('selected',chosen);button.setAttribute('aria-pressed',String(chosen))});if(active)notify(name==='female'?'Maya is on her way.':'Eli is on his way.')}
  document.querySelectorAll('.character-card').forEach(button=>{button.addEventListener('click',()=>selectCharacter(button.dataset.character))});
  function begin(){active=true;game.classList.add('playing');characterPanel.hidden=true;walkPanel.hidden=false;player.x=.5;player.y=.56;player.vx=0;player.vy=0;player.trail=[];notify(selected==='female'?'Maya steps into the morning.':'Eli steps into the morning.');playChime()}
  function change(){active=false;game.classList.remove('playing');walkPanel.hidden=true;characterPanel.hidden=false;player.vx=0;player.vy=0;joyX=0;joyY=0;knob.style.transform='translate(-50%,-50%)'}
  document.querySelector('#beginButton').addEventListener('click',begin);document.querySelector('#changeButton').addEventListener('click',change);
  function playChime(){if(!sound)return;try{audioContext??=new AudioContext();const o=audioContext.createOscillator(),g=audioContext.createGain();o.type='sine';o.frequency.setValueAtTime(659,audioContext.currentTime);o.frequency.exponentialRampToValueAtTime(784,audioContext.currentTime+.13);g.gain.setValueAtTime(.0001,audioContext.currentTime);g.gain.exponentialRampToValueAtTime(.045,audioContext.currentTime+.018);g.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+.38);o.connect(g);g.connect(audioContext.destination);o.start();o.stop(audioContext.currentTime+.4)}catch{}}
  document.querySelector('#soundButton').addEventListener('click',event=>{sound=!sound;event.currentTarget.style.color=sound?'#ebca87':'';event.currentTarget.setAttribute('aria-pressed',String(sound));if(sound)playChime();else notify('The morning gets a little quieter.')});
  function handleKey(event,down){if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','w','a','s','d','W','A','S','D'].includes(event.key)){if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(event.key))event.preventDefault();if(down)keys.add(event.key);else keys.delete(event.key)}}window.addEventListener('keydown',event=>handleKey(event,true),{passive:false});window.addEventListener('keyup',event=>handleKey(event,false));window.addEventListener('blur',()=>{keys.clear();joyX=0;joyY=0;});
  function moveJoystick(event){const box=joystick.querySelector('.joystick-ring').getBoundingClientRect();const centerX=box.left+box.width/2,centerY=box.top+box.height/2,radius=box.width*.34;let dx=(event.clientX-centerX)/radius,dy=(event.clientY-centerY)/radius;const len=Math.hypot(dx,dy);if(len>1){dx/=len;dy/=len}joyX=dx;joyY=dy;knob.style.transform=`translate(calc(-50% + ${dx*radius}px),calc(-50% + ${dy*radius}px))`}
  joystick.addEventListener('pointerdown',event=>{if(!active)return;event.preventDefault();joyPointer=event.pointerId;joystick.setPointerCapture(event.pointerId);moveJoystick(event)});joystick.addEventListener('pointermove',event=>{if(event.pointerId===joyPointer){event.preventDefault();moveJoystick(event)}});function stopJoystick(event){if(event.pointerId===joyPointer){joyPointer=null;joyX=0;joyY=0;knob.style.transform='translate(-50%,-50%)'}}joystick.addEventListener('pointerup',stopJoystick);joystick.addEventListener('pointercancel',stopJoystick);joystick.addEventListener('lostpointercapture',stopJoystick);
  // A changing, analog-style 08:42 clock provides life without presenting a false gameplay system.
  const clock=document.querySelector('#clock');function tickClock(){const mins=(42+Math.floor(performance.now()/3400))%60;const hours=(8+Math.floor((42+Math.floor(performance.now()/3400))/60))%12||12;clock.textContent=`${String(hours).padStart(2,'0')}:${String(mins).padStart(2,'0')} AM`}setInterval(tickClock,6000);
  window.addEventListener('resize',resize,{passive:true});resize();requestAnimationFrame(draw);
})();
