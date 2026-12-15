/* fx/studio/proof.js: mounts each motion on the proving-ground site with this brand's own content. */

import { useMotion } from './use.js';

/* the brand's own items, in the shapes the effects document (samples) */
const CONTENT = {
  'liquid-transition': {
    brand: 'Northline',
    kind: 'pouch',
    products: [
      { name: 'Huila', kicker: 'Colombia · 1,750 m', note: 'Red apple, panela, a long sweet finish.', price: '$18' },
      { name: 'Yirga', kicker: 'Ethiopia · 2,000 m', note: 'Jasmine, bergamot, light as tea.', price: '$21' },
      { name: 'Cerrado', kicker: 'Brazil · 1,100 m', note: 'Cocoa, hazelnut, made for milk.', price: '$16' },
    ],
  },
  'scroll-comic': {
    panels: [
      { caption: 'Five in the morning on the hill. The cherries are finally red.' },
      { caption: 'Only the ripest go in the basket. The rest wait another week.' },
      { caption: 'Twelve days on the raised beds, turned every hour by hand.' },
      { caption: 'Tuesday in the print shop. First crack at nine minutes.' },
      { caption: 'And here it is. Same hill, your kitchen.' },
    ],
  },
};

const mounts = document.querySelectorAll('[data-motion]');
mounts.forEach(async (host) => {
  const id = host.dataset.motion;
  try {
    await useMotion(host, id, { content: CONTENT[id] || null });
  } catch (err) {
    const wait = document.createElement('p');
    wait.className = 'nl-wait';
    wait.textContent = `The ${id.replace('-', ' ')} motion could not load here yet: ${err.message}`;
    if (!host.classList.contains('nl-stage')) host.classList.add('nl-stage');
    host.append(wait);
  }
});
