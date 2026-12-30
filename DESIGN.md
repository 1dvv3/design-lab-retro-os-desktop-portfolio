---
name: JunoOS Desktop Portfolio
description: A fictional person's portfolio as a working fake desktop OS. The window manager is the portfolio; four period skins (Win95 tacky, Mac classic, cyberpunk, modern glass) re-skin the same live desktop through one token set. Accent per skin has one job: mark the active window and the primary action.
colors:
  win95: { desktop: "#008080", face: "#c0c0c0", ink: "#000000", titleActive: "#000080", titleActiveInk: "#ffffff", titleIdle: "#808080", bevelLight: "#ffffff", bevelMid: "#dfdfdf", bevelDark: "#808080", bevelDeep: "#404040", paper: "#ffffff", selection: "#000080" }
  mac: { desktop: "#9a9a9a", face: "#ffffff", ink: "#000000", titleActive: "#ffffff", titleActiveInk: "#000000", titleIdle: "#dddddd", paper: "#ffffff", selection: "#000000" }
  cyber: { desktop: "#07060e", face: "#100e1c", ink: "#e8f6ff", titleActive: "#0d2b3a", titleActiveInk: "#22e6ff", accent: "#22e6ff", accent2: "#ff2e88", paper: "#0b0916", selection: "#ff2e88" }
  glass: { desktop: "#1c2b3a", face: "rgba(248,250,252,.82)", ink: "#16202b", titleActive: "rgba(255,255,255,.55)", titleActiveInk: "#16202b", accent: "#2563eb", paper: "rgba(255,255,255,.72)", selection: "#2563eb" }
typography:
  win95: "Tahoma, Verdana, system sans; VT323 for terminal and boot only"
  mac: "Silkscreen for chrome labels, Geneva-ish system sans for body"
  cyber: "Space Grotesk for chrome, JetBrains Mono for data and terminal"
  glass: "Onest 400/500/600 throughout"
  roles: { windowTitle: "13-14px/700", body: "14-16px/1.5", meta: "12px", terminal: "16px VT323 or 13px JetBrains Mono" }
rounded: { win95: "0", mac: "0 (titlebar 6px top corners, period)", cyber: "0 with chamfered clip-path corners", glass: "14px windows, 999px dock" }
spacing: [4, 8, 12, 16, 24, 32, 48]
components:
  window: "face token, bevel or hairline or neon border per skin, titlebar carries drag + minimise/maximise/close"
  taskbar: "bottom bar (win95, cyber), top menu bar (mac), floating dock (glass); same DOM, repositioned by tokens"
  desktopIcon: "authored inline SVG glyph in a themed tile plus label; double-click opens, single tap on touch"
---

# JunoOS design notes

## Overview
Experience mode. One idea: the operating system is the portfolio. Every control works: windows drag, stack, minimise, maximise, close and resize; the terminal runs commands; the music player synthesises chiptune loops with WebAudio; the trash can be emptied. Four skins re-tokenise the identical desktop so the craft is visible as a system, not four screenshots.

## Colors
Each skin is a closed palette from the playbook recipe 15 (retro OS), 13 (cyberpunk, two neons max) and a restrained glass. The accent's only jobs: active titlebar, focus ring, primary action, selection. Cyberpunk glow is allowed in that skin only, on accent elements, never body text. Win95 and Mac use pure black/white deliberately, because period accuracy is the point of those skins.

## Typography
Type is part of the costume change: Tahoma/Verdana for Win95, Silkscreen bitmap labels for Mac classic, Space Grotesk + JetBrains Mono for cyberpunk, Onest for glass. VT323 appears only where a terminal or boot screen earns it. Body text never drops below 14px; icon labels are 12px non-essential meta.

## Layout
Full-viewport desktop. Icons in a left column grid; windows absolutely positioned with authored default positions and sizes, clamped inside the desktop on drag and resize. The bar (taskbar / menu bar / dock) is one element repositioned per skin. On screens under 720px, windows become full-screen sheets above the bar and icons become a top grid.

## Elevation & Depth
Depth is period chrome, not soft shadow: Win95 bevels (light top-left, dark bottom-right, reversed when pressed), Mac 1px black + hard 2px offset shadow, cyberpunk 1px neon + restrained glow on the active window only, glass blur over the desktop gradient with a hairline. One elevation language per skin, never mixed.

## Shapes
Radius is a skin token: 0 for Win95, Mac and cyberpunk (cyberpunk chamfers corners with clip-path), 14px for glass. No rounded-square icon tiles in period skins; glass earns them.

## Components
Window (titlebar, controls, body, resize handle), desktop icon, taskbar with start menu and per-window task buttons, theme switcher, sound toggle, clock, terminal, chiptune player with step sequencer, contact form with validation, trash with empty action, boot sequence. All authored SVG icons, no real OS logos or assets.

## Do's and Don'ts
- Do keep every control functional; a decorative button is a defect here.
- Do commit fully to each skin's period rules, including tacky bevels and instant (uneased) window motion in period skins.
- Don't use real OS logos, names of real products in chrome, or copied icon artwork. The OS is "JunoOS", the person is fictional.
- Don't autoplay sound. UI beeps are off by default behind a toggle; music only starts from its play button.
- Don't animate width/height/top/left; drag uses transform-free left/top writes during pointer capture (direct manipulation), entrances use opacity/transform only.
- Don't hide content behind JS: without JavaScript the windows stack as readable documents.

## Responsive Behavior
Desktop: free window manager. Under 720px: single-tap icons, windows are full-screen sheets (drag and resize disabled), bar compacts to menu + theme + clock, task buttons scroll horizontally. No horizontal overflow at 320px. Touch targets at least 44px on mobile bar controls.

## Known Gaps
Alt+Tab may be captured by the host OS, so Alt+` (backtick) is the documented window-cycling shortcut and Alt+Tab is attempted as a bonus. Window positions are not persisted across reloads; theme and sound preference are.
