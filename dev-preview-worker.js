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

async function servePreview(event, url, commit) {
  const navigation = event.request.mode === 'navigate';
  let path = url.pathname;
  if (path.endsWith('/')) path += 'index.html';
  const range = event.request.headers.get('Range');
  let file = await fetchFile(commit, path, range);

  if (navigation && file.status === 404 && !url.pathname.endsWith('/')) {
    path = `${url.pathname}/index.html`;
    file = await fetchFile(commit, path);
    if (file.ok) {
      url.pathname += '/';
      return Response.redirect(url.href);
    }
  }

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
    const marker = '<script>window.SKV_DEV_PREVIEW = true;</script>';
    const head = /<head(?:\s[^>]*)?>/i;
    const withMarker = head.test(html)
      ? html.replace(head, `$&${marker}`)
      : html.replace(/^(\uFEFF?\s*<!doctype[^>]*>)?/i, `$1${marker}`);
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
