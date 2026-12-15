/* Section entrances: the parts of each section arrive in turn, once. Content is visible without script
   (the hidden state only exists under html.js) and a sweep shows anything the observer missed. */
const groups = new Map<Element, HTMLElement[]>();
document.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
  const host = el.closest('[data-reveal-group], section, footer') ?? document.body;
  const list = groups.get(host) ?? [];
  list.push(el);
  groups.set(host, list);
});
groups.forEach((list) => list.forEach((el, i) => el.style.setProperty('--d', `${Math.min(i, 6) * 75}ms`)));

const show = (el: Element) => el.classList.add('is-in');

if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) {
        show(e.target);
        io.unobserve(e.target);
      }
    }),
    { rootMargin: '0px 0px -8% 0px' },
  );
  document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));
} else {
  document.querySelectorAll('[data-reveal]').forEach(show);
}

const sweep = () =>
  document.querySelectorAll('[data-reveal]:not(.is-in)').forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight) show(el);
  });
addEventListener('scroll', () => requestAnimationFrame(sweep), { passive: true });
setTimeout(sweep, 1500);

/* The hero picture drifts a little as the page scrolls. */
const drift = document.querySelector<HTMLElement>('[data-drift]');
if (drift && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let ticking = false;
  addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const y = scrollY;
        if (y < innerHeight * 1.4) drift.style.transform = `translate3d(0, ${(y * 0.08).toFixed(1)}px, 0) scale(1.06)`;
      });
    },
    { passive: true },
  );
}

/* Mobile menu */
const toggle = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
const panel = document.getElementById('menu');
toggle?.addEventListener('click', () => {
  const open = toggle.getAttribute('aria-expanded') !== 'true';
  toggle.setAttribute('aria-expanded', String(open));
  panel?.toggleAttribute('data-open', open);
  document.documentElement.classList.toggle('menu-open', open);
});
panel?.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
  toggle?.setAttribute('aria-expanded', 'false');
  panel.removeAttribute('data-open');
  document.documentElement.classList.remove('menu-open');
}));
