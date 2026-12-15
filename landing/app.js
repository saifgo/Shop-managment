/* Tittawin landing — selection, reveals, the frame, and a little scroll life. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- hero stagger ---------- */
  $$('[data-hero]').forEach((el, i) => el.style.setProperty('--d', `${380 + i * 90}ms`));

  /* ---------- section entrances: parts in turn, once ---------- */
  const groups = new Map();
  $$('[data-reveal]').forEach((el) => {
    const host = el.closest('.family, .band, section, figure') || document.body;
    const key = el.classList.contains('family') ? el.parentElement : host;
    const list = groups.get(key) || [];
    list.push(el);
    groups.set(key, list);
  });
  groups.forEach((list) => list.forEach((el, i) => el.style.setProperty('--d', `${Math.min(i % 6, 5) * 80}ms`)));

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0 });
    $$('[data-reveal]').forEach((el) => io.observe(el));
  } else {
    $$('[data-reveal]').forEach((el) => el.classList.add('is-in'));
  }
  // never leave content hidden if something stalls: anything passed or on screen is shown
  const sweep = () => $$('[data-reveal]:not(.is-in)').forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight * 0.95) el.classList.add('is-in');
  });
  addEventListener('scroll', () => requestAnimationFrame(sweep), { passive: true });
  addEventListener('resize', sweep);
  setTimeout(sweep, 1200);

  /* ---------- scroll life: hero picture and the table photo drift ---------- */
  const heroImg = $('.hero__img');
  const tableImg = $('.table-photo__img img');
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      if (reduce.matches) return;
      const y = scrollY;
      if (heroImg && y < innerHeight * 1.2) heroImg.style.transform = `translate3d(0, ${y * 0.12}px, 0)`;
      if (tableImg) {
        const r = tableImg.parentElement.getBoundingClientRect();
        if (r.bottom > 0 && r.top < innerHeight) {
          const p = (innerHeight - r.top) / (innerHeight + r.height); // 0 → 1 across the screen
          tableImg.style.transform = `translate3d(0, ${(-p * 15).toFixed(2)}%, 0)`;
        }
      }
    });
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- jump nav: current collection ---------- */
  const jumpLinks = $$('.jump a');
  if (jumpLinks.length && 'IntersectionObserver' in window) {
    const jio = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        jumpLinks.forEach((a) => a.classList.toggle('is-current', a.hash === `#${e.target.id}`));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('.collection').forEach((c) => jio.observe(c));
  }

  /* ---------- the frame: one arch, its contents change ---------- */
  const stage = $('.frame__stage');
  if (stage) {
    const slides = $$('.frame__slide', stage);
    const cap = $('.frame__cap');
    let i = 0, timer = null, visible = false;
    const show = (n) => {
      slides[i].classList.remove('is-on');
      i = (n + slides.length) % slides.length;
      slides[i].classList.add('is-on');
      cap.textContent = slides[i].dataset.caption;
    };
    const start = () => { stop(); if (!reduce.matches && visible) timer = setInterval(() => show(i + 1), 2800); };
    const stop = () => { clearInterval(timer); timer = null; };
    stage.addEventListener('click', () => { show(i + 1); start(); });
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(stage);
    reduce.addEventListener?.('change', start);
  }

  /* ---------- the selection: + builds a bon de commande ---------- */
  const KEY = 'tittawin-selection';
  let sel = {};
  try { sel = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { sel = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(sel)); } catch { /* private mode */ } };

  const list = $('.slip__list');
  const empty = $('.slip__empty');
  const totalRow = $('.slip__total');
  const sumEl = $('.slip__sum');
  const tray = $('.tray');
  const trayN = $('.tray__n'), trayS = $('.tray__s'), trayDT = $('.tray__dt');
  let commandeVisible = false;

  const totals = () => Object.values(sel).reduce((t, x) => ({ n: t.n + x.qty, dt: t.dt + x.qty * x.price }), { n: 0, dt: 0 });

  const render = () => {
    // buttons in the catalogue show how many are in
    $$('.add').forEach((b) => {
      const qty = Object.values(sel).filter((x) => x.base === b.dataset.id).reduce((n, x) => n + x.qty, 0);
      b.classList.toggle('is-in', qty > 0);
      b.firstElementChild.textContent = qty > 0 ? String(qty) : '+';
    });
    // the slip
    list.replaceChildren(...Object.entries(sel).map(([id, x]) => {
      const li = document.createElement('li');
      li.innerHTML = `<span class="slip__qty">${x.qty} ×</span><span></span><span class="slip__price">${x.qty * x.price} DT</span><button class="slip__rm" type="button" aria-label="Retirer une pièce : ${x.name}">−</button>`;
      li.children[1].textContent = x.name;
      li.querySelector('button').addEventListener('click', () => change(id, -1));
      return li;
    }));
    const t = totals();
    empty.hidden = t.n > 0;
    totalRow.hidden = t.n === 0;
    sumEl.textContent = t.dt;
    trayN.textContent = t.n;
    trayS.hidden = t.n === 1;
    trayDT.textContent = t.dt;
    tray.classList.toggle("is-empty", t.n === 0);
    tray.classList.toggle('is-away', commandeVisible);
  };

  const change = (id, d, item) => {
    if (!sel[id] && item) sel[id] = { ...item, qty: 0 };
    if (!sel[id]) return;
    sel[id].qty += d;
    if (sel[id].qty <= 0) delete sel[id];
    save();
    render();
  };

  $$('.add').forEach((b) => b.addEventListener('click', () => {
    let id = b.dataset.id, name = b.dataset.name;
    const glaze = b.closest('.family')?.querySelector('.glazes input:checked');
    if (glaze) { id += `-${glaze.value}`; name += `, émail ${glaze.value.toLowerCase()}`; }
    change(id, 1, { name, price: Number(b.dataset.price), base: b.dataset.id });
    if (!reduce.matches) {
      tray.classList.remove('bump'); void tray.offsetWidth; tray.classList.add('bump');
    }
  }));

  const commande = $('#commande');
  if (commande && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { commandeVisible = e.isIntersecting; tray.classList.toggle('is-away', commandeVisible); }, { threshold: 0.15 }).observe(commande);
  }

  /* ---------- sending ---------- */
  const form = $('#coupon');
  const message = () => {
    const f = new FormData(form);
    const lines = ['Bonjour Tittawin, je souhaite commander :'];
    const items = Object.values(sel);
    if (items.length) {
      items.forEach((x) => lines.push(`- ${x.qty} × ${x.name} (${x.qty * x.price} DT)`));
      lines.push(`Total : ${totals().dt} DT`);
    } else {
      lines.push('(je n’ai pas encore choisi, pouvez-vous me conseiller ?)');
    }
    const nom = (f.get('nom') || '').toString().trim();
    const ville = (f.get('ville') || '').toString().trim();
    const note = (f.get('note') || '').toString().trim();
    if (note) lines.push(`Note : ${note}`);
    if (nom || ville) lines.push(`${nom}${nom && ville ? ', ' : ''}${ville}`);
    return lines.join('\n');
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    window.open(`https://wa.me/${form.dataset.phone}?text=${encodeURIComponent(message())}`, '_blank', 'noopener');
  });
  const copyBtn = $('.copy');
  copyBtn.addEventListener('click', async () => {
    const label = copyBtn.textContent;
    try { await navigator.clipboard.writeText(message()); copyBtn.textContent = 'Message copié, collez-le sur Facebook'; }
    catch { copyBtn.textContent = 'Copie impossible, appelez-nous'; }
    setTimeout(() => { copyBtn.textContent = label; }, 2600);
  });

  /* ---------- coupon notches follow the perforation on phones ---------- */
  const perf = $('.coupon__perf');
  const placeNotches = () => { if (perf) form.style.setProperty('--perf-y', `${perf.offsetTop + perf.offsetHeight / 2 - 17}px`); };
  addEventListener('resize', placeNotches);
  placeNotches();

  render();
})();
