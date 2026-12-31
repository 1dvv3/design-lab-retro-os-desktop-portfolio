/* JunoOS 95 filesystem seed — Juno Hart's machine, left mid-work.
   B3 (apps/art/copy) may edit copy and data in this file; structure is the
   contract consumed by js/fs-core.js. Bump `version` to force a reseed
   (discards the visitor's persisted changes). */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JunoSeed = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function dir(name, children, extra) {
    var n = { name: name, type: 'dir', children: children || [] };
    if (extra) for (var k in extra) n[k] = extra[k];
    return n;
  }
  function file(name, extra) {
    var n = { name: name, type: 'file' };
    if (extra) for (var k in extra) n[k] = extra[k];
    return n;
  }

  var READ_ME = [
    'Juno Hart',
    'Creative developer and interface designer, Hobart.',
    '',
    'This is my computer. It is also my portfolio, which saves',
    'printing anything. Everything on it works, including the',
    'Recycle Bin. Especially the Recycle Bin.',
    '',
    'My rule, the only one I have kept for eight years:',
    'if a control is on screen, it does something.',
    '',
    'The Projects folder has the work. The DOS prompt has the',
    'truth. Documents has the drafts I meant to delete.',
    '',
    'Currently booking projects for early 2027.',
    'Write to me from the Inbox, or hello@junohart.example.',
    '',
    '- Juno',
    ''
  ].join('\r\n');

  var CV = [
    'JUNO HART — CV (plain text, because it loads fast)',
    '',
    'Creative developer / interface designer, Hobart, Tasmania.',
    'Eight years of small, sharp web software.',
    '',
    'SELECTED WORK',
    '  2025  Tidepool          generative tide chart, prints as a poster',
    '  2024  Fieldnotes Radio  11,000 hours of community radio, searchable',
    '  2023  Paperplane Post   a slow postal game for 4,000 strangers',
    '  2022  Kiln              glaze simulator + studio bookings',
    '',
    'TOOLS',
    '  JavaScript without a framework when it fits, canvas, WebAudio,',
    '  typography you can read at arm\'s length, bevels.',
    '',
    'CURRENTLY',
    '  Freelance. Booking projects for early 2027.',
    '  hello@junohart.example',
    ''
  ].join('\r\n');

  return {
    version: 3,
    tree: dir('C:', [
      dir('JUNO', [
        dir('Desktop', [
          file('My Computer', { app: 'explorer', icon: 'computer', target: 'C:\\',
            meta: { order: 1, system: true },
            modified: '2026-11-02T09:14:00' }),
          file('Recycle Bin', { app: 'recycle-bin', icon: 'bin', target: 'C:\\JUNO\\Recycle Bin',
            meta: { order: 2, system: true },
            modified: '2026-12-30T22:41:00' }),
          file('Read Me.txt', { app: 'notepad', icon: 'text', target: 'C:\\JUNO\\Documents\\Read Me.txt',
            meta: { order: 3, shortcut: true }, modified: '2026-12-18T16:02:00' }),
          file('Projects', { app: 'explorer', icon: 'folder', target: 'C:\\JUNO\\Projects',
            meta: { order: 4, shortcut: true }, modified: '2026-12-20T11:37:00' }),
          file('JunoDOS Prompt', { app: 'dos', icon: 'dos', meta: { order: 5, shortcut: true },
            modified: '2026-10-04T08:55:00' }),
          file('Pocket Tunes', { app: 'pocket-tunes', icon: 'music', meta: { order: 6, shortcut: true },
            modified: '2026-11-19T21:20:00' }),
          file('Inbox', { app: 'inbox', icon: 'mail', meta: { order: 7, shortcut: true },
            modified: '2026-12-29T07:48:00' })
        ], { modified: '2026-12-29T07:48:00' }),

        dir('Projects', [
          file('Tidepool.app', { size: 184320, app: 'tidepool', icon: 'tidepool',
            modified: '2025-08-14T15:26:00',
            meta: { year: 2025, role: 'Design + build', stack: 'Canvas, tide harmonics',
                    blurb: 'Generative tide chart for the Derwent; prints as a poster.' } }),
          file('Fieldnotes Radio.app', { size: 262144, app: 'fieldnotes', icon: 'fieldnotes',
            modified: '2024-05-30T19:03:00',
            meta: { year: 2024, role: 'Design + build', stack: 'WebAudio, waveform index',
                    blurb: '11,000 hours of community radio, searchable by ear.' } }),
          file('Paperplane Post.app', { size: 98304, app: 'paperplane', icon: 'paperplane',
            modified: '2023-09-11T10:44:00',
            meta: { year: 2023, role: 'Design + build', stack: 'One page, no toolbar',
                    blurb: 'A slow postal game played by 4,000 strangers.' } }),
          file('Kiln.app', { size: 147456, app: 'kiln', icon: 'kiln',
            modified: '2022-03-22T14:17:00',
            meta: { year: 2022, role: 'Design + build', stack: 'Colour mixing, booking grid',
                    blurb: 'Glaze simulator and studio bookings for a ceramics co-op.' } }),
          dir('archive', [
            file('carousel-2019.txt', { app: 'notepad', icon: 'text',
              modified: '2019-06-15T23:47:00',
              content: 'It auto-advanced. It had eleven slides.\r\nWe do not speak of it.\r\n' }),
            file('flash-intro.txt', { app: 'notepad', icon: 'text',
              modified: '2018-03-02T18:30:00',
              content: 'A loading bar for the loading bar.\r\nAhead of its time, unfortunately.\r\n' })
          ], { modified: '2026-12-01T12:00:00' })
        ], { modified: '2026-12-20T11:37:00' }),

        dir('Documents', [
          file('Read Me.txt', { app: 'notepad', icon: 'text', content: READ_ME,
            created: '2026-01-06T09:00:00', modified: '2026-12-18T16:02:00' }),
          file('CV.txt', { app: 'notepad', icon: 'text', content: CV,
            created: '2026-02-11T13:30:00', modified: '2026-12-02T10:15:00' }),
          file('ideas-3am.txt', { app: 'notepad', icon: 'text',
            created: '2026-11-27T03:12:00', modified: '2026-12-27T03:04:00',
            content: [
              '3am ideas (judge in daylight):',
              '',
              '- A tide chart that only shows tomorrow. No peeking.',
              '- Radio archive, but you tune it like a dial, static and all.',
              '- Letters that take a real week to arrive. (Did this. It worked.)',
              '- A glaze mixer that argues back about ash content.',
              '- Portfolio as a computer. (Doing this. It is this.)',
              ''
            ].join('\r\n') }),
          file('letter-draft.txt', { app: 'notepad', icon: 'text',
            created: '2026-12-21T20:19:00', modified: '2026-12-28T23:58:00',
            content: [
              'Dear Mara,',
              '',
              'The kiln finally fired the tenmoku the way the book said',
              'it would, which means the book was right and I owe it an',
              'apology. Come and see the shelf before the co-op sells',
              'the good ones to people with matching mugs.',
              '',
              '[finish this before New Year, Juno]',
              ''
            ].join('\r\n') }),
          file('glaze-notes.txt', { app: 'notepad', icon: 'text',
            created: '2022-02-18T12:00:00', modified: '2026-09-15T17:42:00',
            content: [
              'Glaze notes (Kiln.app source of truth):',
              '  ash        — runs if you look at it. Thin coats.',
              '  tenmoku    — breaks rusty on edges, black in the well.',
              '  celadon    — wants a reduction it will not get. Forgive it.',
              '  shino      — carbon trapping is not a bug, it is the point.',
              ''
            ].join('\r\n') }),
          file('invoice-draft.txt', { app: 'notepad', icon: 'text',
            created: '2026-12-10T14:20:00', modified: '2026-12-29T10:05:00',
            content: [
              'INVOICE (draft, do not send the draft, Juno)',
              '',
              'Kiln co-op — shelf booking page, second firing.',
              '  2 days at the usual rate',
              '  1 glaze argument, settled in my favour',
              '',
              'Total: enough for the good mugs.',
              ''
            ].join('\r\n') }),
          file('gig-flyer-notes.txt', { app: 'notepad', icon: 'text',
            created: '2026-11-14T19:40:00', modified: '2026-12-22T21:12:00',
            content: [
              'Harbour Radio fundraiser flyer:',
              '',
              '- Big type. Bigger than last year. Mara said so.',
              '- The boat photo, not the stock one.',
              '- Date in words, nobody reads numerals at a bus stop.',
              ''
            ].join('\r\n') }),
          file('passwords.txt', { app: 'notepad', icon: 'text',
            created: '2026-01-06T09:05:00', modified: '2026-01-06T09:05:00',
            content: [
              'Nice try.',
              '',
              'The passwords live in a password manager, like a',
              'grown-up. This file exists to disappoint exactly',
              'one kind of visitor. Hello.',
              ''
            ].join('\r\n') }),
          file('do-not-open.txt', { app: 'notepad', icon: 'text',
            created: '2026-12-31T00:01:00', modified: '2026-12-31T00:01:00',
            meta: { hidden: true },
            content: [
              'You opened it. Of course you opened it.',
              '',
              'Congratulations: you found the file Juno hid for exactly',
              'the kind of person who goes looking. That is the whole',
              'portfolio, really. The rest is bevels.',
              '',
              'Now go and empty the Recycle Bin. Or don\'t. It remembers.',
              ''
            ].join('\r\n') })
        ], { modified: '2026-12-28T23:58:00' }),

        dir('Music', [
          file('Harbour Lights.tun', { size: 12288, app: 'pocket-tunes', icon: 'music',
            modified: '2026-11-19T21:20:00', meta: { trackId: 'harbour-lights' } }),
          file('Night Bus.tun', { size: 10240, app: 'pocket-tunes', icon: 'music',
            modified: '2026-10-08T23:41:00', meta: { trackId: 'night-bus' } }),
          file('Kiln Room.tun', { size: 8192, app: 'pocket-tunes', icon: 'music',
            modified: '2026-08-25T18:06:00', meta: { trackId: 'kiln-room' } }),
          file('Derwent Ferry.tun', { size: 11264, app: 'pocket-tunes', icon: 'music',
            modified: '2026-12-05T17:44:00', meta: { trackId: 'derwent-ferry' } }),
          file('Paperplane Waltz.tun', { size: 9216, app: 'pocket-tunes', icon: 'music',
            modified: '2026-12-19T20:31:00', meta: { trackId: 'paperplane-waltz' } })
        ], { modified: '2026-12-19T20:31:00' }),

        dir('Pictures', [
          file('derwent-dusk.bmp', { size: 162628, app: 'paint', icon: 'image',
            modified: '2026-12-26T20:14:00', meta: { img: 'assets/img/pic-harbour.png' } }),
          file('pasture.bmp', { size: 141582, app: 'paint', icon: 'image',
            modified: '2026-11-30T15:02:00', meta: { img: 'assets/img/pic-pasture.png' } }),
          file('the-desk.bmp', { size: 167792, app: 'paint', icon: 'image',
            modified: '2026-12-28T22:47:00', meta: { img: 'assets/img/pic-desk.png' } }),
          file('welcome-art.bmp', { size: 151155, app: 'paint', icon: 'image',
            modified: '2026-12-31T01:12:00', meta: { img: 'assets/img/welcome-desk.png' } })
        ], { modified: '2026-12-28T22:47:00' }),

        dir('Recycle Bin', [
          file('final_FINAL_v9_actually.psd', { icon: 'image', size: 50331648,
            created: '2024-04-02T16:20:00', modified: '2024-04-09T02:13:00',
            meta: { origin: 'C:\\JUNO\\Documents', note: 'from a past life' } }),
          file('untitled-47.html', { icon: 'text',
            created: '2023-06-15T11:11:00', modified: '2023-06-15T23:47:00',
            content: '<!-- the carousel era. we do not speak of it. -->\r\n',
            meta: { origin: 'C:\\JUNO\\Documents', note: 'the carousel era' } }),
          file('regrets.txt', { app: 'notepad', icon: 'text',
            created: '2025-01-19T22:02:00', modified: '2025-01-19T22:31:00',
            content: 'Mostly about a dropdown menu.\r\nIt had eleven items. Eleven.\r\n',
            meta: { origin: 'C:\\JUNO\\Documents', note: 'mostly about a dropdown menu' } }),
          file('autoplay-video.mp4', { icon: 'video', size: 18874368,
            created: '2024-11-05T09:37:00', modified: '2024-11-05T09:38:00',
            meta: { origin: 'C:\\JUNO\\Documents', note: 'muted, then deleted' } })
        ], { modified: '2026-12-30T22:41:00' })
      ], { modified: '2026-12-29T07:48:00' })
    ], { modified: '2026-12-29T07:48:00' })
  };
});
