/*
 * Rendering der dynamischen Startseitenbereiche.
 * Lädt Events, News, Vorstand, Elferrat, Prinzenpaare und Sponsoren aus JSON-Datenquellen.
 */

async function loadHomeContent() {
  const [eventsRaw, newsRaw, vorstand, elferrat, royals, sponsors] = await Promise.all([
    fetch('./src/data/events.json').then((r) => r.json()),
    fetch('./src/data/news.json').then((r) => r.json()),
    fetch('./src/data/vorstand.json').then((r) => r.json()),
    fetch('./src/data/elferrat.json').then((r) => r.json()),
    fetch('./src/data/royals.json').then((r) => r.json()),
    fetch('./src/data/gallerys/sponsors.json').then((r) => r.json()),
  ]);
  const downloadEntries = Array.isArray(eventsRaw) && eventsRaw.some((event) => Array.isArray(event.downloadIds) && event.downloadIds.length)
    ? await loadDownloadEntries()
    : [];
  let previousEvents;
  renderOnDevTimeChange(() => {
    const events = Array.isArray(eventsRaw) ? eventsRaw.filter((entry) => isVisibleByWindow(entry)) : [];
    if (sameEntries(previousEvents, events)) return;
    previousEvents = events;
    document.getElementById('events-grid')?.replaceChildren();
    const more = document.getElementById('events-more');
    if (more) more.onclick = null;
    if (events.length === 0) {
      const eventsContainer = document.getElementById('events-grid');
      const eventsMoreButton = document.getElementById('events-more');
      if (eventsContainer) {
        eventsContainer.innerHTML = `
          <article class="events-empty-state" aria-live="polite">
            <h3>Gerade steht kein Termin bevor</h3>
            <p>Schau gern bald wieder vorbei. Sobald neue Veranstaltungen feststehen, findest du sie hier.</p>
          </article>
        `;
      }
      if (eventsMoreButton) {
        eventsMoreButton.hidden = true;
      }
    } else {
      chunkRender({
        items: events,
        containerId: 'events-grid',
        buttonId: 'events-more',
        chunkSize: 3,
        renderItem: (event, index) => {
          const detailQuery = getEventDetailQuery(event);
          const title = event.title || 'Veranstaltung';
          const imagePath = getEventImagePath(event);
          const hasImage = Boolean(imagePath);
          const imageSideClass = `${index % 2 === 0 ? 'event-card--image-left' : 'event-card--image-right'}${hasImage ? '' : ' event-card--no-image'}`;
          const imageMarkup = hasImage
            ? `<div class="event-card-media">${createImageMarkup(event.image, title, 'event-image')}</div>`
            : '';

        return `
        <article class="card event-card ${imageSideClass}">
          ${getEventSoldOutMarkup(event)}
          <div class="event-card-layout">
            ${imageMarkup}
            <div class="event-card-body">
              <h3>${detailQuery ? `<a class="event-card-link" href="./veranstaltungen/${detailQuery}">${title}</a>` : title}</h3>
              ${getEventDetailsMarkup(event)}
              <div class="event-card-actions">
                ${getNewsLinksMarkup(event)}
                ${getEventCalendarLink(event, getEventDownloadEntries(downloadEntries, event.downloadIds))}
                ${getEventShareButtonMarkup(event)}
              </div>
            </div>
          </div>
        </article>
      `;
        },
      });
      setupEventShareButtons();
    }
  });

  let previousNews;
  renderOnDevTimeChange(() => {
    const news = Array.isArray(newsRaw) ? newsRaw.filter((entry) => isVisibleByWindow(entry)) : [];
    if (sameEntries(previousNews, news)) return;
    previousNews = news;
    document.getElementById('news-grid')?.replaceChildren();
    const more = document.getElementById('news-more');
    if (more) more.onclick = null;
    if (news.length === 0) {
      const newsContainer = document.getElementById('news-grid');
      const newsMoreButton = document.getElementById('news-more');
      if (newsContainer) {
        newsContainer.innerHTML = `
          <article class="news-empty-state" aria-live="polite">
            <h3>Gerade gibt es keine Neuigkeiten</h3>
            <p>Schau gern bald wieder vorbei. Sobald es etwas Neues vom SKV gibt, findest du es hier.</p>
          </article>
        `;
      }
      if (newsMoreButton) {
        newsMoreButton.hidden = true;
      }
    } else {
      chunkRender({
        items: news,
        containerId: 'news-grid',
        buttonId: 'news-more',
        chunkSize: 3,
        renderItem: (entry) => {
          const dateMarkup = getNewsDateMarkup(entry);
          const hasImage = Boolean(normalizeImage(entry.image).src);
          const imageMarkup = hasImage
            ? `<div class="news-media">
                ${createImageMarkup(entry.image, entry.title, 'news-image')}
                ${dateMarkup}
              </div>`
            : '';

          return `
            <article class="card news-card${hasImage ? '' : ' news-card--no-image'}">
              ${imageMarkup}
              <div class="news-body">
                ${!hasImage && dateMarkup ? `<div class="news-header">${dateMarkup}</div>` : ''}
                <h3>${entry.title}</h3>
                <p>${entry.text}</p>
                ${getNewsLinksMarkup(entry)}
              </div>
            </article>
          `;
        },
      });
    }
  });

  setupMasonryGrid('events-grid', '.event-card', { centerLastCard: true });
  setupMasonryGrid('news-grid', '.news-card');

  const vorstandGrid = document.getElementById('vorstand-grid');
  if (vorstandGrid) {
    vorstand.forEach((person, index) => {
      vorstandGrid.insertAdjacentHTML(
        'beforeend',
        `<article class="board-card">
          <button type="button" class="board-poster" aria-expanded="false" aria-controls="board-details-${index}">
            ${createImageMarkup(person.image, person.name, 'board-image')}
          </button>
          <div class="board-details" id="board-details-${index}">
            <h3>${person.name}</h3>
            <h4>${person.role}</h4>
            <div class="board-tags">
              ${person.tags.map((tag) => `<span>${tag}</span>`).join('')}
            </div>
            <p class="board-desc">${person.description}</p>
            <div class="board-social">
              <h5>Kontakt</h5>
              <ul>
                ${person.socials
                  .map(
                    (social) => `
                  <li class="${social.className}">
                    <a href="${social.href}" aria-label="${person.name} auf ${social.label}">${social.icon}</a>
                  </li>`,
                  )
                  .join('')}
              </ul>
            </div>
          </div>
        </article>`,
      );
    });
    setupBoardCards();
  }

  const elferratGrid = document.getElementById('elferrat-grid');
  if (elferratGrid) {
    elferrat.forEach((member) => {
      const imagePath = getElferratImagePath(member);
      elferratGrid.insertAdjacentHTML(
        'beforeend',
        `<article class="elferrat-card">
          ${createImageMarkup({ ...member.image, src: imagePath }, member.name, 'elferrat-image')}
          <h3 class="elferrat-name">${member.name}</h3>
          <p class="elferrat-role">${member.role}</p>
        </article>`,
      );
    });
  }

  const normalizedRoyals = royals.map(normalizeRoyalEntry);

  chunkRender({
    items: normalizedRoyals,
    containerId: 'royals-grid',
    buttonId: 'royals-more',
    chunkSize: 3,
    renderItem: (pair, index) => {
      const interactiveAttributes = `aria-label="${pair.title || pair.session || 'Prinzenpaar'}" role="button" tabindex="0"`;
      const imageMarkup = pair.hasImage
        ? createImageMarkup(pair.image, pair.title || pair.session, 'royal-gallery-image')
        : createRoyalFallbackMarkup(pair);
      const detailsMarkup = pair.hasImage
        ? `
          ${createRoyalOverlayText(pair.session, 'top-left')}
          ${createRoyalOverlayText(pair.year, 'top-right')}
          ${createRoyalOverlayText(pair.largePair, 'bottom-left')}
          ${createRoyalOverlayText(pair.smallPair, 'bottom-right')}
        `
        : '';

      return `
        <article class="royal-gallery-item${pair.hasImage ? '' : ' royal-gallery-item--no-image'}" ${interactiveAttributes} data-royal-index="${index}" data-has-image="${pair.hasImage}">
          ${imageMarkup}
          ${detailsMarkup}
        </article>
      `;
    },
  });

  setupRoyalsLightbox(normalizedRoyals);

  const sponsorsTrack = document.getElementById('sponsors-track');
  if (sponsorsTrack) {
    sponsors.forEach((sponsor) => {
      if (!normalizeImage(sponsor?.image).src) return;
      sponsorsTrack.insertAdjacentHTML(
        'beforeend',
        `<figure class="sponsor-slide">
          ${createImageMarkup(sponsor.image, sponsor.alt || 'Sponsor', 'sponsor-image')}
        </figure>`,
      );
    });
    setupSponsorsMarquee();
  }
}
