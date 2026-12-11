// YummySEO guide: the orange slice (one piece per step, filled as you pass it on /steps), copy buttons, steps that rise in once.
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const steps = [...document.querySelectorAll('.step')];
  // the step names come from the steps on this page, or (on the home page) from the hero slice, whose pieces open /steps
  const heroSvg = document.querySelector('svg.slice[data-size="hero"]');
  const titles = steps.length ? steps.map(s => s.dataset.title) : ((heroSvg && heroSvg.dataset.titles) || '').split('|').filter(Boolean);
  const base = steps.length ? '' : '/steps';
  const N = titles.length;
  const live = document.getElementById('live');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- the slice ----------
  const pt = (r, a) => [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
  function wedge(r0, r1, a0, a1) {
    const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
    const big = a1 - a0 > Math.PI ? 1 : 0;
    return `M${x0.toFixed(3)} ${y0.toFixed(3)}A${r1} ${r1} 0 ${big} 1 ${x1.toFixed(3)} ${y1.toFixed(3)}L${x2.toFixed(3)} ${y2.toFixed(3)}A${r0} ${r0} 0 ${big} 0 ${x3.toFixed(3)} ${y3.toFixed(3)}Z`;
  }
  const el = (name, attrs, parent) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.appendChild(e); return e; };
  const slices = [];
  document.querySelectorAll('svg.slice').forEach(svg => {
    const hero = svg.dataset.size === 'hero';
    const r1 = hero ? 43 : 41, r0 = hero ? 15 : 13, gap = hero ? 0.026 : 0.05;
    if (hero) {
      const g = el('linearGradient', { id: 'rind-g', x1: 0, y1: 0, x2: 0, y2: 100, gradientUnits: 'userSpaceOnUse' }, el('defs', {}, svg));
      [['0', '#E2669C'], ['.55', '#F09AA0'], ['1', '#F7C878']].forEach(([o, c]) => el('stop', { offset: o, 'stop-color': c }, g));
    }
    el('circle', { class: 'rind', cx: 50, cy: 50, r: hero ? 47 : 46.5, 'stroke-width': hero ? 3 : 6, ...(hero ? { stroke: 'url(#rind-g)' } : {}) }, svg);
    const segs = [];
    for (let i = 0; i < N; i++) {
      const a0 = -Math.PI / 2 + (i / N) * 2 * Math.PI + gap, a1 = -Math.PI / 2 + ((i + 1) / N) * 2 * Math.PI - gap;
      const host = hero ? el('a', { href: `${base}#step-${i}`, 'aria-label': `Step ${i}: ${titles[i]}` }, svg) : svg;
      const seg = el('path', { class: 'seg', d: wedge(r0, r1, a0, a1) }, host);
      if (hero) {
        const [tx, ty] = pt((r0 + r1) / 2 + 6, (a0 + a1) / 2);
        el('text', { class: 'num', x: tx.toFixed(2), y: ty.toFixed(2) }, host).textContent = i;
        const show = () => noteEl && (noteEl.textContent = `Step ${i}: ${titles[i]}`);
        host.addEventListener('pointerenter', show); host.addEventListener('focus', show);
        const hide = () => noteEl && (noteEl.textContent = noteDefault);
        host.addEventListener('pointerleave', hide); host.addEventListener('blur', hide);
      }
      segs.push(seg);
    }
    el('circle', { class: 'core', cx: 50, cy: 50, r: r0 - 1.5 }, svg);
    if (hero) {
      el('text', { class: 'c1', x: 50, y: 52 }, svg).textContent = N;
      el('text', { class: 'c2', x: 50, y: 58.4 }, svg).textContent = 'steps';
    }
    slices.push(segs);
  });
  const noteEl = document.querySelector('[data-hero-title]');
  const noteDefault = noteEl ? noteEl.textContent : '';

  // ---------- where you are ----------
  const label = document.querySelector('[data-progress-label]');
  const mini = document.querySelector('a.mini');
  const toc = [...document.querySelectorAll('.toc a')];
  const bar = document.querySelector('.bar');
  let current = -2, ticking = false;
  function measure() {
    ticking = false;
    bar.classList.toggle('scrolled', scrollY > 8);
    if (!steps.length) return;
    const line = innerHeight * 0.45;
    let c = -1;
    for (let i = 0; i < N; i++) if (steps[i].getBoundingClientRect().top <= line) c = i;
    // the last step counts as reached at the bottom of the page
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) c = N - 1;
    if (c === current) return;
    current = c;
    slices.forEach(segs => segs.forEach((s, i) => { s.classList.toggle('on', i < c || (c === N - 1 && i === c)); s.classList.toggle('here', i === c && c !== N - 1); }));
    steps.forEach((s, i) => { s.classList.toggle('passed', i < c); s.classList.toggle('current', i === c); });
    if (label) label.textContent = c < 0 ? `${N} steps` : c === N - 1 ? `Step ${c}, the last` : `Step ${c}, ${N - 1 - c} to go`;
    if (mini) mini.setAttribute('href', `#step-${Math.max(c, 0)}`);
    toc.forEach((a, i) => { a.classList.toggle('on', i < c); if (i === c) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current'); });
  }
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(measure); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  measure();

  // ---------- rise in once ----------
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
    reveals.forEach(r => io.observe(r));
  } else reveals.forEach(r => r.classList.add('in'));
  // anything already on screen at load shows at once
  reveals.forEach(r => { if (r.getBoundingClientRect().top < innerHeight) r.classList.add('in'); });

  // ---------- pictures full size ----------
  const lb = document.querySelector('.lightbox');
  if (lb && lb.showModal) {
    const big = lb.querySelector('img');
    document.querySelectorAll('a.zoom').forEach(a => a.addEventListener('click', e => {
      e.preventDefault(); const img = a.querySelector('img');
      big.src = a.getAttribute('href'); big.alt = img.alt; lb.showModal();
    }));
    lb.addEventListener('click', e => { if (e.target === lb) lb.close(); });
  }

  // ---------- copy ----------
  // each Copy button is described by the line it copies, so a screen reader hears which one it is
  document.querySelectorAll('.cmd').forEach((c, i) => {
    const code = c.querySelector('code'), b = c.querySelector('.copy');
    if (code && b) { code.id = code.id || `cmd-${i}`; b.setAttribute('aria-describedby', code.id); }
  });
  const cache = {};
  async function textFor(btn) {
    if (btn.dataset.copy != null) return btn.dataset.copy;
    const url = btn.dataset.copyUrl;
    if (!cache[url]) cache[url] = fetch(url, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); });
    return cache[url];
  }
  async function put(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); if (!ok) throw new Error('copy');
  }
  document.addEventListener('click', async e => {
    const btn = e.target.closest('[data-copy], [data-copy-url]');
    if (!btn) return;
    const orig = btn.dataset.label || btn.textContent;
    btn.dataset.label = orig;
    try {
      await put(await textFor(btn));
      btn.textContent = 'Copied'; btn.classList.add('done');
      live.textContent = btn.dataset.copyUrl ? 'The Claude file is copied. Paste it into Claude Code.' : 'Copied';
    } catch (_) {
      btn.textContent = btn.dataset.copyUrl ? 'Use Download' : 'Select and copy'; live.textContent = 'Could not copy. Use the Download button, or select the text and copy it.';
    }
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.textContent = orig; btn.classList.remove('done'); }, 1800);
  });

  // ---------- on a phone: send the page to the computer ----------
  const share = document.querySelector('[data-share]');
  if (share) share.addEventListener('click', async () => {
    const url = 'https://yummyseo.com/';
    try {
      if (navigator.share) await navigator.share({ title: 'YummySEO guide', url });
      else { await put(url); live.textContent = 'Link copied. Send it to yourself.'; share.textContent = 'Link copied'; }
    } catch (_) { /* closed the share sheet */ }
  });
})();
