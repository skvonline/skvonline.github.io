/*
 * Logik für Veranstaltungen und Veranstaltungsdetails.
 * Formatiert Eventdaten, erzeugt Detail-URLs und rendert die einzelne Veranstaltungsdetailseite.
 */

function getEventSoldOutMarkup(event) {
  return event.ausverkauft === true
    ? '<span class="event-sold-out">Ausverkauft</span>'
    : '';
}

function getEventFacts(event) {
  return [
    ['Uhrzeit', event.time],
    ['Einlass', event.einlass],
    ['Preis', event.preis],
    ['Ort', event.location],
  ].filter(([, value]) => value);
}

function getEventDetailsMarkup(event) {
  const facts = getEventFacts(event);
  if (event.date) facts.unshift(['Datum', event.date]);
  if (facts.length === 0) return '';

  return `<div class="event-details">${facts.map(([label, value]) => (
    `<p><strong>${label}:</strong> ${value}</p>`
  )).join('')}</div>`;
}

function getEventDescriptionMarkup(event) {
  if (!event?.description || String(event.description).trim() === '') {
    return '';
  }

  return `<section class="card event-detail-about" aria-labelledby="event-detail-about-title">
    <h2 id="event-detail-about-title">Über die Veranstaltung</h2>
    <p class="event-detail-description">${event.description}</p>
  </section>`;
}

function parseEventDateForShare(dateValue) {
  if (!dateValue || typeof dateValue !== 'string') {
    return null;
  }

  const normalized = dateValue.trim();
  const match = normalized.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!match) {
    return null;
  }

  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function parseEventTimeForShare(timeValue) {
  if (!timeValue || typeof timeValue !== 'string') {
    return null;
  }

  const match = timeValue.match(/(\d{1,2}):(\d{2})/);
  if (!match) {
    return null;
  }

  const [, hour, minute] = match;
  return `${hour.padStart(2, '0')}.${minute}`;
}

function buildEventShareUrl(event) {
  if (event?.contentId === 'narrengipfel') {
    return new URL('/narrengipfel', window.location.origin).href;
  }
  const eventToken = getEventDetailToken(event);
  if (!eventToken) {
    return '';
  }

  const detailPath = `/veranstaltungen/?${eventToken}`;
  return new URL(detailPath, window.location.origin).href;
}

function getEventDetailToken(event) {
  const datePart = parseEventDateForShare(event?.date);
  const timePart = parseEventTimeForShare(event?.time);
  if (!datePart || !timePart) {
    return '';
  }

  return `${datePart}-${timePart}`;
}

function getEventImagePath(event) {
  if (!event || typeof event !== 'object') {
    return '';
  }

  return normalizeImage(event.image).src;
}

function getEventShareButtonMarkup(event) {
  const shareUrl = buildEventShareUrl(event);
  if (!shareUrl) {
    return '';
  }

  return `<button type="button" class="news-link news-link--icon news-link--share event-share-button" data-event-share-url="${shareUrl}" aria-label="Veranstaltung teilen">${NEWS_LINK_ICONS.share}</button>`;
}

function getEventNavigationMarkup(eventsByToken, currentToken) {
  const tokens = [...eventsByToken.keys()].sort();
  const index = tokens.indexOf(currentToken);
  const neighbors = [
    { token: tokens[index - 1], label: 'Vorherige Veranstaltung', className: 'event-detail-previous', arrow: '←' },
    { token: tokens[index + 1], label: 'Nächste Veranstaltung', className: 'event-detail-next', arrow: '→' },
  ];
  const links = neighbors.filter(({ token }) => token).map(({ token, label, className, arrow }) => {
    const event = eventsByToken.get(token);
    return `<a class="event-detail-neighbor ${className}" href="?${token}">
      <span class="event-detail-nav-arrow" aria-hidden="true">${arrow}</span>
      <div class="event-detail-nav-text">
        <span>${label}</span>
        <strong>${escapeHtml(event.title || 'Veranstaltung')}</strong>
        <time datetime="${token.slice(0, 10)}">${escapeHtml(event.date)}</time>
      </div>
    </a>`;
  });
  return links.length
    ? `<nav class="grid event-detail-navigation" aria-label="Weitere Veranstaltungen">${links.join('')}</nav>`
    : '';
}

async function loadEventDetailContent() {
  const detailContainer = document.getElementById('event-detail-content');
  if (!detailContainer) {
    return;
  }

  const query = window.location.search.slice(1).trim();
  let eventToken = query;
  try {
    eventToken = decodeURIComponent(query);
  } catch {
    // Ein ungültig kodierter Link wird wie ein unbekannter Termin behandelt.
  }
  if (!eventToken) {
    detailContainer.innerHTML = `<div class="card event-detail-message">
      <h1>Veranstaltungsdetails</h1>
      <p>Es wurde keine Veranstaltung ausgewählt.</p>
    </div>`;
    return;
  }

  detailContainer.innerHTML = '<p class="event-detail-loading" role="status">Veranstaltung wird geladen …</p>';
  let eventsRaw = [];
  try {
    eventsRaw = await fetch('../src/data/events.json').then((response) => (response.ok ? response.json() : []));
  } catch (error) {
    eventsRaw = [];
  }

  const eventsByToken = new Map();
  const now = new Date();
  for (const event of Array.isArray(eventsRaw) ? eventsRaw : []) {
    const token = getEventDetailToken(event);
    if (token && !eventsByToken.has(token) && isVisibleByWindow(event, now)) {
      eventsByToken.set(token, event);
    }
  }
  const matchingEvent = eventsByToken.get(eventToken);

  if (!matchingEvent) {
    document.title = 'SKV | Veranstaltungsdetails';
    detailContainer.innerHTML = `<div class="card event-detail-message">
      <h1>Veranstaltung nicht gefunden</h1>
      <p>Die gewünschte Veranstaltung wurde nicht gefunden.</p>
    </div>`;
    return;
  }

  const title = matchingEvent.title || 'Veranstaltung';
  document.title = `SKV | ${matchingEvent.title || 'Veranstaltungsdetails'}`;

  const detailImage = normalizeImage(matchingEvent.image);
  detailImage.src = normalizeImagePathForSubpage(detailImage.src);
  const imageMarkup = createImageMarkup(detailImage, '', 'event-detail-image', { pathPrefix: '../' });
  const eventDate = parseEventDateForShare(matchingEvent.date);
  const facts = getEventFacts(matchingEvent);
  const factsMarkup = facts.length ? `
    <section class="card event-detail-facts" aria-labelledby="event-detail-facts-title">
      <h2 id="event-detail-facts-title">Auf einen Blick</h2>
      <dl>
        ${facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}
      </dl>
    </section>` : '';
  const descriptionMarkup = getEventDescriptionMarkup(matchingEvent);
  const ticketDatesMarkup = matchingEvent.showTicketDates === true ? '<div id="event-ticket-dates"></div>' : '';
  const downloadsMarkup = Array.isArray(matchingEvent.downloadIds) && matchingEvent.downloadIds.length
    ? '<div id="event-downloads"></div>'
    : '';
  const eventLinksMarkup = getNewsLinksMarkup(matchingEvent);

  detailContainer.innerHTML = `
    <article aria-labelledby="event-detail-title">
      <div class="section-blue event-detail-hero">
        ${getEventSoldOutMarkup(matchingEvent)}
        <div class="event-detail-intro">
          ${eventDate ? `<time class="news-date event-detail-date" datetime="${eventDate}">${matchingEvent.date}</time>` : ''}
          <h1 id="event-detail-title">${title}</h1>
          <div class="event-card-actions event-detail-actions">
            ${eventLinksMarkup}
            ${getEventShareButtonMarkup(matchingEvent)}
          </div>
        </div>
        ${imageMarkup ? `<div class="event-detail-media">${imageMarkup}</div>` : ''}
      </div>
      ${factsMarkup || downloadsMarkup || descriptionMarkup || ticketDatesMarkup ? `
        <div class="event-detail-body">
          ${factsMarkup}
          ${descriptionMarkup || ticketDatesMarkup ? `
            <div class="event-detail-main">${descriptionMarkup}${ticketDatesMarkup}</div>
          ` : ''}
          ${downloadsMarkup}
        </div>
      ` : ''}
    </article>
    ${getEventNavigationMarkup(eventsByToken, eventToken)}
  `;
  setupEventShareButtons();
  const ticketDates = loadTicketDates(document.getElementById('event-ticket-dates'), '../src/data/ticket-dates.json', now);
  const downloads = await loadEventDownloads(document.getElementById('event-downloads'), matchingEvent.downloadIds);
  detailContainer.querySelector('.event-share-button').insertAdjacentHTML(
    'beforebegin', getEventCalendarLink(matchingEvent, eventToken, downloads),
  );
  await ticketDates;
}
