const repository = 'skvonline/skvonline.github.io';
const previews = new Map();

const contentTypes = {
  css: 'text/css; charset=utf-8',
  html: 'text/html; charset=utf-8',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json',
  mp4: 'video/mp4',
  pdf: 'application/pdf',
  png: 'image/png',
  svg: 'image/svg+xml',
  xml: 'application/xml',
};

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

function previewUrl(value) {
  const url = new URL(value);
  return url.origin === self.location.origin && url.searchParams.get('mode') === 'dev' ? url : null;
}

function errorResponse(message, status) {
  return new Response(message, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function resolveBranch(branch) {
  const response = await fetch(`https://api.github.com/repos/${repository}/branches/${encodeURIComponent(branch)}`, {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('GitHub konnte den Branch nicht abrufen.');
  const result = await response.json();
  return result.name === branch && /^[0-9a-f]{40}$/.test(result.commit?.sha) ? result.commit.sha : null;
}

function fetchFile(commit, pathname, range) {
  const segments = pathname.split('/').map(decodeURIComponent);
  if (segments.some((part) => part === '.' || part === '..' || /[/\\%]/.test(part))) {
    return new Response(null, { status: 404 });
  }
  const path = segments.map(encodeURIComponent).join('/');
  const headers = range ? { Range: range } : {};
  return fetch(`https://raw.githubusercontent.com/${repository}/${commit}${path}`, {
    credentials: 'omit',
    redirect: 'error',
    headers,
    signal: AbortSignal.timeout(20000),
  });
}

function showDevPreview() {
  const branch = new URL(location.href).searchParams.get('branch');

  function keepPreview(event) {
    const link = event.target.closest?.('a[href]:not([download])');
    if (!link || link.getAttribute('href').startsWith('#')) return;
    const target = new URL(link.href, location.href);
    if (target.origin !== location.origin || !/^https?:$/.test(target.protocol)) return;
    if (/\.[^/]+$/.test(target.pathname) && !/\.html?$/i.test(target.pathname)) return;
    target.searchParams.set('mode', 'dev');
    target.searchParams.set('branch', branch);
    link.href = target.href;
  }

  // Auch Links aus nachgeladenen Komponenten und Menüs bleiben in der Vorschau.
  for (const type of ['click', 'auxclick', 'contextmenu']) {
    document.addEventListener(type, keepPreview, true);
  }

  function showNotice() {
    const host = document.createElement('skv-dev-vorschau');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { position: fixed; bottom: 1rem; left: 1rem; z-index: 2147483647;
                box-sizing: border-box; max-width: calc(100vw - 2rem); background: #14264d;
                color: white; border-radius: .75rem; padding: .75rem;
                box-shadow: 0 .25rem 1rem #14264d40; font: .9rem/1.4 system-ui, sans-serif; }
        p { margin: 0 0 .5rem; overflow-wrap: anywhere; }
        button { font: inherit; font-weight: 600; padding: .5rem .75rem; border: 0;
                 border-radius: .4rem; background: white; color: #14264d; cursor: pointer; }
      </style>
      <p role="status"></p><button type="button">Dev-Modus beenden</button>`;
    shadow.querySelector('p').textContent = `Dev-Modus · Branch ${branch}`;
    shadow.querySelector('button').addEventListener('click', () => {
      const live = new URL(location.href);
      live.searchParams.delete('mode');
      live.searchParams.delete('branch');
      location.replace(live.href);
    });
    // Außerhalb des Bodys bleibt die Anzeige auch bei aktiver Wartung sichtbar.
    document.documentElement.append(host);
  }

  document.addEventListener('DOMContentLoaded', showNotice, { once: true });
}

async function servePreview(event, url, commit) {
  const navigation = event.request.mode === 'navigate';
  let path = url.pathname;
  if (navigation && !path.endsWith('/') && !/\.[^/]+$/.test(path)) {
    const index = await fetchFile(commit, `${path}/index.html`);
    if (index.ok) {
      url.pathname += '/';
      return Response.redirect(url.href);
    }
  }
  if (path.endsWith('/')) path += 'index.html';
  const range = event.request.headers.get('Range');
  const file = await fetchFile(commit, path, range);

  if (!file.ok) {
    if (file.status === 404) return errorResponse('Die Datei fehlt im gewählten Branch.', 404);
    return errorResponse('GitHub konnte die Datei nicht liefern.', 502);
  }

  const extension = path.split('.').pop().toLowerCase();
  const headers = new Headers({
    'Content-Type': contentTypes[extension] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
  });

  for (const name of ['Accept-Ranges', 'Content-Range']) {
    const value = file.headers.get(name);
    if (value) headers.set(name, value);
  }

  if (navigation && extension === 'html') {
    // Der Einstiegspunkt erkennt damit die fertig geladene Branch-Seite.
    const html = await file.text();
    const marker = `<script>window.SKV_DEV_PREVIEW = true; (${showDevPreview.toString()})();</script>`;
    const head = /<head(?:\s[^>]*)?>/i;
    const withMarker = head.test(html)
      ? html.replace(head, (opening) => opening + marker)
      : html.replace(/^(\uFEFF?\s*<!doctype[^>]*>)?/i, (opening) => opening + marker);
    return new Response(withMarker, { headers });
  }

  return new Response(file.body, { status: file.status, headers });
}

async function handlePreview(event, url, branch) {
  try {
    if (!branch?.trim()) return errorResponse('Für den Dev-Modus fehlt der Parameter branch.', 400);
    if (branch.split('/').some((part) => !part || part === '.' || part === '..')) {
      return errorResponse('Der Branch-Name ist ungültig.', 400);
    }

    // Ein Dokument und seine Ressourcen verwenden denselben Commit.
    const clientId = event.resultingClientId || event.clientId;
    let preview = previews.get(clientId);
    if (preview?.branch !== branch) {
      preview = { branch, commit: resolveBranch(branch) };
      if (clientId) {
        previews.set(clientId, preview);
        if (previews.size > 128) previews.delete(previews.keys().next().value);
      }
    }

    const sha = await preview.commit;
    if (!sha) return errorResponse('Dieser Branch wurde auf GitHub nicht gefunden.', 404);
    return await servePreview(event, url, sha);
  } catch (error) {
    console.error('Dev-Vorschau', error);
    return errorResponse('Die Dev-Vorschau konnte nicht von GitHub geladen werden.', 502);
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;

  if (event.request.mode === 'navigate') {
    const entryUrl = previewUrl(url.href);
    if (entryUrl) {
      event.respondWith(handlePreview(event, url, entryUrl.searchParams.get('branch')));
    }
    return;
  }

  if (!event.clientId) return;
  event.respondWith((async () => {
    const client = await self.clients.get(event.clientId);
    const entryUrl = client && previewUrl(client.url);
    const branch = entryUrl?.searchParams.get('branch') ?? (!client && previews.get(event.clientId)?.branch);
    return branch ? handlePreview(event, url, branch) : fetch(event.request);
  })());
});
