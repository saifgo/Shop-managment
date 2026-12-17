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

/* Mobile navigation */
const toggle = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
const panel = document.getElementById('menu');
if (toggle && panel) {
  const setOpen = (open: boolean) => {
    toggle.setAttribute('aria-expanded', String(open));
    panel.toggleAttribute('data-open', open);
  };
  toggle.addEventListener('click', () => setOpen(!panel.hasAttribute('data-open')));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && panel.hasAttribute('data-open')) {
      setOpen(false);
      toggle.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (panel.hasAttribute('data-open') && event.target instanceof Node && !toggle.contains(event.target)) setOpen(false);
  });
  panel.addEventListener('focusout', (event) => {
    if (event.relatedTarget instanceof Node && !panel.contains(event.relatedTarget) && !toggle.contains(event.relatedTarget)) {
      setOpen(false);
    }
  });
}
