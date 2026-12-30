# JunoOS: retro OS desktop portfolio

A fictional creative developer's portfolio presented as a working fake desktop
operating system. Draggable windows, a real terminal, a chiptune player
synthesised with WebAudio, project apps, a contact form, and a trash can with
opinions. Part of the design-lab project; design system in `DESIGN.md`.

## Variants (desktop skins)

One DOM, four skins, switched live from the bar, the Start menu, or the
terminal (`theme cyber`). The switcher re-tokens window chrome, bar position,
icons, fonts and desktop surface; choice persists in localStorage.

- **Win95 tacky** (default): teal desktop, grey bevels, navy title bars,
  bottom taskbar, vertical Start-menu brand strip. Period copy, instant motion.
- **Mac classic**: dithered grey desktop, 1px black windows with hard offset
  shadows, striped active title bar, controls on the left, top menu bar,
  Silkscreen bitmap labels.
- **Cyberpunk**: near-black grid desktop with scanlines, chamfered neon
  windows, cyan and magenta, Space Grotesk and JetBrains Mono, glow on accent
  elements only.
- **Modern glass**: blurred translucent windows over a deep gradient desktop,
  floating pill dock, Onest type. The quiet skin.

## Techniques borrowed

- Window manager as portfolio (playbook section 9, site 7): focus and z-order,
  minimise, maximise, close, drag with title-bar clamping, resize handle,
  per-window task buttons, keyboard cycling.
- Interaction rigour from the reference sites inside period chrome: visible
  focus, aria labels on every control, announcements for window state,
  reduced-motion boot skip, no-JS stacked-document fallback.
- Synthesised UI sound (WebAudio ticks and beeps), off by default behind a
  persisted toggle, in the spirit of the adamperlis pattern.
- Boot screen as brand moment (surya loader idea), skippable by click, button
  or key, and skipped entirely under `prefers-reduced-motion` or on repeat
  visits in the same session.
- Tokenised theme remapping (`--t-*` style custom properties) so four skins
  share one component set with zero hard-coded colour in components.

## How to run

Static site, no build step. Open `index.html` directly (file:// works), or
serve the folder:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000/
```

All paths are relative, so it works from a GitHub Pages project subpath.
Only external dependency is Google Fonts (VT323, Silkscreen, Space Grotesk,
JetBrains Mono, Onest); the desktop stays fully usable if fonts fail.

## Shortcuts

| Keys | Action |
| --- | --- |
| Alt + ` (backtick) | Cycle to the next window (Alt+Tab is attempted too, but the host OS often captures it) |
| Alt + T | Open Terminal |
| Alt + P | Open Projects |
| Alt + M | Open Pocket Tunes |
| Esc | Close menu, or minimise the active window |
| Up / Down in terminal | Command history |
| Double-click title bar | Maximise or restore |
| Double-click desktop icon | Open (single tap on touch, Enter when focused) |

Terminal commands: `help`, `about`, `projects`, `open <name>`, `contact`,
`theme <win95|mac|cyber|glass>`, `music play|stop`, `ls`, `cat readme`,
`date`, `whoami`, `echo`, `clear`, `exit`. There may be others. Try `sudo`.

## Files

- `index.html`: desktop, icons, all windows and content
- `css/style.css`: skin tokens and components
- `js/app.js`: window manager wiring, boot, themes, player, forms
- `js/wm-core.js`: pure drag/resize/z-order/cycling helpers (node-testable)
- `js/terminal-core.js`: pure terminal command interpreter (node-testable)
- `assets/favicon.svg`, `404.html`, `DESIGN.md`

Juno Hart and JunoOS are fictional. No real OS logos or assets; all chrome is
CSS and authored inline SVG.
