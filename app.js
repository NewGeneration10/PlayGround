(() => {
  'use strict';

  const STORAGE_KEY = 'playground:v1';
  const $ = (sel) => document.querySelector(sel);
  const editors = { html: $('#html'), css: $('#css'), js: $('#js') };
  const preview = $('#preview');
  const logList = $('#console-log');
  const statusEl = $('#status');
  const autorun = $('#autorun');

  const EXAMPLES = {
    'Hello, PlayGround': {
      html: '<main>\n  <h1>Hello, PlayGround 👋</h1>\n  <p>Edit the HTML, CSS and JS tabs. The preview updates as you type.</p>\n  <button id="btn">Click me</button>\n  <p id="out"></p>\n</main>',
      css: 'body {\n  font-family: system-ui, sans-serif;\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  margin: 0;\n  background: linear-gradient(135deg, #fde68a, #f9a8d4);\n}\nmain { text-align: center; }\nbutton {\n  font-size: 1.1rem;\n  padding: .6em 1.2em;\n  border: 0;\n  border-radius: 999px;\n  background: #111;\n  color: #fff;\n  cursor: pointer;\n}',
      js: "let clicks = 0;\ndocument.getElementById('btn').addEventListener('click', () => {\n  clicks++;\n  document.getElementById('out').textContent = `Clicked ${clicks} time${clicks === 1 ? '' : 's'}`;\n  console.log('click', clicks);\n});"
    },
    'Bouncing balls (canvas)': {
      html: '<canvas id="c"></canvas>',
      css: 'html, body { margin: 0; height: 100%; background: #0b1020; overflow: hidden; }\ncanvas { display: block; }',
      js: "const c = document.getElementById('c');\nconst ctx = c.getContext('2d');\nconst resize = () => { c.width = innerWidth; c.height = innerHeight; };\naddEventListener('resize', resize); resize();\n\nconst balls = Array.from({ length: 40 }, () => ({\n  x: Math.random() * c.width, y: Math.random() * c.height,\n  vx: (Math.random() - .5) * 6, vy: (Math.random() - .5) * 6,\n  r: 6 + Math.random() * 18, h: Math.random() * 360\n}));\n\nc.addEventListener('click', (e) => balls.push({ x: e.clientX, y: e.clientY, vx: 4, vy: -4, r: 14, h: Math.random() * 360 }));\n\n(function frame() {\n  ctx.fillStyle = 'rgba(11,16,32,.25)';\n  ctx.fillRect(0, 0, c.width, c.height);\n  for (const b of balls) {\n    b.x += b.vx; b.y += b.vy;\n    if (b.x < b.r || b.x > c.width - b.r) b.vx *= -1;\n    if (b.y < b.r || b.y > c.height - b.r) b.vy *= -1;\n    ctx.beginPath();\n    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);\n    ctx.fillStyle = `hsl(${b.h} 90% 60%)`;\n    ctx.fill();\n  }\n  requestAnimationFrame(frame);\n})();\nconsole.log('Click to add a ball. Balls:', balls.length);"
    },
    'To-do list': {
      html: '<div class="app">\n  <h2>To-do</h2>\n  <form id="f"><input id="t" placeholder="Add a task…" autofocus><button>Add</button></form>\n  <ul id="list"></ul>\n</div>',
      css: 'body { font-family: system-ui, sans-serif; background: #f3f4f6; margin: 0; padding: 2rem; }\n.app { max-width: 420px; margin: auto; background: #fff; padding: 1.5rem; border-radius: 12px; box-shadow: 0 4px 20px #0001; }\nform { display: flex; gap: .5rem; }\ninput { flex: 1; padding: .5rem; border: 1px solid #ddd; border-radius: 6px; }\nbutton { padding: .5rem 1rem; border: 0; border-radius: 6px; background: #4f46e5; color: #fff; }\nul { list-style: none; padding: 0; }\nli { padding: .5rem; border-bottom: 1px solid #eee; cursor: pointer; }\nli.done { text-decoration: line-through; color: #999; }',
      js: "const list = document.getElementById('list');\ndocument.getElementById('f').addEventListener('submit', (e) => {\n  e.preventDefault();\n  const input = document.getElementById('t');\n  if (!input.value.trim()) return;\n  const li = document.createElement('li');\n  li.textContent = input.value;\n  li.onclick = () => li.classList.toggle('done');\n  list.append(li);\n  input.value = '';\n  console.log('Added task:', li.textContent);\n});"
    },
    'Console & errors demo': {
      html: '<p>Open the console panel below ↓</p>',
      css: 'body { font-family: system-ui, sans-serif; padding: 1rem; }',
      js: "console.log('A string', 42, { nested: { ok: true } }, [1, 2, 3]);\nconsole.info('Info message');\nconsole.warn('Careful!');\nconsole.error('Something went wrong');\nconsole.table && console.log(new Map([['a', 1]]));\nsetTimeout(() => { undefinedFunction(); }, 500);"
    },
    'Blank': { html: '', css: '', js: '' }
  };

  // ---------- Persistence & sharing ----------
  const toBase64 = (str) => btoa(String.fromCharCode(...new TextEncoder().encode(str)));
  const fromBase64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

  const getState = () => ({ html: editors.html.value, css: editors.css.value, js: editors.js.value });
  const setState = (s) => { for (const k of Object.keys(editors)) editors[k].value = s?.[k] ?? ''; };

  function loadInitial() {
    if (location.hash.startsWith('#code=')) {
      try { return JSON.parse(fromBase64(decodeURIComponent(location.hash.slice(6)))); } catch { toast('Could not read shared link'); }
    }
    try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)); if (saved) return saved; } catch {}
    return EXAMPLES['Hello, PlayGround'];
  }
  const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(getState())); } catch {} };

  // ---------- Building the preview document ----------
  let runId = 0;
  const bridge = (id) => `<script>(function(){
    var ID=${id};
    function fmt(v,d){d=d||0;try{
      if(v===null)return'null';if(v===undefined)return'undefined';
      if(typeof v==='string')return d?JSON.stringify(v):v;
      if(typeof v==='function')return'ƒ '+(v.name||'anonymous')+'()';
      if(v instanceof Error)return v.name+': '+v.message;
      if(typeof Node!=='undefined'&&v instanceof Node)return'<'+(v.nodeName||'node').toLowerCase()+'>';
      if(v instanceof Map)return'Map('+v.size+') '+JSON.stringify(Array.from(v.entries()));
      if(v instanceof Set)return'Set('+v.size+') '+JSON.stringify(Array.from(v));
      if(typeof v==='object'){var seen=new WeakSet();return JSON.stringify(v,function(k,x){if(typeof x==='object'&&x){if(seen.has(x))return'[Circular]';seen.add(x)}if(typeof x==='function')return'ƒ';if(x===undefined)return'undefined';return x},2)}
      return String(v)}catch(e){return String(v)}}
    function send(level,args){parent.postMessage({__pg:ID,level:level,text:Array.prototype.map.call(args,function(a){return fmt(a)}).join(' ')},'*')}
    ['log','info','warn','error','debug'].forEach(function(m){var o=console[m];console[m]=function(){send(m==='debug'?'log':m,arguments);o&&o.apply(console,arguments)}});
    window.addEventListener('error',function(e){send('error',[(e.error&&e.error.name?e.error.name+': '+e.error.message:e.message)+(e.lineno?'  (line '+e.lineno+')':'')])});
    window.addEventListener('unhandledrejection',function(e){send('error',['Unhandled promise rejection: '+fmt(e.reason)])});
    window.addEventListener('message',function(e){var d=e.data;if(!d||d.__pgEval!==ID)return;
      try{var r=(0,eval)(d.code);send('result',[fmt(r,1)])}catch(err){send('error',[err&&err.name?err.name+': '+err.message:String(err)])}});
  })();<\/script>`;

  const escapeScript = (s) => s.replace(/<\/script/gi, '<\\/script');

  function buildDoc(s, id) {
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${id != null ? bridge(id) : ''}<style>${s.css}</style></head><body>${s.html}<script>${escapeScript(s.js)}\n<\/script></body></html>`;
  }

  function run() {
    runId++;
    clearConsole();
    preview.srcdoc = buildDoc(getState(), runId);
    statusEl.textContent = 'ran ' + new Date().toLocaleTimeString();
    statusEl.classList.remove('error');
  }

  // ---------- Console ----------
  function addLog(level, text) {
    const li = document.createElement('li');
    li.className = level;
    li.textContent = (level === 'result' ? '← ' : level === 'input' ? '› ' : '') + text;
    logList.append(li);
    logList.scrollTop = logList.scrollHeight;
    if (level === 'error') { statusEl.textContent = 'error — see console'; statusEl.classList.add('error'); }
  }
  function clearConsole() { logList.textContent = ''; }

  window.addEventListener('message', (e) => {
    if (e.source !== preview.contentWindow) return;
    const d = e.data;
    if (d && d.__pg === runId) addLog(d.level, d.text);
  });

  const cmdHistory = []; let histIdx = 0;
  $('#console-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#console-cmd');
    const code = input.value.trim();
    if (!code) return;
    cmdHistory.push(code); histIdx = cmdHistory.length;
    addLog('input', code);
    preview.contentWindow?.postMessage({ __pgEval: runId, code }, '*');
    input.value = '';
  });
  $('#console-cmd').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' && histIdx > 0) { e.target.value = cmdHistory[--histIdx]; e.preventDefault(); }
    if (e.key === 'ArrowDown') { histIdx = Math.min(cmdHistory.length, histIdx + 1); e.target.value = cmdHistory[histIdx] ?? ''; e.preventDefault(); }
  });
  $('#clear-console').addEventListener('click', clearConsole);

  // ---------- Editors ----------
  let timer;
  for (const ed of Object.values(editors)) {
    ed.addEventListener('input', () => {
      save();
      if (autorun.checked) { clearTimeout(timer); timer = setTimeout(run, 450); }
    });
    ed.addEventListener('keydown', (e) => {
      if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const { selectionStart: a, selectionEnd: b, value } = ed;
        if (e.shiftKey) {
          const lineStart = value.lastIndexOf('\n', a - 1) + 1;
          if (value.startsWith('  ', lineStart)) {
            ed.setRangeText('', lineStart, lineStart + 2, 'preserve');
          }
        } else {
          ed.setRangeText('  ', a, b, 'end');
        }
        ed.dispatchEvent(new Event('input'));
      } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
        // keep indentation of the current line
        const { selectionStart: a, value } = ed;
        const lineStart = value.lastIndexOf('\n', a - 1) + 1;
        const indent = value.slice(lineStart).match(/^[ \t]*/)[0];
        if (indent) { e.preventDefault(); ed.setRangeText('\n' + indent, a, ed.selectionEnd, 'end'); ed.dispatchEvent(new Event('input')); }
      }
    });
  }

  function selectTab(lang) {
    document.querySelectorAll('.tab').forEach((t) => {
      const on = t.dataset.lang === lang;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on);
    });
    for (const [k, ed] of Object.entries(editors)) ed.classList.toggle('active', k === lang);
    editors[lang].focus();
  }
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => selectTab(t.dataset.lang)));

  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key === 'Enter') { e.preventDefault(); run(); }
    if (mod && e.key === 's') { e.preventDefault(); save(); toast('Saved in this browser'); }
    if (e.altKey && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); selectTab(['html', 'css', 'js'][e.key - 1]); }
  });

  // ---------- Toolbar ----------
  const exampleSelect = $('#examples');
  for (const name of Object.keys(EXAMPLES)) exampleSelect.add(new Option(name, name));
  exampleSelect.addEventListener('change', () => {
    const ex = EXAMPLES[exampleSelect.value];
    if (ex) { setState(ex); save(); run(); }
    exampleSelect.value = '';
  });

  $('#run').addEventListener('click', run);
  autorun.addEventListener('change', () => autorun.checked && run());

  $('#share').addEventListener('click', async () => {
    const url = location.href.split('#')[0] + '#code=' + encodeURIComponent(toBase64(JSON.stringify(getState())));
    window.history.replaceState(null, "", url);
    try { await navigator.clipboard.writeText(url); toast('Link copied to clipboard'); }
    catch { toast('Link is in the address bar'); }
  });

  $('#download').addEventListener('click', () => {
    const blob = new Blob([buildDoc(getState(), null)], { type: 'text/html' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'playground.html' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  $('#reset').addEventListener('click', () => {
    if (!confirm('Clear all three editors?')) return;
    setState(EXAMPLES.Blank); save(); run();
  });

  // ---------- Resizable split ----------
  const divider = $('#divider');
  const workspace = $('#workspace');
  const setSplit = (pct) => document.documentElement.style.setProperty('--split', Math.min(85, Math.max(15, pct)) + '%');
  divider.addEventListener('pointerdown', (e) => {
    divider.setPointerCapture(e.pointerId);
    divider.classList.add('dragging');
    preview.style.pointerEvents = 'none';
  });
  divider.addEventListener('pointermove', (e) => {
    if (!divider.hasPointerCapture(e.pointerId)) return;
    const r = workspace.getBoundingClientRect();
    setSplit(((e.clientX - r.left) / r.width) * 100);
  });
  const endDrag = () => { divider.classList.remove('dragging'); preview.style.pointerEvents = ''; };
  divider.addEventListener('pointerup', endDrag);
  divider.addEventListener('pointercancel', endDrag);
  divider.addEventListener('keydown', (e) => {
    const cur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--split')) || 50;
    if (e.key === 'ArrowLeft') setSplit(cur - 5);
    if (e.key === 'ArrowRight') setSplit(cur + 5);
  });

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
  }

  // ---------- Boot ----------
  setState(loadInitial());
  run();
})();
