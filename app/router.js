/**
 * 极简 hash 路由。
 * 路由表元素：{ name, pattern: ['subject', ':subject', ':term'], view }
 * 视图模块约定：export function render(ctx) -> HTMLElement，可选 export function leave()
 */

const routes = [];
let handler = null;
let current = null;

export function register(list) {
  routes.push(...list);
}

export function setHandler(fn) {
  handler = fn;
}

export function getCurrent() {
  return current;
}

export function parseHash(rawHash) {
  const raw = (rawHash || '').replace(/^#/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean).map(safeDecode);
  const query = {};
  for (const [k, v] of new URLSearchParams(queryPart)) query[k] = v;
  return { segments, query, path: '/' + segments.join('/') };
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function match(segments) {
  for (const route of routes) {
    const { pattern } = route;
    if (pattern.length !== segments.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < pattern.length; i += 1) {
      const part = pattern[i];
      if (part.startsWith(':')) params[part.slice(1)] = segments[i];
      else if (part !== segments[i]) { ok = false; break; }
    }
    if (ok) return { route, params };
  }
  return null;
}

export function navigate(path, { replace = false } = {}) {
  const target = '#' + (path.startsWith('/') ? path : '/' + path);
  if (location.hash === target) {
    resolve();
    return;
  }
  if (replace) history.replaceState(null, '', target);
  else location.hash = target;
  if (replace) resolve();
}

export function back(fallback = '/home') {
  if (history.length > 1) history.back();
  else navigate(fallback, { replace: true });
}

export function resolve() {
  const { segments, query } = parseHash(location.hash);
  const found = match(segments.length ? segments : ['home']);
  if (!found) {
    const fallback = match(['home']);
    current = { name: 'home', params: {}, query, view: fallback?.route.view };
    handler?.(current);
    return current;
  }
  current = { name: found.route.name, params: found.params, query, view: found.route.view };
  handler?.(current);
  return current;
}

export function start() {
  if (!location.hash || location.hash === '#') {
    history.replaceState(null, '', '#/home');
  }
  window.addEventListener('hashchange', resolve);
  resolve();
}
