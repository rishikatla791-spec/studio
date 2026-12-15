/* fx/studio/try.js: try.html. Mounts one station from the query string. The id is checked before it becomes part
 * of an import URL, so only files in fx/studio/effects/ can ever load. */

import { createStation } from './station.js';
import { smoothScroll } from '../motion/index.js';

const query = new URLSearchParams(location.search);
const id = query.get('fx') || 'spring-switch';
const phone = query.get('phone') === '1';
const host = document.getElementById('try');

document.documentElement.classList.toggle('is-phone', phone);

async function start() {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error('That effect name is not valid.');
  /* the same page instrument the library page uses, so scroll-driven effects read real page velocity here too */
  const page = smoothScroll({ tau: 0.125 });
  const station = await createStation(host, id, { phone, page });
  document.title = `${station.meta.title} · Rishi motion room`;
  await station.activate();
  if (query.get('reduced') === '1') await station.setReduced(true);
  window.__station = station;
}

start().catch((err) => {
  const note = document.createElement('p');
  note.className = 'st-error';
  note.style.position = 'static';
  note.textContent = `This effect could not load: ${err.message}`;
  host.append(note);
  console.error('[motion room]', err);
});
