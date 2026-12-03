/* Mohammed Ismail — cinematic portfolio interactions (vanilla JS, no libraries) */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const body = document.body;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(pointer: fine)').matches;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  if (FINE) document.documentElement.classList.add('fine');

  const ptr = { x: innerWidth / 2, y: innerHeight / 2, on: false };
  addEventListener('pointermove', e => {
    ptr.x = e.clientX; ptr.y = e.clientY;
    if (e.pointerType === 'mouse') ptr.on = true;
  }, { passive: true });

  /* ================= Sound (synthesised, off by default) ================= */
  let actx = null, soundOn = false, userMuted = false, lastBlip = 0;
  const ensureCtx = () => {
    if (!actx) { const C = window.AudioContext || window.webkitAudioContext; if (C) actx = new C(); }
    if (actx && actx.state === 'suspended') actx.resume();
  };
  const blip = (freq = 600, dur = .06, type = 'sine', vol = .035) => {
    if (!soundOn || !actx) return;
    const now = performance.now(); if (now - lastBlip < 45) return; lastBlip = now;
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + .03);
  };
  const noise = (dur = .08, vol = .25, hp = 1200, force = false) => {
    if ((!soundOn && !force) || !actx) return;
    const len = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
    src.buffer = buf; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
    src.connect(f).connect(g).connect(actx.destination); src.start();
  };
  const shutter = () => { noise(.045, .35, 2200); setTimeout(() => noise(.07, .25, 900), 70); };
  const clack = () => noise(.05, .5, 500);

  const soundBtn = $('#sound');
  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn; userMuted = !soundOn; ensureCtx();
    soundBtn.setAttribute('aria-pressed', String(soundOn));
    $('.sound__label', soundBtn).textContent = soundOn ? 'Sound on' : 'Sound off';
    blip(880, .12, 'triangle', .05);
  });
  let lastHover = null;
  document.addEventListener('mouseover', e => {
    const el = e.target.closest('a, button, [data-cursor]');
    if (el && el !== lastHover) blip(520 + Math.random() * 380, .05, 'sine', .022);
    lastHover = el;
  });

  /* ================= Toast ================= */
  const toastEl = $('#toast'); let toastT = 0;
  const toast = msg => {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2400);
  };

  /* ================= Intro: film leader 3-2-1 ================= */
  const intro = $('#intro');
  let introDone = false;
  const afterIntro = [];
  const endIntro = () => {
    if (introDone) return; introDone = true;
    intro.classList.add('done');
    try { sessionStorage.setItem('mi-intro', '1'); } catch (e) {}
    setTimeout(() => { body.classList.add('loaded'); afterIntro.forEach(f => f()); }, 120);
  };
  let seen = /[?&]nointro\b/.test(location.search); try { seen = seen || !!sessionStorage.getItem('mi-intro'); } catch (e) {}
  if (REDUCED || seen) { intro.style.display = 'none'; endIntro(); }
  else {
    const num = $('#leaderNum'); let n = 3;
    const iv = setInterval(() => {
      n--;
      if (n > 0) { num.textContent = n; blip(440, .05, 'square', .02); }
      else { clearInterval(iv); intro.classList.add('show-presents'); setTimeout(endIntro, 1000); }
    }, 620);
    $('#skipIntro').addEventListener('click', () => { clearInterval(iv); endIntro(); });
  }

  /* ================= Viewfinder cursor ================= */
  const cur = $('#cursor'), curLabel = $('#cursorLabel');
  let cx = ptr.x, cy = ptr.y;
  if (FINE) {
    document.addEventListener('mouseover', e => {
      const t = e.target.closest('[data-cursor], a, button');
      cur.classList.toggle('hover', !!t);
      curLabel.textContent = t ? (t.dataset.cursor || (t.tagName === 'A' ? 'Open' : 'Click')) : '';
    });
    document.addEventListener('mousedown', () => cur.classList.add('down'));
    document.addEventListener('mouseup', () => cur.classList.remove('down'));
    document.documentElement.addEventListener('mouseleave', () => cur.classList.remove('on'));
    document.documentElement.addEventListener('mouseenter', () => cur.classList.add('on'));
  }

  /* ================= Header + lens logo ================= */
  const hdr = $('#hdr');
  const lens = $('.lens'), pupil = $('#pupil');
  const blinkLens = () => {
    lens.classList.add('blink');
    setTimeout(() => lens.classList.remove('blink'), 130);
    setTimeout(blinkLens, 2600 + Math.random() * 4000);
  };
  if (!REDUCED) setTimeout(blinkLens, 2500);
  const drawLens = () => {
    const r = lens.getBoundingClientRect();
    const lx = r.left + r.width / 2, ly = r.top + r.height / 2;
    const a = Math.atan2(ptr.y - ly, ptr.x - lx), d = Math.min(5.5, Math.hypot(ptr.x - lx, ptr.y - ly) / 36);
    pupil.setAttribute('transform', `translate(${(Math.cos(a) * d).toFixed(2)} ${(Math.sin(a) * d).toFixed(2)})`);
  };

  /* ================= Scene grades + HUD timeline ================= */
  const scenes = $$('.scene');
  const hudScene = $('#hudScene');
  // the scene under the middle of the screen sets the colour grade
  let curScene = null;
  const pickScene = () => {
    const mid = innerHeight / 2;
    const s = scenes.find(el => { const r = el.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
    if (!s || s === curScene) return;
    curScene = s;
    body.dataset.grade = s.dataset.grade;
    hudScene.textContent = s.dataset.scene;
  };
  addEventListener('scroll', pickScene, { passive: true });
  addEventListener('resize', pickScene);
  pickScene();

  const track = $('#hudTrack'), fill = $('#hudFill'), tc = $('#tc');
  const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const buildTicks = () => {
    $$('.tick', track).forEach(t => t.remove());
    const max = maxScroll();
    scenes.forEach(s => {
      const top = s.getBoundingClientRect().top + scrollY;
      const t = document.createElement('div');
      t.className = 'tick';
      t.style.left = (clamp(top / max, 0, 1) * 100) + '%';
      t.innerHTML = `<span>${s.dataset.scene}</span>`;
      t.addEventListener('click', e => { e.stopPropagation(); s.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' }); blip(660, .06); });
      track.appendChild(t);
    });
  };
  track.addEventListener('click', e => {
    const r = track.getBoundingClientRect();
    scrollTo({ top: ((e.clientX - r.left) / r.width) * maxScroll(), behavior: REDUCED ? 'auto' : 'smooth' });
  });
  const pad = n => String(Math.floor(n)).padStart(2, '0');
  const drawHud = () => {
    const p = clamp(scrollY / maxScroll(), 0, 1);
    fill.style.width = (p * 100) + '%';
    const secs = scrollY / 45;
    tc.textContent = `00:${pad(secs / 60)}:${pad(secs % 60)}:${pad((secs * 24) % 24)}`;
    hdr.classList.toggle('scrolled', scrollY > 40);
  };

  /* ================= Visibility flags (only animate what is on screen) ================= */
  const vis = new Map();
  const vio = new IntersectionObserver(es => es.forEach(en => vis.set(en.target, en.isIntersecting)), { rootMargin: '100px' });
  const hero = $('.hero'), trailer = $('#trailer'), flow = $('#flow'), subs = $('#subs');
  [hero, trailer, flow, subs, $('#strip')].forEach(el => vio.observe(el));

  /* ================= Reveal on scroll ================= */
  const rio = new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add('in'); rio.unobserve(en.target); }
  }), { threshold: .14 });
  $$('.reveal').forEach(el => rio.observe(el));

  /* ================= Hero: depth parallax, spotlight, camera flash ================= */
  let tmx = 0, tmy = 0, hmx = 0, hmy = 0;
  let tsx = innerWidth * .62, tsy = innerHeight * .42, hsx = tsx, hsy = tsy;
  hero.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = hero.getBoundingClientRect();
    tmx = ((e.clientX - r.left) / r.width - .5) * 2;
    tmy = ((e.clientY - r.top) / r.height - .5) * 2;
    tsx = e.clientX - r.left; tsy = e.clientY - r.top;
  });
  hero.addEventListener('pointerleave', () => { tmx = 0; tmy = 0; });
  if (!FINE && 'DeviceOrientationEvent' in window && typeof DeviceOrientationEvent.requestPermission !== 'function') {
    addEventListener('deviceorientation', e => {
      if (e.gamma == null) return;
      tmx = clamp(e.gamma / 22, -1, 1); tmy = clamp((e.beta - 40) / 22, -1, 1);
    }, { passive: true });
  }
  const drawHero = () => {
    hmx = lerp(hmx, tmx, .07); hmy = lerp(hmy, tmy, .07);
    hsx = lerp(hsx, tsx, .09); hsy = lerp(hsy, tsy, .09);
    hero.style.setProperty('--mx', hmx.toFixed(3));
    hero.style.setProperty('--my', hmy.toFixed(3));
    hero.style.setProperty('--sx', hsx.toFixed(0) + 'px');
    hero.style.setProperty('--sy', hsy.toFixed(0) + 'px');
  };
  /* ================= Bobblehead: the head wobbles on its spring ================= */
  const bobble = $('#bobble'), bHead = $('#bobbleHead'), bHit = $('#bobbleHit');
  let bAng = 0, bVel = 0, bY = 0, bVy = 0, bDrag = false, bDragX = 0, bLastX = 0, bLastT = 0, take = 1, flicks = 0;
  /* Bobblehead sounds: they play on a click or drag (that counts as permission to play audio),
     even with the header sound switched off, unless the visitor has muted sound themselves. */
  const BIG = () => FINE && innerWidth > 760;          // laptop/desktop: bigger head, bigger swings
  const bctx = (gesture) => {
    if (userMuted) return null;
    if (gesture) ensureCtx();
    return actx && actx.state === 'running' ? actx : (gesture ? actx : null);
  };
  const boing = (strength = 1) => {                     // cartoon spring "boi-oi-oing"
    const ctx = bctx(true); if (!ctx) return;
    const t = ctx.currentTime + .01, f0 = 120 + Math.random() * 70;
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator();
    const lg = ctx.createGain(), g = ctx.createGain(), g2 = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'triangle'; o2.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 3.4, t + .07); o.frequency.exponentialRampToValueAtTime(f0 * 1.4, t + .55);
    o2.frequency.setValueAtTime(f0 * 2, t); o2.frequency.exponentialRampToValueAtTime(f0 * 6.8, t + .07); o2.frequency.exponentialRampToValueAtTime(f0 * 2.8, t + .55);
    lfo.frequency.value = 16 + Math.random() * 5; lg.gain.value = f0 * .4;
    lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    lp.type = 'lowpass'; lp.frequency.value = 2400; g2.gain.value = .3;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12 * strength, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .62);
    o.connect(lp); o2.connect(g2).connect(lp); lp.connect(g).connect(ctx.destination);
    [o, o2, lfo].forEach(n => { n.start(t); n.stop(t + .66); });
  };
  const knock = () => {                                 // the finger hitting the head
    const ctx = bctx(true); if (!ctx) return;
    noise(.035, .5, 1600, true);
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(70, t + .09);
    g.gain.setValueAtTime(.28, t); g.gain.exponentialRampToValueAtTime(.0001, t + .12);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .14);
  };
  const twang = () => {                                 // a pulled spring let go
    const ctx = bctx(true); if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(70, t + .9);
    lfo.frequency.value = 26; lg.gain.value = 22; lfo.connect(lg).connect(o.frequency);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.09, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .95);
    o.connect(lp).connect(g).connect(ctx.destination); [o, lfo].forEach(n => { n.start(t); n.stop(t + 1); });
  };
  let lastSqueak = 0;
  const squeak = () => {                                // the mouse brushing past (only once audio is allowed)
    const ctx = bctx(false); if (!ctx || performance.now() - lastSqueak < 350) return; lastSqueak = performance.now();
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(620, t); o.frequency.exponentialRampToValueAtTime(1150, t + .08);
    g.gain.setValueAtTime(.03, t); g.gain.exponentialRampToValueAtTime(.0001, t + .1);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .12);
  };
  const nudge = (spin, bob = 0, byUser = true) => { bVel += spin * (BIG() ? 1.25 : 1); bVy += bob; if (byUser) bobble.classList.add('played'); };
  const flick = dir => {
    nudge((dir || (Math.random() < .5 ? -1 : 1)) * (260 + Math.random() * 160), -140);
    knock(); boing();
    if ((flicks + 1) % 5 === 0) { setTimeout(() => boing(.7), 180); setTimeout(() => boing(.45), 360); }   // every 5th flick: extra wobbly
    flicks++; take++;
    $('#take').textContent = String(Math.min(take, 99)).padStart(2, '0');
    if (flicks === 1) toast('Boing. Told you it was fun.');
    if (flicks === 12) toast('Take 13. Okay, you really like this.');
  };
  // brushing past the head with the mouse sets it swinging in that direction
  bHit.addEventListener('pointermove', e => {
    const now = performance.now();
    if (bDrag) {
      bAng = clamp((e.clientX - bDragX) * .35, -48, 48); bVel = 0;
    } else if (e.pointerType === 'mouse' && bLastT) {
      const vx = (e.clientX - bLastX) / Math.max(8, now - bLastT);   // px per ms
      bVel += clamp(vx * 70, -90, 90);
    }
    bLastX = e.clientX; bLastT = now;
  });
  bHit.addEventListener('pointerenter', e => { bLastX = e.clientX; bLastT = performance.now(); if (e.pointerType === 'mouse') { nudge(0, -50); squeak(); } });
  bHit.addEventListener('pointerleave', () => { bLastT = 0; });
  // grab and pull the head, let go and it springs back
  let bDownX = 0;
  bHit.addEventListener('pointerdown', e => {
    bDrag = true; bDownX = bDragX = e.clientX - bAng / .35; bHit.setPointerCapture(e.pointerId);
    bDownX = e.clientX; cur.classList.add('down');
  });
  const bRelease = e => {
    if (!bDrag) return;
    bDrag = false;
    if (Math.abs(e.clientX - bDownX) < 6) flick(e.clientX > bHit.getBoundingClientRect().left + bHit.offsetWidth / 2 ? -1 : 1);
    else { bVel = -bAng * 6; twang(); boing(.6); bobble.classList.add('played'); }
  };
  bHit.addEventListener('pointerup', bRelease);
  bHit.addEventListener('pointercancel', () => { bDrag = false; });
  bHit.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flick(); } });
  // now and then, a small idle wobble so people notice it moves
  const idleWobble = () => {
    if (!REDUCED && vis.get(hero) && !bDrag && Math.abs(bAng) < 1) nudge((Math.random() < .5 ? -1 : 1) * 70, -30, false);
    setTimeout(idleWobble, 5000 + Math.random() * 4000);
  };
  setTimeout(idleWobble, 2600);
  const drawBobble = dt => {
    if (!bDrag) {
      const k = 95, c = REDUCED ? 14 : 3.2;               // spring stiffness, damping
      bVel += (-k * bAng - c * bVel) * dt; bAng += bVel * dt;
      bAng = clamp(bAng, -55, 55);
    }
    bVy += (-260 * bY - 9 * bVy) * dt; bY += bVy * dt;
    bHead.style.transform = `translateY(${bY.toFixed(2)}px) rotate(${bAng.toFixed(2)}deg)`;
  };

  /* ================= Trailer: marquee follows scroll speed and direction ================= */
  const mtracks = $$('.marquee__track').map(el => ({ el, x: 0, dir: +el.dataset.dir || 1 }));
  let lastY = scrollY, vel = 0, mdir = 1;
  const trackVel = () => { const dy = scrollY - lastY; lastY = scrollY; vel = lerp(vel, dy, .1); };
  const drawMarquee = () => {
    if (vel > .4) mdir = 1; else if (vel < -.4) mdir = -1;
    mtracks.forEach(t => {
      const half = t.el.scrollWidth / 2;
      t.x -= (.9 + Math.min(14, Math.abs(vel) * .45)) * mdir * t.dir;
      if (t.x <= -half) t.x += half;
      if (t.x > 0) t.x -= half;
      t.el.style.transform = `translate3d(${t.x.toFixed(1)}px,0,0)`;
    });
  };

  /* ================= Split-flap numbers ================= */
  const CH = '0123456789+–/ABCDEFGHJKLMNPRSTUVWXYZ';
  const runFlap = f => {
    const v = f.dataset.flap;
    [...f.children].forEach((s, i) => {
      let n = 0; const total = 9 + i * 5;
      const iv = setInterval(() => {
        n++;
        s.textContent = n >= total ? v[i] : CH[Math.floor(Math.random() * CH.length)];
        s.classList.remove('flick'); void s.offsetWidth; s.classList.add('flick');
        if (n >= total) { clearInterval(iv); blip(260 + i * 90, .03, 'square', .014); }
      }, 55);
    });
  };
  const fio = new IntersectionObserver(es => es.forEach(en => {
    if (!en.isIntersecting) return; fio.unobserve(en.target); runFlap(en.target);
  }), { threshold: .6 });
  $$('.flap').forEach(f => {
    const v = f.dataset.flap;
    f.setAttribute('role', 'img'); f.setAttribute('aria-label', v);
    f.innerHTML = [...v].map(c => `<span class="fl" aria-hidden="true">${REDUCED ? c : '&nbsp;'}</span>`).join('');
    if (!REDUCED) fio.observe(f);
  });

  /* ================= Posters + reels: tilt toward the mouse, play on hover ================= */
  const silence = v => { v.muted = true; v.defaultMuted = true; v.volume = 0; };   // episode videos never play sound
  $$('.poster, .reel[data-src]').forEach(card => {
    const vid = $('video', card);
    if (vid) { silence(vid); vid.addEventListener('volumechange', () => { if (!vid.muted || vid.volume) silence(vid); }); }
    card.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || REDUCED) return;
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      card.style.setProperty('--ry', ((px - .5) * 14).toFixed(2) + 'deg');
      card.style.setProperty('--rx', ((py - .5) * -11).toFixed(2) + 'deg');
      card.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
      card.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
    });
    card.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse' || !vid) return;
      silence(vid); vid.play().catch(() => {});
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg');
      if (vid) vid.pause();
    });
  });
  if (!FINE) {
    const tio = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { silence(en.target); en.target.play().catch(() => {}); } else en.target.pause();
    }), { threshold: .6 });
    $$('.poster video').forEach(v => tio.observe(v));
  }

  /* ================= Reel strip: blurred, muted, drifting sideways ================= */
  const strip = $('#strip'), sTrack = $('#stripTrack'), sHoles = $$('.strip__holes', strip);
  const sVideos = $$('video', sTrack);
  // a second copy (still frames) so the loop never shows a gap
  [...sTrack.children].forEach(r => {
    const c = document.createElement('div');
    c.className = r.className;
    c.innerHTML = `<img src="${$('video', r).getAttribute('poster')}" alt="" loading="lazy">`;
    sTrack.appendChild(c);
  });
  let sx = 0, stripPlaying = false;
  const drawStrip = () => {
    const half = sTrack.scrollWidth / 2;
    sx -= .55 + Math.min(10, Math.abs(vel) * .35);
    if (sx <= -half) sx += half;
    sTrack.style.transform = `translate3d(${sx.toFixed(1)}px,0,0)`;
    sHoles.forEach(h => { h.style.backgroundPositionX = sx.toFixed(1) + 'px'; });
  };
  const setStripPlay = on => {
    if (on === stripPlaying || !FINE || REDUCED) return;
    stripPlaying = on;
    sVideos.forEach(v => { v.muted = true; if (on) v.play().catch(() => {}); else v.pause(); });
  };

  /* ================= Lightbox ================= */
  const lb = $('#lightbox'), lbv = $('#lbVideo');
  const openLB = (src, title) => {
    lb.hidden = false; body.style.overflow = 'hidden';
    lbv.src = src; silence(lbv); lbv.play().catch(() => {});
    $('#lbTitle').textContent = title;
    $('[data-close-lb]', lb).focus({ preventScroll: true });
  };
  const closeLB = () => {
    lbv.pause(); lbv.removeAttribute('src'); lbv.load();
    lb.hidden = true; if (!openEp) body.style.overflow = '';
  };
  $$('.reel[data-src]').forEach(r => r.addEventListener('click', () => { $('video', r).pause(); openLB(r.dataset.src, r.dataset.title); }));
  $('[data-close-lb]', lb).addEventListener('click', closeLB);
  lb.addEventListener('click', e => { if (e.target === lb) closeLB(); });

  /* ================= Background reel walls: short, silent glimpses behind an episode =================
     To add a reel: put the .mp4 in assets/reels/ (or a subfolder) and add its path (without .mp4) to a list. */
  const CAST_REELS = ['5monkeys', 'aggiraj', 'sontymonty', 'prudhvi', 'ravitej'];
  const ASQ_REELS = ['ravitej', 'asq/asq-01', 'asq/asq-02', 'asq/asq-03', 'asq/asq-04', 'asq/asq-05',
    'asq/asq-06', 'asq/asq-07', 'asq/asq-08', 'asq/asq-09', 'asq/asq-10'];
  const makeWall = (ep, grid, list) => {
    let tiles = [], q = 0, timer = 0, on = false;
    // fewer tiles than reels, so every swap brings in a different reel
    const tileCount = () => Math.max(1, Math.min(list.length - 1, innerWidth < 760 ? 3 : 5));
    const next = () => `assets/reels/${list[q++ % list.length]}.mp4`;
    const glimpse = v => {
      v.classList.remove('on');
      setTimeout(() => {
        if (!on) return;
        v.src = next();
        v.addEventListener('loadedmetadata', () => {
          v.currentTime = Math.random() * Math.max(0, v.duration - 6);   // a random moment, not the start
          v.play().catch(() => {});
        }, { once: true });
        v.addEventListener('playing', () => v.classList.add('on'), { once: true });
      }, 650);
    };
    const start = () => {
      if (on) return; on = true;
      grid.innerHTML = ''; tiles = []; q = Math.floor(Math.random() * list.length);
      for (let i = 0; i < tileCount(); i++) {
        const v = document.createElement('video');
        v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
        v.setAttribute('muted', '');
        grid.appendChild(v); tiles.push(v); glimpse(v);
      }
      if (REDUCED) return;
      let k = 0;
      timer = setInterval(() => glimpse(tiles[k++ % tiles.length]), 2300);
    };
    const stop = () => {
      on = false; clearInterval(timer);
      tiles.forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); });
      grid.innerHTML = ''; tiles = [];
    };
    ep.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || REDUCED) return;
      grid.style.setProperty('--wx', ((e.clientX / innerWidth - .5) * 2).toFixed(3));
      grid.style.setProperty('--wy', ((e.clientY / innerHeight - .5) * 2).toFixed(3));
    });
    return { ep, start, stop };
  };
  const walls = [
    makeWall($('#ep-casting'), $('#castGrid'), CAST_REELS),
    makeWall($('#ep-asq'), $('#asqGrid'), ASQ_REELS),
  ];

  /* ================= Episodes: curtain transition, clapperboard, up next ================= */
  const curtain = $('#curtain'), curtainCard = $('#curtainCard');
  const EP_LABEL = { writers: 'Episode 01', casting: 'Episode 02', asq: 'Episode 03' };
  let openEp = null, busy = false;
  const transition = (label, mid) => {
    if (REDUCED) { mid(); return; }
    if (busy) return; busy = true;
    curtain.classList.add('close'); clack();
    setTimeout(() => {
      curtainCard.textContent = label;
      if (label) curtain.classList.add('card');
      mid();
      setTimeout(() => { curtain.classList.remove('card', 'close'); busy = false; }, label ? 700 : 150);
    }, 560);
  };
  /* box-office numbers roll up from zero when an episode opens */
  const fmtCount = (el, x) => {
    const d = el.dataset, dec = +(d.dec || 0);
    let n = dec ? x.toFixed(dec) : String(Math.round(x));
    if (d.fmt === 'inr') n = Number(n).toLocaleString('en-IN');
    return (d.prefix || '') + n + (d.suffix || '');
  };
  const countUp = ep => {
    if (REDUCED) return;
    $$('[data-count]', ep).forEach((el, i) => {
      const fin = el.dataset.final || (el.dataset.final = el.textContent);
      const to = +el.dataset.count, dur = 1300 + i * 120, t0 = performance.now();
      const step = now => {
        const t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
        el.textContent = t < 1 ? fmtCount(el, to * e) : fin;
        if (t < 1) requestAnimationFrame(step);
      };
      el.textContent = fmtCount(el, 0);
      requestAnimationFrame(step);
    });
  };
  /* process screenshots open full size */
  const ib = $('#imgbox'), ibImg = $('#imgboxImg');
  const openIB = b => {
    ibImg.src = b.dataset.img; ibImg.alt = $('img', b).alt;
    $('#imgboxCap').textContent = $('span', b).textContent;
    ib.hidden = false; $('[data-close-img]', ib).focus({ preventScroll: true });
    blip(900, .05, 'triangle', .03);
  };
  const closeIB = () => { ib.hidden = true; ibImg.src = ''; };
  $$('.proc__item').forEach(b => b.addEventListener('click', () => openIB(b)));
  $('[data-close-img]', ib).addEventListener('click', closeIB);
  ib.addEventListener('click', e => { if (e.target === ib || e.target.tagName === 'FIGURE') closeIB(); });

  /* The look: copy a swatch, link spacing rules to the frame */
  $$('.sw').forEach(b => b.addEventListener('click', () => {
    const hex = b.dataset.hex;
    if (navigator.clipboard) navigator.clipboard.writeText(hex).catch(() => {});
    toast(`${$('b', b).textContent} ${hex} copied`); blip(1100, .05, 'sine', .03);
  }));
  const zoneOn = (z, on) => $$(`[data-z="${z}"]`).forEach(el => el.classList.toggle('on', on));
  $$('.rules li[data-z], .zone').forEach(el => {
    el.addEventListener('mouseenter', () => zoneOn(el.dataset.z, true));
    el.addEventListener('mouseleave', () => zoneOn(el.dataset.z, false));
  });

  /* sign-off stamps land once the sign-off row itself is on screen */
  const doc = $('.doc'), sign = doc && $('.doc__sign', doc);
  if (sign) {
    const dio = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { doc.classList.add('in'); dio.disconnect(); }
    }), { threshold: .6 });
    dio.observe(sign);
  }

  const hideEpNow = ep => { if (!ib.hidden) closeIB(); ep.hidden = true; $$('video', ep).forEach(v => v.pause()); walls.forEach(w => { if (w.ep === ep) w.stop(); }); };
  const snapClap = ep => {
    const clap = $('.clap', ep); clap.classList.remove('snap');
    setTimeout(() => { clap.classList.add('snap'); clack(); }, 950);
  };
  const showEp = (id, push = true) => {
    const ep = $('#ep-' + id); if (!ep) return;
    transition(EP_LABEL[id] || '', () => {
      if (openEp && openEp !== ep) hideEpNow(openEp);
      ep.hidden = false; ep.scrollTop = 0; openEp = ep;
      walls.forEach(w => { if (w.ep === ep) w.start(); });
      if ($('[data-count]', ep)) setTimeout(() => countUp(ep), 700);
      body.classList.add('ep-open'); body.style.overflow = 'hidden';
      snapClap(ep);
      $('.ep__close', ep).focus({ preventScroll: true });
      if (push) history.pushState({ ep: id }, '', '#ep-' + id);
    });
  };
  const closeEp = (push = true, after) => {
    if (!openEp) return;
    const ep = openEp;
    transition('', () => {
      hideEpNow(ep); openEp = null;
      body.classList.remove('ep-open'); body.style.overflow = '';
      if (push) history.pushState({}, '', '#season');
      if (after) after();
    });
  };
  $$('.poster').forEach(p => {
    p.addEventListener('click', () => showEp(p.dataset.episode));
    p.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showEp(p.dataset.episode); } });
  });
  $$('[data-close]').forEach(b => b.addEventListener('click', () => closeEp()));
  $$('.clap').forEach(c => c.addEventListener('click', () => {
    c.classList.remove('snap'); setTimeout(() => { c.classList.add('snap'); clack(); }, 220);
  }));
  $$('.castcard').forEach(c => c.addEventListener('click', () => c.classList.toggle('flip')));
  // one video at a time inside an episode
  document.addEventListener('play', e => {
    if (!e.target.closest || !e.target.closest('.ep') || e.target.closest('.castwall')) return;
    $$('.ep video').forEach(v => { if (v !== e.target && !v.closest('.castwall')) v.pause(); });
  }, true);
  $$('.upnext').forEach(b => b.addEventListener('click', () => {
    const g = b.dataset.goto;
    if (g === 'reels') closeEp(true, () => $('#reels').scrollIntoView());
    else showEp(g);
  }));
  $$('[data-ep]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); showEp(a.dataset.ep); }));
  addEventListener('popstate', () => {
    const m = location.hash.match(/^#ep-(\w+)/);
    if (m) showEp(m[1], false); else if (openEp) closeEp(false);
  });
  const deep = location.hash.match(/^#ep-(\w+)/);
  if (deep) afterIntro.push(() => showEp(deep[1], false));

  /* ================= Recruiter cut ================= */
  const cut = $('#cut');
  const openCut = () => { cut.hidden = false; body.style.overflow = 'hidden'; $('[data-close-cut]', cut).focus({ preventScroll: true }); blip(700, .08, 'triangle', .04); };
  const closeCut = () => { cut.hidden = true; if (!openEp) body.style.overflow = ''; };
  $$('#openCut, [data-open-cut]').forEach(b => b.addEventListener('click', openCut));
  $$('[data-close-cut]').forEach(b => b.addEventListener('click', closeCut));
  cut.addEventListener('click', e => { if (e.target === cut) closeCut(); });

  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!ib.hidden) closeIB(); else if (!lb.hidden) closeLB(); else if (!cut.hidden) closeCut(); else if (openEp) closeEp();
  });

  /* ================= Behind the scenes: playhead runs through the workflow ================= */
  const frames = $$('.frame', flow);
  const drawFlow = () => {
    const r = flow.getBoundingClientRect();
    const p = clamp((innerHeight * .85 - r.top) / (innerHeight * .55), 0, 1);
    flow.style.setProperty('--p', p.toFixed(3));
    frames.forEach((f, i) => f.classList.toggle('on', p >= (i + .5) / frames.length));
  };

  /* months in the current job, counted from the start month so it never goes stale */
  $$('[data-since]').forEach(el => {
    const [y, m] = el.dataset.since.split('-').map(Number), now = new Date();
    const n = Math.max(1, (now.getFullYear() - y) * 12 + now.getMonth() + 1 - m);
    el.textContent = n + (n === 1 ? ' month' : ' months');
  });

  /* ================= Director's note: words light up like subtitles ================= */
  const words = [];
  subs.innerHTML = subs.textContent.trim().split(/\s+/).map(w => `<span class="w">${w}</span>`).join(' ');
  words.push(...$$('.w', subs));
  const drawSubs = () => {
    if (REDUCED) { words.forEach(w => w.classList.add('lit')); return; }
    const r = subs.getBoundingClientRect();
    const p = clamp((innerHeight * .82 - r.top) / (r.height + innerHeight * .3), 0, 1);
    const n = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle('lit', i < n));
  };
  const aboutPhoto = $('.about__photo');
  aboutPhoto.addEventListener('pointermove', e => {
    const r = aboutPhoto.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    aboutPhoto.style.setProperty('--hx', (px * 100).toFixed(1) + '%');
    aboutPhoto.style.setProperty('--hy', (py * 100).toFixed(1) + '%');
    aboutPhoto.style.setProperty('--ax', ((px - .5) * 2).toFixed(2));
    aboutPhoto.style.setProperty('--ay', ((py - .5) * 2).toFixed(2));
  });

  /* tap the photo: social "bricks" pop out of it and tumble to the floor */
  const bricksBox = $('.about__bricks', aboutPhoto);
  const BRICK_TXT = ['♥ Like', '↗ Share', '▶ Reel', '+ Follow', '#Trending', 'Views ↑', '@Collab', 'Save', 'Reach ↑', '★ 5.0', 'Story', 'DM'];
  const BRICK_TONE = ['brick--cream', 'brick--teal', 'brick--ink', 'brick--sun', 'brick--orange'];
  const bricks = [];
  let bRaf = 0, bLast = 0;
  const bStep = t => {
    const dt = Math.min(.033, (t - bLast) / 1000 || .016); bLast = t;
    const W = aboutPhoto.clientWidth, H = aboutPhoto.clientHeight;
    for (let i = bricks.length - 1; i >= 0; i--) {
      const b = bricks[i];
      b.age += dt;
      if (!REDUCED) {
        b.vy += 1900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
        if (b.y > H - b.h) { b.y = H - b.h; b.vy *= -.4; b.vx *= .8; b.vr *= .55; if (Math.abs(b.vy) < 70) b.vy = 0; }
        if (b.x < 0) { b.x = 0; b.vx = Math.abs(b.vx) * .6; } else if (b.x > W - b.w) { b.x = W - b.w; b.vx = -Math.abs(b.vx) * .6; }
      }
      const fade = b.age > 2.8 ? Math.max(0, 1 - (b.age - 2.8) / .5) : Math.min(1, b.age / .08);
      b.el.style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px) rotate(${b.r.toFixed(1)}deg)`;
      b.el.style.opacity = fade.toFixed(2);
      if (b.age > 3.3) { b.el.remove(); bricks.splice(i, 1); }
    }
    bRaf = bricks.length ? requestAnimationFrame(bStep) : 0;
  };
  const popBricks = (cx, cy, n) => {
    const W = aboutPhoto.clientWidth, H = aboutPhoto.clientHeight;
    for (let k = 0; k < n; k++) {
      if (bricks.length >= 48) bricks.shift().el.remove();
      const el = document.createElement('span');
      el.className = 'brick ' + BRICK_TONE[Math.floor(Math.random() * BRICK_TONE.length)];
      el.textContent = BRICK_TXT[Math.floor(Math.random() * BRICK_TXT.length)];
      bricksBox.appendChild(el);
      const w = el.offsetWidth, h = el.offsetHeight;
      const a = -Math.PI / 2 + (Math.random() - .5) * 2, sp = 480 + Math.random() * 560;
      bricks.push(REDUCED
        ? { el, w, h, x: Math.random() * (W - w), y: Math.random() * (H - h), vx: 0, vy: 0, r: (Math.random() - .5) * 16, vr: 0, age: 0 }
        : { el, w, h, x: cx - w / 2, y: cy - h / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: (Math.random() - .5) * 30, vr: (Math.random() - .5) * 600, age: 0 });
    }
    if (!bRaf) { bLast = performance.now(); bRaf = requestAnimationFrame(bStep); }
  };
  aboutPhoto.addEventListener('pointerdown', e => {
    const r = aboutPhoto.getBoundingClientRect();
    popBricks(e.clientX - r.left, e.clientY - r.top, 8);
    aboutPhoto.classList.remove('boing'); void aboutPhoto.offsetWidth; aboutPhoto.classList.add('boing', 'played');
    blip(420 + Math.random() * 260, .07, 'triangle', .045);
  });
  // a first handful drops in on its own, so people know it reacts
  const bio = new IntersectionObserver(es => es.forEach(en => {
    if (!en.isIntersecting) return;
    bio.disconnect();
    setTimeout(() => popBricks(aboutPhoto.clientWidth / 2, aboutPhoto.clientHeight * .3, 6), 500);
  }), { threshold: .6 });
  bio.observe(aboutPhoto);

  /* ================= Off camera: draggable polaroids ================= */
  let topZ = 5;
  $$('.pol').forEach(p => {
    let sx = 0, sy = 0, ox = 0, oy = 0, drag = false;
    p.addEventListener('pointerdown', e => {
      drag = true; p.setPointerCapture(e.pointerId);
      sx = e.clientX - ox; sy = e.clientY - oy;
      p.classList.add('drag'); p.style.zIndex = ++topZ; blip(260, .05, 'square', .02);
    });
    p.addEventListener('pointermove', e => {
      if (!drag) return;
      ox = e.clientX - sx; oy = e.clientY - sy;
      p.style.setProperty('--dx', ox + 'px'); p.style.setProperty('--dy', oy + 'px');
    });
    const end = () => { drag = false; p.classList.remove('drag'); };
    p.addEventListener('pointerup', end); p.addEventListener('pointercancel', end);
  });

  /* ================= End credits: rolling logos ================= */
  const LOGOS = [
    ['aca.jpg', 'Andhra Cricket Association'], ['narayana-medciti.png', 'Narayana Medciti'], ['ayushman-hospital.jpg', 'Ayushman Hospital'],
    ['vamshodaya-hospital.png', 'Vamshodaya Hospital'], ['ficci-flo.jpg', 'FICCI FLO Vijayawada'], ['barista.jpg', 'Barista Varun Inox'],
    ['play-more.jpg', 'Play More'], ['mangal-realty.jpg', 'Mangal Realty'], ['mangal-tmt.jpg', 'Mangal TMT'],
    ['sree-balajee-altis.jpg', 'Sree Balajee Altis'], ['vilaasam.jpg', 'Vilaasam by Augmented Realty'], ['midas-touch-casa.jpg', 'Midas Touch Casa'],
    ['sardar-projects.jpg', 'Sardar Projects'], ['siamply.jpg', 'Siamply'], ['shree-jewellery.jpg', 'Shree Jewellery'],
    ['celest.webp', 'Celest'], ['huescout.jpg', 'Huescout'], ['vaye.jpg', 'Vaye'],
    ['cruise-culinary-academy.png', 'Cruise Culinary Academy'], ['seo-global-importers.png', 'SE Global Importers'], ['im.png', 'IM'],
  ];
  const tile = ([f, n], hidden) => `<div class="logo-t${/celest|^im\./.test(f) ? ' pad' : ''}" title="${n}"><img src="assets/logos/${f}" alt="${hidden ? '' : n}" loading="lazy"></div>`;
  /* 4 per row: repeat the list until it fills whole rows, then run it twice so the loop is seamless */
  let unit = [];
  do { unit = unit.concat(LOGOS); } while (unit.length % 4);
  $('#roll').innerHTML = unit.map((l, i) => tile(l, i >= LOGOS.length)).join('') + unit.map(l => tile(l, true)).join('');

  /* ================= Final scene: tear the ticket ================= */
  const ticket = $('#ticket'), stub = $('#stub');
  let tDown = false, tX = 0;
  const tear = () => {
    if (ticket.classList.contains('torn')) return;
    ticket.classList.add('torn'); noise(.18, .3, 1500); blip(990, .12, 'triangle', .05);
    toast('Seat booked. Your move.');
  };
  stub.addEventListener('pointerdown', e => { tDown = true; tX = e.clientX; stub.setPointerCapture(e.pointerId); ticket.classList.add('dragging'); });
  stub.addEventListener('pointermove', e => { if (tDown) stub.style.setProperty('--tx', Math.max(0, Math.min(120, e.clientX - tX)) + 'px'); });
  const tEnd = () => { tDown = false; ticket.classList.remove('dragging'); stub.style.setProperty('--tx', '0px'); };
  stub.addEventListener('pointerup', tEnd); stub.addEventListener('pointercancel', tEnd);
  stub.addEventListener('click', tear);
  $('#copyEmail').addEventListener('click', async () => {
    const em = 'ismailmd140903@gmail.com';
    try { await navigator.clipboard.writeText(em); toast('Email copied. Your move.'); }
    catch (e) { location.href = 'mailto:' + em; }
  });

  /* ================= The loop ================= */
  let lastT = performance.now();
  const frame = () => {
    const nowT = performance.now(), dt = Math.min(.033, (nowT - lastT) / 1000); lastT = nowT;
    if (vis.get(hero) || Math.abs(bAng) > .05) drawBobble(dt);
    if (FINE && ptr.on) {
      cur.classList.add('on');
      cx = lerp(cx, ptr.x, .24); cy = lerp(cy, ptr.y, .24);
      cur.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0) translate(-50%,-50%)`;
      drawLens();
    }
    trackVel();
    if (!REDUCED) {
      if (vis.get(hero)) drawHero();
      if (vis.get(trailer)) drawMarquee();
      if (vis.get(strip)) drawStrip();
    }
    setStripPlay(!!vis.get(strip) && !openEp);
    if (vis.get(flow)) drawFlow();
    if (vis.get(subs)) drawSubs();
    drawHud();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  buildTicks();
  addEventListener('load', buildTicks);
  let rT = 0; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(buildTicks, 200); });
})();
