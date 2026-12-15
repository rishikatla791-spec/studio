/* Studio looks: a ready starting point for a project = colours (a theme in themes.css) + fonts (a set in
 * type-sets.css) + a hero motion (an effect in fx/effects/). Browse them in looks.html. A project may take a look
 * as it is, or mix: another theme, another type set, another hero. Never reuse the previous project's look.
 * first-light + signature is the studio site's own look, not a starting point for projects. */
(function () {
  'use strict';
  var G = 'https://fonts.googleapis.com/css2?display=swap&family=';

  window.RK_TYPE_SETS = {
    signature: { label: 'Signature', display: 'Bricolage Grotesque', text: 'Plus Jakarta Sans', mono: 'Geist Mono',
      mood: 'confident, modern, his own hand',
      href: G + 'Bricolage+Grotesque:opsz,wght@12..96,400..700&family=Plus+Jakarta+Sans:wght@400..700&family=Geist+Mono:wght@400..600' },
    editorial: { label: 'Editorial', display: 'Source Serif 4', text: 'Source Sans 3', mono: 'Geist Mono',
      mood: 'quiet, literate, long reads',
      href: G + 'Source+Serif+4:opsz,wght@8..60,400..700&family=Source+Sans+3:wght@400..700&family=Geist+Mono:wght@400..600' },
    newsroom: { label: 'Newsroom', display: 'Newsreader', text: 'Schibsted Grotesk', mono: 'Geist Mono',
      mood: 'sober, dense, trustworthy',
      href: G + 'Newsreader:opsz,wght@6..72,400..700&family=Schibsted+Grotesk:wght@400..700&family=Geist+Mono:wght@400..600' },
    luxe: { label: 'Luxe', display: 'Bodoni Moda', text: 'Jost', mono: 'Geist Mono',
      mood: 'fashion, high contrast, big sizes only',
      href: G + 'Bodoni+Moda:opsz,wght@6..96,400..700&family=Jost:wght@300..600&family=Geist+Mono:wght@400..600' },
    technical: { label: 'Technical', display: 'IBM Plex Sans', text: 'IBM Plex Sans', mono: 'IBM Plex Mono',
      mood: 'engineered, one grid, data',
      href: G + 'IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500' },
    dev: { label: 'Dev', display: 'Space Grotesk', text: 'Inter', mono: 'Space Mono',
      mood: 'quirky, builder, product',
      href: G + 'Space+Grotesk:wght@400..700&family=Inter:wght@400..700&family=Space+Mono:wght@400;700' },
    warm: { label: 'Warm', display: 'Fraunces', text: 'Literata', mono: 'Geist Mono',
      mood: 'crafted, soft, human',
      href: G + 'Fraunces:opsz,wght@9..144,400..700&family=Literata:opsz,wght@7..72,400..700&family=Geist+Mono:wght@400..600' },
    swiss: { label: 'Swiss', display: 'Instrument Sans', text: 'Instrument Sans', mono: 'Geist Mono',
      mood: 'precise, calm, grid',
      href: G + 'Instrument+Sans:wght@400..700&family=Geist+Mono:wght@400..600' },
    poster: { label: 'Poster', display: 'Big Shoulders Display', text: 'Space Mono', mono: 'Space Mono',
      mood: 'loud, condensed, raw',
      href: G + 'Big+Shoulders+Display:wght@600..900&family=Space+Mono:wght@400;700' }
  };

  /* theme: name in themes.css; type: a key above; hero: an effect id in fx/effects/ */
  window.RK_LOOKS = [
    { theme: 'night-ice',      type: 'technical', hero: 'point-cloud',          heroLabel: 'Point cloud' },
    { theme: 'plum-ember',     type: 'warm',      hero: 'kinetic-typography',   heroLabel: 'Kinetic type' },
    { theme: 'ultra-day',      type: 'swiss',     hero: 'line-draw',            heroLabel: 'Line draw' },
    { theme: 'rose-paper',     type: 'luxe',      hero: 'paper-cutout',         heroLabel: 'Paper cutout' },
    { theme: 'carbon-ember',   type: 'poster',    hero: 'particles',            heroLabel: 'Particles' },
    { theme: 'abyss-soft',     type: 'signature', hero: 'liquid-gradient',      heroLabel: 'Liquid gradient' },
    { theme: 'dusk-rose',      type: 'editorial', hero: 'shape-morph',          heroLabel: 'Shape morph' },
    { theme: 'paper-carbon',   type: 'newsroom',  hero: 'typewriter',           heroLabel: 'Typewriter' },
    { theme: 'ice-morning',    type: 'dev',       hero: 'draggable-3d-gallery', heroLabel: '3D gallery' },
    { theme: 'indigo-deep',    type: 'signature', hero: 'zoom-through',         heroLabel: 'Zoom through' },
    { theme: 'ultra-electric', type: 'dev',       hero: 'glitch',               heroLabel: 'Glitch' },
    { theme: 'void-ice',       type: 'technical', hero: 'light-sweep',          heroLabel: 'Light sweep' },
    { theme: 'plum-day',       type: 'warm',      hero: 'parallax',             heroLabel: 'Parallax' },
    { theme: 'ink-slate',      type: 'swiss',     hero: 'count-up',             heroLabel: 'Count up' },
    { theme: 'ember-sand',     type: 'editorial', hero: 'scroll-comic',         heroLabel: 'Scroll comic' },
    { theme: 'night-ember',    type: 'poster',    hero: 'motion-trail',         heroLabel: 'Motion trail' },
    { theme: 'dusk-day',       type: 'newsroom',  hero: 'mask-transition',      heroLabel: 'Mask reveal' },
    { theme: 'first-light',    type: 'signature', hero: 'point-cloud',          heroLabel: 'Point cloud', studio: true }
  ];
})();
