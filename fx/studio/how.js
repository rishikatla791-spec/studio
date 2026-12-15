/* fx/studio/how.js: "How it's built" under a station. What the motion means, when to use it and when not, where
 * the idea was measured, the phone and motion-off versions, what it costs, and the technique itself as code with
 * the current slider values (the Copy button copies exactly what is shown). */

const make = (tag, attrs = {}, kids = []) => {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (v === false || v === null || v === undefined) return;
    if (k === 'text') node.textContent = v; else node.setAttribute(k, v === true ? '' : v);
  });
  kids.filter(Boolean).forEach((kid) => node.append(kid));
  return node;
};

const fact = (term, body) => (body ? make('div', { class: 'hw-fact' }, [make('dt', { text: term }), make('dd', {}, [body])]) : null);
const list = (items) => (items && items.length ? make('ul', {}, items.map((t) => make('li', { text: t }))) : null);
const text = (t) => (t ? document.createTextNode(t) : null);

function seenIn(items) {
  if (!items || !items.length) return null;
  return make('ul', {}, items.map((s) => make('li', {}, [
    make('a', { href: s.url, target: '_blank', rel: 'noopener', text: s.site }),
    text(`: ${s.took}`),
  ])));
}

function codeBlock(code) {
  const tabs = Object.entries(code || {}).filter(([, v]) => v);
  if (!tabs.length) return null;
  const pre = make('pre', { class: 'hw-pre', tabindex: '0' });
  const label = { js: 'JavaScript', css: 'CSS', html: 'HTML' };
  let shown = tabs[0][0];
  const seg = make('div', { class: 'tn-seg', role: 'group', 'aria-label': 'Code' });
  const show = (key) => {
    shown = key;
    pre.textContent = code[key];
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === key)));
  };
  tabs.forEach(([key]) => {
    const b = make('button', { type: 'button', class: 'tn-btn', 'data-k': key, text: label[key] || key });
    b.addEventListener('click', () => show(key));
    seg.append(b);
  });
  const copy = make('button', { type: 'button', class: 'st-btn is-strong hw-copy', text: 'Copy code' });
  copy.addEventListener('click', () => {
    navigator.clipboard.writeText(code[shown]).then(
      () => { copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy code'; }, 1600); },
      () => { copy.textContent = 'Select the code and copy it'; },
    );
  });
  show(shown);
  return make('div', { class: 'hw-code' }, [make('div', { class: 'hw-code-bar' }, [seg, copy]), pre]);
}

export function renderHow(container, meta, mod, params) {
  const facts = make('dl', { class: 'hw-facts' }, [
    fact('What it means', text(meta.means)),
    fact('Use it for', list(meta.useFor)),
    fact('Not for', list(meta.notFor)),
    fact('Where we measured it', seenIn(meta.seenIn)),
    fact('On a phone', text(meta.phone)),
    fact('With motion off', text(meta.reduced)),
    fact('What it costs', text(meta.cost)),
  ]);
  const code = typeof mod.code === 'function' ? mod.code(params) : null;
  container.replaceChildren(make('div', { class: 'hw' }, [facts, codeBlock(code)]));
}
