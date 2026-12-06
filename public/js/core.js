// Shared plumbing: escaping, routing, ephemeral screen state, re-rendering.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Attributes that wire an element to an action: act('save', { id: 3 })
export function act(name, args) {
  const json = args === undefined ? '' : JSON.stringify(args);
  return ` data-act="${name}" data-k="${esc(name + json)}"${json ? ` data-args="${esc(json)}"` : ''}`;
}

// Screen state that is not worth saving: open rows, drafts, selections.
// It is reset whenever the route changes.
export const ui = {};
export const busy = new Map(); // key -> true while loading, or an error message

let renderFn = () => {};
export const setRender = (fn) => { renderFn = fn; };
export const render = () => renderFn();

export function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [p, q = ''] = raw.split('?');
  return { path: p.split('/').filter(Boolean).map(decodeURIComponent), query: Object.fromEntries(new URLSearchParams(q)), raw: p };
}
export function go(hash) {
  if (location.hash === hash) render(); else location.hash = hash;
}

export const chevron = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
export const spinner = '<span class="spin" aria-hidden="true"></span>';

// An expandable row. `open` is read from ui.open[key].
export function accordion(key, title, body, { disabled = false, thin = false, action = 'toggleOpen' } = {}) {
  const open = !!(ui.open && ui.open[key]) && !disabled;
  return `<div class="acc${thin ? ' thin' : ''}"><button type="button" aria-expanded="${open}"${disabled ? ' disabled' : ''}${act(action, { key })}><span>${title}</span>${chevron}</button>${open ? `<div class="accbody">${body}</div>` : ''}</div>`;
}

export function shell(active, content) {
  const link = (href, id, label) => `<a href="${href}"${active === id ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<div class="app"><header class="top"><a class="brand" href="#/">Wordhoard</a><nav aria-label="Main">${link('#/', 'home', 'Home')}${link('#/practice', 'practice', 'Practice')}${link('#/saved', 'saved', 'Saved')}</nav></header><main class="page">${content}</main></div>`;
}

export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
