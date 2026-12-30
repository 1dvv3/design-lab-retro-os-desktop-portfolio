/* JunoOS terminal core: pure command interpreter.
   exec(input, ctx) -> { lines: [{text, dim}], action: null | {type, value} }
   Actions are carried out by app.js (open window, set theme, play music...).
   Loaded in the browser as window.TerminalCore and required by node tests. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TerminalCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var APPS = {
    readme: 'Read Me', about: 'Read Me', projects: 'Projects',
    tidepool: 'Tidepool', fieldnotes: 'Fieldnotes Radio',
    paperplane: 'Paperplane Post', kiln: 'Kiln',
    terminal: 'Terminal', music: 'Pocket Tunes', tunes: 'Pocket Tunes',
    contact: 'Contact', trash: 'Trash', help: 'Help'
  };
  var APP_ID = { about: 'readme', tunes: 'music' };
  var THEMES = ['win95', 'mac', 'cyber', 'glass'];

  function lines() {
    return Array.prototype.map.call(arguments, function (t) {
      return typeof t === 'string' ? { text: t } : t;
    });
  }
  function dim(text) { return { text: text, dim: true }; }

  function exec(raw, ctx) {
    ctx = ctx || {};
    var input = String(raw == null ? '' : raw).trim();
    if (!input) return { lines: [], action: null };
    var parts = input.split(/\s+/);
    var cmd = parts[0].toLowerCase();
    var arg = parts.slice(1).join(' ').toLowerCase();

    switch (cmd) {
      case 'help':
        return { action: null, lines: lines(
          'Available commands:',
          '  about            who Juno is',
          '  projects         list the four projects',
          '  open <name>      open an app or project (try: open tidepool)',
          '  contact          how to reach Juno',
          '  theme <name>     win95, mac, cyber or glass',
          '  music play|stop  Pocket Tunes, synthesised live',
          '  ls               list desktop files',
          '  cat readme       read the readme in here',
          '  date             current date and time',
          '  whoami           a short answer',
          '  echo <text>      say it back',
          '  clear            clear the terminal',
          '  exit             close this terminal'
        ) };
      case 'about':
        return { action: null, lines: lines(
          'Juno Hart, creative developer and interface designer in Hobart.',
          'Eight years of small, sharp web software: community radio archives,',
          'a postal game for strangers, a tide chart people frame, and this desktop.',
          dim('Type "open readme" for the full version.')
        ) };
      case 'projects':
        return { action: null, lines: lines(
          'Tidepool (2025)         generative tide chart, prints as a poster',
          'Fieldnotes Radio (2024) 11,000 hours of community radio, searchable',
          'Paperplane Post (2023)  a slow postal game for strangers',
          'Kiln (2022)             glaze simulator and studio bookings',
          dim('Type "open <name>" to launch one, or "open projects" for the folder.')
        ) };
      case 'open': {
        if (!arg) return { action: null, lines: lines('open what? Try: open tidepool, open music, open contact') };
        var key = arg.replace(/\.app$/, '').replace(/\s+/g, '');
        if (APPS[key]) {
          return { action: { type: 'open', value: APP_ID[key] || key },
                   lines: lines('Opening ' + APPS[key] + '...') };
        }
        return { action: null, lines: lines('No app called "' + arg + '". Type "ls" to see what exists.') };
      }
      case 'contact':
        return { action: { type: 'open', value: 'contact' }, lines: lines(
          'Booking projects for early 2027.',
          'Opening the contact window. Or write to hello@junohart.example (fictional).'
        ) };
      case 'theme': {
        if (THEMES.indexOf(arg) > -1) {
          return { action: { type: 'theme', value: arg }, lines: lines('Desktop skin: ' + arg + '. Same windows, new costume.') };
        }
        return { action: null, lines: lines('Themes: win95, mac, cyber, glass. Current: ' + (ctx.theme || 'win95') + '.') };
      }
      case 'music': {
        if (arg === 'play') return { action: { type: 'music', value: 'play' }, lines: lines('Pocket Tunes playing. Chiptune, synthesised on the spot.') };
        if (arg === 'stop' || arg === 'pause') return { action: { type: 'music', value: 'stop' }, lines: lines('Pocket Tunes stopped.') };
        return { action: { type: 'open', value: 'music' }, lines: lines('Opening Pocket Tunes. Commands: music play, music stop.') };
      }
      case 'ls':
        return { action: null, lines: lines(
          'Read Me.txt   Projects/   Terminal   Pocket Tunes',
          'Contact       Help        Trash',
          'Projects contains: Tidepool.app  Fieldnotes Radio.app',
          '                   Paperplane Post.app  Kiln.app'
        ) };
      case 'cat': {
        if (arg === 'readme' || arg === 'read me' || arg === 'readme.txt') {
          return { action: null, lines: lines(
            'Juno Hart, creative developer, Hobart.',
            'Rule: if a control is on screen, it does something.',
            'Currently booking projects for early 2027.'
          ) };
        }
        return { action: null, lines: lines('cat: ' + (arg || '(nothing)') + ': no such file. Try "cat readme".') };
      }
      case 'date':
        return { action: null, lines: lines(ctx.now || new Date().toString()) };
      case 'whoami':
        return { action: null, lines: lines('guest. But the desktop is yours while you are here.') };
      case 'echo':
        return { action: null, lines: lines(parts.slice(1).join(' ') || '') };
      case 'clear':
        return { action: { type: 'clear' }, lines: [] };
      case 'exit':
      case 'quit':
        return { action: { type: 'close', value: 'terminal' }, lines: lines('bye') };
      case 'sudo':
        return { action: null, lines: lines('Nice try. JunoOS runs on trust and bevels, not root.') };
      case 'shutdown':
        return { action: { type: 'shutdown' }, lines: lines('Shutting down JunoOS...') };
      default:
        return { action: null, lines: lines('Unknown command: ' + cmd + '. Type "help" for the list.') };
    }
  }

  return { exec: exec, APPS: APPS, THEMES: THEMES };
});
