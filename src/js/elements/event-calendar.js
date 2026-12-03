/*
 * Erstellt einen iCalendar-Termin mit der Ortszeit des SKV.
 */

function escapeCalendarText(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[;,]/g, '\\$&');
}

function foldCalendarLine(line) {
  const encoder = new TextEncoder();
  let result = '';
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      result += '\r\n ';
      bytes = 1;
    }
    result += character;
    bytes += size;
  }
  return result;
}

function parseCalendarTime(value) {
  const match = /^(\d{1,2}):([0-5]\d)(?:\s*Uhr)?$/i.exec(String(value).trim());
  if (!match || Number(match[1]) > 23) return null;

  return Number(match[1]) * 60 + Number(match[2]);
}

function formatCalendarDateTime(date, minutes) {
  // UTC dient hier nur zur Datumsarithmetik. TZID kennzeichnet die Zeit als Berliner Ortszeit.
  return new Date(date.getTime() + minutes * 60_000).toISOString().slice(0, 19).replace(/[-:]/g, '');
}

function getCalendarNotes(event, entryTime, downloads, detailUrl) {
  const times = [
    entryTime !== null ? `Einlass: ${event.einlass.trim()}` : '',
    `Beginn: ${event.time.trim()}`,
  ].filter(Boolean).join('\n');
  const description = document.createElement('template');
  description.innerHTML = String(event.description || '').replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, '$&\n');
  const downloadLines = downloads.map(({ title, id }) => `${title}: ${getDownloadPageLink(id)}`);

  return [
    times,
    description.content.textContent.trim(),
    downloadLines.length ? ['Downloads', ...downloadLines].join('\n') : '',
    `Veranstaltungsdetails: ${detailUrl}`,
  ].filter(Boolean).join('\n\n');
}

function createEventCalendar(event, token, detailUrl, downloads) {
  const date = parseEventDateForShare(event.date);
  const beginTime = parseCalendarTime(event.time);
  if (!date || beginTime === null || date.startsWith('0000')) return '';
  const dateCheck = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(dateCheck.getTime()) || dateCheck.toISOString().slice(0, 10) !== date) return '';

  const entryTime = parseCalendarTime(event.einlass);
  const endTime = parseCalendarTime(event.ende);
  const minutesPerDay = 24 * 60;
  const startMinutes = entryTime === null ? beginTime : entryTime - (entryTime > beginTime ? minutesPerDay : 0);
  const endMinutes = endTime === null
    ? beginTime + 60
    : endTime + (endTime < beginTime || endTime === startMinutes ? minutesPerDay : 0);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sandersdorfer Karnevalsverein//Veranstaltungen//DE',
    'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Berlin',
    'BEGIN:DAYLIGHT',
    'DTSTART:19960331T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0200',
    'TZNAME:CEST',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'DTSTART:19961027T030000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'TZNAME:CET',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${token}@${new URL(detailUrl).hostname}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Europe/Berlin:${formatCalendarDateTime(dateCheck, startMinutes)}`,
    `DTEND;TZID=Europe/Berlin:${formatCalendarDateTime(dateCheck, endMinutes)}`,
    `SUMMARY:${escapeCalendarText(event.title || 'Veranstaltung')}`,
    `DESCRIPTION:${escapeCalendarText(getCalendarNotes(event, entryTime, downloads, detailUrl))}`,
    ...(event.location ? [`LOCATION:${escapeCalendarText(event.location)}`] : []),
    `URL:${detailUrl}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].map(foldCalendarLine).join('\r\n');
}

function getEventCalendarLink(event, downloads) {
  const token = getEventSlug(event);
  const detailUrl = new URL(`/veranstaltungen/${getEventDetailQuery(event)}`, window.location.href).href;
  const calendar = createEventCalendar(event, token, detailUrl, downloads);
  if (!calendar) return '';

  return `<a class="news-link news-link--icon event-calendar-link" href="data:text/calendar;charset=utf-8,${encodeURIComponent(calendar)}"
    download="skv-${token}.ics" aria-label="Zum Kalender hinzufügen" title="Zum Kalender hinzufügen">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2"></rect>
      <path d="M7 3v4m10-4v4M3 10h18"></path>
    </svg>
  </a>`;
}
