/* =====================================================================
   Аня Гатс — интерактив
   1. Утилиты и данные       6. Плеер
   2. Часы, меню             7. Карточки проектов
   3. Аудио-движок           8. Горизонтальная лента
   4. Подгонка имени         9. Анимации прокрутки, контакты
   5. Струны в шапке        10. Запуск
   Проекты и треки — в js/projects.js
   ===================================================================== */
(() => {
  'use strict';

  /* ---------- 1. Утилиты и данные ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - Math.pow(1 - t, 4);
  const pad = n => String(n).padStart(2, '0');
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const FILE = location.protocol === 'file:';
  const DPR = () => Math.min(2, window.devicePixelRatio || 1);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // неразрывные пробелы после коротких слов и перед тире
  const typo = s => esc(s)
    .replace(/(^|\s)(в|и|с|к|о|а|у|не|на|по|за|из|от|до|для|им\.)\s/gi, '$1$2 ')
    .replace(/([А-ЯЁA-Z]\.)\s(?=[А-ЯЁA-Z])/g, '$1 ')
    .replace(/\s—/g, ' —');
  const fmt = s => {
    if (!isFinite(s) || s <= 0) return '—:—';
    s = Math.round(s);
    return Math.floor(s / 60) + ':' + pad(s % 60);
  };

  const PROJECTS = window.PROJECTS || [];
  const PEAKS = window.PEAKS || {};
  const TRACKS = [];
  PROJECTS.forEach((p, pi) => {
    p.i = pi;
    p.tracks = p.tracks || [];
    p.tracks.forEach(t => {
      t.i = TRACKS.length; t.p = pi;
      const pk = PEAKS[t.src];
      if (pk) { t.peaks = pk.p; t.duration = pk.d; }
      TRACKS.push(t);
    });
  });

  const root = document.documentElement;
  const body = document.body;

  /* ---------- 2. Часы и меню ---------- */
  const clockEl = $('#clock');
  try {
    const f = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', hour: '2-digit', minute: '2-digit' });
    const tick = () => { clockEl.textContent = f.format(new Date()); };
    tick(); setInterval(tick, 15000);
  } catch (e) { clockEl.parentNode.style.visibility = 'hidden'; }

  const menuBtn = $('.bar__menu');
  const menu = $('#menu');
  const setMenu = open => {
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.textContent = open ? 'Закрыть' : 'Меню';
    menu.classList.toggle('is-open', open);
    body.style.overflow = open ? 'hidden' : '';
  };
  menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
  $$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  const navLinks = $$('.bar__nav a');
  if ('IntersectionObserver' in window) {
    const navIO = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) navLinks.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === '#' + e.target.id));
    }), { rootMargin: '-45% 0px -50% 0px' });
    ['works', 'about', 'contact'].forEach(id => { const el = document.getElementById(id); if (el) navIO.observe(el); });
  }

  /* ---------- 3. Аудио-движок ---------- */
  const audioLocal = new Audio();
  const audioRemote = new Audio();
  audioLocal.preload = audioRemote.preload = 'none';
  if (!FILE) audioLocal.crossOrigin = 'anonymous';

  const Engine = {
    ctx: null, analyser: null, data: null, routed: false, bus: null, cache: {},
    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return this.ctx;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = this.ctx = new AC();
      if (!FILE) {   // анализатор для «осциллографа» — только для своих файлов
        try {
          const src = ctx.createMediaElementSource(audioLocal);
          this.analyser = ctx.createAnalyser();
          this.analyser.fftSize = 2048;
          this.data = new Float32Array(this.analyser.fftSize);
          src.connect(this.analyser);
          this.analyser.connect(ctx.destination);
          this.routed = true;
        } catch (e) { this.routed = false; }
      }
      this.bus = ctx.createGain();   // шина для струн: сухой сигнал + реверберация
      this.bus.gain.value = .5;
      const verb = ctx.createConvolver();
      verb.buffer = makeIR(ctx, 2.6);
      const wet = ctx.createGain();
      wet.gain.value = .35;
      this.bus.connect(ctx.destination);
      this.bus.connect(verb); verb.connect(wet); wet.connect(ctx.destination);
      return ctx;
    },
    scope() {
      if (!this.routed || P.el !== audioLocal || audioLocal.paused) return null;
      this.analyser.getFloatTimeDomainData(this.data);
      return this.data;
    }
  };

  function makeIR(ctx, sec) {
    const sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.4);
    }
    return b;
  }

  // щипок струны — синтез Карплуса — Стронга
  function pluckBuffer(ctx, f) {
    const key = f.toFixed(2);
    if (Engine.cache[key]) return Engine.cache[key];
    const sr = ctx.sampleRate, n = Math.floor(sr * 3);
    const buf = ctx.createBuffer(1, n, sr), out = buf.getChannelData(0);
    const Pn = Math.max(2, Math.round(sr / f - .5));
    const ring = new Float32Array(Pn);
    let last = 0;
    for (let i = 0; i < Pn; i++) { last = last * .5 + (Math.random() * 2 - 1) * .5; ring[i] = last; }
    let idx = 0, peak = 0;
    for (let i = 0; i < n; i++) {
      const a = ring[idx], b = ring[(idx + 1) % Pn];
      out[i] = a;
      ring[idx] = .9972 * .5 * (a + b);
      idx = (idx + 1) % Pn;
      if (Math.abs(a) > peak) peak = Math.abs(a);
    }
    const fade = Math.floor(sr * .5);
    for (let i = 0; i < fade; i++) out[n - 1 - i] *= i / fade;
    const g = .9 / (peak || 1);
    for (let i = 0; i < n; i++) out[i] *= g;
    return (Engine.cache[key] = buf);
  }

  let soundOn = false;
  function pluck(f, vel, pan) {
    if (!soundOn) return;
    const ctx = Engine.ensure();
    if (!ctx || ctx.state !== 'running') return;
    const src = ctx.createBufferSource();
    src.buffer = pluckBuffer(ctx, f);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400 + 5200 * vel;
    const g = ctx.createGain();
    g.gain.value = .1 + .45 * vel;
    src.connect(lp); lp.connect(g);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -.8, .8);
      g.connect(p); p.connect(Engine.bus);
    } else g.connect(Engine.bus);
    src.start();
  }

  /* ---------- 4. Имя в шапке — по ширине экрана ---------- */
  const heroName = $('.hero__name');
  const stage = $('.hero__stage');
  const isMobile = () => innerWidth <= 720;

  function fitHero() {
    if (!heroName || !stage) return;
    const cs = getComputedStyle(stage);
    const target = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    heroName.style.fontSize = '100px';
    const w = isMobile()
      ? Math.max(...$$('.nl', heroName).map(n => n.getBoundingClientRect().width))
      : heroName.getBoundingClientRect().width;
    // +5 — трекинг после последней буквы
    const fs = Math.min(100 * target / (w + 5), innerHeight * (isMobile() ? .26 : .56));
    heroName.style.fontSize = fs.toFixed(2) + 'px';
  }

  /* ---------- 5. Струны нотного стана ----------
     Пять линеек = пять струн, натянутых по высоте букв.
     Сверху вниз: до, си, соль, ми, до. На телефоне второй стан — на октаву ниже. */
  const Strings = (() => {
    const cv = $('.hero__strings');
    if (!cv || !stage) return { layout() {}, start() {}, strum() {} };
    const ctx = cv.getContext('2d');
    const N = 64, SUB = 14, C2 = .7, DAMP = .9988, VISC = .05, M = 220; // C2 + 2·VISC < 1 — условие устойчивости
    // снизу вверх: до, ми, соль, си, до
    const TREBLE = [261.63, 329.63, 392.0, 493.88, 523.25];
    const BASS = [130.81, 164.81, 196.0, 246.94, 261.63];
    let W = 0, H = 0, dpr = 1, list = [], gap = 40, maxPull = 24, visible = true;
    let introAt = 0, lastX = null, lastY = null, lastT = 0, speed = 0, scopeAmt = 0;

    function capHeight(fs, family) {
      const c = document.createElement('canvas').getContext('2d');
      c.font = `800 ${fs}px ${family}`;
      return c.measureText('АНЯГАТС').actualBoundingBoxAscent || fs * .727;
    }

    function layout() {
      // на телефоне струн нет — только имя (так быстрее)
      if (isMobile()) { if (cv.width) { cv.width = cv.height = 0; } list = []; return; }
      const r = stage.getBoundingClientRect();
      dpr = DPR();
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      const cs = getComputedStyle(heroName);
      const cap = capHeight(parseFloat(cs.fontSize), cs.fontFamily);
      const baselines = [];
      $$('.bl', heroName).forEach(p => {
        const y = p.getBoundingClientRect().bottom - r.top;
        if (!baselines.some(b => Math.abs(b - y) < 4)) baselines.push(y);
      });
      baselines.sort((a, b) => a - b);
      gap = cap / 4;
      maxPull = gap * .6;
      const prev = list;
      list = [];
      baselines.forEach((bl, li) => {
        const tune = baselines.length > 1 && li === baselines.length - 1 ? BASS : TREBLE;
        for (let k = 0; k < 5; k++) {
          const old = prev[list.length];
          list.push({
            y: bl - gap * k, f: tune[k],
            d: old ? old.d : new Float32Array(N), v: old ? old.v : new Float32Array(N),
            held: false, hx: .5, hy: 0, flash: 0
          });
        }
      });
    }

    function shape(s) {
      const p = clamp(Math.round(s.hx * (N - 1)), 1, N - 2);
      for (let i = 0; i < N; i++) s.d[i] = s.hy * (i <= p ? i / p : (N - 1 - i) / (N - 1 - p));
    }

    function release(s, vel) {
      if (!s.held) return;
      s.held = false;
      shape(s); s.v.fill(0);
      s.flash = 1;
      pluck(s.f, vel != null ? vel : clamp(Math.abs(s.hy) / maxPull, .2, 1), (s.hx - .5) * 1.4);
    }

    function feed(x, y) {
      const now = performance.now();
      if (lastY === null) { lastX = x; lastY = y; lastT = now; return; }
      speed = lerp(speed, Math.hypot(x - lastX, y - lastY) / Math.max(1, now - lastT), .5);
      for (const s of list) {
        const a = lastY - s.y, b = y - s.y;
        if (!s.held && ((a <= 0 && b > 0) || (a >= 0 && b < 0)) && x > 0 && x < W) s.held = true;
        if (s.held) {
          s.hx = clamp(x / W, .03, .97);
          s.hy = clamp(b, -maxPull, maxPull);
          if (Math.abs(b) >= maxPull) release(s, clamp(.35 + speed * .45, .35, 1));
        }
      }
      lastX = x; lastY = y; lastT = now;
    }
    const releaseAll = () => { list.forEach(s => release(s)); lastY = null; };

    function tap(x, y) {
      let best = null, bd = Infinity;
      list.forEach(s => { const d = Math.abs(y - s.y); if (d < bd) { bd = d; best = s; } });
      if (best && bd < gap * .6) {
        best.held = true; best.hx = clamp(x / W, .05, .95);
        best.hy = (y < best.y ? -1 : 1) * maxPull * .7;
        release(best, .7);
      }
    }

    const rel = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    stage.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') feed(...rel(e)); });
    stage.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') tap(...rel(e)); });
    stage.addEventListener('pointerleave', releaseAll);
    stage.addEventListener('touchstart', e => { const [x, y] = rel(e.touches[0]); tap(x, y); lastX = x; lastY = y; lastT = performance.now(); }, { passive: true });
    stage.addEventListener('touchmove', e => feed(...rel(e.touches[0])), { passive: true });
    stage.addEventListener('touchend', releaseAll, { passive: true });

    function step() {
      for (const s of list) {
        if (s.held) { shape(s); s.v.fill(0); continue; }
        const d = s.d, v = s.v;
        for (let n = 0; n < SUB; n++) {
          for (let i = 1; i < N - 1; i++) v[i] = (v[i] + C2 * (d[i - 1] + d[i + 1] - 2 * d[i]) + VISC * (v[i - 1] + v[i + 1] - 2 * v[i])) * DAMP;
          for (let i = 1; i < N - 1; i++) d[i] += v[i];
        }
        if (s.flash > 0) s.flash = Math.max(0, s.flash - .025);
      }
    }

    function draw(now) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const data = Engine.scope();
      scopeAmt = lerp(scopeAmt, data ? 1 : 0, .06);
      const intro = RM ? 2 : clamp((now - introAt) / 1500, 0, 2);
      ctx.strokeStyle = '#fff';
      ctx.lineCap = 'round';
      list.forEach((s, idx) => {
        const p = easeOut(clamp(intro - (idx % 5) * .07 - Math.floor(idx / 5) * .15, 0, 1));
        if (p <= 0) return;
        const xmax = W * p;
        ctx.beginPath();
        for (let j = 0; j <= M; j++) {
          const u = j / M, x = u * W;
          if (x > xmax) break;
          const fi = u * (N - 1), i0 = Math.floor(fi), fr = fi - i0;
          let y = s.d[i0] * (1 - fr) + (i0 + 1 < N ? s.d[i0 + 1] * fr : 0);
          if (data && scopeAmt > .01) y += data[(j * 4 + idx * 173) % data.length] * gap * 1.1 * Math.sin(Math.PI * u) * scopeAmt;
          if (j === 0) ctx.moveTo(x, s.y + y); else ctx.lineTo(x, s.y + y);
        }
        ctx.lineWidth = 1.1 + s.flash * .9;
        ctx.stroke();
      });
    }

    function loop(now) {
      requestAnimationFrame(loop);
      if (visible && list.length) { step(); draw(now); }
    }
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(stage);

    function strum(withSound) {
      list.slice(0, 5).forEach((s, i) => setTimeout(() => {
        s.hx = .25 + Math.random() * .5;
        s.hy = gap * .35 * (i % 2 ? 1 : -1);
        shape(s); s.v.fill(0); s.flash = .7;
        if (withSound) pluck(s.f, .55, (s.hx - .5) * 1.4);
      }, i * 75));
    }

    function start() {
      introAt = performance.now() + 250;
      layout();
      requestAnimationFrame(loop);
      if (!RM) setTimeout(() => strum(false), 2100);
    }
    return { layout, start, strum };
  })();

  const soundBtn = $('.sound-toggle');
  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    soundBtn.setAttribute('aria-pressed', String(soundOn));
    soundBtn.querySelector('b').textContent = soundOn ? 'вкл' : 'выкл';
    if (soundOn) { Engine.ensure(); setTimeout(() => Strings.strum(true), 60); }
  });

  /* ---------- 6. Плеер ---------- */
  const P = { cur: -1, el: null, playing: false, prog: -1 };
  const player = $('#player');
  const pTitle = $('.player__title', player);
  const pCat = $('.player__cat', player);
  const pBar = $('.player__bar', player);
  const pCanvas = $('.player__bar canvas', player);
  const pScope = $('.player__scope', player);
  const tCur = $('.t-cur', player);
  const tDur = $('.t-dur', player);
  const heroBtn = $('[data-play-first]');
  const toastEl = $('.toast');
  let toastTimer = 0;

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 2600);
  }

  const rowsOf = t => $$(`[data-i="${t.i}"]`);

  function markProjects() {
    const cp = P.cur >= 0 ? TRACKS[P.cur].p : -1;
    $$('.proj').forEach(c => {
      const on = +c.dataset.p === cp;
      c.classList.toggle('is-current', on);
      c.classList.toggle('is-playing', on && P.playing);
    });
  }

  function setPlaying(on) {
    P.playing = on;
    body.classList.toggle('is-playing', on);
    player.classList.toggle('is-playing', on);
    $('.pbtn--main', player).setAttribute('aria-label', on ? 'Пауза' : 'Играть');
    if (heroBtn) heroBtn.querySelector('.btn__txt').textContent = on ? 'Пауза' : (P.cur >= 0 ? 'Продолжить' : 'Слушать');
    $$('.is-playing[data-i]').forEach(r => r.classList.remove('is-playing'));
    if (P.cur >= 0 && on) rowsOf(TRACKS[P.cur]).forEach(r => r.classList.add('is-playing'));
    markProjects();
  }

  function setCurrent(t) {
    $$('.is-current[data-i]').forEach(r => { r.classList.remove('is-current', 'is-playing'); redrawRow(r); });
    rowsOf(t).forEach(r => r.classList.add('is-current'));
    const pr = PROJECTS[t.p];
    pTitle.textContent = t.title;
    pCat.textContent = (pr.short || pr.title) + (t.remote ? ' · pentagramon.com' : '');
    player.classList.add('is-on');
    body.classList.add('has-player');
    P.prog = -1;
    markProjects();
  }

  function play(i, ratio) {
    const t = TRACKS[i];
    if (!t) return;
    Engine.ensure();
    if (P.cur === i && P.el) {
      if (ratio != null && isFinite(P.el.duration)) { P.el.currentTime = ratio * P.el.duration; if (P.el.paused) P.el.play().catch(() => {}); return; }
      toggle(); return;
    }
    if (P.el) P.el.pause();
    const el = t.remote ? audioRemote : audioLocal;
    P.cur = i; P.el = el;
    setCurrent(t);
    const srcs = t.okSrc ? [t.okSrc] : [t.src].concat(t.fallback ? [t.fallback] : []);
    let k = 0;
    const tryNext = () => {
      if (P.cur !== i) return;
      if (k >= srcs.length) {
        t.missing = true;
        rowsOf(t).forEach(r => r.classList.add('is-missing'));
        setPlaying(false);
        toast('Трек «' + t.title + '» пока недоступен');
        return;
      }
      const url = srcs[k++];
      el.onerror = tryNext;
      el.onloadedmetadata = () => {
        t.okSrc = url;
        if (!t.duration || Math.abs(t.duration - el.duration) > 1.5) { t.duration = el.duration; updateTimes(t); }
        if (ratio) el.currentTime = ratio * el.duration;
        if (!t.peaks) computePeaks(t, url);
      };
      el.src = url;
      const pr = el.play();
      if (pr) pr.catch(err => { if (err && err.name === 'NotAllowedError') setPlaying(false); });
    };
    tryNext();
  }

  function toggle() {
    if (!P.el) { play(0); return; }
    Engine.ensure();
    if (P.el.paused) P.el.play().catch(() => {}); else P.el.pause();
  }
  function next(auto) {
    if (P.cur + 1 >= TRACKS.length) { if (auto) { setPlaying(false); return; } play(0); return; }
    play(P.cur + 1);
  }
  function prev() {
    if (P.el && P.el.currentTime > 3) { P.el.currentTime = 0; return; }
    play((P.cur - 1 + TRACKS.length) % TRACKS.length);
  }

  [audioLocal, audioRemote].forEach(el => {
    el.addEventListener('play', () => { if (el === P.el) setPlaying(true); });
    el.addEventListener('pause', () => { if (el === P.el) setPlaying(false); });
    el.addEventListener('ended', () => { if (el === P.el) next(true); });
  });

  $('.pbtn--main', player).addEventListener('click', toggle);
  $('.pbtn--next', player).addEventListener('click', () => next(false));
  $('.pbtn--prev', player).addEventListener('click', prev);
  $('.pbtn--close', player).addEventListener('click', () => {
    if (P.el) P.el.pause();
    player.classList.remove('is-on');
    body.classList.remove('has-player');
  });
  if (heroBtn) heroBtn.addEventListener('click', () => { if (P.cur < 0) play(0); else toggle(); });

  const seekFrom = (e, el) => { const r = el.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
  pBar.addEventListener('click', e => { if (P.cur >= 0) play(P.cur, seekFrom(e, pBar)); });
  pBar.addEventListener('keydown', e => {
    if (!P.el || !isFinite(P.el.duration)) return;
    if (e.key === 'ArrowRight') P.el.currentTime = Math.min(P.el.duration, P.el.currentTime + 5);
    if (e.key === 'ArrowLeft') P.el.currentTime = Math.max(0, P.el.currentTime - 5);
  });
  addEventListener('keydown', e => {
    if (e.code !== 'Space' || P.cur < 0) return;
    const a = document.activeElement;
    if (a && a !== body && /^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    e.preventDefault(); toggle();
  });

  // волна (waveform)
  function drawWave(cv, peaks, prog, dark) {
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    if (!r.width) return;
    const dpr = DPR();
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const c = cv.getContext('2d');
    c.clearRect(0, 0, w, h);
    const on = dark ? '#FAFAF7' : '#0B0B0B';
    const off = dark ? 'rgba(250,250,247,.28)' : 'rgba(11,11,11,.2)';
    if (!peaks) {
      c.fillStyle = off; c.fillRect(0, h / 2 - dpr * .5, w, dpr);
      c.fillStyle = on; c.fillRect(0, h / 2 - dpr * .5, w * prog, dpr);
      return;
    }
    const bw = 2 * dpr, step = 3 * dpr, n = Math.max(1, Math.floor(w / step));
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i / n * peaks.length), b = Math.max(a + 1, Math.floor((i + 1) / n * peaks.length));
      let m = 0;
      for (let k = a; k < b; k++) if (peaks[k] > m) m = peaks[k];
      const bh = Math.max(dpr, m * h * .95);
      c.fillStyle = (i + .5) / n <= prog ? on : off;
      c.fillRect(i * step, Math.round((h - bh) / 2), bw, Math.round(bh));
    }
  }

  function redrawRow(row) {
    const t = TRACKS[+row.dataset.i];
    if (!t) return;
    const prog = t.i === P.cur && P.el && P.el.duration ? P.el.currentTime / P.el.duration : 0;
    drawWave($('canvas', row), t.peaks, prog, false);
  }
  const redrawAll = () => $$('.trk[data-i]').forEach(redrawRow);
  const updateTimes = t => rowsOf(t).forEach(r => { const el = $('.track__time', r); if (el) el.textContent = fmt(t.duration); });

  // волна для треков, у которых она не посчитана заранее
  async function computePeaks(t, url) {
    if (FILE || t.remote || t.peaks || t._computing || !Engine.ctx) return;
    t._computing = true;
    try {
      const res = await fetch(url, { mode: 'cors' });
      const buf = await res.arrayBuffer();
      const audio = await new Promise((ok, no) => {
        const p = Engine.ctx.decodeAudioData(buf, ok, no);
        if (p && p.then) p.then(ok, no);
      });
      const ch = audio.getChannelData(0), BINS = 180, step = Math.floor(ch.length / BINS);
      const out = [];
      for (let b = 0; b < BINS; b++) {
        let s = 0, pk = 0;
        for (let i = b * step, e = i + step; i < e; i += 8) { const v = ch[i]; s += v * v; if (Math.abs(v) > pk) pk = Math.abs(v); }
        out.push(.7 * Math.sqrt(s / (step / 8)) + .15 * pk);
      }
      const top = Math.max(...out) || 1;
      t.peaks = out.map(v => v / top);
      rowsOf(t).forEach(redrawRow);
      P.prog = -1;
    } catch (e) { /* не страшно — останется тонкая линия */ }
  }

  // длительность для треков без заранее посчитанной волны
  function probeDuration(t) {
    return new Promise(done => {
      const a = new Audio();
      a.preload = 'metadata';
      const srcs = [t.src].concat(t.fallback ? [t.fallback] : []);
      let k = 0;
      const finish = () => { a.onerror = a.onloadedmetadata = null; a.removeAttribute('src'); a.load(); done(); };
      a.onloadedmetadata = () => { t.duration = a.duration; t.okSrc = srcs[k - 1]; updateTimes(t); finish(); };
      a.onerror = () => {
        if (k < srcs.length) { a.src = srcs[k++]; return; }
        t.missing = true; rowsOf(t).forEach(r => r.classList.add('is-missing')); finish();
      };
      a.src = srcs[k++];
    });
  }

  function progressLoop() {
    requestAnimationFrame(progressLoop);
    if (P.cur < 0 || !P.el) return;
    const t = TRACKS[P.cur];
    const d = P.el.duration || t.duration || 0;
    const c = P.el.currentTime || 0;
    const prog = d ? clamp(c / d, 0, 1) : 0;
    if (Math.abs(prog - P.prog) > .0008) {
      P.prog = prog;
      rowsOf(t).forEach(r => drawWave($('canvas', r), t.peaks, prog, false));
      drawWave(pCanvas, t.peaks, prog, true);
      tCur.textContent = fmt(c);
      tDur.textContent = fmt(d);
      pBar.setAttribute('aria-valuenow', String(Math.round(prog * 100)));
    }
    drawScope();
  }

  function drawScope() {
    if (!pScope || getComputedStyle(pScope).display === 'none') return;
    const dpr = DPR(), w = 72 * dpr, h = 28 * dpr;
    if (pScope.width !== w) { pScope.width = w; pScope.height = h; }
    const c = pScope.getContext('2d');
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#FF3B1F'; c.lineWidth = 1.2 * dpr;
    c.beginPath();
    const data = Engine.scope();
    const now = performance.now();
    for (let x = 0; x <= 72; x++) {
      let y = 0;
      if (data) y = data[x * 6] * 1.6;
      else if (P.playing) y = Math.sin(x * .35 + now * .012) * .35 * Math.sin(now * .002 + x * .05);
      const py = h / 2 + clamp(y, -1, 1) * (h / 2 - dpr);
      if (x === 0) c.moveTo(x * dpr, py); else c.lineTo(x * dpr, py);
    }
    c.stroke();
  }

  /* ---------- 7. Карточки проектов ---------- */
  const ICON_PLAY = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1.2v9.6L10.8 6z" fill="currentColor"/></svg>';
  const EQ = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>';
  const SOON_ART = `<svg class="soon__art" viewBox="0 0 200 160" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true">
      <ellipse cx="100" cy="94" rx="90" ry="20" stroke-dasharray="1.5 4" transform="rotate(-10 100 94)"/>
      <circle cx="100" cy="94" r="40"/>
      <path class="soon__star" d="M160 40l2.6 9.4 9.4 2.6-9.4 2.6-2.6 9.4-2.6-9.4-9.4-2.6 9.4-2.6z" fill="currentColor" stroke="none"/>
      <circle cx="34" cy="30" r="1.6" fill="currentColor" stroke="none"/>
      <circle cx="178" cy="134" r="1.2" fill="currentColor" stroke="none"/>
    </svg>`;

  function media(p) {
    if (p.cover === 'soon') return `<div class="proj__media proj__media--soon">${SOON_ART}<span class="soon__word">скоро</span></div>`;
    if (p.image) {
      const contain = p.fit === 'contain';
      return `<div class="proj__media${contain ? ' proj__media--contain' : ''}"><img src="${esc(p.image)}" alt="" loading="lazy" draggable="false"></div>`;
    }
    return '';
  }

  function trkRow(t, k) {
    return `<li class="trk" data-i="${t.i}"><button class="trk__btn" type="button" aria-label="Слушать: ${esc(t.title)}">
      <span class="track__num"><span class="track__n">${pad(k + 1)}</span><span class="track__icon">${ICON_PLAY}</span>${EQ}</span>
      <span class="trk__title">${esc(t.title)}</span>
      <span class="track__wave"><canvas></canvas></span>
      <span class="track__time">${fmt(t.duration)}</span>
    </button></li>`;
  }

  function card(p, n) {
    const links = (p.video ? [{ label: 'Смотреть видео', url: p.video }] : []).concat(p.links || []);
    return `<article class="proj" data-p="${p.i}">
      <div class="proj__top label"><b>${pad(n + 1)}</b><span>${esc(p.kind || '')}</span></div>
      ${media(p)}
      <h3 class="proj__title">${typo(p.title)}</h3>
      ${p.text ? `<p class="proj__text">${typo(p.text)}</p>` : ''}
      ${p.tracks.length ? `<ol class="trks">${p.tracks.map(trkRow).join('')}</ol>` : ''}
      ${links.length ? `<div class="proj__links">${links.map(l => `<a class="link-arrow label" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} <span aria-hidden="true">↗</span></a>`).join('')}</div>` : ''}
    </article>`;
  }

  const trackEl = $('#projects');
  trackEl.insertAdjacentHTML('beforeend', PROJECTS.map(card).join(''));
  const totalEl = $('#works-total');
  if (totalEl) totalEl.textContent = pad(PROJECTS.length);

  trackEl.addEventListener('click', e => {
    const row = e.target.closest('.trk');
    if (!row) return;
    const wave = e.target.closest('.track__wave');
    play(+row.dataset.i, wave ? seekFrom(e, wave) : undefined);
  });

  /* ---------- 8. Горизонтальная лента ----------
     Листается отдельно от страницы: свайп, тачпад, стрелки,
     на компьютере ещё и перетаскивание мышью. */
  const Works = (() => {
    const works = $('#works');
    const vp = $('.works__viewport', works);
    const bar = $('.works__progress i', works);
    const counter = $('.works__counter b', works);
    const [prevBtn, nextBtn] = $$('.works__arrow', works);
    let cards = [], padL = 0;

    function layout() {
      cards = $$('.proj', trackEl);
      padL = parseFloat(getComputedStyle(trackEl).paddingLeft) || 0;
    }
    const maxX = () => Math.max(0, vp.scrollWidth - vp.clientWidth);
    const stop = c => Math.max(0, c.offsetLeft - padL);

    function current() {
      const x = vp.scrollLeft;
      let cur = 0;
      cards.forEach((c, k) => { if (stop(c) <= x + c.offsetWidth * .5) cur = k; });
      return cur;
    }

    function update() {
      if (!cards.length) return;
      const x = vp.scrollLeft, m = maxX();
      counter.textContent = pad(x >= m - 4 ? cards.length : current() + 1);
      prevBtn.disabled = x < 4;
      nextBtn.disabled = x > m - 4;
      bar.style.transform = `scaleX(${m ? (x / m).toFixed(4) : 1})`;
      // лёгкий параллакс картинок внутри карточек
      const vw = vp.clientWidth;
      cards.forEach(c => {
        const img = c._img === undefined ? (c._img = $('.proj__media:not(.proj__media--contain) img', c)) : c._img;
        if (!img) return;
        const left = c.offsetLeft - x;
        if (left > vw || left + c.offsetWidth < 0) return;
        const d = clamp((left + c.offsetWidth / 2 - vw / 2) / vw, -1, 1);
        img.style.transform = `translate3d(${(-d * 5).toFixed(2)}%,0,0)`;
      });
    }

    function scrollToCard(k) {
      k = clamp(k, 0, cards.length - 1);
      vp.scrollTo({ left: stop(cards[k]), behavior: RM ? 'auto' : 'smooth' });
    }
    prevBtn.addEventListener('click', () => scrollToCard(current() - 1));
    nextBtn.addEventListener('click', () => scrollToCard(current() + 1));
    vp.addEventListener('keydown', e => {
      if (e.target !== vp) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); scrollToCard(current() + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); scrollToCard(current() - 1); }
    });

    // перетаскивание мышью
    if (FINE) {
      let down = false, moved = false, sx = 0, sl = 0;
      vp.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        down = true; moved = false; sx = e.clientX; sl = vp.scrollLeft;
      });
      addEventListener('pointermove', e => {
        if (!down) return;
        const dx = e.clientX - sx;
        if (!moved && Math.abs(dx) > 6) { moved = true; vp.classList.add('is-dragging'); }
        if (moved) vp.scrollLeft = sl - dx;
      });
      addEventListener('pointerup', () => {
        if (!down) return;
        down = false;
        if (!moved) return;
        // докатить до ближайшей карточки
        const x = vp.scrollLeft;
        let best = 0;
        cards.forEach((c, k) => { if (Math.abs(stop(c) - x) < Math.abs(stop(cards[best]) - x)) best = k; });
        vp.scrollTo({ left: Math.min(stop(cards[best]), maxX()), behavior: 'smooth' });
        setTimeout(() => vp.classList.remove('is-dragging'), 450);
      });
      // клик после перетаскивания не должен включать трек
      vp.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    }

    return { layout, update };
  })();

  /* ---------- 9. Анимации прокрутки и контакты ---------- */
  function splitWords(el, cls) {
    const walk = node => {
      Array.from(node.childNodes).forEach(ch => {
        if (ch.nodeType === 3) {
          const frag = document.createDocumentFragment();
          ch.textContent.split(/([ \n\t\r]+)/).forEach(part => {
            if (!part) return;
            if (/^[ \n\t\r]+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span');
            w.className = cls;
            if (cls === 'w') { const i = document.createElement('span'); i.textContent = part; w.appendChild(i); }
            else w.textContent = part;
            frag.appendChild(w);
          });
          ch.replaceWith(frag);
        } else if (ch.nodeType === 1 && ch.tagName !== 'BR') walk(ch);
      });
    };
    walk(el);
  }

  $$('[data-split]').forEach(el => {
    splitWords(el, 'w');
    $$('.w > span', el).forEach((s, k) => { s.style.transitionDelay = (k * .04).toFixed(2) + 's'; });
  });

  const reveal = el => el.classList.add('in');
  if (RM || !('IntersectionObserver' in window)) {
    $$('[data-split], .fade').forEach(reveal);
  } else {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { reveal(e.target); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px', threshold: .01 });
    $$('[data-split], .fade').forEach(el => { if (!el.closest('.hero')) io.observe(el); });
  }

  // «Обо мне»: текст проявляется словами по мере прокрутки
  const scrub = $('.scrub');
  let scrubWords = [];
  if (scrub) { splitWords(scrub, 'sw'); scrubWords = $$('.sw', scrub); }
  function updateScrub() {
    if (!scrub) return;
    if (RM) { scrubWords.forEach(w => { w.style.opacity = 1; }); return; }
    const r = scrub.getBoundingClientRect(), vh = innerHeight;
    if (r.bottom < -50 || r.top > vh + 50) return;
    const f = clamp((vh * .82 - r.top) / (r.height + vh * .3), 0, 1) * scrubWords.length * 1.05;
    scrubWords.forEach((w, k) => { w.style.opacity = (.14 + .86 * clamp(f - k, 0, 1)).toFixed(3); });
  }

  // бегущие строки жанров: скорость зависит от скорости прокрутки
  const marquees = $$('.marquee').map(m => ({ m, track: $('.marquee__track', m), group: $('.marquee__group', m), x: 0, dir: +m.dataset.dir || 1, gw: 0, vis: true }));
  function buildMarquees() {
    marquees.forEach(q => {
      $$('.marquee__group', q.track).slice(1).forEach(g => g.remove());
      q.gw = q.group.getBoundingClientRect().width;
      const need = Math.ceil((innerWidth * 2) / Math.max(1, q.gw)) + 1;
      for (let i = 1; i < need; i++) { const c = q.group.cloneNode(true); c.setAttribute('aria-hidden', 'true'); q.track.appendChild(c); }
    });
  }
  if ('IntersectionObserver' in window) {
    const mio = new IntersectionObserver(es => es.forEach(e => { const q = marquees.find(q => q.m === e.target); if (q) q.vis = e.isIntersecting; }));
    marquees.forEach(q => mio.observe(q.m));
  }
  // на телефоне строки жанров можно двигать пальцем
  marquees.forEach(q => {
    q.fling = 0; q.touch = false;
    let sx = 0, sy = 0, lx = 0, lt = 0, horiz = null;
    q.m.addEventListener('touchstart', e => {
      const t = e.touches[0];
      sx = lx = t.clientX; sy = t.clientY; lt = performance.now(); horiz = null; q.fling = 0;
    }, { passive: true });
    q.m.addEventListener('touchmove', e => {
      const t = e.touches[0];
      if (horiz === null && Math.hypot(t.clientX - sx, t.clientY - sy) > 6) horiz = Math.abs(t.clientX - sx) > Math.abs(t.clientY - sy);
      if (!horiz) return;
      q.touch = true;
      const now = performance.now(), dx = t.clientX - lx;
      q.x += dx;
      q.fling = lerp(q.fling, dx / Math.max(1, now - lt), .6);
      lx = t.clientX; lt = now;
    }, { passive: true });
    const end = () => { q.touch = false; };
    q.m.addEventListener('touchend', end, { passive: true });
    q.m.addEventListener('touchcancel', end, { passive: true });
  });

  // почта собирается из перевёрнутой строки — в HTML адреса нет
  $$('.js-mail').forEach(a => {
    const m = (a.dataset.m || '').split('').reverse().join('');
    if (!m) return;
    a.href = 'mailto:' + m;
    const t = $('.js-mail-text', a);
    if (t) t.textContent = m;
  });

  let lastScroll = scrollY, vel = 0, scrollDir = 1, lastFrame = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(64, now - lastFrame); lastFrame = now;
    const dy = scrollY - lastScroll; lastScroll = scrollY;
    vel = lerp(vel, dy, .12);
    if (Math.abs(dy) > 1) scrollDir = dy > 0 ? 1 : -1;
    // верхняя панель прячется при прокрутке вниз и возвращается при прокрутке вверх
    if (dy > 6 && scrollY > innerHeight * .5 && !menu.classList.contains('is-open')) body.classList.add('bar-hide');
    else if (dy < -6 || scrollY < 40) body.classList.remove('bar-hide');
    marquees.forEach(q => {
      if (!q.vis || !q.gw) return;
      // при «уменьшении движения» строки едут только от прокрутки и пальца
      if (!q.touch) {
        q.x -= q.dir * scrollDir * ((RM ? 0 : .06) + Math.min(2.4, Math.abs(vel) * .06)) * dt;
        if (q.fling) { q.x += q.fling * dt; q.fling *= Math.pow(.995, dt); if (Math.abs(q.fling) < .01) q.fling = 0; }
      }
      while (q.x <= -q.gw) q.x += q.gw;
      while (q.x > 0) q.x -= q.gw;
      q.track.style.transform = `translate3d(${q.x.toFixed(2)}px,0,0)`;
    });
    Works.update();
    updateScrub();
  }

  /* ---------- 10. Запуск ---------- */
  function relayout() {
    fitHero();
    Strings.layout();
    Works.layout();
    redrawAll();
    P.prog = -1;
  }
  let resizeTimer = 0, lastW = innerWidth;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      relayout();
      if (innerWidth !== lastW) { lastW = innerWidth; buildMarquees(); }
    }, 120);
  });

  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Works.layout();
  Promise.race([fontsReady, new Promise(r => setTimeout(r, 2500))]).then(() => {
    fitHero();
    buildMarquees();
    Works.layout();
    redrawAll();
    Strings.start();
    requestAnimationFrame(() => {
      root.classList.add('is-ready');
      $$('.hero [data-split]').forEach(el => setTimeout(() => reveal(el), 500));
    });
    setTimeout(relayout, 1600);
  });
  requestAnimationFrame(frame);
  requestAnimationFrame(progressLoop);

  // любые изменения размеров шапки или ленты — пересчитать
  if ('ResizeObserver' in window) {
    let f1 = 0, f2 = 0;
    if (stage) new ResizeObserver(() => { cancelAnimationFrame(f1); f1 = requestAnimationFrame(() => Strings.layout()); }).observe(stage);
    new ResizeObserver(() => { cancelAnimationFrame(f2); f2 = requestAnimationFrame(() => Works.layout()); }).observe(trackEl);
  }

  // длительности треков без волны — в фоне, по одному
  (async () => { for (const t of TRACKS.filter(t => !t.duration && !t.remote)) await probeDuration(t); })();
})();
