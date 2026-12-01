/*
 * Zentraler JavaScript-Einstiegspunkt der Webseite.
 * Prüft den Wartungsmodus vor der Anzeige der Seite.
 * Lädt die fachlichen Skriptdateien aus src/js/elements und startet danach die Seiteninitialisierung.
 */

(function () {
  const ready = new Promise((resolve) => {
    if (document.readyState !== 'loading') resolve();
    else document.addEventListener('DOMContentLoaded', resolve, { once: true });
  });

  const pageUrl = new URL(window.location.href);
  if (pageUrl.searchParams.get('mode') === 'dev' && !window.SKV_DEV_PREVIEW) {
    const gate = document.createElement('style');
    gate.textContent = 'html { visibility: hidden !important; }';
    document.head.append(gate);

    async function startPreview() {
      if (!pageUrl.searchParams.get('branch')?.trim()) {
        throw new Error('Für den Dev-Modus fehlt der Parameter branch.');
      }
      if (!navigator.serviceWorker) {
        throw new Error('Die Dev-Vorschau benötigt einen Browser mit Service-Worker-Unterstützung über HTTPS.');
      }

      let timeout;
      try {
        await Promise.race([
          navigator.serviceWorker.register('/dev-preview-worker.js').then(() => navigator.serviceWorker.ready),
          new Promise((_, reject) => {
            timeout = setTimeout(() => reject(new Error('Zeitüberschreitung beim Start der Dev-Vorschau.')), 10000);
          }),
        ]);
      } finally {
        clearTimeout(timeout);
      }
      window.location.reload();
    }

    startPreview().catch(async (error) => {
      await ready;
      const message = document.createElement('p');
      message.setAttribute('role', 'alert');
      message.textContent = error.message;
      pageUrl.searchParams.delete('mode');
      pageUrl.searchParams.delete('branch');
      const link = document.createElement('a');
      link.href = pageUrl.href;
      link.textContent = 'Zur Live-Seite';
      document.title = 'Dev-Vorschau nicht verfügbar';
      document.body.replaceChildren(message, link);
      gate.remove();
    });
    return;
  }

  const elementScripts = [
    'core.js',
    'header.js',
    'hero.js',
    'links.js',
    'events.js',
    'event-calendar.js',
    'elferrat.js',
    'royals.js',
    'vorstand.js',
    'sponsors.js',
    'masonry.js',
    'home.js',
    'downloads.js',
    'linktree.js',
    'faq.js',
    'narrengipfel.js',
    'init.js',
  ];

  const currentScript = document.currentScript;
  const scriptUrl = currentScript?.src || window.location.href;
  const baseUrl = new URL('./elements/', scriptUrl);

  async function wartungsmodusAktiv() {
    // Die ContentManager-Vorschau läuft in einem srcdoc-Iframe.
    if (!['http:', 'https:'].includes(location.protocol)) return false;

    const gate = document.createElement('style');
    gate.textContent = 'html { opacity: 0 !important; }';
    document.head.append(gate);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    let aktiv = false;
    try {
      const url = new URL('wartungsmodus.js', baseUrl);
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error('Das Wartungsskript konnte nicht geladen werden.');
      const source = await response.text();
      const pruefeWartungsmodus = Function(`${source}\nreturn pruefeWartungsmodus;\n//# sourceURL=${url.href}`)();
      aktiv = await pruefeWartungsmodus(new URL('../data/wartungsmodus.json', scriptUrl), gate, ready);
      return aktiv;
    } catch (error) {
      console.error(error);
      return false;
    } finally {
      clearTimeout(timeout);
      if (!aktiv) gate.remove();
    }
  }

  async function loadScriptSource(fileName) {
    const url = new URL(fileName, baseUrl);
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Skript konnte nicht geladen werden: ${fileName}`);
    }

    return `\n/* ${fileName} */\n${await response.text()}`;
  }

  wartungsmodusAktiv()
    .then(async (aktiv) => {
      if (aktiv) return;
      const [sources] = await Promise.all([Promise.all(elementScripts.map(loadScriptSource)), ready]);
      Function(`${sources.join('\n')}\n//# sourceURL=${new URL('skv-elements.bundle.js', baseUrl).href}`)();

      if (window.SKV && typeof window.SKV.init === 'function') {
        return window.SKV.init();
      }
      throw new Error('SKV Initialisierung wurde nicht gefunden.');
    })
    .catch((error) => {
      console.error(error);
    });
})();
