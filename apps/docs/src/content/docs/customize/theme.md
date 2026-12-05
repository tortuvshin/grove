---
title: Theme
description: Change colors, radius, density, and container width through grove.config.ts theme tokens.
---

Theme tokens are read from `grove.config.ts` and applied as CSS custom properties on `<html>` (`--grove-theme-primary`, `--grove-radius`, and friends), which the package stylesheet resolves into the runtime design tokens.

## Tokens

```ts
theme: {
  // primaryColor: "#4f46e5", // optional brand accent — see below
  radius: "soft",            // "none" | "soft" | "round"
  density: "comfortable",    // "compact" | "comfortable" | "spacious"
  containerWidth: "72rem",   // max width of the content container
  // fonts: {                // optional — each key replaces one stack
  //   sans: '"Inter Variable", Inter, sans-serif',
  //   display: '"Fraunces", Georgia, serif', // headings; falls back to sans
  //   mono: '"JetBrains Mono", ui-monospace, monospace',
  // },
},
```

## Fonts

`theme.fonts` takes CSS `font-family` lists. `sans` sets body text, `display` sets `h1`–`h3` and the `text-display` hero size (it falls back to `sans`), and `mono` sets code and numbers. Leave a key out to keep the system stack.

Grove does not download fonts. Load the files yourself — an `@font-face` rule in `src/styles/global.css`, or a stylesheet link in a page's `head` slot — then name the family here. Values containing `;`, `{`, `}`, `<`, `>` or `\` are rejected by `grove check`.

## Type scale

Text sizes are named by role, so a page title and a section heading stay consistent across templates. Each step sets its own line height, tracking and weight:

| Utility | Size | Use |
|---|---|---|
| `text-display` | 36–56px (fluid) | the home hero |
| `text-h1` | 32–40px (fluid) | page titles |
| `text-h2` | 22–24px (fluid) | section headings |
| `text-h3` | 18px | card and sub-section titles |
| `text-lead` | 17px | intro paragraphs |
| `text-small` | 13px | meta lines |

Running text never goes below 12px (`text-xs`). `text-2xs` (11px) still exists for uppercase micro-labels only.

Templates use role utilities built on those sizes, so the same role looks the same on every page. Add a color utility next to each one:

| Utility | Use |
|---|---|
| `type-page-title` | the page's `h1` (every route except the home hero) |
| `type-section-title` | an `h2` that starts a page section; rendered Markdown `h2` matches it |
| `type-subsection` | an `h3` inside a section, card and panel titles |
| `type-eyebrow` | the small uppercase label above a title or panel |
| `type-lede` | the paragraph under a page title (sets its own muted color and width) |

## Surfaces

Cards and tiles share two utilities:

| Utility | Does |
|---|---|
| `surface-card` | border, `radius-lg` corners, card background |
| `surface-link` | the hover and keyboard-focus state of a card that links somewhere |

A project card, a collection tile, a stack tile and a license card all use both, so they react the same way in both themes. The hover colors are `--grove-card-hover` and `--grove-border-hover`.

Weights follow one ladder: `font-medium` 500, `font-semibold` 600, `font-bold` 700.

## Radius scale

`theme.radius` picks a preset; every preset keeps the steps in order, `rounded-sm` < `rounded-md` < `var(--radius)` < `rounded-lg` < `rounded-xl`:

| Preset | sm | md | default | lg | xl |
|---|---|---|---|---|---|
| `none` | 0 | 0 | 0 | 0 | 0 |
| `soft` | 0.25rem | 0.375rem | 0.625rem | 0.75rem | 1rem |
| `round` | 0.375rem | 0.5rem | 0.875rem | 1rem | 1.25rem |

## Status colors

Each status role — `success`, `warning`, `danger`, `info` — has one four-step ramp:

| Utility | Step |
|---|---|
| `bg-<role>-subtle` | tinted background |
| `border-<role>-border` | tinted outline |
| `text-<role>-fg` | text on the subtle fill or the page (WCAG AA in both themes) |
| `bg-<role>` + `text-<role>-foreground` | solid fill and its text |

Use these for badges, pills and callouts instead of raw palette colors such as `text-emerald-700`, so light and dark stay in step from one place.

## Focus and motion

One global `:focus-visible` outline (2px in the foreground color, offset 2px) marks keyboard focus on every control, so components carry no focus classes of their own — avoid `outline-none`, which hides it. In-page links (the skip link, tables of contents) move focus to their target, land below the sticky header (`scroll-padding-top`), and scroll smoothly only when the visitor has not asked for reduced motion.

Restart `pnpm dev` after editing `theme` — `grove.config.ts` is read once at server boot, not hot-reloaded. `astro build` picks up the change on its next run.

## Primary color is optional

When `primaryColor` is **unset** (the default), primary actions use the neutral ink treatment: near-black buttons on the light theme, near-white on dark. No arbitrary hue is injected into your site.

When you do set a brand hex, Grove computes the button text color (and a dark-theme variant) with real WCAG contrast math at build time — if neither white nor near-black text reaches AA on your hex, the solid shade is adjusted until it does. You never ship an unreadable button.

## CSS custom properties

The runtime tokens live in the package stylesheet, keyed to the resolved theme:

```css
:root {
  --grove-background: …;
  --grove-foreground: …;
  --grove-primary: var(--grove-theme-primary, var(--grove-foreground));
  --grove-surface-raised: …;   /* cards */
  --grove-selected: …;         /* active filters, current page */
  --grove-success: …;          /* status roles: success/warning/danger/info */
  --grove-success-subtle: …;   /* …each with -subtle, -border and -fg steps */
  --grove-border: …;
}
:root.dark {
  /* every token redefined for the dark theme */
}
```

Override any runtime token in `src/styles/global.css` to extend the design system without forking the template:

```css
:root {
  --grove-theme-primary: #5b21b6; /* switch to violet */
}
```

This override changes the light theme only, and only when `theme.primaryColor` is unset (when it is set, the layout writes `--grove-theme-primary*` on `<html>`, which beats a `:root` rule). Set `--grove-theme-primary-foreground`, `--grove-theme-primary-dark` and `--grove-theme-primary-dark-foreground` as well, or prefer `theme.primaryColor`, which derives all four with contrast checks.

## Light and dark mode

The theme toggle in the header cycles **light → dark → system**; the choice persists in `localStorage` and is applied as a `dark` class on `<html>` before first paint (no flash). "System" follows `prefers-color-scheme`. Override per-theme in `global.css` with `:root` / `:root.dark` selectors.

## Component-level override

Set the Tailwind-facing color variables on a component scope rather than `:root`:

```astro
<div style="--color-primary: #f59e0b; --color-primary-foreground: #111;">
  Featured card
</div>
```

Components inherit the cascade — plain CSS, no JS-driven theme. Setting `--grove-primary` on a descendant does not work: `--color-primary` resolves it once on `:root`, so `bg-primary` and `text-primary` keep the root value.

## What lives outside `theme`

- Logo, favicon, OG image → `public/`. See [Branding](/customize/branding/).
- Stack icons → `public/icons/stacks/`. See [Images and assets](/customize/assets/).
- Layout structures → edit `src/layouts/*.astro` or `src/components/{grove,ui,site}/*.astro`. See [Components](/customize/components/).

## Related

- [Branding](/customize/branding/) — site identity
- [Components](/customize/components/) — when to override markup
