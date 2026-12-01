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
  const page = new URL(location.href);
  const branch = page.searchParams.get('branch') || '';
  const clockKey = 'skv-dev-clock';
  const positionKey = 'skv-dev-position';
  const menuKey = 'skv-dev-menu-after-refresh';
  const realDate = Date;
  const speeds = [0, 1, 10, 60, 3600];

  function readSetting(key) {
    try { return sessionStorage.getItem(key); } catch { return null; }
  }

  function saveSetting(key, value) {
    try {
      if (value === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  let clock;
  try { clock = JSON.parse(readSetting(clockKey)); } catch { clock = null; }
  if (!Number.isFinite(clock?.time) || !Number.isFinite(clock?.started) || !speeds.includes(clock?.speed)) {
    clock = null;
  }

  function virtualNow() {
    return clock ? clock.time + (realDate.now() - clock.started) * clock.speed : realDate.now();
  }

  if (clock) {
    window.Date = new Proxy(realDate, {
      apply: () => new realDate(virtualNow()).toString(),
      construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [virtualNow()], newTarget),
      get: (target, name, receiver) => name === 'now' ? virtualNow : Reflect.get(target, name, receiver),
    });
  }

  function keepPreview(event) {
    const link = event.target.closest?.('a[href]');
    if (!link || link.getAttribute('href').startsWith('#')) return;
    const target = new URL(link.href, location.href);
    if (target.origin !== location.origin || !/^https?:$/.test(target.protocol)) return;
    target.searchParams.set('mode', 'dev');
    if (branch) target.searchParams.set('branch', branch);
    else target.searchParams.delete('branch');
    link.href = target.href;

    if (branch && event.type === 'click' && link.hasAttribute('download')) {
      event.preventDefault();
      downloadBranchFile(target, link.getAttribute('download'));
    }
  }

  async function downloadBranchFile(url, filename) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const objectUrl = URL.createObjectURL(await response.blob());
      const download = document.createElement('a');
      download.href = objectUrl;
      download.download = filename || decodeURIComponent(url.pathname.split('/').pop());
      download.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (error) {
      window.alert(`Die Datei konnte aus dem Branch ${branch} nicht geladen werden (${error.message}).`);
    }
  }

  for (const type of ['click', 'auxclick', 'contextmenu']) {
    document.addEventListener(type, keepPreview, true);
  }

  function showNotice() {
    const host = document.createElement('skv-dev-vorschau');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { position: fixed; bottom: 1rem; left: 1rem; z-index: 2147483647;
                box-sizing: border-box; width: max-content; max-width: calc(100vw - 2rem);
                max-height: calc(100dvh - 2rem); overflow: auto; background: #14264d;
                color: white; border-radius: .75rem; padding: .75rem;
                box-shadow: 0 .25rem 1rem #14264d40; font: .9rem/1.4 system-ui, sans-serif; }
        :host([data-side="right"]) { left: auto; right: 1rem; }
        summary { cursor: pointer; font-weight: 700; overflow-wrap: anywhere; max-width: 24rem; }
        label { display: grid; gap: .25rem; margin-top: .6rem; }
        fieldset { margin: .75rem 0; border: 1px solid #aebbd7; border-radius: .4rem; }
        button, select, input { box-sizing: border-box; font: inherit; max-width: 100%; }
        button { padding: .35rem .55rem; margin-top: .35rem; border: 0; border-radius: .4rem;
                 background: white; color: #14264d; cursor: pointer; }
        output { display: block; margin-top: .35rem; }
        [role="status"]:empty { display: none; }
      </style>
      <details>
        <summary></summary>
        <label>Branch <select id="branch"><option value="">Produktion</option></select></label>
        <label>Kachelposition
          <select id="position"><option value="left">Unten links</option><option value="right">Unten rechts</option></select>
        </label>
        <fieldset>
          <legend>Zeitreise</legend>
          <label>Datum und Uhrzeit (lokal) <input id="time" type="datetime-local" step="1"></label>
          <label>Geschwindigkeit
            <select id="speed">
              <option value="0">Anhalten</option><option value="1">1×</option><option value="10">10×</option>
              <option value="60">60×</option><option value="3600">3600×</option>
            </select>
          </label>
          <button type="button" id="apply">Zeitreise übernehmen</button>
          <button type="button" id="reset">Echtzeit</button>
          <button type="button" id="refresh">Inhalte neu laden</button>
          <output id="current" aria-live="off"></output>
        </fieldset>
        <p role="status"></p>
        <button type="button" id="exit">Dev-Modus beenden</button>
      </details>`;
    const details = shadow.querySelector('details');
    const branches = shadow.querySelector('#branch');
    const position = shadow.querySelector('#position');
    const time = shadow.querySelector('#time');
    const speed = shadow.querySelector('#speed');
    const current = shadow.querySelector('#current');
    const status = shadow.querySelector('[role="status"]');
    let restoredMenu;
    try { restoredMenu = JSON.parse(readSetting(menuKey)); } catch { restoredMenu = null; }
    saveSetting(menuKey, null);
    shadow.querySelector('summary').textContent = `Dev-Modus · Branch ${branch || 'Produktion'}${clock ? ' · Zeitreise' : ''}`;

    function addBranch(name) {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      branches.append(option);
    }

    if (branch) addBranch(branch);
    branches.value = branch;
    let loadingBranches = false;
    let loadedBranches = false;
    details.addEventListener('toggle', async () => {
      if (!details.open) return;
      const date = new realDate(virtualNow());
      const local = new realDate(date.getTime() - date.getTimezoneOffset() * 60000);
      time.value = restoredMenu?.time ?? local.toISOString().slice(0, 19);
      speed.value = restoredMenu?.speed ?? String(clock?.speed ?? 1);
      restoredMenu = null;
      if (loadingBranches || loadedBranches) return;
      loadingBranches = true;
      status.textContent = 'Branches werden geladen …';
      try {
        const names = [];
        for (let number = 1; ; number++) {
          const response = await fetch(`https://api.github.com/repos/skvonline/skvonline.github.io/branches?per_page=100&page=${number}`, {
            credentials: 'omit',
            signal: AbortSignal.timeout(10000),
          });
          if (!response.ok) throw new Error('Branches konnten nicht geladen werden.');
          const batch = await response.json();
          names.push(...batch.map((entry) => entry.name));
          if (batch.length < 100) break;
        }
        names.sort((a, b) => a.localeCompare(b, 'de')).filter((name) => name !== branch).forEach(addBranch);
        loadedBranches = true;
        status.textContent = '';
      } catch {
        status.textContent = 'Branches konnten nicht geladen werden. Öffne das Menü erneut, um es noch einmal zu versuchen.';
      } finally {
        loadingBranches = false;
      }
    });

    branches.addEventListener('change', () => {
      if (branches.value) page.searchParams.set('branch', branches.value);
      else page.searchParams.delete('branch');
      location.assign(page.href);
    });

    position.value = readSetting(positionKey) === 'right' ? 'right' : 'left';
    host.dataset.side = position.value;
    position.addEventListener('change', () => {
      host.dataset.side = position.value;
      saveSetting(positionKey, position.value);
    });

    function reloadWithClock(value) {
      if (saveSetting(clockKey, value)) location.reload();
      else status.textContent = 'Die Zeitreise kann in diesem Tab nicht gespeichert werden.';
    }

    shadow.querySelector('#apply').addEventListener('click', () => {
      const timestamp = realDate.parse(time.value);
      if (!Number.isFinite(timestamp)) {
        status.textContent = 'Bitte ein gültiges Datum und eine Uhrzeit eingeben.';
        return;
      }
      reloadWithClock(JSON.stringify({ time: timestamp, started: realDate.now(), speed: Number(speed.value) }));
    });
    shadow.querySelector('#reset').addEventListener('click', () => reloadWithClock(null));
    shadow.querySelector('#refresh').addEventListener('click', () => location.reload());
    shadow.querySelector('#exit').addEventListener('click', () => {
      saveSetting(clockKey, null);
      page.searchParams.delete('mode');
      page.searchParams.delete('branch');
      location.replace(page.href);
    });

    if (clock) {
      const updateTime = () => { current.textContent = new realDate(virtualNow()).toLocaleString('de-DE'); };
      updateTime();
      setInterval(updateTime, 1000);
      const refreshAt = realDate.now() + 60000;
      let refreshing = false;
      function refreshPreview() {
        if (refreshing || document.hidden || realDate.now() < refreshAt) return;
        refreshing = true;
        if (details.open) saveSetting(menuKey, JSON.stringify({ time: time.value, speed: speed.value }));
        location.reload();
      }
      setInterval(refreshPreview, 60000);
      document.addEventListener('visibilitychange', refreshPreview);
    }

    // Außerhalb des Bodys bleibt die Anzeige auch bei aktiver Wartung sichtbar.
    document.documentElement.append(host);
    if (restoredMenu) details.open = true;
  }

  document.addEventListener('DOMContentLoaded', showNotice, { once: true });
}

async function addDevPanel(response) {
  const html = await response.text();
  const marker = `<script>window.SKV_DEV_PREVIEW = true; (${showDevPreview.toString()})();</script>`;
  const head = /<head(?:\s[^>]*)?>/i;
  const withMarker = head.test(html)
    ? html.replace(head, (opening) => opening + marker)
    : html.replace(/^(\uFEFF?\s*<!doctype[^>]*>)?/i, (opening) => opening + marker);

  const headers = new Headers(response.headers);
  for (const name of ['Content-Length', 'Content-Encoding', 'ETag', 'Last-Modified']) headers.delete(name);
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Robots-Tag', 'noindex');
  return new Response(withMarker, { status: response.status, headers });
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
    return addDevPanel(new Response(file.body, { headers }));
  }

  return new Response(file.body, { status: file.status, headers });
}

async function handlePreview(event, url, branch, pinToClient = true) {
  try {
    if (!branch?.trim()) return errorResponse('Für den Dev-Modus fehlt der Parameter branch.', 400);
    if (branch.split('/').some((part) => !part || part === '.' || part === '..')) {
      return errorResponse('Der Branch-Name ist ungültig.', 400);
    }

    // Ein Dokument und seine Ressourcen verwenden denselben Commit.
    const clientId = pinToClient ? event.resultingClientId || event.clientId : '';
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
      const branch = entryUrl.searchParams.get('branch');
      event.respondWith(branch ? handlePreview(event, url, branch) : serveProductionPreview(event.request));
    }
    return;
  }

  const explicitBranch = previewUrl(url.href)?.searchParams.get('branch');
  const referrer = event.request.referrer;
  const referringBranch = referrer && referrer !== 'about:client'
    ? previewUrl(referrer)?.searchParams.get('branch') : null;
  if (!event.clientId && !explicitBranch && !referringBranch) return;

  event.respondWith((async () => {
    const client = event.clientId && await self.clients.get(event.clientId);
    const clientBranch = client && previewUrl(client.url)?.searchParams.get('branch');
    const branch = previews.get(event.clientId)?.branch || clientBranch || (!client && referringBranch);
    if (branch) return handlePreview(event, url, branch);
    if (explicitBranch) return handlePreview(event, url, explicitBranch, false);
    return fetch(event.request);
  })());
});

async function serveProductionPreview(request) {
  const response = await fetch(request);
  if (!response.headers.get('Content-Type')?.toLowerCase().startsWith('text/html')) return response;
  return addDevPanel(response);
}
