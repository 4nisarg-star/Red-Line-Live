# Hairline UI kit

The design language behind the portfolio, pulled apart so you can reuse the *rules* without cloning the *look*.
Open `index.html` to see it (starts on the `paper` theme; the button cycles paper / ink / signal).

## Use it
```html
<link rel="stylesheet" href="css/tokens.css"><link rel="stylesheet" href="css/themes.css">
<link rel="stylesheet" href="css/base.css"><link rel="stylesheet" href="css/components.css">
<script src="vendor/lenis.min.js"></script><script src="js/motion.js"></script>
<script>Hairline.init()</script>
```
Set `<html data-theme="ink|paper|signal">`. No build step. Fonts load from Google Fonts / Fontshare (see demo `<head>`).

## The rules (the part that's actually the design language)
1. **Everything is a 1px line.** Borders, rules, underlines, spine. Fill and shadow are rare.
2. **One accent, used sparingly.** Active link, live dot, focus ring, timeline fill. Never for large areas.
3. **Display font has character, body font is invisible.** Caps + wide tracking for labels, normal case for reading.
4. **Eyebrow over title.** Small mono caps label, then a display title.
5. **Dim until hover.** Media is grey and darkened at rest, full color on hover, caption slides up.
6. **One easing family** (`--ease-out`, `--ease-soft`, `--ease-spring`). Durations: .25 / .4 / .7s.
7. **Motion plays once.** Roll text and reveals never replay on hover. Respect `prefers-reduced-motion` (built in).
8. **Layout never shifts.** Roll slots are width-locked before animating.

## Keep vs. change (so it doesn't read as a portfolio clone)
| Keep (signature) | Change per project (brand) |
|---|---|
| hairline borders, fill-sweep button, underline fields | palette, accent, and which theme |
| eyebrow + title pairing, caps tracking | display font (try Space Grotesk, Instrument Serif, Bricolage Grotesque, Fraunces) |
| dim-until-hover tiles, magnetic hover, scroll-filled spine | corner radius (`--radius`: 0 = editorial, 8px = soft) |
| Lenis smooth scroll + one easing curve | glow orbs: off by default, enable with `--glow-opacity` |
| roll-in headline | headline copy, alphabet (`data-roll-alphabet`), layout order |

Fast ways to make it yours: change `--accent`, change `--font-display`, flip `--radius`, drop the glow, reorder sections.
Avoid: the cyan/violet orbs plus Syne plus a centered caps name together. That combo *is* the portfolio.

## Attributes
`data-reveal` · `data-magnetic` · `data-roll` · `data-progress` (timeline) · `data-spy` (on `<nav>`) · `data-theme-toggle="a,b,c"`

## Files
`css/tokens.css` variables · `css/themes.css` ink/paper/signal · `css/base.css` reset, type, glow · `css/components.css` parts · `js/motion.js` · `vendor/lenis.min.js` (MIT)
