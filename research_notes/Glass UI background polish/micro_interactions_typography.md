# Micro-interactions, Motion & Typography Accents for a Minimal Vanilla Web App (2025–2026)

Context: privacy-focused Cashu/Lightning wallet + donation flow. Vanilla HTML/CSS/JS, self-hosted assets only, no CDNs. Current stack: Inter, Georgia italic `<em>` accents in h1, light-blue glass cards, bottom-sheet wallet panel, step pills, a 58px weight-350 balance, hash routing with a fade-up animation.

Code snippets below are illustrative and written for this report unless a source is named. They are not quoted from the sources. Facts and claims carry inline citations.

---

## 1. Restraint: durations, easings, what to animate

### Takeaway
Most UI motion should be short (about 100–300ms) and use a strong ease-out. Keep animation for rare or meaningful moments, such as a payment success, and leave high-frequency actions instant. That restraint is the main thing separating "premium" motion from "gimmicky" motion.

### Cited Findings
- NN/g: most UI animations should last 100–500ms. Simple feedback such as a checkbox or toggle should take about 100ms, and large changes such as a modal 200–300ms. At 500ms, animations "start to feel like a real drag". Animations are far more often too long than too short. — [NN/g Animation Duration](https://nngroup.com/articles/animation-duration)
- web.dev asymmetric timing: user-triggered responses should be fast (around 100ms, e.g. a sidebar opening on tap). Dismissal can be slower (around 300ms). — [web.dev Asymmetric animation timing](https://web.dev/asymmetric-animation-timing/)
- Emil Kowalski: ease-out is the best default for UI, and most animations should be under 300ms. — [Emil Kowalski, Great Animations](https://emilkowal.ski/ui/great-animations)
- Kowalski's published animation standards (his skills repo) give these values:
  - Frequency rule: actions used 100+ times a day (keyboard shortcuts, command palette) get no animation. Actions used tens of times a day (hover, list navigation) get reduced or no animation. Occasional actions (modals, drawers, toasts) get standard animation. Rare or first-time moments (onboarding, celebrations) can include "delight". Keyboard-initiated actions should never animate.
  - Easing by situation: enter/exit uses ease-out, on-screen move/morph uses ease-in-out, hover/color uses `ease`, constant motion uses linear. Avoid `ease-in` for UI. The built-in curves are "weak", so use stronger ones: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`.
  - Durations: button press 100–160ms; tooltips/small popovers 125–200ms; dropdowns 150–250ms; modals/drawers 200–500ms. Stagger 30–80ms between items.
  - Physicality: never animate from `scale(0)`. Start from `scale(0.9–0.97)` with `opacity:0`. Press feedback is `scale(0.97)` on `:active` with `transition: transform 160ms var(--ease-out)`, kept within 0.95–0.98.
  - Use CSS transitions, not keyframes, for anything triggered rapidly, because keyframes restart from zero when interrupted. Use `@starting-style` for JS-free entry animations.
  - Animate only `transform`/`opacity` where possible. Avoid animating padding, margin, width, height, top and left.
  - Accessibility: under reduced motion, keep opacity and color changes and remove transform movement ("fewer and gentler, not none"). Wrap hover transforms in `@media (hover:hover) and (pointer:fine)`.
  - Crossfades between overlapping states can use `filter: blur(2px)`. Keep blur under 20px, because heavy blur is expensive, especially in Safari.
  — [emilkowalski/skills STANDARDS.md](https://raw.githubusercontent.com/emilkowalski/skills/main/skills/review-animations/STANDARDS.md)
- web.dev suggests ease-outs of about 200–500ms. This range is wider than Kowalski's. Material Design notes that exits can be shorter than entrances. — [web.dev Choosing the right easing](https://web.dev/articles/choosing-the-right-easing); [Material Motion](https://m1.material.io/motion/duration-easing.html)

### Suggested token set (illustrative)
```css
:root {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);      /* enter / press release */
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);  /* on-screen moves */
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);   /* bottom sheet */
  --dur-press: 140ms;
  --dur-fast: 180ms;   /* hovers, pills */
  --dur-med: 260ms;    /* page/step change */
  --dur-sheet: 420ms;  /* wallet bottom sheet open */
}
```

### Inferences
- In a wallet, the balance and payment success are the "rare, meaningful" moments that justify extra motion. Step pills, buttons and nav fire often and should stay quiet and quick.
- Adopting `--ease-drawer` for the bottom sheet should make it feel iOS-native. Kowalski explicitly names it for drawers.

### Gaps
- No source settles one "correct" curve. The values above are practitioner recommendations, not standards.

---

## 2. Button hover/press, shine, glow, and focus rings (WCAG 2.2)

### Takeaway
Use a subtle `scale(0.97)` press with a fast ease-out, limit hover effects to fine pointers, and keep any shine or glow rare (for example, on the primary CTA only, once). For focus, a solid 2px or thicker outline with offset meets 2.4.13 Focus Appearance (AAA). A two-color ring keeps it visible on glass and gradient backgrounds.

### Cited Findings
- 2.4.13 Focus Appearance is **Level AAA**. When visible, an area of the focus indicator must be "at least as large as the area of a 2 CSS pixel thick perimeter of the unfocused component" and have "a contrast ratio of at least 3:1 between the same pixels in the focused and unfocused states." — [W3C Understanding 2.4.13](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance)
- W3C encourages a solid outline at least 2px thick. An indicator inset inside the component must be thicker (their example uses 3px). `outline-offset` is not required but can improve visibility. — [W3C Understanding 2.4.13](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance)
- Technique C40 (two-color focus indicator) is recommended where backgrounds vary, such as images, gradients or parallax. An indicator fails if only a 1px portion meets the contrast requirement. — [W3C Understanding 2.4.13](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance)
- Failures F55 (removing focus with script) and F78 (styling outlines so the indicator is invisible). — [W3C Understanding 2.4.13](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance)
- WCAG 2.2 also adds Focus Not Obscured. Numbering was confused in drafts. Per W3C's "What's New", the final numbering is 2.4.11 Focus Not Obscured (Minimum, AA), 2.4.12 (Enhanced, AAA), 2.4.13 Focus Appearance (AAA). — [W3C What's New in WCAG 2.2](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/); [WAI-IG mailing list on numbering](https://lists.w3.org/Archives/Public/w3c-wai-ig/2025JulSep/0031.html)
- Wrap hover transforms in `(hover:hover) and (pointer:fine)` so touch taps don't trigger "sticky" hovers. — [Kowalski STANDARDS](https://raw.githubusercontent.com/emilkowalski/skills/main/skills/review-animations/STANDARDS.md)

### Snippets (illustrative)
```css
.btn {
  transition: transform var(--dur-press) var(--ease-out),
              background-color var(--dur-fast) ease,
              box-shadow var(--dur-fast) ease;
  -webkit-tap-highlight-color: transparent;
}
.btn:active { transform: scale(0.97); }

@media (hover: hover) and (pointer: fine) {
  .btn-primary:hover { box-shadow: 0 6px 20px -8px rgb(37 99 235 / .55); }
}

/* Two-color focus ring (C40-style): dark outline + light halo works on light glass and dark mode */
:where(a, button, input, select, textarea, [tabindex]):focus-visible {
  outline: 2px solid #1d4ed8;          /* >=3:1 change vs unfocused */
  outline-offset: 2px;
  box-shadow: 0 0 0 5px rgb(255 255 255 / .9); /* halo sits outside the outline */
}
/* Never: :focus { outline: none } without a replacement (F78) */

/* One-shot shine sweep on the primary CTA only (pseudo-element, transform-only) */
.btn-primary { position: relative; overflow: hidden; isolation: isolate; }
.btn-primary::after {
  content: ""; position: absolute; inset: 0; z-index: -1; pointer-events: none;
  background: linear-gradient(110deg, transparent 35%, rgb(255 255 255 / .35) 50%, transparent 65%);
  transform: translateX(-120%);
}
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .btn-primary:hover::after { transform: translateX(120%); transition: transform 700ms var(--ease-out); }
}
```
- Bottom-sheet relevance for 2.4.11: a fixed sheet or sticky footer must not fully cover a focused element. `scroll-padding-bottom` set to the sheet height helps. (Inference from the 2.4.11 definition above.)

### Inferences
- A looping glow or shimmer on a donation CTA tends to read as "crypto-gimmicky". A hover-only sweep that fires once per hover, or nothing at all, reads as more restrained.
- `box-shadow` rings are clipped by `overflow:hidden` parents. Glass cards often use overflow hidden, so prefer `outline`, which is not clipped by the element's own overflow, and test inside cards.

### Gaps
- No primary source benchmarks "shine sweep" perception. The guidance here is aesthetic judgment.

---

## 3. View Transitions API (same-document) for hash/step navigation

### Takeaway
Same-document view transitions became Baseline Newly Available on 2025-10-14, when Firefox 144 shipped. By late 2026 they work in all three engines. **Firefox's initial implementation lacks transition `types`**, so feature-detect, and use classes or attributes instead of types for direction.

### Cited Findings
- Firefox 144 (14 Oct 2025) added `document.startViewTransition()`, `view-transition-name`, `view-transition-class`, `match-element`, and `:active-view-transition`. That made the feature Baseline Newly available. Firefox did **not** include view transition types, and web.dev recommends a progressive-enhancement helper if you rely on them. — [web.dev, Same-document view transitions are Baseline](https://web.dev/blog/same-document-view-transitions-are-now-baseline-newly-available); [web-features explorer](https://web-platform-dx.github.io/web-features-explorer/features/view-transitions); [Chrome: View transitions 2025](https://developer.chrome.com/blog/view-transitions-in-2025)
- Official fallback pattern: `if (!document.startViewTransition) { updateTheDOMSomehow(); return; } document.startViewTransition(() => updateTheDOMSomehow());`. Each `view-transition-name` must be unique, or the transition is skipped. Promises: `ready` (pseudo-elements created; rejects if it can't start), `updateCallbackDone`, `finished`. While an async update callback runs, "the page is frozen", so keep it short. — [Chrome for Developers, same-document VT](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)
- Reduced-motion snippet from Chrome docs: `@media (prefers-reduced-motion){ ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*){ animation:none !important; } }`. The docs add that reduced motion "doesn't mean the user wants no motion", so consider a subtler crossfade. — [Chrome for Developers](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)
- Types API: `startViewTransition({ update, types: ['slide', direction] })` with `html:active-view-transition-type(forwards)`. — [Chrome for Developers](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)

### Snippet: hash router with VT + fallback + direction without types (illustrative)
```js
const order = ['#amount', '#pay', '#done'];
let current = location.hash || order[0];

function render(hash) { /* swap visible step, update pills, aria-current */ }

window.addEventListener('hashchange', () => {
  const next = location.hash || order[0];
  const dir = order.indexOf(next) >= order.indexOf(current) ? 'forward' : 'back';
  current = next;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduce) { render(next); return; }
  document.documentElement.dataset.navDir = dir;   // instead of types (Firefox gap)
  const t = document.startViewTransition(() => render(next));
  t.finished.finally(() => delete document.documentElement.dataset.navDir);
  // move focus to the new step heading for SR/keyboard users after update:
  t.updateCallbackDone.then(() => document.querySelector('[data-step-active] h2')?.focus({ preventScroll: true }));
});
```
```css
::view-transition-old(root), ::view-transition-new(root) {
  animation-duration: var(--dur-med);
  animation-timing-function: var(--ease-out);
}
@keyframes vt-out { to { opacity: 0; transform: translateX(var(--vt-shift, -12px)); } }
@keyframes vt-in  { from { opacity: 0; transform: translateX(calc(var(--vt-shift, -12px) * -1)); } }
html[data-nav-dir="back"] { --vt-shift: 12px; }
::view-transition-old(root) { animation-name: vt-out; }
::view-transition-new(root) { animation-name: vt-in; }
/* Keep balance & pills stable across steps (no crossfade flicker) */
.balance { view-transition-name: balance; }
.step-pills { view-transition-name: pills; }
@media (prefers-reduced-motion: reduce) {
  ::view-transition-old(root), ::view-transition-new(root) { animation: none; } /* or plain 120ms fade */
}
```

### Inferences
- Shifting by 8–16px instead of a full-width slide keeps step changes subtle and vestibular-safe.
- Naming persistent elements (balance, pills) stops them crossfading and is the cheapest premium effect. Names must be unique per page state, which is easy in a single-page hash app.
- `backdrop-filter` on glass cards is snapshotted during VT. Test for blur flashing in Safari and Firefox (see section 8).

### Gaps
- Whether Firefox has shipped VT types by late 2026 is unverified. Feature-detect with `'types' in ViewTransition.prototype` or avoid types.

---

## 4. Balance and number animation; Inter features; self-hosting; alternative fonts

### Takeaway
Use tabular figures (`font-variant-numeric: tabular-nums`) on the balance so digits don't jitter. Animate counters briefly (about 400–700ms ease-out) only on real balance changes, never on every render. Inter 4.x is OFL, ships variable roman and italic files with an `opsz` axis (Inter Display), and supports cv/ss features that suit a large display number.

### Cited Findings
- Inter is free and open source under SIL OFL 1.1. Features include `tnum` (tabular numbers), `zero` (slashed zero), `case`, `frac`, `ss01` (alternate digits), `ss02` (disambiguation), `ss03` (round quotes), cv01–cv13 (e.g. cv02 open 4, cv05 l with tail, cv08 serifed I, cv10 G with spur, **cv11 single-storey a**, cv12/cv13 compact f/t). The optical size ranges from "text" to "display". rsms recommends `font-feature-settings: 'liga' 1, 'calt' 1` on root as a Chrome fix. — [rsms.me/inter](https://rsms.me/inter/)
- Inter 4.0 added six "Display" designs on an `opsz` variable axis, also shipped as a static "Inter Display" family. A 4.0 beta removed the `ital` axis, so there are two variable files (roman and italic). Latest listed release is 4.1, which added hinted WOFF files. — [rsms/inter releases](https://github.com/rsms/inter/releases)
- Inter defaults to proportional figures, and `tnum` makes digits equal width. — [Blender issue on Inter features](https://projects.blender.org/blender/blender/issues/112748)
- Third-party guide shows setting `font-variation-settings: 'opsz' 32` for display sizes and notes browser dependence. — [Lexington Themes Inter guide](https://lexingtonthemes-com.pages.dev/blog/inter-stylistic-sets-css-tailwind)
- `@property` (needed to animate a typed custom property) is supported in Firefox from 128. caniuse marks it supported across modern Chrome, Safari and Firefox. — [caniuse @property](https://caniuse.com/mdn-css_at-rules_property)
- Mozilla bugs reported Firefox issues animating registered `<number>` or `<integer>` custom properties (bug 1865534, closed as duplicate) and with WAAPI `animate()` on custom properties (bug 1872231). Current status is unclear. — [Bugzilla 1865534](https://bugzilla.mozilla.org/show_bug.cgi?id=1865534); [Bugzilla 1872231](https://bugzilla.mozilla.org/show_bug.cgi?id=1872231)
- Geist is SIL OFL, distributed as OTF, WOFF2 and variable from GitHub, and self-hostable via `@fontsource-variable/geist`. — [Vercel Geist](https://vercel.com/font/geist); [vercel/geist-font](https://github.com/vercel/geist-font)
- Instrument Serif (including Italic) is SIL OFL 1.1, © Instrument Serif Project Authors 2022. Some download sites wrongly label it "personal use", but the OFL is authoritative. The OFL allows embedding and self-hosting. Redistributing the font itself must keep it under the OFL. — [Fontsource Instrument Serif](https://fontsource.org/fonts/instrument-serif/about); [OFL FAQ](https://openfontlicense.org/ofl-faq/)

### Snippets (illustrative)
Self-host Inter variable (download `InterVariable.woff2` and `InterVariable-Italic.woff2` from the GitHub release. Keep `OFL.txt` alongside.)
```css
@font-face {
  font-family: "InterVariable";
  src: url("/fonts/InterVariable.woff2") format("woff2");
  font-weight: 100 900; font-style: normal; font-display: swap;
}
@font-face {
  font-family: "InterVariable";
  src: url("/fonts/InterVariable-Italic.woff2") format("woff2");
  font-weight: 100 900; font-style: italic; font-display: swap;
}
:root { font-family: InterVariable, system-ui, sans-serif; font-feature-settings: "liga" 1, "calt" 1; }
```
```html
<link rel="preload" href="/fonts/InterVariable.woff2" as="font" type="font/woff2" crossorigin>
```
Balance styling
```css
.balance {
  font-size: clamp(44px, 12vw, 58px);
  font-weight: 350;
  font-variant-numeric: tabular-nums;          /* = tnum, no width jitter while counting */
  font-feature-settings: "liga" 1, "calt" 1, "ss01" 1, "cv11" 1; /* optional: open digits, single-storey a */
  font-optical-sizing: auto;                   /* uses opsz → Display design at large sizes */
  letter-spacing: -0.025em;                    /* tighten large display text */
  line-height: 1;
}
.balance .unit { font-size: .4em; letter-spacing: 0; color: var(--muted); } /* "sat" */
```
Note: setting `font-feature-settings` on an element **replaces** the inherited list, so repeat `liga`/`calt`. `font-variant-numeric` composes separately and is safer.

Counter: JS (works everywhere, most controllable)
```js
function animateBalance(el, from, to, ms = 600) {
  if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = to.toLocaleString(); return;
  }
  const t0 = performance.now(), ease = t => 1 - Math.pow(1 - t, 4); // easeOutQuart
  el.setAttribute('aria-busy', 'true');
  (function frame(now) {
    const p = Math.min((now - t0) / ms, 1);
    el.textContent = Math.round(from + (to - from) * ease(p)).toLocaleString();
    p < 1 ? requestAnimationFrame(frame) : el.removeAttribute('aria-busy');
  })(t0);
}
```
Put the accessible final value in a separate live region, e.g. `<span class="sr-only" aria-live="polite">Balance 2,100 sats</span>`, so screen readers don't hear every intermediate frame.

Counter: pure CSS `@property` (illustrative. Verify in Firefox, see bugs above.)
```css
@property --n { syntax: "<integer>"; initial-value: 0; inherits: false; }
.balance-css { counter-reset: n var(--n); transition: --n 600ms var(--ease-out); }
.balance-css::after { content: counter(n); }
```
Limitation: `counter()` cannot format thousands separators or decimals and is not ideal for screen readers. Prefer JS for money.

### Inferences
- `tabular-nums` matters more than the animation itself. Without it, a counting number shifts width every frame and looks cheap.
- Inter Display through `opsz` gives a "premium" large-number look for free if `font-optical-sizing:auto` is respected. Weight 350 is already a good, modern, light display choice.
- Accent-font options: keep Georgia (zero bytes, system font) or self-host Instrument Serif Italic (OFL) for a more editorial `<em>`. Geist (OFL) is a credible Inter alternative but adds no clear benefit when Inter is already in use.

### Gaps
- Exact WOFF2 sizes for InterVariable 4.1 were not found on the release page. Measure after download. Subsetting to Latin with `pyftsubset` typically cuts size substantially (no figure verified).
- The numeric `opsz` range for Inter was not confirmed from the primary source. Third-party usage implies about 14–32.

---

## 5. Typography accents: gradient text, text-wrap, letter-spacing

### Takeaway
`text-wrap: balance` on headings is safe (Baseline). `text-wrap: pretty` is progressive (Chrome/Edge 117+, Safari 26; not Firefox as of the latest data). Tighten tracking on big headings. Use gradient text sparingly, with a solid-color fallback, and check contrast at the gradient's lightest stop.

### Cited Findings
- `text-wrap: pretty` is supported in Chrome/Edge 117 and Safari 26. Firefox did not support it as of caniuse data (through v155 listed). The feature is "Limited availability" and not Baseline. — [web.dev Sept 2025](https://web.dev/blog/web-platform-09-2025); [caniuse text-wrap pretty](https://caniuse.com/wf-text-wrap-pretty); [web-features explorer](https://web-platform-dx.github.io/web-features-explorer/features/text-wrap-pretty)
- WebKit introduced its own `pretty` implementation, which improves rag, widows and hyphenation. — [WebKit blog](https://webkit.org/?p=16547)

### Snippets (illustrative)
```css
h1, h2, .step-title { text-wrap: balance; letter-spacing: -0.02em; line-height: 1.1; }
p, .lede { text-wrap: pretty; }   /* ignored where unsupported = harmless */

h1 em {                            /* Georgia / Instrument Serif italic accent */
  font-family: "Instrument Serif", Georgia, serif;
  font-style: italic; font-weight: 400;
  letter-spacing: -0.01em;         /* serifs need less tightening than Inter */
  color: #1e40af;                  /* solid fallback */
}
@supports (background-clip: text) or (-webkit-background-clip: text) {
  h1 em.gradient {
    background: linear-gradient(100deg, #1e3a8a, #2563eb 60%, #0ea5e9);
    -webkit-background-clip: text; background-clip: text;
    color: transparent;
  }
}
@media (forced-colors: active) { h1 em.gradient { background: none; color: CanvasText; } }
```

### Inferences
- With gradient text, contrast must be checked against the **lightest** stop, and against the glass background behind it, which may vary. Keep all stops at or above 4.5:1 for body-size text, or at or above 3:1 for large text (WCAG 1.4.3 thresholds; standard knowledge, not re-fetched here). Light-blue glass behind sky-blue gradient text is a likely failure, so use deep blues.
- Do not animate gradient text (shimmer loops). It is classic "gimmick" territory and causes continuous repaints.

### Gaps
- No primary benchmark found for the ideal negative tracking per size. -0.02em to -0.03em at 40px and up is common practice (Inter's dynamic-metrics guidance was not retrievable in this session).

---

## 6. Entrance and stagger, skeletons, success/checkmark animations

### Takeaway
Use `@starting-style` (Baseline since Firefox 129, Aug 2024) for JS-free entrance of cards and sheets. Stagger 30–80ms with small offsets. Prefer skeletons only for loads over about 300ms. For payment success, a single SVG stroke-draw checkmark of about 400–600ms is the one place a little "delight" is justified.

### Cited Findings
- `@starting-style` and `transition-behavior: allow-discrete` are Baseline Newly available, and both reached it with Firefox 129 (Chrome/Edge 117, Safari 17.4 for allow-discrete). Put `allow-discrete` inside the `transition` shorthand, because if it comes before the shorthand it is ignored. — [web.dev Baseline entry animations](https://web.dev/blog/baseline-entry-animations); [MDN transition-behavior](https://developer.mozilla.org/docs/Web/CSS/transition-behavior); [MDN @starting-style](https://developer.mozilla.org/docs/Web/CSS/Reference/At-rules/@starting-style)
- Rare or celebratory moments may include delight, and stagger is 30–80ms. — [Kowalski STANDARDS](https://raw.githubusercontent.com/emilkowalski/skills/main/skills/review-animations/STANDARDS.md)
- WCAG 2.2.2 Pause, Stop, Hide applies to animation that starts automatically rather than from user action. — [W3C Understanding 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions)

### Snippets (illustrative)
Bottom sheet with `@starting-style` (works with `<dialog>` or `[popover]`)
```css
.sheet {
  transform: translateY(0); opacity: 1;
  transition: transform var(--dur-sheet) var(--ease-drawer),
              opacity 200ms ease,
              display var(--dur-sheet) allow-discrete,
              overlay var(--dur-sheet) allow-discrete;
}
@starting-style { .sheet[open], .sheet:popover-open { transform: translateY(100%); opacity: 0; } }
.sheet:not([open]):not(:popover-open) { transform: translateY(100%); opacity: 0; }
```
Stagger entrance (replacing a generic fade-up)
```css
.card { animation: rise 360ms var(--ease-out) both; animation-delay: calc(var(--i, 0) * 50ms); }
@keyframes rise { from { opacity: 0; transform: translateY(8px) scale(.985); } }
@media (prefers-reduced-motion: reduce) { .card { animation: fade 200ms ease both; } @keyframes fade { from { opacity: 0; } } }
```
(`style="--i:0"`, `--i:1`, and so on, set inline or by JS. Cap at about 4–5 items so the last one is not late.)

Skeleton (static shimmer only when motion is allowed)
```css
.skeleton { background: rgb(15 23 42 / .06); border-radius: 8px; color: transparent; }
@media (prefers-reduced-motion: no-preference) {
  .skeleton { background: linear-gradient(90deg, rgb(15 23 42/.06) 25%, rgb(15 23 42/.11) 50%, rgb(15 23 42/.06) 75%) 0 0 / 200% 100%;
              animation: sk 1.4s linear infinite; }
  @keyframes sk { to { background-position: -200% 0; } }
}
```
Mark containers `aria-busy="true"` while loading. Show skeletons only after about 300ms so fast mint/melt calls don't flash.

Payment-success checkmark (SVG stroke-dashoffset)
```html
<svg class="check" viewBox="0 0 52 52" aria-hidden="true">
  <circle class="check-ring" cx="26" cy="26" r="24" pathLength="1"/>
  <path class="check-tick" d="M15 27 l7 7 l15 -16" pathLength="1"/>
</svg>
<p role="status">Payment received</p>
```
```css
.check { width: 56px; height: 56px; fill: none; stroke: #16a34a; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.check-ring, .check-tick { stroke-dasharray: 1; stroke-dashoffset: 1; }
.check-ring { animation: draw 500ms var(--ease-out) forwards; }
.check-tick { animation: draw 320ms var(--ease-out) 380ms forwards; }
@keyframes draw { to { stroke-dashoffset: 0; } }
@media (prefers-reduced-motion: reduce) { .check-ring, .check-tick { animation: none; stroke-dashoffset: 0; } }
```
(`pathLength="1"` removes the need for `getTotalLength()`.) Pair it with `role="status"` text so success is not conveyed by animation alone. Optional: `navigator.vibrate?.(20)` on Android.

### Inferences
- A single success moment (checkmark plus balance count-up) is enough. Confetti or particle bursts would undercut the calm, privacy-focused tone.
- Stagger should run only on first load of a view, not on every hash change, in keeping with the frequency rule.

### Gaps
- No primary source on the ideal skeleton delay threshold. 300ms is common practice, not a cited standard.

---

## 7. Dark mode via `prefers-color-scheme` / `light-dark()`

### Takeaway
`light-dark()` is Baseline (May 2024: Chrome 123, Firefox 120, Safari 17.5) and requires `color-scheme: light dark`. Unsupported browsers drop the declaration entirely, so give a plain fallback first.

### Cited Findings
- First supported in Chrome/Edge 123, Firefox 120, Safari 17.5. Baseline Newly available May 2024. — [web.dev light-dark](https://web.dev/articles/light-dark); [MDN light-dark()](https://developer.mozilla.org/docs/Web/CSS/color_value/light-dark)
- Requires `color-scheme: light dark`, typically on `:root`. — [MDN](https://developer.mozilla.org/docs/Web/CSS/color_value/light-dark)
- Unsupporting browsers revert to initial values, "risking severe visual breakage". — [Adobe compat notes](https://shadow-dom-css.adobe.com/features/light-dark)

### Snippet (illustrative)
```css
:root {
  color-scheme: light dark;
  --bg: #eef5ff;                                   /* fallback */
  --bg: light-dark(#eef5ff, #0b1220);
  --glass: light-dark(rgb(255 255 255 / .55), rgb(20 30 50 / .55));
  --glass-border: light-dark(rgb(255 255 255 / .7), rgb(255 255 255 / .08));
  --text: light-dark(#0f172a, #e5edf9);
  --accent: light-dark(#1d4ed8, #7cb0ff);          /* lighter accent in dark for contrast */
  --focus: light-dark(#1d4ed8, #9cc2ff);
}
```
A manual toggle can set `color-scheme: dark` on `:root`, and `light-dark()` follows it automatically.

### Inferences
- Glass on dark backgrounds needs lower white alpha and a faint 1px border. Shadows mostly disappear, so rely on borders and inner highlights.
- Re-check the gradient-text and focus-ring contrast separately in dark mode.

### Gaps
- None material.

---

## 8. Pitfalls: reduced motion, vestibular, INP/jank, battery, glass blur cost

### Takeaway
Respect `prefers-reduced-motion` by swapping movement for opacity, not by deleting all feedback. Animate only transform and opacity. Do not animate `backdrop-filter` or put large blurred layers over scrolling or animating content. That combination is the most frequently reported source of mobile jank.

### Cited Findings
- WCAG 2.3.3 Animation from Interactions (AAA): "Motion animation triggered by interaction can be disabled" unless essential. Non-essential motion can trigger vestibular reactions such as dizziness, nausea and headaches. Sufficient technique C39 uses `prefers-reduced-motion`. — [W3C Understanding 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions)
- Reduced motion should mean fewer and gentler animations, not none. Keep opacity and color, remove transforms. — [Kowalski STANDARDS](https://raw.githubusercontent.com/emilkowalski/skills/main/skills/review-animations/STANDARDS.md); [Chrome VT docs](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)
- `backdrop-filter` can defeat picture caching in Firefox, so "the entire page is rendered for every scroll". Users report severe lag with blur over scrolling content, which disappears when the filter is disabled. — [Bugzilla 1732817](https://bugzilla.mozilla.org/show_bug.cgi?id=1732817)
- Firefox reportedly used about 2x more GPU than Chrome for a backdrop-filter animation. — [Bugzilla 1769944](https://bugzilla.mozilla.org/show_bug.cgi?id=1769944)
- `filter: blur()` is hardware-accelerated "but that doesn't make it free". Cost escalates with blur radius and layer size. — [Motion.dev performance tier list](https://motion.dev/blog/web-animation-performance-tier-list)
- Chrome's animated-blur guidance: rather than animating a live blur radius, pre-render stepped blur layers and crossfade their opacity. — [Chrome animated blur](https://developer.chrome.com/blog/animated-blur.md.txt)
- Use CSS transitions for rapidly retriggered interactions (they are interruptible). Avoid layout-property animation. — [Kowalski STANDARDS](https://raw.githubusercontent.com/emilkowalski/skills/main/skills/review-animations/STANDARDS.md)

### Snippet: global reduced-motion safety net (illustrative)
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 1ms !important; animation-iteration-count: 1 !important;
    transition-duration: 1ms !important; scroll-behavior: auto !important;
  }
  /* then opt specific opacity fades back in with explicit rules if desired */
}
```
```js
const rm = matchMedia('(prefers-reduced-motion: reduce)');
let reduceMotion = rm.matches; rm.addEventListener('change', e => reduceMotion = e.matches);
```

### Inferences
- **INP:** keep handlers synchronous and minimal. Update the UI first (press state, optimistic pill change), then do network or crypto work (Cashu blinding, proof selection) after yielding, e.g. `await new Promise(r => setTimeout(r))` or `scheduler.yield?.()`. No source here measures this directly.
- **Battery:** infinite animations (shimmer, pulsing glow, animated gradient backgrounds) keep the compositor busy. Stop them when hidden (`document.hidden` / `visibilitychange`) and avoid them on idle screens. This is especially relevant to a "Glass UI background" effort.
- **Glass:** keep `backdrop-filter` blur radius modest (e.g. 12–20px). Never transition the blur value. During sheet open, animate the sheet's transform, not its blur. Consider `@media (prefers-reduced-transparency: reduce)` to use opaque cards (limited browser support; not verified here).
- **Premium vs gimmicky:** premium means short, ease-out, small distances (4–16px), consistent tokens, motion that explains state, and one celebratory moment. Gimmicky means loops, bounces in routine UI, long durations (over 500ms), scale from 0, parallax, and animated gradients.

### Gaps
- No source ties `backdrop-filter` to measured INP numbers. The jank evidence comes from bug reports, not lab benchmarks.
- `prefers-reduced-transparency` support status for 2026 was not checked.
