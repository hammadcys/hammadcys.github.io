const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)');

// ── HERO: messages flow through the model, or through the backup when it is off ──
const flow = $('flow'), canvas = flow.querySelector('canvas'), ctx = canvas.getContext('2d');
const MODEL_X = 0.45, CHECK_X = 0.71;
let W, H, offline = false, visible = true, last = 0, sent = 0;

const step = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const count = innerWidth < 860 ? 260 : 620;
const bits = Array.from({ length: count }, () => ({
  x: Math.random(), speed: 0.07 + Math.random() * 0.06, route: -1,
  lane: (Math.random() + Math.random() + Math.random()) / 1.5 - 1, // clustered around 0
}));

// route -1 is the model's path (up), +1 the backup's (down)
function yAt(x, lane, route) {
  const split = step(0.14, 0.38, x) * (1 - step(0.53, CHECK_X, x));
  const spread = 0.3 - 0.21 * step(0, 0.36, x) - 0.045 * step(0.5, CHECK_X, x) + 0.27 * step(CHECK_X, 1, x);
  return H * (0.5 + route * split * (W < 860 ? 0.35 : 0.26) + lane * spread);
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.lineWidth = 1;
  for (const route of [-1, 1]) {
    ctx.strokeStyle = (route > 0) === offline ? (offline ? '#ffb65730' : '#9fe8cf2b') : '#9fc4c616';
    ctx.beginPath();
    for (let lane = -1; lane <= 1; lane += 0.125)
      for (let x = 0; x <= 1.01; x += 0.02) ctx[x ? 'lineTo' : 'moveTo'](x * W, yAt(x, lane, route));
    ctx.stroke();
  }
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (const backup of [false, true]) {
    ctx.strokeStyle = backup ? '#ffb657' : '#9fe8cf';
    ctx.beginPath();
    for (const b of bits) {
      if (b.route > 0 !== backup) continue;
      const tail = b.x - b.speed * 0.13;
      ctx.moveTo(tail * W, yAt(tail, b.lane, b.route));
      ctx.lineTo(b.x * W, yAt(b.x, b.lane, b.route));
    }
    ctx.stroke();
  }
}

function tick(now) {
  if (!visible || still.matches) { last = 0; return; }
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  for (const b of bits) {
    b.x += b.speed * dt;
    if (b.x > 1) { b.x -= 1; b.route = offline ? 1 : -1; sent++; }
    // anything that has not cleared the model yet is rerouted mid-flight
    if (b.x < MODEL_X) b.route += ((offline ? 1 : -1) - b.route) * Math.min(1, dt * 5);
    else b.route += (Math.sign(b.route) - b.route) * Math.min(1, dt * 5);
  }
  $('sent').textContent = sent.toLocaleString('en');
  draw();
  requestAnimationFrame(tick);
}
const start = () => { if (!last && visible && !still.matches) requestAnimationFrame(tick); };

new ResizeObserver(() => {
  const dpr = Math.min(2, devicePixelRatio);
  W = flow.clientWidth; H = flow.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}).observe(flow);
new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(flow);
still.addEventListener('change', start);

$('modelSwitch').addEventListener('click', () => {
  offline = !offline;
  flow.classList.toggle('offline', offline);
  $('modelSwitch').setAttribute('aria-pressed', offline);
  $('modelState').textContent = offline ? 'AI model is offline' : 'AI model is running';
  $('modelAction').textContent = offline ? 'Bring it back' : 'Take it offline';
  $('flowStatus').textContent = offline
    ? 'The model is offline. Messages now go through the rule-based backup. None are lost.'
    : 'The model is running again.';
  if (still.matches) { bits.forEach(b => b.route = offline ? 1 : -1); draw(); }
});

// ── VISIHEALTH: switch between scans ──
const picks = document.querySelectorAll('[data-case]');
picks.forEach(pick => pick.addEventListener('click', () => picks.forEach(p => {
  p.setAttribute('aria-pressed', p === pick);
  $('case-' + p.dataset.case).hidden = p !== pick;
})));

// ── ACCESSHIRE: the browser reads the reply aloud ──
const wave = document.querySelector('.wave'), voice = wave.parentElement;
for (let i = 0; i < 48; i++) {
  const bar = document.createElement('i');
  bar.style.setProperty('--h', 12 + 78 * Math.abs(Math.sin(i * 0.42) * Math.sin(i * 0.13 + 0.4)) + '%');
  bar.style.setProperty('--d', -(i * 0.37 % 1.4) + 's');
  wave.append(bar);
}
if ('speechSynthesis' in window) {
  $('speak').hidden = false;
  $('speak').addEventListener('click', () => {
    speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance($('reply').textContent);
    line.lang = 'en-US';
    line.onstart = () => voice.classList.add('speaking');
    line.onend = line.onerror = () => voice.classList.remove('speaking');
    speechSynthesis.speak(line);
  });
}

// ── CONTACT FORM ──
const form = $('contactForm'), statusEl = $('cfStatus');
form.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('cf-submit');
  btn.textContent = 'Sending…';
  btn.disabled = true;
  statusEl.textContent = '';
  try {
    const res = await fetch(form.action, { method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form) });
    if (res.ok) {
      statusEl.textContent = 'Message sent. I’ll get back to you.';
      form.reset();
    } else {
      const data = await res.json().catch(() => ({}));
      statusEl.textContent = data.errors?.map(x => x.message).join(', ') || 'That didn’t send. Try again, or email me directly.';
    }
  } catch {
    statusEl.textContent = 'No connection. Try again, or email me directly.';
  }
  btn.textContent = 'Send message';
  btn.disabled = false;
});
