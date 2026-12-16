async function loadVereinsarchiv({ galleryPage = false } = {}) {
  const content = document.getElementById('vereinsarchiv-content');
  if (!content) return;

  try {
    const params = new URLSearchParams(location.search);
    const selectedSession = params.get('session');
    const loadData = async (file) => {
      const response = await fetch(`../src/data/${file}`);
      if (!response.ok) throw new Error(`${file} konnte nicht geladen werden.`);
      return response.json();
    };
    const [archive, royals, galleryConfig] = await Promise.all([
      loadData('sessions-archiv.json'),
      selectedSession !== null && !galleryPage ? loadData('royals.json') : null,
      selectedSession !== null || galleryPage ? loadData('gallerys.json') : null,
    ]);

    const sessions = archive
      .map((entry) => ({ ...entry, number: parseInt(entry.session, 10) }))
      .sort((a, b) => parseInt(b.year, 10) - parseInt(a.year, 10));
    if (galleryPage) {
      const id = params.get('id');
      const match = Object.keys(galleryConfig.sessions).find((number) =>
        galleryConfig.sessions[number].some((entry) => entry.id === id));
      const session = sessions.find((entry) => entry.number === Number(match));
      renderArchiveGalleryDetail(content, galleryConfig, session, id, sessions);
      return;
    }

    if (selectedSession === null) {
      content.innerHTML = sessions.length ? `
        <ul class="grid archiv-list" aria-label="Sessionen">
          ${sessions.map((session) => `
            <li>
              <a class="archiv-session-link" href="?session=${session.number}">
                <strong>${escapeHtml(session.year)}</strong>
                ${session.motto?.trim() ? `<span class="archiv-card-motto">${escapeHtml(session.motto.trim())}</span>` : ''}
                <span class="archiv-card-watermark">
                  <span class="archiv-watermark-label">Session</span>
                  <span class="archiv-watermark-number">${session.number}</span>
                </span>
              </a>
            </li>
          `).join('')}
        </ul>
      ` : '<p>Es sind noch keine Sessionen im Archiv erfasst.</p>';
      return;
    }

    const index = sessions.findIndex((entry) => String(entry.number) === selectedSession || entry.year === selectedSession);
    const session = sessions[index];
    const backLink = '<p class="archiv-back"><a class="archiv-back-link" href="../vereinsarchiv/">← Alle Sessionen</a></p>';
    if (!session) {
      content.innerHTML = `${backLink}<p>Diese Session wurde im Archiv nicht gefunden.</p>`;
      return;
    }

    document.title = `SKV | ${session.session} ${session.year} – Vereinsarchiv`;
    const motto = session.motto?.trim();
    const royalEntry = royals.map(normalizeRoyalEntry).find((entry) => entry.year === session.year);
    const portrait = royalEntry?.hasImage
      ? { ...royalEntry.image, src: royalEntry.image.src.replace(/^\.\//, '../') }
      : null;
    const galleries = createArchiveGalleryMarkup(galleryConfig, session.number);
    const pairs = `
      <section>
        <h2>Großes Prinzenpaar</h2>
        <p>${formatArchivePair(royalEntry?.largePair)}</p>
      </section>
      <section>
        <h2>Kinderprinzenpaar</h2>
        <p>${formatArchivePair(royalEntry?.smallPair)}</p>
      </section>
    `;

    content.innerHTML = `
      <article class="archiv-detail">
        ${backLink}
        <header class="archiv-session-header">
          <img class="archiv-club-crest" src="../src/img/logo.png" width="98" height="110" alt=""/>
          <h1>
            <span class="archiv-session-year">${escapeHtml(session.year)}</span>
            <span class="archiv-session-number">${escapeHtml(session.session)}</span>
          </h1>
          ${motto ? `
            <div class="archiv-motto">
              <h2>Sessionsmotto</h2>
              <p>${escapeHtml(motto)}</p>
            </div>
          ` : ''}
        </header>
        <div class="archiv-session-media${galleries ? ' archiv-session-media--with-galleries' : ''}">
          ${portrait ? `
            <section class="archiv-portrait-download" aria-labelledby="archiv-portrait-heading">
              <h2 id="archiv-portrait-heading">Prinzenpaare</h2>
              <figure class="archiv-pair-photo">
                ${createImageMarkup(
                  { ...portrait, src: escapeHtml(portrait.src) },
                  escapeHtml(`Prinzenpaare der ${session.session} (${session.year})`),
                  'archiv-portrait',
                  { pathPrefix: '../' }
                )}
                <button class="royal-gallery-overlay royal-gallery-overlay--top-right archiv-download-button" type="button" id="archiv-download" aria-label="Bild herunterladen">
                  <svg class="royals-lightbox-download-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 3v10m0 0 4-4m-4 4-4-4M5 15.5V18a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5" />
                  </svg>
                </button>
                <figcaption>
                  ${createRoyalOverlayText(formatArchivePair(royalEntry.largePair, ''), 'bottom-left')}
                  ${createRoyalOverlayText(formatArchivePair(royalEntry.smallPair, ''), 'bottom-right')}
                </figcaption>
              </figure>
              <p id="archiv-download-error" role="status" hidden></p>
            </section>
          ` : `<div class="archiv-pairs">${pairs}</div>`}
          ${galleries}
        </div>
        ${createArchiveEventSections(session.events)}
        <div>
          ${sessions.length > 1 ? `
            <nav class="grid event-detail-navigation" aria-label="Zwischen Sessions wechseln">
              ${createArchiveSessionLink(sessions[index - 1], 'Nächste Session', 'event-detail-previous', '←')}
              ${createArchiveSessionLink(sessions[index + 1], 'Vorherige Session', 'event-detail-next', '→')}
            </nav>
          ` : ''}
        </div>
      </article>
    `;
    document.getElementById('vereinsarchiv-intro').hidden = true;
    if (portrait) {
      const button = document.getElementById('archiv-download');
      const errorMessage = document.getElementById('archiv-download-error');
      button.addEventListener('click', async () => {
        button.disabled = true;
        errorMessage.hidden = true;
        try {
          await downloadRoyalImageWithOverlay({ ...royalEntry, image: portrait }, '../');
        } catch (error) {
          console.error('Prinzenpaarfoto konnte nicht heruntergeladen werden.', error);
          errorMessage.hidden = false;
          errorMessage.textContent = 'Das Bild konnte nicht heruntergeladen werden.';
        } finally {
          button.disabled = false;
        }
      });
    }
  } catch (error) {
    console.error('Vereinsarchiv konnte nicht geladen werden.', error);
    content.textContent = 'Das Vereinsarchiv konnte gerade nicht geladen werden.';
  }
}

const archiveEventDayPattern = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function createArchiveEventSections(events = [], now = new Date()) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(now);
  const past = [];
  const upcoming = [];
  const undated = [];
  for (const event of events) {
    const { date } = event;
    if (archiveEventDayPattern.test(date)) {
      (date < today ? past : upcoming).push(event);
    } else if (formatArchiveMonth(date)) {
      (date < today.slice(0, 7) ? past : upcoming).push(event);
    } else {
      undated.push(event);
    }
  }

  return [
    createArchiveEventsMarkup(past, 'past', 'Durchgeführte Veranstaltungen'),
    createArchiveEventsMarkup(upcoming, 'upcoming', 'Bevorstehende Veranstaltungen'),
    createArchiveEventsMarkup(undated, 'undated', 'Veranstaltungen ohne Datum'),
  ].join('');
}

function createArchiveEventsMarkup(events, section, heading) {
  if (!events.length) return '';

  const dayFormatter = new Intl.DateTimeFormat('de-DE', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
  return `
    <section class="archiv-events" aria-labelledby="archiv-events-${section}-heading">
      <h2 id="archiv-events-${section}-heading">${heading}</h2>
      <ul class="archiv-event-list">
        ${[...events].sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(({ title, date }) => {
          const label = archiveEventDayPattern.test(date)
            ? dayFormatter.format(new Date(`${date}T00:00:00Z`))
            : formatArchiveMonth(date);
          return `
            <li>
              <span class="archiv-event-title">${escapeHtml(title)}</span>
              ${label ? `<time class="archiv-event-date" datetime="${escapeHtml(date)}">${label}</time>` : ''}
            </li>
          `;
        }).join('')}
      </ul>
    </section>
  `;
}

function createArchiveGalleryMarkup({ sessions, baseUrl }, sessionNumber) {
  const sessionGalleries = sessions[sessionNumber]?.filter(({ id }) => id).sort(compareArchiveGalleries);
  if (!sessionGalleries?.length) return '';

  return `
    <section class="archiv-galleries" aria-labelledby="archiv-galleries-heading">
      <h2 id="archiv-galleries-heading">Bildergalerien</h2>
      <ul class="grid archiv-gallery-list">
        ${sessionGalleries.map(({ eventType, title, folder, id, period }) => {
          const galleryTitle = title?.trim() || eventType;
          const link = new URLSearchParams({ id });
          const date = formatArchiveMonth(period);
          return `
            <li class="card archiv-gallery-preview">
              ${createArchiveGalleryFrame(baseUrl, sessionNumber, folder, galleryTitle, true)}
              <div class="archiv-gallery-caption">
                <h3><a href="../galerie/?${escapeHtml(link.toString())}">
                  ${escapeHtml(galleryTitle)} <span aria-hidden="true">→</span>
                </a></h3>
                ${date ? `<p class="archiv-gallery-period"><time datetime="${period}">${date}</time></p>` : ''}
              </div>
            </li>
          `;
        }).join('')}
      </ul>
    </section>
  `;
}

function formatArchiveMonth(period) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period || '')) return '';

  return new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${period}-01T00:00:00Z`));
}

function compareArchiveGalleries(first, second) {
  return (first.period || '').localeCompare(second.period || '') || first.id.localeCompare(second.id);
}

function createArchiveGalleryFrame(baseUrl, sessionNumber, folder, title, preview = false) {
  const viewer = new URL('skv-galerie.html', baseUrl.replace(/\/+$/, '') + '/');
  viewer.searchParams.set('session', String(sessionNumber).padStart(3, '0') + '-session');
  viewer.searchParams.set('folder', folder);
  viewer.searchParams.set('title', title);
  viewer.searchParams.set('v', preview ? '4' : '3');
  if (preview) viewer.searchParams.set('mode', 'preview');

  return `<iframe class="archiv-gallery-frame" src="${escapeHtml(viewer.href)}"
    title="${escapeHtml(title)}" loading="lazy" referrerpolicy="origin"
    ${preview ? 'tabindex="-1" aria-hidden="true"' : ''} sandbox="allow-scripts allow-same-origin">
  </iframe>`;
}

function renderArchiveGalleryDetail(content, { sessions, baseUrl }, session, galleryId, archiveSessions) {
  const gallery = sessions[session?.number]?.find((entry) => entry.id === galleryId);
  if (!gallery) {
    content.innerHTML = '<p>Diese Galerie wurde im Archiv nicht gefunden.</p><p><a class="archiv-back-link" href="../vereinsarchiv/">← Zum Vereinsarchiv</a></p>';
    return;
  }

  const title = gallery.title?.trim() || gallery.eventType;
  const date = formatArchiveMonth(gallery.period);
  const orderedGalleries = archiveSessions
    .flatMap(({ number }) => sessions[number] || [])
    .filter(({ id }) => id)
    .sort(compareArchiveGalleries);
  const index = orderedGalleries.indexOf(gallery);
  const neighbors = [
    { gallery: orderedGalleries[index - 1], label: 'Vorherige Galerie', direction: 'previous', arrow: '←' },
    { gallery: orderedGalleries[index + 1], label: 'Nächste Galerie', direction: 'next', arrow: '→' },
  ].filter((entry) => entry.gallery);
  document.title = `SKV | ${title} – Vereinsarchiv`;
  content.innerHTML = `
    <article class="archiv-detail archiv-gallery-detail">
      <nav class="archiv-gallery-breadcrumb" aria-label="Archivnavigation">
        <a href="../vereinsarchiv/">Vereinsarchiv</a>
        <span aria-hidden="true">/</span>
        <a href="../vereinsarchiv/?session=${session.number}">${escapeHtml(session.session)}</a>
      </nav>
      <header class="archiv-session-header">
        <img class="archiv-club-crest" src="../src/img/logo.png" width="98" height="110" alt=""/>
        <h1>${escapeHtml(title)}</h1>
        <p class="archiv-session-year">${escapeHtml(session.session)} · ${escapeHtml(session.year)}${date ? ` · <time datetime="${gallery.period}">${date}</time>` : ''}</p>
      </header>
      ${createArchiveGalleryFrame(baseUrl, session.number, gallery.folder, title)}
      ${neighbors.length ? `
        <nav class="grid event-detail-navigation" aria-label="Weitere Galerien">
          ${neighbors.map(({ gallery, label, direction, arrow }) => `
            <a class="event-detail-neighbor event-detail-${direction}" href="?id=${encodeURIComponent(gallery.id)}">
              <span class="event-detail-nav-arrow" aria-hidden="true">${arrow}</span>
              <span class="event-detail-nav-text">
                <span>${label}</span>
                <strong>${escapeHtml(gallery.title?.trim() || gallery.eventType)}</strong>
                <small>${formatArchiveMonth(gallery.period)}</small>
              </span>
            </a>
          `).join('')}
        </nav>
      ` : ''}
    </article>
    <dialog class="archiv-photo-dialog" aria-label="Fotovorschau">
      <div class="archiv-photo-actions">
        <button class="archiv-photo-icon archiv-photo-download" type="button" aria-label="Bild herunterladen" title="Bild herunterladen">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v10m0 0 4-4m-4 4-4-4M5 15.5V18a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5"/></svg>
        </button>
        <form method="dialog">
          <button class="archiv-photo-icon" type="submit" aria-label="Schließen" title="Schließen" autofocus>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
          </button>
        </form>
      </div>
      <div class="archiv-photo-stage">
        <div class="archiv-photo-media">
          <img alt="" draggable="false" class="archiv-photo-image media-protected-image"/>
          <img src="../src/img/logo-headline.png" alt="" draggable="false" class="archiv-photo-watermark" hidden/>
        </div>
        <button class="archiv-photo-icon archiv-photo-previous" type="button" aria-label="Vorheriges Foto" hidden>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>
        </button>
        <button class="archiv-photo-icon archiv-photo-next" type="button" aria-label="Nächstes Foto" hidden>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
        </button>
      </div>
      <p class="archiv-photo-status" role="status" hidden></p>
    </dialog>
  `;
  document.getElementById('vereinsarchiv-heading').hidden = true;
  setupArchiveGalleryViewer(content);
}

function setupArchiveGalleryViewer(content) {
  const frame = content.querySelector('.archiv-gallery-frame');
  const dialog = content.querySelector('.archiv-photo-dialog');
  const photo = dialog.querySelector('.archiv-photo-image');
  const watermark = dialog.querySelector('.archiv-photo-watermark');
  const button = dialog.querySelector('.archiv-photo-download');
  const previous = dialog.querySelector('.archiv-photo-previous');
  const next = dialog.querySelector('.archiv-photo-next');
  const status = dialog.querySelector('.archiv-photo-status');
  const viewer = new URL(frame.src);
  const directory = new URL(viewer.searchParams.get('session') + '/' +
    encodeURIComponent(viewer.searchParams.get('folder')) + '/', viewer);
  let selectedUrl;
  let photos = [];
  let photoIndex = 0;
  let requestId;
  let timeout;

  function finishDownload(message = '') {
    clearTimeout(timeout);
    requestId = undefined;
    button.disabled = false;
    status.hidden = !message;
    status.textContent = message;
  }

  function showPhoto(index) {
    if (!photos.length) return;
    photoIndex = (index + photos.length) % photos.length;
    finishDownload();
    selectedUrl = photos[photoIndex].src;
    watermark.hidden = true;
    photo.src = selectedUrl;
    photo.alt = photos[photoIndex].alt;
    previous.hidden = next.hidden = photos.length < 2;
  }

  function readPhoto(entry) {
    if (typeof entry?.src !== 'string') return null;
    try {
      const url = new URL(entry.src, directory);
      if (url.origin !== directory.origin || !url.pathname.startsWith(directory.pathname)) return null;
      return { src: url.href, alt: typeof entry.alt === 'string' ? entry.alt : '' };
    } catch {
      return null;
    }
  }

  previous.addEventListener('click', () => showPhoto(photoIndex - 1));
  next.addEventListener('click', () => showPhoto(photoIndex + 1));
  dialog.addEventListener('keydown', (event) => {
    if (photos.length < 2 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    showPhoto(photoIndex + (event.key === 'ArrowLeft' ? -1 : 1));
  });

  button.addEventListener('click', () => {
    if (!selectedUrl) return;
    button.disabled = true;
    status.hidden = true;
    requestId = crypto.randomUUID();
    timeout = setTimeout(() => finishDownload('Das Bild konnte nicht geladen werden.'), 20000);
    frame.contentWindow.postMessage({ type: 'skv-gallery-download', src: selectedUrl, requestId }, viewer.origin);
  });

  dialog.addEventListener('close', () => {
    finishDownload();
    photos = [];
    selectedUrl = undefined;
    watermark.hidden = true;
    photo.removeAttribute('src');
  });

  photo.addEventListener('load', () => {
    if (!selectedUrl) return;
    const { naturalWidth, naturalHeight } = photo;
    const { width, margin } = getGalleryWatermarkPlacement(naturalWidth, naturalHeight);
    watermark.style.width = `${100 * width / naturalWidth}%`;
    watermark.style.left = `${100 * margin / naturalWidth}%`;
    watermark.style.bottom = `${100 * margin / naturalHeight}%`;
    watermark.hidden = false;
  });

  photo.addEventListener('error', () => {
    if (!selectedUrl) return;
    status.hidden = false;
    status.textContent = 'Die Fotovorschau konnte nicht geladen werden.';
  });

  window.addEventListener('message', async (event) => {
    if (event.source !== frame.contentWindow || event.origin !== viewer.origin) return;
    const data = event.data || {};
    if (data.type === 'skv-gallery-height' && Number.isSafeInteger(data.height) && data.height >= 0) {
      frame.style.height = `${data.height}px`;
    }
    if (data.type === 'skv-gallery-photo') {
      const selected = readPhoto(data);
      if (!selected) return;
      photos = Array.isArray(data.photos) ? data.photos.map(readPhoto).filter(Boolean) : [];
      const index = photos.findIndex((entry) => entry.src === selected.src);
      if (index < 0) photos = [selected];
      showPhoto(Math.max(0, index));
      if (!dialog.open) dialog.showModal();
    }
    if (data.type === 'skv-gallery-download-result' && requestId && data.requestId === requestId) {
      clearTimeout(timeout);
      const currentRequest = requestId;
      try {
        if (!(data.blob instanceof Blob)) throw new Error('Das Original konnte nicht geladen werden.');
        const markedPhoto = await createWatermarkedGalleryPhoto(data.blob);
        if (requestId !== currentRequest) return;
        const url = URL.createObjectURL(markedPhoto);
        const link = document.createElement('a');
        link.href = url;
        link.download = (String(data.name || 'galeriefoto').replace(/\.[^.]+$/, '') || 'galeriefoto') + '.png';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        finishDownload();
      } catch {
        if (requestId === currentRequest) finishDownload('Das Bild konnte nicht heruntergeladen werden.');
      }
    }
  });
}

function getGalleryWatermarkPlacement(imageWidth, imageHeight) {
  return {
    width: Math.min(imageWidth * 0.52, imageHeight * 0.9),
    margin: Math.min(imageWidth, imageHeight) * 0.025,
  };
}

async function createWatermarkedGalleryPhoto(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const [image, logo] = await Promise.all([
      loadImageAsset(url), loadImageAsset('../src/img/logo-headline.png'),
    ]);
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const { width, margin } = getGalleryWatermarkPlacement(canvas.width, canvas.height);
    const height = width * logo.naturalHeight / logo.naturalWidth;
    context.drawImage(logo, margin, canvas.height - height - margin, width, height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error('PNG-Export fehlgeschlagen.')), 'image/png');
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function createArchiveSessionLink(session, label, className, arrow) {
  if (!session) return '';

  return `
    <a class="event-detail-neighbor ${className}" href="?session=${session.number}">
      <span class="event-detail-nav-arrow" aria-hidden="true">${arrow}</span>
      <div class="event-detail-nav-text">
        <span>${label}</span>
        <strong>${escapeHtml(session.session)}</strong>
        <small>${escapeHtml(session.year)}</small>
      </div>
    </a>
  `;
}

function formatArchivePair(pair, fallback = 'Noch nicht hinterlegt') {
  return pair ? pair.split(/<br\s*\/?>/gi).map(escapeHtml).join('<br>') : fallback;
}
