# Modern background techniques for a light-blue frosted-glass single-page app (2025–2026)

Context: vanilla HTML/CSS/JS, self-hosted only, Inter, bg `#eaf3f8`, text `#263e50`, accent `#367498`, primary `#235f80`, radial-gradient body, two fixed `filter: blur(70px)` orbs, glass cards with `backdrop-filter`.

Note on snippets: code blocks labelled "(composed)" are my own syntheses that apply the cited techniques to this palette. They are not copied from a source. Test them before shipping. Code labelled "(source)" is quoted or adapted from the cited page.

---

## 1. Animated mesh gradients and CSS-only "aurora": which techniques are GPU-cheap and which repaint heavily?

### Takeaway
Animate **`transform` and `opacity` on pre-blurred blob layers**. That stays on the compositor and is the cheapest route. Animating gradient values (`@property` colours/positions, `background-position`) forces a repaint of the whole layer on every frame. Keep the current static blurred orbs and move them only with `transform`, slowly.

### Cited Findings
- Changes to properties rendered in their own layer, such as transform and opacity, are handled in composition and don't trigger a repaint — [MDN: Animation performance and frame rate](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/Animation_performance_and_frame_rate)
- web.dev: animating properties that change layout or cause painting is particularly expensive. Prefer transform and opacity — [web.dev: How to create high-performance CSS animations](https://web.dev/articles/animations-guide)
- Custom properties (including `@property`-registered ones) do **not** animate on the compositor. Bramus found that the cost comes from custom properties in animations in general, not from `@property` specifically — [Bram.us: The gotcha with @property](https://www.bram.us/2023/02/01/the-gotcha-with-property)
- `@property` makes gradient colour stops interpolatable. Without registration, gradient colours can't be smoothly animated — [DEV / Temani Afif: We can finally animate CSS gradient](https://dev.to/afif/we-can-finally-animate-css-gradient-kdk)
- Animating gradients causes many repaints and can cause serious performance problems — [Frontend Masters: Design for Developers, Animated gradients](https://frontendmasters.com/courses/design-for-developers/animated-gradients)
- A dev guide advises a static mesh plus a subtle overlay animation instead of animating mesh gradients directly, because each radial gradient triggers a repaint — [Gradient Craft guide](https://camoa.github.io/dev-guides/css/css-craft/gradient-craft)
- Repaint time scales with layer size, so smaller layers are cheaper — [Motion docs: Performance](https://motion.dev/docs/performance)
- WebKit bug: a gradient transition inside a blurred element renders oddly, with only the central portion changing — [WebKit Bugzilla 285296](https://bugs.webkit.org/show_bug.cgi?id=285296)

### Snippets

**A. Compositor-only drifting orbs (composed). Recommended upgrade of the current orbs.**
```css
.orb {
  position: fixed; z-index: -1; pointer-events: none;
  width: 42vmax; aspect-ratio: 1; border-radius: 50%;
  filter: blur(70px);            /* rasterised once; then only transformed */
  opacity: .55;
  will-change: transform;        /* promote to own layer; only on the 2-3 orbs */
  animation: drift 38s ease-in-out infinite alternate;
}
.orb--a { top: -12vmax; left: -10vmax;
  background: radial-gradient(circle at 30% 30%, #9fd0ea, #367498 70%); }
.orb--b { bottom: -14vmax; right: -12vmax; animation-duration: 46s; animation-delay: -12s;
  background: radial-gradient(circle at 60% 40%, #cfe6f3, #7fb4d3 70%); }
.orb--c { top: 35vh; left: 55vw; width: 28vmax; opacity: .35; animation-duration: 54s;
  background: radial-gradient(circle, #e3d9f7, transparent 70%); } /* faint lilac accent */

@keyframes drift {
  0%   { transform: translate3d(0,0,0) scale(1) rotate(0deg); }
  50%  { transform: translate3d(6vw,4vh,0) scale(1.08) rotate(20deg); }
  100% { transform: translate3d(-4vw,8vh,0) scale(.95) rotate(-10deg); }
}
@media (prefers-reduced-motion: reduce) { .orb { animation: none; } }
```
Why it's cheap: the blur is painted once into the layer. Keyframes change only `transform`, which is composited (MDN, web.dev above). Use long durations (30–60 s) and small offsets to keep the feel calm.

**B. Static CSS mesh gradient (composed).** No animation means zero ongoing cost. It can replace or augment the body gradient.
```css
body {
  background-color: #eaf3f8;
  background-image:
    radial-gradient(at 12% 8%,  hsl(200 70% 88%) 0px, transparent 50%),
    radial-gradient(at 88% 12%, hsl(210 60% 90%) 0px, transparent 45%),
    radial-gradient(at 70% 85%, hsl(195 55% 86%) 0px, transparent 50%),
    radial-gradient(at 5% 90%,  hsl(255 50% 93%) 0px, transparent 40%);
  background-attachment: fixed;   /* or put it on a fixed ::before to avoid repaint-on-scroll quirks */
}
```

**C. `@property` animated aurora (composed). Pretty, but repaints every frame.** Use it only on a small element (a hero strip or a card border), never on a full-viewport layer.
```css
@property --a { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
.aurora-strip {
  height: 220px;
  background: conic-gradient(from var(--a) at 50% 60%,
     #cfe6f3, #9fd0ea, #e3d9f7, #bfe3f0, #cfe6f3);
  filter: blur(40px); opacity: .6;
  animation: spin 30s linear infinite;
}
@keyframes spin { to { --a: 360deg; } }
@media (prefers-reduced-motion: reduce) { .aurora-strip { animation: none; } }
```
A cheaper equivalent: draw the conic gradient once on an oversized element and rotate the **element** with `transform: rotate()`. The result looks almost the same and stays composited.

**D. Animating `background-position` on a 400%-sized gradient.** This is the classic "animated gradient" trick. It repaints every frame (paint property). Avoid it for full-screen backgrounds.

### Inferences
- Ranking, cheapest first: static mesh (B) < transform-animated pre-blurred orbs (A) < rotating an element carrying a conic gradient < `@property`/`background-position` gradient animation (C/D), which repaints the full layer every frame.
- Moving orbs under `backdrop-filter` glass cards still forces the backdrop blur to be recomputed each frame for every card that overlaps them. Compositing is cheap; recomputing backdrop blur is not. This is the hidden cost in a glass UI. Keep orb motion slow, or pause it while the user interacts (see section 4 for the pause pattern).
- Set `will-change` on only the 2–3 orb elements. Each one allocates a GPU layer the size of the orb, and blurred 42vmax layers are large.

### Gaps
- I found no published benchmark that directly compares a transform-animated blurred blob with `@property` gradient animation in fps, GPU %, or battery. Profile in DevTools (Performance panel → "Paint" and the Layers panel).

---

## 2. SVG noise/grain overlays (feTurbulence)

### Takeaway
A **static** fractal-noise SVG tile at low opacity is the standard fix for gradient banding and adds a premium "paper" texture. It costs almost nothing once it's rasterised as a background image. Live `filter: url(#grain)` on elements and animated grain are CPU-heavy and should be avoided on a wallet UI.

### Cited Findings
- Adding noise makes flat colours and gradients look more realistic. The CSS-Tricks method combines SVG noise, CSS `filter` contrast/brightness and `mix-blend-mode` — [CSS-Tricks: Grainy Gradients](https://css-tricks.com/?p=351302)
- feTurbulence generates alpha-channel noise, so the result is semi-transparent — same source (search snippet) — [CSS-Tricks](https://css-tricks.com/?p=351302)
- Ana Tudor (Frontend Masters, 2025) frames grain as a fix for gradient **banding**. Her displacement method moves the gradient's own pixels, so the palette stays exact. Overlay methods shift brightness, saturation or hue, and lowering noise opacity weakens the banding fix — [Frontend Masters blog: Grainy Gradients](https://blog.master.dev/grainy-gradients/)
- Tudor's parameters: `type='fractalNoise'`. `baseFrequency` must be positive and non-integer, and larger values give finer grain (she uses `.9713`). `numOctaves` 3–4 is the sweet spot; above about 4 the cost isn't worth it. Always set `color-interpolation-filters='sRGB'` for consistent cross-browser output. Constrain the filter region with `x=0 y=0 width=1 height=1` or `clip-path: inset(0)` — [Frontend Masters blog](https://blog.master.dev/grainy-gradients/)
- (source) Tudor's displacement filter:
  ```html
  <svg width='0' height='0' aria-hidden='true'>
    <filter id='grain' color-interpolation-filters='sRGB' x='0' y='0' width='1' height='1'>
      <feTurbulence type='fractalNoise' baseFrequency='.9713' numOctaves='4'/>
      <feDisplacementMap in='SourceGraphic' scale='150' xChannelSelector='R'/>
      <feBlend in2='SourceGraphic'/>
    </filter>
  </svg>
  ```
  `filter:` applies to the element's text and shadows too, so put the gradient on a `z-index:-1` pseudo-element. The CSS `filter()` image function would avoid this but is Safari-only — [Frontend Masters blog](https://blog.master.dev/grainy-gradients/)
- SVG noise files are small but can be CPU-heavy to render because of how SVG filters work — (search snippet, habr article) [habr: noise article](https://habr.com/en/articles/780840)
- Generators: fffuel "gggrain" — [fffuel.co/gggrain](https://fffuel.co/gggrain/); the Grainy Gradient Playground is referenced in the freeCodeCamp guide — [freeCodeCamp: Grainy CSS backgrounds using SVG filters](https://www.freecodecamp.org/news/grainy-css-backgrounds-using-svg-filters/)

### Snippets

**A. Static grain overlay as a data-URI (composed). Recommended.**
```css
body::after {
  content: ""; position: fixed; inset: 0; z-index: 0; pointer-events: none;
  opacity: .06;                       /* .04–.08 on light bg; higher looks dirty */
  mix-blend-mode: multiply;           /* or soft-light/overlay; multiply only darkens: safe on light */
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .9 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  background-size: 160px 160px;       /* tile; stitchTiles avoids seams */
}
/* cards/content need z-index ≥ 1 above the overlay, or put the overlay at z-index:-1 above the orbs */
```
- `stitchTiles='stitch'` makes the tile seamless. The `feColorMatrix` converts the noise to black with noise-driven alpha, so the grain is neutral, not rainbow.
- Even better for CSP and perf: render it once to a 128–256 px PNG/WebP (about 10–30 KB) and self-host it. Then no SVG filter runs at all.
- For CSP: data-URI images need `img-src data:` in the Content-Security-Policy. A self-hosted `/img/grain.png` avoids that.

**B. Grain inside glass cards (composed).** Gives them a frosted-acrylic feel, like Windows/Fluent "acrylic".
```css
.glass {
  background:
    url("/img/grain.png") repeat, /* same tile, ~4% visible via alpha */
    rgb(255 255 255 / .55);
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
}
```

**C. Animated grain ("film flicker").** The usual technique jitters the overlay's `transform: translate()` in `steps()`, which is composited and cheap-ish. The alternative animates `baseFrequency` or `seed`, which re-runs the SVG filter and is expensive. For a calm finance UI, don't animate grain. If you do, use transform steps and disable it under `prefers-reduced-motion`.

### Inferences
- On a very light, low-contrast palette like `#eaf3f8`→white, banding shows mostly on 8-bit and cheap panels in large soft gradients and in the blurred orbs. A 4–6% grain overlay is the standard remedy.
- A static background-image tile costs one decode, then it is composited. That is negligible compared with the backdrop-filter blur already on the page.

### Gaps
- No quantitative perf data comparing a data-URI SVG with a PNG tile. In principle, the browser rasterises an SVG background image once per size, but I didn't find a source confirming that caching behaviour for every engine.

---

## 3. Subtle grid, dot and line patterns with radial-mask fade (Linear/Vercel/Stripe look)

### Takeaway
Use a repeating `radial-gradient` (dots) or a pair of `linear-gradient`s (grid lines) on a fixed pseudo-element, faded out with `mask-image: radial-gradient(...)`. It's pure CSS, static, cheap, and baseline-supported. Keep the `-webkit-mask-image` prefix for older Safari.

### Cited Findings
- Aceternity's "Background Dots Masked" block uses a dot pattern plus a radial CSS mask that fades from the centre, giving a spotlight around centred content — [Aceternity UI: Background with dots masked](https://ui.aceternity.com/blocks/backgrounds/background-with-dots-masked)
- MDN's mask-image reference shows radial-gradient masks such as `mask-image: radial-gradient(black 50%, transparent 60%)` — [MDN: mask-image](https://developer.mozilla.org/docs/Web/CSS/mask-image)
- Michelle Barker demos a dotted gradient on a pseudo-element with mask-image applied — [CodePen: michellebarker](https://codepen.io/michellebarker/pen/eYrKrKJ); halftone patterns — [CSS IRL: CSS Halftone Patterns](https://css-irl.info/css-halftone-patterns/)
- Using both `-webkit-mask-image` and `mask-image` is a safe default — [W3Schools: CSS masking gradients](https://www.w3schools.com/Css/css3_masking_gradients.asp); overview — [web.dev: CSS masking](https://web.dev/articles/css-masking.md.txt)

### Snippets (composed)

**Dot grid, faded toward the edges:**
```css
.bg-dots {
  position: fixed; inset: 0; z-index: -1; pointer-events: none;
  background-image: radial-gradient(rgb(35 95 128 / .18) 1px, transparent 1.5px);
  background-size: 22px 22px;
  -webkit-mask-image: radial-gradient(ellipse 70% 55% at 50% 30%, #000 40%, transparent 100%);
          mask-image: radial-gradient(ellipse 70% 55% at 50% 30%, #000 40%, transparent 100%);
}
```

**Line grid (Linear/Vercel-style):**
```css
.bg-grid {
  position: fixed; inset: 0; z-index: -1; pointer-events: none;
  --line: rgb(54 116 152 / .10);       /* accent #367498 @10% */
  background-image:
    linear-gradient(to right,  var(--line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--line) 1px, transparent 1px);
  background-size: 48px 48px;
  background-position: center top;
  -webkit-mask-image: radial-gradient(ellipse 60% 50% at 50% 0%, #000 30%, transparent 75%);
          mask-image: radial-gradient(ellipse 60% 50% at 50% 0%, #000 30%, transparent 75%);
}
```

**Layer order (back to front):** body colour/mesh → orbs → grid/dots (masked) → grain overlay → glass cards. The glass blur then softens the grid behind each card, which is the effect that makes glass read as "glass".

### Inferences
- Static patterns cost nothing after the first paint. They pair well with blur, because the pattern gives backdrop-filter something to visibly diffuse; on a flat background, glass looks like plain translucent white.
- Keep line alpha at 8–12% and dot alpha at 15–20% on `#eaf3f8` to stay "minimal".
- Don't use device-pixel-fractional sizes (e.g. 0.5px lines). They render inconsistently across DPRs. Use 1px.

### Gaps
- I didn't extract the exact CSS that linear.app, vercel.com or stripe.com ship today. These are generic recreations of the look.

---

## 4. WebGL shader gradients (Stripe minigl/whatamesh, granim.js, ShaderGradient, Paper Shaders)

### Takeaway
For a privacy wallet, the best WebGL options are **Paper Shaders** (Apache-2.0, no deps, actively maintained) and **granim.js** (MIT, ~20 KB min). It's Canvas2D, not WebGL, and does slow gradient crossfades. **whatamesh and the Stripe Gradient.js copies have NO license**, and the code originates from Stripe, so legally you can't self-host them safely. ShaderGradient pulls in three.js (~hundreds of KB) and is overkill. Whichever you use, pause on `visibilitychange` and IntersectionObserver, cap the DPR, honour reduced-motion, and keep a static CSS gradient underneath as the fallback.

### Cited Findings
- **whatamesh** (jordienr): Stripe-style mesh gradient. Usage: `new Gradient().initGradient("#gradient-canvas")` with CSS vars `--gradient-color-1..4` on the canvas. The README documents no pause/play API — [GitHub: jordienr/whatamesh](https://github.com/jordienr/whatamesh)
- whatamesh's GitHub API reports `license: null`, and the repo contains no LICENSE file. `lib/Gradient.js` is 40,842 bytes unminified (my query of the GitHub API, `gh api repos/jordienr/whatamesh`) — [GitHub repo](https://github.com/jordienr/whatamesh)
- The README credits Stripe and Kevin Hufnagl. The code is a reverse-engineered copy of Stripe's site gradient using a tiny WebGL wrapper, "minigl" — [whatamesh README](https://github.com/jordienr/whatamesh); [Bram.us: How to create the Stripe website gradient effect](https://www.bram.us/2021/10/13/how-to-create-the-stripe-website-gradient-effect); a Gist copy states "All Credits to Stripe.com" — [Gist](https://gist.github.com/jordienr/64bcf75f8b08641f205bd6a1a0d4ce1d)
- thelevicole/stripe-gradient: also `license: null` (GitHub API) — [Ecosyste.ms listing](https://awesome.ecosyste.ms/projects/github.com%2Fthelevicole%2Fstripe-gradient)
- A CodePen copy notes that Stripe's ScrollObserver (which disables animation when offscreen) "has been disabled", so copies may never pause offscreen — [CodePen](https://codepen.io/virgilpana/pen/oNYPBgP)
- Codrops has a tutorial on rebuilding Stripe's "lava lamp" gradient with three.js. Writing your own shader is an alternative to copying Stripe code — [Codrops](https://tympanus.net/codrops/?p=65195)
- **granim.js**: MIT license — [Ecosyste.ms](https://awesome.ecosyste.ms/projects/github.com%2Fsarcadass%2Fgranim.js); bundle 18.1 KB min / 4.9 KB gzip — [depscope](https://depscope.dev/pkg/npm/granim); the README claims "<17 kB" — [pkgstats](https://www.pkgstats.com/pkg:granim). The repo's `dist/granim.min.js` is 20,727 bytes and `dist/granim.js` is 33,184 bytes (GitHub API) — [GitHub: sarcadass/granim.js](https://www.Github.com/sarcadass/granim.js)
- **ShaderGradient** (ruucm): MIT — [npm/Snyk](https://snyk.io/advisor/npm-package/shadergradient), install size about 159 kB. It depends on three.js (MIT). One secondary source estimates the full bundle at ~450 KB minified, and another at ~290 KB gzip for three.js alone; the two disagree — [README](https://raw.githubusercontent.com/ruucm/shadergradient/main/README.md); [issoh.co.jp article](https://www.issoh.co.jp/md/tech/2679)
- **Paper Shaders** (`@paper-design/shaders`, vanilla; `@paper-design/shaders-react`): Apache-2.0 (switched in 0.0.77) — [README](https://raw.githubusercontent.com/paper-design/shaders/main/README.md), [CHANGELOG](https://raw.githubusercontent.com/paper-design/shaders/main/CHANGELOG.md); GitHub API confirms `Apache-2.0`. The Mintlify docs still say "PolyForm Shield", a conflict: trust the repo — [Mintlify docs](https://www.mintlify.com/paper-design/shaders/introduction). The README allows commercial use without visible attribution, but you must keep LICENSE/NOTICE when redistributing as a library. Pin the version, because 0.0.x ships breaking changes. Includes a "Mesh Gradient" shader ("flowing interplay of color spots"), exposed as fragment-shader strings for a `ShaderMount` in vanilla JS — [shaders overview](https://www.mintlify.com/paper-design/shaders/shaders/overview), [vanilla quickstart](https://www.mintlify.com/paper-design/shaders/quickstart-vanilla)
- The React wrapper is 162 kB unpacked on npm (older version 0.0.29). I found no vanilla bundle size — [npm](https://www.npmjs.com/package/@paper-design/shaders-react)
- Other options seen: Neat gradients (`@firecms/neat`) — [npm](https://npmjs.com/package/@firecms/neat), [bestofjs](https://bestofjs.org/projects/neat); `mesh-gradient.js` (ISC) — [npm](https://npmjs.com/package/mesh-gradient.js)
- Chrome guidance: pause `<canvas>`/WebGL rendering when not needed, using IntersectionObserver with a rootMargin to resume slightly before visible — [Chrome for Developers: Efficient background processing](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/efficient-background-processing.md.txt)
- Polite-animation pattern (IO + rAF + reduced-motion) — [Umbraco docs tutorial](https://community.umbraco.com/docs/tutorials/foundations/intersection-observer-paused-animation/)

### Snippet: generic pause/resume wrapper for any canvas/WebGL background (composed)
```js
// bg-gl.js — wrap any render loop. Assumes renderFrame(t) draws one frame.
const canvas = document.querySelector('#bg-canvas');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let raf = 0, visible = true, onScreen = true;

function loop(t) { renderFrame(t); raf = requestAnimationFrame(loop); }
function sync() {
  const run = visible && onScreen && !reduce.matches;
  if (run && !raf) raf = requestAnimationFrame(loop);
  if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  if (reduce.matches) renderFrame(0);           // draw a single static frame
}
document.addEventListener('visibilitychange', () => { visible = !document.hidden; sync(); });
new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); },
  { rootMargin: '100px' }).observe(canvas);
reduce.addEventListener('change', sync);

// Cap resolution: blurry gradients don't need retina pixels — big GPU/battery win
const dpr = Math.min(devicePixelRatio, 1);       // or even 0.5 and upscale via CSS
function resize() { canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; }
addEventListener('resize', resize); resize();

// Fallback: if WebGL context fails or is lost, hide canvas -> CSS gradient below shows
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.hidden = true; });
sync();
```
Also consider throttling to ~30 fps (skip every other rAF). Slow-moving gradients look identical at 30 fps.

**Fallback CSS:** keep the static mesh (section 1B) on `body`, and draw the canvas `position: fixed; inset: 0; z-index: -2` on top of it. If JS or WebGL is unavailable, nothing breaks.

**granim.js minimal (source pattern from its README style; verify against the repo):**
```html
<canvas id="granim-canvas"></canvas>
<script src="/vendor/granim.min.js"></script>
<script>
new Granim({
  element: '#granim-canvas', direction: 'diagonal', isPausedWhenNotInView: true,
  states: { "default-state": { gradients: [['#eaf3f8','#cfe6f3'],['#d9ecf6','#e3e9f7']], transitionSpeed: 8000 } }
});
</script>
```
(The `isPausedWhenNotInView` option name is from my recollection of granim's docs and was not verified in this research session. Check the README.)

### Inferences
- **Licensing is a blocker for whatamesh and Stripe copies.** "No license" means all rights reserved, and the code derives from Stripe's proprietary site JS. Don't ship it in an open-source wallet.
- A full-viewport WebGL loop at 60 fps keeps the GPU awake continuously. On laptops and phones that is a noticeable battery cost relative to a static CSS background. For a wallet that users may leave open, a CSS-only approach (sections 1–3) gives about 90% of the look for about 0% of the ongoing cost.
- Paper Shaders is the most "2025–2026" WebGL option (clean Apache license, no three.js). Still, self-host a pinned build, and check that the vanilla bundle you vendor contains only the mesh-gradient shader.
- WebGL behind `backdrop-filter` cards compounds cost: the backdrop blur must be recomputed every frame the canvas changes.

### Gaps
- I found no measured CPU/GPU/battery figures for any of these libraries.
- I didn't confirm whether Paper Shaders' ShaderMount pauses offscreen automatically, or the vanilla package's minified size.
- I didn't verify granim's exact pause option name in this session.

---

## 5. Interactive touches: cursor-following spotlight and scroll-linked effects

### Takeaway
A pointer-tracking spotlight is easy: one `pointermove` listener writes `--mouse-x/--mouse-y`, and CSS draws a radial gradient or mask. Register the size variables with `@property` so they can transition. **CSS scroll-driven animations (`animation-timeline: scroll()/view()`) are Baseline Newly available as of late 2026** (Chrome/Edge 115, Safari 26, Firefox 159), so they can be used as progressive enhancement behind `@supports`.

### Cited Findings
- Chrome's "Interactive content reveal" guide (source code): register `--inner-size`/`--outer-size` with `@property` (`<length-percentage>`), transition only the sizes and never the position vars, and use `mask-image: radial-gradient(circle at var(--mouse-x) var(--mouse-y), black var(--inner-size,0%), transparent var(--outer-size,0%))`. JS caches `getBoundingClientRect()` and refreshes it via ResizeObserver, then on `pointermove` sets percentage vars. Set `pointer-events: none` on the effect layer, provide `var()` fallbacks for non-`@property` browsers, add `-webkit-mask-image`, and remove transitions under reduced-motion. Content must stay fully usable without the effect — [Chrome for Developers: Interactive content reveal](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/interactive-content-reveal)
- Frontend Masters: glowing hover effect that follows the pointer, using a mask transitioned over ~400 ms — [Frontend Masters: Glowing hover effect](https://frontendmasters.com/blog/glowing-hover-effect/); spotlight using `--clientX/--clientY` — [Frontend Masters: CSS Spotlight Effect](https://frontendmasters.com/blog/css-spotlight-effect/)
- Card version with `::before` positioned by `--mouse-x/--mouse-y` and an opacity var — [DEV: Modern card hover animations](https://dev.to/kadenwildauer/modern-card-hover-animations-css-and-javascript-3cg3)
- Scroll-driven animations: web.dev's October 2026 roundup says Firefox 159 enables them by default, making them Baseline Newly available (Chrome 115, Edge 115, Firefox 159, Safari 26) — [web.dev: New to the web platform in October 2026](https://web.dev/blog/web-platform-10-2026); caniuse — [caniuse: scroll-driven animations](https://caniuse.com/wf-scroll-driven-animations); WebKit guide (Safari 26) — [WebKit: guide to scroll-driven animations](https://webkit.org/?p=17101). A DEV article claiming Firefox 123 / Safari 17.4 support conflicts with these primary sources and is wrong — [DEV](https://dev.to/chengyixu/css-scroll-driven-animations-the-end-of-javascript-scroll-listeners-4bij)

### Snippets

**A. Page-level soft spotlight that follows the cursor (composed).** Light-theme version: a faint white/blue glow rather than a dark-mode "flashlight".
```css
@property --mx { syntax: "<percentage>"; inherits: true; initial-value: 50%; }
@property --my { syntax: "<percentage>"; inherits: true; initial-value: 20%; }
.spotlight {
  position: fixed; inset: 0; z-index: -1; pointer-events: none;
  background: radial-gradient(600px circle at var(--mx) var(--my),
              rgb(255 255 255 / .55), rgb(159 208 234 / .18) 40%, transparent 70%);
  transition: --mx .6s ease-out, --my .6s ease-out;   /* lazy follow; repaints */
}
@media (hover: none), (prefers-reduced-motion: reduce) { .spotlight { display: none; } }
```
```js
const root = document.documentElement;
let pending = false, x = 50, y = 20;
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  x = e.clientX / innerWidth * 100; y = e.clientY / innerHeight * 100;
  if (!pending) { pending = true; requestAnimationFrame(() => {
    root.style.setProperty('--mx', x + '%'); root.style.setProperty('--my', y + '%'); pending = false; }); }
}, { passive: true });
```
Cost note: this repaints a full-viewport gradient on every mouse move, and it sits behind glass cards, so it also invalidates their backdrop blur. A cheaper alternative is a fixed 600×600 px div holding a pre-drawn radial gradient, moved with `transform: translate()` in rAF. That stays composited, the same pattern as the orbs.

**B. Per-card border glow (composed).** Very "Linear/Vercel" and cheap, because it's limited to the card's area.
```css
.glass { position: relative; isolation: isolate; }
.glass::before {
  content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px;
  background: radial-gradient(240px circle at var(--x,50%) var(--y,50%),
              rgb(54 116 152 / .55), transparent 60%);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor; mask-composite: exclude;   /* ring only */
  opacity: 0; transition: opacity .3s; pointer-events: none;
}
.glass:hover::before { opacity: 1; }
@media (prefers-reduced-motion: reduce) { .glass::before { transition: none; } }
```
```js
document.querySelectorAll('.glass').forEach(el => el.addEventListener('pointermove', e => {
  const r = el.getBoundingClientRect();
  el.style.setProperty('--x', `${e.clientX - r.left}px`);
  el.style.setProperty('--y', `${e.clientY - r.top}px`);
}, { passive: true }));
```

**C. Scroll-linked parallax for orbs (composed). Progressive enhancement.**
```css
@supports (animation-timeline: scroll()) {
  @media (prefers-reduced-motion: no-preference) {
    .orb--a { animation: drift 38s ease-in-out infinite alternate, orb-scroll linear both;
              animation-timeline: auto, scroll(root); }
    @keyframes orb-scroll { to { translate: 0 -20vh; } }   /* `translate` prop composes with `transform` */
    .glass { animation: rise linear both; animation-timeline: view(); animation-range: entry 0% entry 40%; }
    @keyframes rise { from { opacity: 0; translate: 0 24px; } }
  }
}
```
Scroll-driven animations on `transform`/`translate`/`opacity` run off the main thread in Chromium. Using the individual `translate` property lets scroll parallax stack with the `transform`-based drift.

### Inferences
- Gate all pointer effects with `(hover: hover) and (pointer: fine)`. On touch devices they're invisible or jumpy anyway.
- For a single-page wallet with little scrolling, scroll-driven effects add little value. Card entrance reveals via `view()` are the most useful.

### Gaps
- I didn't verify the Firefox 159 stable release date against Mozilla release notes, only the web.dev roundup.
- I didn't confirm off-main-thread status of scroll-driven animations in Safari and Firefox.

---

## 6. Glass-specific perf, reduced motion and notable exemplar sites

### Takeaway
The biggest ongoing cost on this site is already `backdrop-filter`, not the background. Limit the number of simultaneously visible blurred surfaces, avoid animating what sits behind them, and respect `prefers-reduced-motion` and `prefers-reduced-transparency`. I found no well-sourced 2025–2026 list of exemplar "light glass" sites.

### Cited Findings
- Firefox engineers: backdrop-filter hurts most when multiple backdrop-filter items share a tile. Mobile GPUs pay more for extra render targets — [Mozilla Bugzilla 1732817](https://bugzilla.mozilla.org/show_bug.cgi?id=1732817)
- Sluggish scrolling on Android was traced to backdrop-filter, and disabling it fixed the lag (mastodon.social) — [Mozilla Bugzilla 1891831](https://bugzilla.mozilla.org/show_bug.cgi?id=1891831); similar for privacyguides.org — [Bugzilla 1779085](https://bugzilla.mozilla.org/show_bug.cgi?id=1779085)
- Firefox used about 2× more GPU than Chrome for a backdrop-filter animation — [Bugzilla 1769944](https://bugzilla.mozilla.org/show_bug.cgi?id=1769944)
- The original Chromium proposal flagged blur as computationally expensive and battery life as a concern — [mfreed7/backdrop-filter-feature](https://github.com/mfreed7/backdrop-filter-feature)
- OpenReplay suggests limiting simultaneous blurred elements and reducing blur radius on small screens. Its "3–5 elements" rule of thumb is unsourced — [OpenReplay blog](https://blog.openreplay.com/creating-blurred-backgrounds-css-backdrop-filter/)
- A promotional blog claims backdrop-filter uses 15–20% more battery than WebGL. It gives no methodology and is unreliable — [macos-tahoe.com](https://macos-tahoe.com/blog/liquid-glass-performance-comparison/)
- web.dev backdrop-filter article — [web.dev: Create OS-style backgrounds with backdrop-filter](https://web.dev/articles/backdrop-filter)

### Snippet: global motion and transparency guards (composed)
```css
@media (prefers-reduced-motion: reduce) {
  .orb, .aurora-strip, .spotlight { animation: none !important; transition: none !important; }
}
@media (prefers-reduced-transparency: reduce) {   /* support is partial; harmless where unsupported */
  .glass { backdrop-filter: none; -webkit-backdrop-filter: none; background: rgb(255 255 255 / .94); }
}
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass { background: rgb(255 255 255 / .9); }
}
@media (max-width: 600px) { .glass { backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); } }
```

### Inferences
- **A recommended stack for this site, all self-hosted with zero JS required:** static mesh body gradient (1B), 2–3 transform-drifting pre-blurred orbs at 40–60 s cycles (1A), a radial-masked line grid or dot grid at 8–15% alpha (3), a static 4–6% grain tile (2A, preferably a PNG), and an optional per-card pointer border glow on desktop (5B). Leave out WebGL. If you want it, use Paper Shaders mesh-gradient with the pause wrapper and a DPR cap.
- Orbs and grid behind glass are what make the glass legible. Without texture behind it, blur does nothing visible.
- `prefers-reduced-transparency` support is limited (my understanding is Chromium-only behind or recently shipped); I did not verify this in this session.

### Gaps
- **Exemplar sites:** I found no reliable 2025–2026 source that catalogues "clean-but-premium light glass" sites. Linear, Vercel and Stripe are commonly referenced for grid/mesh styles (Stripe's mesh gradient is documented above via Bram.us and Codrops), but I didn't verify their current 2026 designs. Component galleries that showcase these patterns: Aceternity UI (dots masked, spotlight), Magic UI and ibelick's background snippets (not fetched in this session).
- No reliable battery measurements for backdrop-filter, CSS animation or WebGL backgrounds were found.
