# Apple "Liquid Glass" and Refined Glassmorphism on the Web (CSS + SVG), as of late 2026

Context: we are upgrading existing cards that use `backdrop-filter: blur(28px) saturate(135%)`, a translucent white linear-gradient fill, a 1px white border, inset highlight shadows, a 28px radius, and the palette #eaf3f8 / #367498. The stack is vanilla HTML/CSS/JS, self-hosted.

## 1. What defines Apple Liquid Glass visually (WWDC 2025)

### Takeaway
Apple defines Liquid Glass mainly by **lensing**, meaning it bends and concentrates light at the edges where older materials scattered it. The other defining traits are **specular highlights that follow the geometry**, **adaptive tint and shadow** that respond to the content behind the glass, **illumination on touch**, and a strict rule that glass belongs only to the floating navigation layer, never glass on glass. A frosted blur alone is the "old" material.

### Cited Findings
- Apple: "The primary way Liquid Glass visually defines itself is through something called Lensing… Whereas previous materials scattered light, this new set of materials dynamically bends, shapes, and concentrates light in real time." — [WWDC25 session 219, Meet Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/)
- Specular highlights: "Light sources… shine on the material producing highlights that respond to geometry"; the lights move on interaction and travel around the material, "defining its silhouette"; some highlights respond to device motion. — [WWDC25 219](https://developer.apple.com/videos/play/wwdc2025/219/)
- Adaptive shadow: the shadow gets more opaque over text and less opaque over a solid light background. Larger elements get "deeper, richer shadows, more pronounced lensing and refraction, and a softer scattering of light." — [WWDC25 219](https://developer.apple.com/videos/play/wwdc2025/219/)
- Adaptive tint: "The amount of tint and the dynamic range shift to always ensure buttons remain legible." A chosen tint becomes a range of tones mapped to the brightness of the content underneath, like coloured glass. Tint should be used "only to bring emphasis to primary elements." — [WWDC25 219](https://developer.apple.com/videos/play/wwdc2025/219/)
- Touch feedback: the material "illuminates from within"; the glow starts under the fingertip and spreads to nearby glass elements. — [WWDC25 219](https://developer.apple.com/videos/play/wwdc2025/219/)
- There are two variants, Regular (adaptive, legible over anything) and Clear (permanently more transparent, needs a dimming layer, only over media-rich content with bold, bright content on top). They "should never be mixed." — [WWDC25 219](https://developer.apple.com/videos/play/wwdc2025/219/)
- "Avoid glass on glass." Glass is reserved for the navigation layer floating above content. Elements placed on glass should use fills, transparency, and vibrancy rather than a second layer of glass. — [WWDC25 219](https://developer.apple.com/videos/play/wwdc2025/219/)
- Small bars flip between light and dark depending on the backdrop. Larger menus and sidebars adapt but do not flip. — [WWDC25 219](https://developer.apple.com/videos/play/wwdc2025/219/)
- Apple calls it real-time rendering that reacts to movement with specular highlights, across iOS/iPadOS/macOS Tahoe/watchOS/tvOS 26. — [Apple Newsroom, June 2025](https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/)

### Inferences
- Recipe for "premium liquid" on our cards: (a) a stronger, thin, angle-dependent rim highlight (specular) in place of a uniform 1px white border; (b) edge refraction or a bezel distortion where supported; (c) a soft, layered drop shadow that is deeper on larger cards; (d) a faint, light-blue tint derived from #367498 rather than plain white; (e) slightly less blur than 28px so the backdrop stays legible "through" the glass. Lensing reads as clarity at the centre and distortion at the edge, not heavy frost.
- Following Apple's own rule, nested cards inside a glass card should get flat translucent fills, not another `backdrop-filter`. This also helps performance (section 6).

### Gaps
- Apple publishes no numeric parameters (blur radius, index of refraction, tint alpha). Every web value is an approximation.

## 2. Web recreations: SVG `feDisplacementMap` + `backdrop-filter: url(#filter)`, support, implementations

### Takeaway
True backdrop refraction (`backdrop-filter: url(#svgFilter)`) is **reliable only in Chromium** (Chrome, Edge, Opera, Electron) as of late 2026. **Safari does not support it.** WebKit bug 245510 is still open, with unmerged patches as of September 2026. Firefox evidence is mixed. The safe architecture is progressive enhancement: build a good blur-based glass for everyone, then layer SVG refraction on top in Chromium only.

### Cited Findings
- kube.io ("Liquid Glass in the Browser," September 2025) models refraction with Snell's law (air n=1 to glass n≈1.5). It defines a bezel height profile (the convex squircle is recommended as closest to Apple's look; a "lip" profile is used for switches), computes displacement along one radius with 127 rays, and encodes it as an image map: R = X, G = Y, 128 = neutral. The filter's `scale` is set to the maximum displacement. The filter chain is `feImage` (map) → `feDisplacementMap` (xChannelSelector R, yChannelSelector G) → `feBlend` with a specular-highlight image. Colour interpolation is sRGB. — [kube.io](https://kube.io/blog/liquid-glass-css-svg/)
- kube.io: only Chromium supports SVG filters as `backdrop-filter`, which is non-standard. Interactive demos are Chrome-only, and layered blur is the suggested fallback. Animating `scale` is cheap. Changing size, shape, or bezel requires rebuilding the map, which is costly. Filter images must match the element's pixel size. The article states no license (all rights reserved by default), and the author says code may be released later. — [kube.io](https://kube.io/blog/liquid-glass-css-svg/)
- WebKit bug 245510 (SVG `url()` in `backdrop-filter` has no effect): status NEW and unassigned. PRs 68613/68614/69566 were submitted in July and September 2026, with a note that the testcase crashes the GPU process on trunk. Nothing merged and no Safari release has the fix. — [WebKit Bugzilla 245510](https://bugs.webkit.org/show_bug.cgi?id=245510)
- WebKit bug 313914 (May 2026): a developer building Liquid Glass says "backdrop-filter only works in Chrome" and works around it with SVG filters on HTML inside `<foreignObject>`. That works in Chrome and Firefox but fails in Safari 26 (open). — [WebKit Bugzilla 313914](https://bugs.webkit.org/show_bug.cgi?id=313914)
- Firefox: bug 1868479 reports that backdrop-filter with SVG filters broke in Firefox 120 and was fixed in 121, which implies some support. Bug 1961378 (still open) reports the backdrop being ignored when the filter falls back to the blob-image path. A Mozilla Connect idea thread asks for SVG filters in backdrop-filter "for advanced glass." This is **conflicting evidence**; treat Firefox as unsupported or unreliable for refraction. — [Mozilla 1868479](https://bugzilla.mozilla.org/show_bug.cgi?id=1868479); [Mozilla 1961378](https://bugzilla.mozilla.org/show_bug.cgi?id=1961378); [Mozilla Connect](https://connect.mozilla.org/t5/ideas/support-svg-filters-in-backdrop-filter-for-advanced-glass/idi-p/98453)
- rebane2001 gist (no license stated): uses three `feDisplacementMap` passes with slightly different `scale` for per-channel chromatic aberration, plus `feColorMatrix`/`feBlend`/`feGaussianBlur`/`feComposite`, applied via `backdrop-filter:url(#displacementFilter4)`. The author says it does not work in Safari. A commenter says it does not work in Firefox either, though it works there as a plain `filter`. — [gist](https://gist.github.com/rebane2001/8ba35ad6e1b17c4cb5b2b2431d9e992c)
- liquid-glass-js (MIT, © Eamon Liu, about 13 kB gzipped, zero dependencies) works across browsers by **cloning the background DOM into a clipped overlay** and applying an ordinary SVG `filter` (not backdrop-filter) to the clone. A canvas builds the displacement map from a rounded-rectangle SDF, there are three chroma passes, and the specular highlight comes from a normal-based canvas. Caveats: the clone is a static snapshot (call `refresh()` when the background changes), IDs are duplicated (the clone is aria-hidden), and it only works on clonable known backgrounds. — [README](https://cdn.jsdelivr.net/npm/liquid-glass-js@0.1.0/README.md)
- Other packages listed as MIT on npm/jsDelivr: `@rethink-js/rt-liquid-glass` (SVG displacement + backdrop-filter with fallbacks) and `liquid-glass-web-react`. naughtyduk/liquidGL (WebGL) and rdev/liquid-glass-react appear in search results, but I did not verify their licenses. — [jsDelivr liquid-glass-js](https://www.jsdelivr.com/package/npm/liquid-glass-js); [rt-liquid-glass](https://www.jsdelivr.com/package/npm/@rethink-js/rt-liquid-glass); [liquidGL](https://github.com/naughtyduk/liquidGL)
- Additional tutorials: LogRocket "How to create Liquid Glass effects with CSS and SVG"; Envato Tuts+ "Liquid glass effect with SVG filters"; ekino Medium article (notes that the feDisplacementMap approach works in Chromium only and is limited by shape constraints). — [LogRocket](https://blog.logrocket.com/how-create-liquid-glass-effects-css-and-svg/); [Tuts+](https://webdesign.tutsplus.com/liquid-glass-effect-svg-filters--cms-109200t); [Medium/ekino](https://medium.com/ekino-france/liquid-glass-in-css-and-svg-839985fcb88d)

### Inferences (proposed code; not taken verbatim from any source)
Minimal self-hosted refraction that needs no precomputed image map. It uses `feTurbulence` as a cheap "liquid" wobble (organic rather than lens-accurate) and adds edge-only displacement in Chromium:

```html
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <filter id="lg-refract" x="0" y="0" width="100%" height="100%"
          color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.008 0.012"
                  numOctaves="2" seed="7" result="noise"/>
    <feGaussianBlur in="noise" stdDeviation="2" result="soft"/>
    <feDisplacementMap in="SourceGraphic" in2="soft" scale="28"
                       xChannelSelector="R" yChannelSelector="G" result="warp"/>
    <feGaussianBlur in="warp" stdDeviation="6"/>  <!-- frost after warp -->
  </filter>
</svg>
```

```css
.glass { /* baseline everywhere */
  -webkit-backdrop-filter: blur(20px) saturate(160%);
          backdrop-filter: blur(20px) saturate(160%);
}
/* Chromium-only enhancement. Feature-detecting url() support is unreliable,
   so gate with a JS class (see below) rather than @supports. */
.has-backdrop-url .glass--liquid {
  backdrop-filter: url(#lg-refract) saturate(160%);
}
```

```js
// Crude gate: Chromium engines expose CSS.supports for url() but do not prove rendering.
// Prefer UA-CH brand check: Chromium is the only engine that renders it.
const isChromium = !!(navigator.userAgentData?.brands || [])
  .find(b => /Chromium/.test(b.brand));
if (isChromium) document.documentElement.classList.add('has-backdrop-url');
```

- For lens-accurate edges (kube.io style), generate the displacement map once per card size with a `<canvas>` (SDF of the rounded rect → bezel profile → R/G vectors), call `toDataURL()`, and feed it into `<feImage href=…>`. Rebuild only on `ResizeObserver` callbacks. Keep the centre neutral (128,128) so text behind it stays undistorted and only a 12–20px bezel bends.
- Mixing `url()` with other filter functions in one `backdrop-filter` list works in Chromium. Test it, because some combinations drop the url().
- Given the license situation, write our own map generator from the published maths (Snell's law, SDF), since kube.io code is not licensed. liquid-glass-js (MIT) can be vendored with its copyright notice if the clone approach fits. It probably does not fit live wallet/popover UI.

### Gaps
- No caniuse entry tracks `backdrop-filter: url()` specifically. Support status comes from bug trackers, which conflict for Firefox.
- No robust CSS feature query exists to detect whether url() backdrop actually renders.

## 3. Specular and gradient borders, animated sheen, highlight pseudo-layers

### Takeaway
Replace the flat `1px solid white` with a **gradient rim** made by a `::before` mask-composite ring, which keeps the 28px radius (border-image does not). Brighten it on the "lit" corner (top-left) and fade it on the opposite edge, then add an optional `@property`-driven conic sheen that rotates slowly or on hover/pointer.

### Cited Findings
- Standard pattern: put the gradient on `::before` with `padding: 1px`, mask it with `linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)` and `mask-composite: exclude`, leaving only the ring. The card keeps `backdrop-filter`. — [Ben Frain](https://benfrain.com/?p=4786)
- Older WebKit needs `-webkit-mask-composite: xor` alongside the standard `exclude`. — [Tessl css-border-gradient skill](https://tessl.io/registry/skills/github/MengTo/Skills/css-border-gradient)
- `border-image` accepts gradients but ignores `border-radius`. — [codeshack](https://codeshack.io/css-gradient-border-generator/)
- Masks preserve transparency and radius, and Houdini `@property` lets the gradient angle animate. — [Bejamas](https://bejamas.com/hub/guides/css-animated-gradient-border)
- Josh Comeau adds a separate "glass edge/thickness" layer: a strip masked to `--thickness` px with its own `backdrop-filter: blur(8px) brightness(120%)` and `background: hsl(0 0% 100% / .1)`. A smaller edge blur than the main blur looks better. — [Josh Comeau, Next-level frosted glass](https://www.joshwcomeau.com/css/backdrop-filter/)

### Inferences (proposed code tuned to our palette)
```css
@property --lg-angle { syntax: "<angle>"; inherits: false; initial-value: 135deg; }

.glass {
  --r: 28px;
  --tint: 54 116 152;            /* #367498 */
  position: relative;
  isolation: isolate;
  border-radius: var(--r);
  border: 0;                      /* rim drawn by ::before */
  background:
    linear-gradient(160deg, rgb(255 255 255 / .55), rgb(255 255 255 / .18) 60%),
    rgb(var(--tint) / .06);       /* faint blue body tint */
  -webkit-backdrop-filter: blur(18px) saturate(170%) brightness(1.04);
          backdrop-filter: blur(18px) saturate(170%) brightness(1.04);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / .75),      /* top specular line */
    inset 0 -1px 0 rgb(255 255 255 / .12),
    inset 0 0 0 1px rgb(255 255 255 / .08),
    0 1px 2px rgb(var(--tint) / .08),           /* contact shadow */
    0 12px 32px -8px rgb(var(--tint) / .22);    /* ambient, tinted not black */
}

/* Specular gradient rim: bright top-left, fades bottom-right */
.glass::before {
  content: ""; position: absolute; inset: 0; z-index: -1;
  padding: 1px; border-radius: inherit; pointer-events: none;
  background: conic-gradient(from var(--lg-angle),
     rgb(255 255 255 / .95), rgb(255 255 255 / .15) 25%,
     rgb(var(--tint) / .25) 50%, rgb(255 255 255 / .15) 75%,
     rgb(255 255 255 / .95));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
          mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
}

/* Inner glow/sheen layer (upper "lens" highlight) */
.glass::after {
  content: ""; position: absolute; inset: 0; z-index: -1;
  border-radius: inherit; pointer-events: none;
  background: radial-gradient(120% 60% at 30% -10%,
              rgb(255 255 255 / .45), transparent 60%);
  mix-blend-mode: soft-light;
}

/* Optional: slow rim rotation, or drive --lg-angle from pointer position in JS */
@media (prefers-reduced-motion: no-preference) {
  .glass:hover::before { animation: lg-spin 6s linear infinite; }
}
@keyframes lg-spin { to { --lg-angle: 495deg; } }
```
- Pointer-tracked specular (Apple's "light moves on interaction"): on `pointermove`, set `--mx`/`--my` on the card and use `radial-gradient(circle at var(--mx) var(--my), rgb(255 255 255/.35), transparent 40%)` in `::after`. Throttle with `requestAnimationFrame`. This animates only a background-image, which is cheaper than re-rendering the backdrop.
- Touch "illumination": on `:active`, briefly raise the `::after` opacity or `brightness(1.08)` with a 150ms transition.

### Gaps
- No source measured the cost of `@property` angle animation on a ring over a backdrop-filtered element. It repaints the pseudo-element each frame, so keep it to hover or a single hero card.

## 4. Backdrop extension trick, tints, and noise

### Takeaway
`backdrop-filter` samples only the pixels directly behind the element, so blurred edges look "clean-cut" and miss nearby colour. Josh Comeau's fix extends a child backdrop layer past the element and clips it. Layer a very low-alpha noise texture (inline SVG `feTurbulence`, self-hosted) on top to kill banding and add "material."

### Cited Findings
- Extension trick: the `.backdrop` child uses `position:absolute; inset:0; height:200%; backdrop-filter: blur(16px)`. The parent clips with `overflow:hidden`, which works in Chrome 142+ (October 2025). Earlier Chromium clipped before the filter, so use `mask-image: linear-gradient(to bottom, black 0% 50%, transparent 50% 100%)` plus `pointer-events:none`. — [Josh Comeau](https://www.joshwcomeau.com/css/backdrop-filter/)
- With rounded corners, the parent's radius does not round the overhang. Comeau uses an SVG mask with a rounded `<rect rx ry>` via `mask-image:url(#…)`. — [Josh Comeau](https://www.joshwcomeau.com/css/backdrop-filter/)
- Thicker glass: increase the blur or add a semi-opaque background (example 0.6). Keep the gradient and opacity separate for tuning. Use `@supports (backdrop-filter: blur(16px))` for a near-opaque (0.95) fallback. Include `-webkit-` prefixes. caniuse support is above 97% (cited October 2026). — [Josh Comeau](https://www.joshwcomeau.com/css/backdrop-filter/)
- Browser bugs: Firefox bug 1803813 breaks backdrop-filter on `position:sticky` when an ancestor has overflow + border-radius (fix reportedly landed September 2026, possibly Nightly only). Firefox flicker can be fixed with `overscroll-behavior:none`. — [Josh Comeau](https://www.joshwcomeau.com/css/backdrop-filter/)

### Inferences (proposed code)
```css
/* Extension for a card (all sides), clipped to the radius */
.glass { overflow: hidden; }               /* Chrome 142+, FF, Safari */
.glass > .glass__backdrop {
  position: absolute; inset: -24px;        /* sample 24px beyond each edge */
  z-index: -2; pointer-events: none;
  -webkit-backdrop-filter: blur(18px) saturate(170%);
          backdrop-filter: blur(18px) saturate(170%);
}
/* (Move backdrop-filter off .glass itself when using this.) */

/* Self-hosted noise: inline data URI, no network */
.glass { --noise: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .5 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
.glass::after { background-image: var(--noise), /* existing sheen */ none; background-size: 160px; opacity: .9; }
/* Keep effective noise alpha around .03–.06; tile it rather than stretching it */
```
- Tint layering order (bottom to top): the backdrop (blur + saturate) → a faint tint `rgb(54 116 152 / .05–.08)` → a white gradient body (0.5 → 0.15) → noise (about 4%) → specular rim and sheen. Raising `saturate()` to 160–180% while lowering blur to 16–20px gives the "wet," vivid look associated with Liquid Glass, compared with 28px/135% frost.
- The `inset: -24px` approach on a card that already clips with `overflow:hidden` gives softer, colour-correct edges. Test it in Chrome versions below 142 if they matter (fall back to mask-image).

### Gaps
- The noise alpha and blur values are taste-based. No source gives quantified best values.

## 5. Accessibility: criticism, reduced transparency, contrast

### Takeaway
The main critique (NN/g, October 2025) is low contrast and illegibility when translucent controls sit over busy content, plus motion for its own sake. Apple's own mitigations map directly onto CSS: Reduce Transparency becomes **frostier/more opaque**, Increase Contrast becomes **mostly solid with a contrasting border**, and Reduce Motion **disables elastic effects**. `prefers-reduced-transparency` is supported only in Chromium (118+). Safari still lacks it as of 27.x, so it cannot be the only safeguard. Text on glass must meet WCAG 4.5:1 at the *worst* point of the backdrop.

### Cited Findings
- NN/g (Raluca Budiu, October 10, 2025, "Liquid Glass Is Cracked, and Usability Suffers in iOS 26"): "the contrast between the text and the background is often too low"; overlapping text produces "an illegible mess"; "Motion for motion's sake is not usability"; "Apple is prioritizing spectacle over usability." — [NN/g](https://www.nngroup.com/articles/liquid-glass/)
- RTE (January 2026) reports that Apple's first update let users disable transparency to improve legibility, at the cost of a more "sterile" look. — [RTE Brainstorm](https://rte.ie/brainstorm/2026/0130/1555904-liquid-glass-apple-design-user-experience-ux-problems-issues/)
- Apple: Reduce Transparency "makes Liquid Glass frostier and obscures more of the content behind it"; Increase Contrast "makes elements predominantly black or white and highlights them with a contrasting border"; Reduce Motion "decreases the intensity of some effects and disables any elastic properties." The dimming layer is required for legibility in the Clear variant. — [WWDC25 219](https://developer.apple.com/videos/play/wwdc2025/219/)
- `prefers-reduced-transparency` takes `no-preference | reduce` and is triggered by Windows Transparency effects, macOS/iOS Reduce Transparency. MDN marks it experimental and not Baseline. — [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-transparency)
- Support: Chrome/Edge 118+; Firefox 113+ behind a flag (disabled by default); Safari desktop through 27.3 and iOS through 27.2 **not supported**. — [caniuse](https://caniuse.com/mdn-css_at-rules_media_prefers-reduced-transparency)
- NN/g (glassmorphism): text on translucent components can fall over multiple colours. Apple's Increase Contrast replaces glass components with solid colour. — [NN/g glassmorphism](https://www.nngroup.com/articles/glassmorphism/)
- WCAG 1.4.3: 4.5:1 for normal text and 3:1 for large text (AA); 7:1 for AAA (1.4.6). For text over gradients, semi-transparent colours, or images, test the lowest-contrast area. — [W3C Understanding 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html); [WebAIM](https://webaim.org/articles/contrast/)

### Inferences (proposed code)
```css
/* Reduced transparency: Chromium only today. Go frosty/opaque. */
@media (prefers-reduced-transparency: reduce) {
  .glass { background: rgb(234 243 248 / .94); /* #eaf3f8 */
           -webkit-backdrop-filter: blur(32px); backdrop-filter: blur(32px); }
  .glass::after { display: none; }
}
/* Increased contrast: solid surface plus a real border */
@media (prefers-contrast: more) {
  .glass { background: #fff; backdrop-filter: none; -webkit-backdrop-filter: none;
           box-shadow: none; outline: 1.5px solid #1f4d68; }  /* darker #367498 */
  .glass::before, .glass::after { display: none; }
}
@media (forced-colors: active) {
  .glass { background: Canvas; border: 1px solid CanvasText; backdrop-filter: none; }
  .glass::before, .glass::after { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .glass, .glass::before, .glass::after { animation: none !important; transition: none !important; }
}
/* Fallback when backdrop-filter is unsupported */
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass { background: rgb(255 255 255 / .92); }
}
```
- Since Safari ignores `prefers-reduced-transparency`, the base design must already pass contrast: keep the white body alpha at or above about 0.5 behind text, and/or add a local "dimming"/scrim plate under dense text (Apple's localized dimming). #367498 on white is about 5:1 (AA for body text), but on a 50%-white glass over a mid-blue backdrop it can drop below 4.5:1. Use a darker text colour (#1f4d68 or similar) for small text on glass, and check the worst backdrop region with the browser's contrast picker.
- Optionally offer an in-app "Reduce transparency" toggle that sets a class, covering Safari users.
- Treat the card edge as a UI-component boundary (WCAG 1.4.11, 3:1 non-text contrast) when the card itself is interactive. A pure-white rim on a near-white background fails, so a subtle tinted shadow helps.

### Gaps
- Contrast cannot be computed statically over a live, blurred backdrop. There is no CSS API for adaptive tint based on backdrop luminance (Apple's adaptive behaviour). Only JS sampling of known backgrounds approximates it.

## 6. Performance of backdrop-filter and SVG filters

### Takeaway
Every `backdrop-filter` element forces offscreen render targets and re-blurs whenever anything behind it changes, which includes scrolling. Cost scales with blur radius, area, and number of layers, and it is worst on mobile GPUs, in Firefox, and without hardware acceleration. SVG displacement filters as backdrops add another full-res pass. Limit live glass to a few elements, avoid nesting, and keep SVG refraction to one or two hero elements in Chromium.

### Cited Findings
- Mozilla profiling: about 24ms of GPU time per frame with backdrop-filter versus about 2ms without during gentle scrolling. Stutter on a Pixel 7 (Mali G710) was tied to the multiple intermediate render targets the blur requires. — [Mozilla bug 1809738](https://bugzilla.mozilla.org/show_bug.cgi?id=1809738)
- Old Adreno GPUs (Nexus 5) stuttered badly with backdrop-filter on the Twitter mobile site, and the problem went away when it was disabled. — [Mozilla bug 1828248](https://bugzilla.mozilla.org/show_bug.cgi?id=1828248)
- A Mozilla developer: multiple backdrop-filter items on the same tile hurt performance significantly. — [Mozilla bug 1891831](https://bugzilla.mozilla.org/show_bug.cgi?id=1891831)
- Without GPU acceleration (for example, remote desktop), Firefox backdrop blur is extremely laggy. Chromium handles it acceptably. — [Red Hat bug 2395768](https://bugzilla.redhat.com/show_bug.cgi?id=2395768)
- Users restored smooth mobile scrolling by disabling backdrop-filter on YouTube's frosted top bar. — [Mozilla bug 1732817](https://bugzilla.mozilla.org/show_bug.cgi?id=1732817)
- A blog heuristic says mobile handles 3–5 simultaneous blurs well. It is unbenchmarked, so treat it as anecdotal. — [OpenReplay blog](https://blog.openreplay.com/creating-blurred-backgrounds-css-backdrop-filter/)
- For SVG refraction: rebuilding the displacement map on size or shape change is expensive, while animating `scale` is cheap. — [kube.io](https://kube.io/blog/liquid-glass-css-svg/)
- liquid-glass-js clone mode needs `refresh()` on background changes. It is a static snapshot, which trades realism for cost. — [README](https://cdn.jsdelivr.net/npm/liquid-glass-js@0.1.0/README.md)

### Inferences
- Budget: a few backdrop-filtered surfaces visible at once. In a grid of many glass cards, consider one shared backdrop (a single blurred layer behind the grid, or a pre-blurred static background image) with cards using only translucent fills plus rim and sheen. That keeps the look at a fraction of the cost.
- Smaller blur radii are cheaper. Moving from 28px to 16–20px helps both looks and performance.
- Animate only transform, opacity, or background-position on the pseudo-layers. Never animate the `backdrop-filter` value or element size on glass.
- Gate the expensive tier: `@media (prefers-reduced-transparency: reduce)` and low-end hints (`navigator.hardwareConcurrency <= 4`, `navigator.deviceMemory <= 4`, Chromium only) can drop to a flat translucent fill. Remove `backdrop-filter` from off-screen elements via `content-visibility:auto` or an IntersectionObserver class.
- A fixed/static decorative background behind glass (our light-blue gradient blobs) is cheap to re-blur during scroll only if it does not move. Animated blobs behind several glass layers multiply the cost.

### Gaps
- I found no authoritative benchmark numbers for Chromium or Safari on modern iPhones and Android phones, and no measured cost for `backdrop-filter: url()` displacement versus plain blur.
