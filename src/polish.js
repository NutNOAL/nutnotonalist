// Visual polish only: step transitions, balance count-up, confirmation stamp, balance
// redaction and a "reduce visual effects" switch. Everything here only observes the DOM and decorates
// it, so the wallet logic behaves exactly the same if this module fails or is absent.
const root = document.documentElement;
const media = query => globalThis.matchMedia?.(query) ?? {matches: false, addEventListener() {}};
const reducedMotion = media('(prefers-reduced-motion: reduce)');
const effectsKey = 'nutnoal-effects';
const effectsReduced = () => root.dataset.effects === 'reduced';
const calmMotion = () => reducedMotion.matches || effectsReduced();
const canAnimate = el => typeof el?.animate === 'function';

// ── Reduce visual effects: turns off the backdrop and motion (covers browsers without prefers-reduced-transparency, e.g. Safari) ──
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

// ── Confirmation stamp beside confirmed wallet results ──
const stamps = [[/confirmed by mint/, 'Confirmed'], [/Cashu received and saved/, 'Received']];
function installStamp(id) {
  const el = document.getElementById(id);
  if (!el || typeof MutationObserver !== 'function') return;
  new MutationObserver(() => {
    if (el.querySelector('.stamp')) return;
    const match = stamps.find(([pattern]) => pattern.test(el.textContent));
    if (!match) return;
    const stamp = document.createElement('span');
    stamp.className = 'stamp';
    stamp.setAttribute('aria-hidden', 'true'); // the status text already says it
    stamp.textContent = match[1];
    el.prepend(stamp);
  }).observe(el, {childList: true, characterData: true, subtree: true});
}

// ── Balance redaction: hidden behind a bar until tapped; the choice is remembered ──
// Visual only (shoulder-surfing). The number stays in the DOM, so screen readers still read it.
const balanceKey = 'nutnoal-balance';
function installBalanceRedaction() {
  const amount = document.getElementById('wpAmount');
  if (!amount) return;
  let hidden = true;
  try { hidden = localStorage.getItem(balanceKey) !== 'shown'; } catch {}
  const control = document.createElement('button');
  control.type = 'button';
  control.className = 'balance-hint';
  (amount.parentElement?.querySelector('.unit') ?? amount).after(control);
  amount.classList.add('balance-redactable');
  document.getElementById('chipSats')?.classList.add('balance-redactable');
  const apply = () => {
    if (hidden) root.dataset.balance = 'hidden'; else delete root.dataset.balance;
    control.textContent = hidden ? 'Show balance' : 'Hide balance';
  };
  const toggle = () => {
    hidden = !hidden;
    try { localStorage.setItem(balanceKey, hidden ? 'hidden' : 'shown'); } catch {}
    apply();
  };
  control.addEventListener('click', toggle);
  amount.addEventListener('click', toggle); // pointer shortcut; the button is the accessible control
  apply();
}

installEffectsToggle();
installStepTransitions();
installCountUp('wpAmount', {announceChange: true});
installCountUp('chipSats');
installStamp('wpStatus');
installStamp('wpReceiveInfo');
installBalanceRedaction();
