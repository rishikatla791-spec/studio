/* fx/studio/phone.js: the Phone view. Opens the effect alone in a real 390 x 844 frame (fx/studio/try.html with
 * phone=1), so media queries, touch layout and the phone plan are the real ones, not a squeezed desktop. */

let dialog = null;

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement('dialog');
  dialog.className = 'ph';
  dialog.setAttribute('aria-label', 'Phone preview');
  dialog.setAttribute('data-palette', 'first-light');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'tn-btn ph-close';
  close.textContent = 'Close';
  close.addEventListener('click', () => dialog.close());
  const frame = document.createElement('div');
  frame.className = 'ph-frame';
  const caption = document.createElement('p');
  caption.className = 'ph-caption';
  dialog.append(close, frame, caption);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { frame.replaceChildren(); });
  document.body.append(dialog);
  return dialog;
}

export function openPhone(meta) {
  const d = ensureDialog();
  const frame = d.querySelector('.ph-frame');
  const iframe = document.createElement('iframe');
  iframe.title = `${meta.title} on a 390 px phone`;
  iframe.src = new URL(`try.html?fx=${encodeURIComponent(meta.id)}&phone=1`, import.meta.url).href;
  iframe.width = '390';
  iframe.height = '844';
  frame.replaceChildren(iframe);
  /* fit the 864 px tall frame on any screen without changing the phone's own 390 px layout */
  const scale = Math.min(1, (window.innerHeight - 120) / 864, (window.innerWidth - 24) / 410);
  frame.style.scale = String(scale);
  frame.style.marginBottom = `${-(864 * (1 - scale))}px`;
  d.querySelector('.ph-caption').textContent = meta.phone || '';
  d.showModal();
}
