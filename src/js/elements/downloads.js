/*
 * Rendering der Downloadseite.
 * Lädt Download-Einträge aus JSON und erzeugt Karten mit Dateiname, Beschreibung und Downloadlink.
 */

async function loadDownloadEntries() {
  try {
    const response = await fetch('/src/data/downloads.json');
    const entries = response.ok ? await response.json() : [];
    return Array.isArray(entries)
      ? entries.filter((entry) => entry && typeof entry.title === 'string' && entry.title && typeof entry.file === 'string' && entry.file)
      : [];
  } catch {
    return [];
  }
}

function getDownloadUrl(path) {
  return new URL(path, new URL('../downloads/', window.location.href)).href;
}

function getDownloadPageLink(id) {
  return getDownloadUrl(`#${encodeURIComponent(id)}`);
}

function createDownloadCard(entry) {
  const fileUrl = new URL(entry.file, new URL('/', window.location.href)).href;
  const fileName = entry.file.split('/').pop() || '';
  const fileExtension = fileName.includes('.') ? fileName.split('.').pop().toUpperCase() : 'DATEI';
  const description = entry.description ? `<p>${entry.description}</p>` : '';
  const label = entry.label || 'Download starten';
  const template = document.createElement('template');
  template.innerHTML = `<article class="card download-card">
    <div class="download-card__top">
      <h3>${escapeHtml(entry.title)}</h3>
      <span class="download-card__badge">${escapeHtml(fileExtension)}</span>
    </div>
    <div class="download-card__body">
      ${description}
    </div>
    <div class="download-card__footer">
      <p class="download-card__filename">${escapeHtml(fileName)}</p>
      <a class="btn download-card__action" href="${escapeHtml(fileUrl)}" download>
        <span>${escapeHtml(label)}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M12 3.75a.75.75 0 0 1 .75.75v9.69l2.72-2.72a.75.75 0 1 1 1.06 1.06l-4 4a.75.75 0 0 1-1.06 0l-4-4a.75.75 0 1 1 1.06-1.06l2.72 2.72V4.5a.75.75 0 0 1 .75-.75ZM5.5 18.25a.75.75 0 0 1 .75.75v.25c0 .14.11.25.25.25h11a.25.25 0 0 0 .25-.25V19a.75.75 0 0 1 1.5 0v.25A1.75 1.75 0 0 1 17.5 21h-11A1.75 1.75 0 0 1 4.75 19.25V19a.75.75 0 0 1 .75-.75Z"/>
        </svg>
      </a>
    </div>
  </article>`;
  const card = template.content.firstElementChild;
  card.querySelectorAll('.download-card__body a[href]').forEach((link) => {
    link.href = getDownloadUrl(link.getAttribute('href'));
  });
  return card;
}

async function loadDownloadsContent() {
  const downloadsContainer = document.getElementById('downloads-list');
  if (!downloadsContainer) return;

  const entries = await loadDownloadEntries();
  if (!entries.length) {
    downloadsContainer.innerHTML = '<p>Aktuell sind keine Downloads verfügbar.</p>';
    return;
  }

  const cards = entries.map((entry) => {
    const card = createDownloadCard(entry);
    if (entry.id) card.id = entry.id;
    return card;
  });
  const resetFilter = document.createElement('a');
  resetFilter.className = 'btn';
  resetFilter.href = '#';
  resetFilter.textContent = 'Alle Downloads anzeigen';
  downloadsContainer.after(resetFilter);

  function renderDownloads() {
    const requestedCard = cards.find((card) => (
      card.id && window.location.hash === `#${encodeURIComponent(card.id)}`
    ));
    downloadsContainer.replaceChildren(...(requestedCard ? [requestedCard] : cards));
    resetFilter.hidden = !requestedCard;
    requestedCard?.scrollIntoView();
  }

  renderDownloads();
  window.addEventListener('hashchange', renderDownloads);
}

async function loadEventDownloads(container, ids) {
  if (!container || !Array.isArray(ids) || !ids.length) return [];

  const entries = await loadDownloadEntries();
  const selected = getEventDownloadEntries(entries, ids);
  if (!selected.length) return [];

  container.innerHTML = `<section class="card" aria-labelledby="event-downloads-title">
    <h2 id="event-downloads-title">Downloads</h2>
    <div class="grid event-download-list"></div>
  </section>`;
  container.querySelector('.grid').append(...selected.map(createDownloadCard));
  return selected;
}

function getEventDownloadEntries(entries, ids) {
  if (!Array.isArray(ids)) return [];
  return [...new Set(ids)].map((id) => entries.find((entry) => entry.id === id)).filter(Boolean);
}
