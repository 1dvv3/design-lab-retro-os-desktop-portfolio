# JunoOS 95 — retro OS desktop portfolio

Juno Hart's actual computer, left mid-work. A fictional 1995 desktop OS
(Win95 grammar, original name/icons/artwork throughout) that is also a
portfolio: you learn who Juno is by using her machine — opening her project
programs, reading her files, checking her Recycle Bin, and finding what she
hid in the DOS prompt.

**One identity, committed.** V1 wore four skins over identical modern
document windows. V2 deletes three costumes and the skin-picker, and spends
the budget on depth: a shared filesystem, programs that do the thing they
describe, and period behaviour everywhere. Customisation survives *inside
the fiction* — Display Properties wallpaper patterns, screensavers and
colour schemes are user settings, not alternate skins.

## What's on the machine

- **A real filesystem** (`C:\JUNO`) behind four views that never disagree:
  Explorer, the desktop, JunoDOS and the Recycle Bin. Delete in one, it
  moves in all. `echo hi > note.txt` in DOS opens in Notepad. Persisted.
- **Working project programs**, not case-study pages: Tidepool redraws
  harmonic tide curves per beach/date (Save PNG), Kiln mixes named glazes
  on a vessel and books kiln shelves, Fieldnotes Radio scrubs a waveform
  with a synced transcript and tagging, Paperplane Post folds and flies a
  letter (a reply lands in the Inbox). Case-study facts live in
  Help ▸ About, where a real program would put them.
- **System depth:** Explorer (icon/details, sortable, folder tree),
  Notepad (save/find/unsaved-changes dialog), JunoDOS Prompt (dir/cd/tree/
  type/start/tab completion over the real FS), Inbox + Compose (validation,
  Outbox progress, Sent Items), WinHelp-style Help, Display Properties,
  Control Panel, Run, Find, Minefield, Paint, Pocket Tunes (4-bar
  chiptunes, channel mutes), Recycle Bin with restore/empty.
- **Period behaviour:** instant chrome motion, 1:1 drag with magnetic snap
  and dotted preview, minimise streak, Alt+Tab overlay, Alt+Space window
  menu, complete menus with greyed items, context menus everywhere,
  synthesised sound scheme after first gesture (startup chime on the
  first post-boot click/key; tray mute is the master mute, Pocket Tunes
  keeps its own volume), BIOS POST → splash boot,
  screensaver, shutdown ("It is now safe to close this tab"), BSOD on
  Ctrl+Alt+Del.
- **JunoCE under 720px:** the handheld edition — same filesystem and
  programs, maximised apps, CE taskbar, full-height Start menu, DOS quick
  commands. Not a shrunk desktop, not a skin.

## Tech

Vanilla HTML/CSS/JS, no build step, relative paths, works on GitHub Pages
and `file://`. Pure cores (`fs-core.js`, `wm-core.js`, `terminal-core.js`)
are node-testable; see `DESIGN.md` for the module map. Free fonts only:
Arimo (chrome), VT323 (DOS/boot), IBM Plex Mono (Notepad), Libre Franklin
(splash wordmark). All icons are original 16×16 pixel art. Zero
Microsoft/Apple assets, names or sounds.

Juno Hart and JunoOS are fictional. Everything on the machine works.
