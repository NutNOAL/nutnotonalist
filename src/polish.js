// Visual polish only: step transitions, balance count-up, success checkmark and a
// "reduce visual effects" switch. Everything here only observes the DOM and decorates
// it, so the wallet logic behaves exactly the same if this module fails or is absent.
const root = document.documentElement;
const media = query => globalThis.matchMedia?.(query) ?? {matches: false, addEventListener() {}};
const reducedMotion = media('(prefers-reduced-motion: reduce)');
const effectsKey = 'nutnoal-effects';
const effectsReduced = () => root.dataset.effects === 'reduced';
const calmMotion = () => reducedMotion.matches || effectsReduced();
const canAnimate = el => typeof el?.animate === 'function';

// ── Reduce visual effects (covers browsers without prefers-reduced-transparency, e.g. Safari) ──
function installEffectsToggle() {
  let reduced = false;
  try { reduced = localStorage.getItem(effectsKey) === 'reduced'; } catch {}
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'effectsPreference';
  const apply = () => {
    if (reduced) root.dataset.effects = 'reduced'; else delete root.dataset.effects;
    button.setAttribute('aria-pressed', String(reduced));
    button.textContent = reduced ? 'Visual effects: reduced' : 'Reduce visual effects';
  };
  button.addEventListener('click', () => {
    reduced = !reduced;
    try { reduced ? localStorage.setItem(effectsKey, 'reduced') : localStorage.removeItem(effectsKey); } catch {}
    apply();
  });
  apply();
  document.querySelector('footer')?.append(button);
}

// ── Step transitions: fade/slide the newly shown page in the direction of travel ──
function installStepTransitions() {
  if (typeof MutationObserver !== 'function') return;
  // Read the pages on every change: app.js inserts the privacy step after this runs.
  const visible = () => [...document.querySelectorAll('section[data-page]')].find(s => !s.hidden);
  const order = ['privacy', 'connection', 'recipient', 'method', 'card-options', 'payment', 'activity'];
  const rank = el => { const i = order.indexOf(el.dataset.page); return i < 0 ? order.length : i; };
  let current = visible();
  new MutationObserver(() => {
    const shown = visible();
    if (!shown || shown === current) return;
    const previous = current; current = shown;
    if (!previous || !canAnimate(shown)) return; // never animate the first page on load
    const dir = previous && rank(shown) < rank(previous) ? -1 : 1;
    const frames = calmMotion()
      ? [{opacity: 0}, {opacity: 1}]
      : [{opacity: 0, transform: `translateX(${dir * 14}px)`}, {opacity: 1, transform: 'none'}];
    shown.animate(frames, {duration: calmMotion() ? 140 : 240, easing: 'cubic-bezier(.23,1,.32,1)'});
  }).observe(document.querySelector('main') || document.body, {subtree: true, attributes: true, attributeFilter: ['hidden']});
}

// ── Balance count-up: animates between the values the app writes, ends on its exact text ──
const digitsOnly = /^[\d\s.,  ']+$/;
const parse = text => digitsOnly.test(text) ? Number(text.replace(/\D/g, '')) : null;
let announcer;
function announce(text) {
  if (!announcer) {
    announcer = document.createElement('p');
    announcer.className = 'sr-only';
    announcer.setAttribute('aria-live', 'polite');
    document.body.append(announcer);
  }
  announcer.textContent = text;
}
function installCountUp(id, {announceChange = false} = {}) {
  const el = document.getElementById(id);
  if (!el || typeof MutationObserver !== 'function') return;
  let written = el.textContent; // last text we (or the app) left in the element
  let value = parse(written);
  let frame = 0, stopActive = () => {};
  const raf = globalThis.requestAnimationFrame?.bind(globalThis);
  new MutationObserver(() => {
    const text = el.textContent;
    if (text === written) return; // our own frame
    const target = parse(text);
    const from = value;
    value = target; written = text;
    stopActive(); // an app write always wins over a running count-up
    if (announceChange && from !== null && target !== null && from !== target) announce(`Wallet balance ${text} sats`);
    if (!raf || calmMotion() || from === null || target === null || from === target || !el.offsetParent) return;
    const duration = Math.min(900, 350 + Math.abs(target - from) / 20);
    let start = 0;
    let live = true;
    const stop = () => { live = false; if (frame) globalThis.cancelAnimationFrame?.(frame); frame = 0; clearTimeout(safety); };
    const finish = () => { stop(); written = text; el.textContent = text; };
    const step = now => {
      if (!live) return;
      start ||= now;
      const t = Math.min(1, Math.max(0, (now - start) / duration)), eased = 1 - Math.pow(1 - t, 3);
      if (t >= 1) return finish();
      written = Math.round(from + (target - from) * eased).toLocaleString();
      el.textContent = written;
      frame = raf(step);
    };
    // Always land on the app's exact text, even if frames are throttled (background tab).
    const safety = setTimeout(() => { if (live) finish(); }, duration + 150);
    stopActive = stop;
    frame = raf(step);
  }).observe(el, {childList: true, characterData: true, subtree: true});
}

// ── Success checkmark beside confirmed wallet results ──
const successText = /confirmed by mint|Cashu received and saved/;
function installSuccessCheck(id) {
  const el = document.getElementById(id);
  if (!el || typeof MutationObserver !== 'function') return;
  new MutationObserver(() => {
    if (el.querySelector('.success-check') || !successText.test(el.textContent)) return;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'success-check');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', '12'); circle.setAttribute('cy', '12'); circle.setAttribute('r', '10'); circle.setAttribute('pathLength', '1');
    const tick = document.createElementNS(ns, 'path');
    tick.setAttribute('d', 'M7.5 12.5l3 3 6-6.5'); tick.setAttribute('pathLength', '1');
    svg.append(circle, tick);
    el.prepend(svg);
  }).observe(el, {childList: true, characterData: true, subtree: true});
}

installEffectsToggle();
installStepTransitions();
installCountUp('wpAmount', {announceChange: true});
installCountUp('chipSats');
installSuccessCheck('wpStatus');
installSuccessCheck('wpReceiveInfo');
