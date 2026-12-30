---
name: JunoOS 95
description: One fictional 1995 OS, committed. Juno Hart's computer left mid-work; the portfolio is discovered by using the machine. Win95 grammar (teal, bevels, navy title bars, Start + taskbar, Recycle Bin, DOS prompt), original name/icons/chime throughout. JunoCE handheld shell under 720px.
---

# JunoOS 95 — design laws

## Identity

- One OS. No skin-picker, no alternate themes. Customisation lives
  inside the fiction: Display Properties (wallpaper patterns, screensaver,
  period colour schemes), sound volume, icon arrangement — user settings
  that persist, the way a real machine remembers its owner.
- ~85% faithful / 15% legibility: chrome, behaviour, density, sound and
  motion are period; type is a step larger than 8pt, JunoCE touch targets
  are honest, branding is invented, project programs may use their own
  client-area palettes the way real programs did.
- Zero Microsoft/Apple assets, names, icon art or sounds. JunoOS,
  JunoDOS, JunoCE, authored pixel icons, original synthesised chime.

## Tokens (exact period values, no derivation)

- Desktop `#008080`, face `#c0c0c0`, bevel light `#ffffff`/`#dfdfdf`,
  shadow `#808080`/`#404040`, active title `#000080` solid (gradient
  titles are Win98 — not here), inactive `#808080`, selection `#000080`,
  paper `#ffffff`, ink `#000000`.
- Colour richness lives inside program client areas and icon art. Chrome
  never recolours except via Display Properties schemes (navy/maroon/
  forest/plum title bars).
- No gradients except the splash sky and Start brand strip. No glow, no
  blur, anywhere.

## Typography (free only)

- Chrome/UI: `"MS Sans Serif", Tahoma, Arimo, sans-serif` — 11–12px,
  bold only where Win95 bolds (title bars, Start, default button).
- DOS/boot: VT323, grey `#c0c0c0` on black. No green phosphor.
- Notepad: IBM Plex Mono 13px. Splash wordmark: Libre Franklin 800 italic
  — the one display moment.

## Illusion rules (binding)

1. Chrome motion is instant or stepped. No eased/springy windows, no
   scale/fade entrances, no hover lifts. Drag is 1:1 pointer-locked with
   magnetic snap + dotted preview; minimise is a title-bar streak.
2. Menus are complete, including greyed items and separators. Every verb
   on screen works. Every program has File/Edit/View/Help and a status bar.
3. Icons are 16×16 pixel art on an integer grid, limited palette. Title-bar
   controls are drawn glyphs (maximise swaps to restore), never Unicode.
   Scrollbars are chunky bevelled bars with arrow buttons.
4. Sound is synthesised only, only after the first user gesture, short,
   paired with its visual event. Nothing on hover/scroll/typing.
5. One filesystem truth shared by Explorer, desktop, JunoDOS and the
   Recycle Bin. The machine remembers: files, icon positions, window
   geometry, settings, mail.
6. Content is native to the OS: about = Read Me.txt + Welcome dialog,
   projects = working programs, contact = mail client, résumé = CV.txt,
   killed work = Recycle Bin. If a window's contents could be a landing
   page section unchanged, it's wrong. No floating hint labels, no
   fourth-wall fine print; one fictional disclosure in About/Help.

## JunoCE (under 720px)

Windows CE shipped in 1996 — same family, smaller form factor. Same teal/
bevels/navy, same filesystem and programs; shell adapts the way CE did:
icon grid with single-tap open, apps maximised always (close-only chrome,
menu + status bars retained), Start + running-app button + tray taskbar,
full-height Start menu, dialogs `calc(100vw - 32px)` with 44px buttons,
DOS quick-command chips. One OS, two form factors.

## Motion & accessibility

- Boot ≤1.8s, skippable, once per session; reduced-motion goes straight
  to the desktop, no streaks, no screensaver motion.
- Focus is a period dotted rectangle. Keyboard paths for every mouse
  action (Ctrl+Esc, Alt+Tab, Alt+Space, F2, Delete, Enter, arrow keys
  in menus, ArrowDown from a menu-bar title). Dialogs are modal:
  aria-modal, Tab trapped inside, focus returns to the opener. Aria
  announcer for window/mail events. No-JS fallback is a readable document.

## Module map (plain scripts, no build step)

Load order in `index.html`: `fs-seed.js` (authored tree/copy) →
`fs-core.js` (`window.JunoFS`: list/read/write/trash/restore/rename/
search + change events, persisted) → `wm-core.js` (pure geometry) →
`wm.js` (`window.WM`: app registry `registerApp({id,title,icon,minW,
minH,mount})`, `openApp/closeApp/focusApp/tile/cascade`, snap, Alt+Tab,
Alt+Space window menu, persisted geometry, JunoCE maximised mode) →
`terminal-core.js` (pure JunoDOS interpreter over JunoFS) → `dos.js`
(mountable DOS UI) → `audio.js` (`window.Sound` scheme + `window.Tunes`
4-bar chiptune scheduler; nothing sounds before the first gesture) →
`boot.js` (`window.Boot`: POST → splash, skippable, session-gated,
reduced-motion straight to desktop) → `shell.js` (desktop, taskbar,
Start, menus, modal `Dialog` service, Display settings, screensaver) →
`apps.js` (Explorer, Notepad, Inbox/Compose, Help, Display Properties,
Control Panel, the four project programs, Minefield, Paint, Pocket
Tunes UI). Apps mount into WM client areas and talk through JunoFS/WM/
Dialog/Sound only — nobody reaches into another module's DOM.
