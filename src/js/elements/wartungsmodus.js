async function pruefeWartungsmodus(statusUrl, gate, ready) {
    window.addEventListener('pageshow', event => {
        if (event.persisted) location.reload();
    });

    const debugKey = 'skv-wartungsmodus-debug';
    const url = new URL(location.href);
    let debug = url.searchParams.get('mode') === 'debug';
    try {
        if (debug) sessionStorage.setItem(debugKey, 'true');
        debug = debug || sessionStorage.getItem(debugKey) === 'true';
    } catch {
        // Der URL-Parameter funktioniert auch ohne Browserspeicher.
    }
    if (debug) gate.remove();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const statusRequest = fetch(statusUrl, { cache: 'no-store', signal: controller.signal })
        .then(response => response.ok ? response.json() : null)
        .catch(() => null)
        .finally(() => clearTimeout(timeout));

    function showNotice(styles, markup) {
        const host = document.createElement('skv-wartungsmodus');
        const shadow = host.attachShadow({ mode: 'open' });
        shadow.innerHTML = `<style>${styles}</style>${markup}`;
        document.body.append(host);
        return shadow;
    }

    if (debug) {
        await ready;
        const notice = showNotice(
            `:host { position: fixed; bottom: 1rem; right: 1rem; z-index: 2147483647;
                     box-sizing: border-box; max-width: calc(100vw - 2rem); background: #14264d; color: white;
                     border-radius: .75rem; padding: .75rem; box-shadow: 0 .25rem 1rem #14264d40;
                     font: .9rem/1.4 system-ui, sans-serif; }
             p { margin: 0 0 .5rem; }
             button { font: inherit; font-weight: 600; padding: .5rem .75rem; border: 0;
                      border-radius: .4rem; background: white; color: #14264d; cursor: pointer; }`,
            '<p>Status wird geladen …</p><button type="button">Debug-Modus beenden</button>'
        );
        notice.querySelector('button').addEventListener('click', () => {
            try { sessionStorage.removeItem(debugKey); } catch { /* Browserspeicher nicht verfügbar. */ }
            if (url.searchParams.get('mode') === 'debug') url.searchParams.delete('mode');
            location.replace(url.href);
        });
        statusRequest.then(status => {
            const text = notice.querySelector('p');
            if (status?.enabled !== true) {
                text.textContent = status?.enabled === false ? 'Wartungsmodus aus' : 'Wartungsstatus nicht verfügbar';
                return;
            }

            const changedAt = parseWartungszeit(status.changedAt);
            if (!Number.isFinite(changedAt)) {
                text.textContent = 'Wartungsmodus aktiv · Startzeit unbekannt';
                return;
            }

            function updateDuration() {
                const minutes = Math.max(0, Math.floor((Date.now() - changedAt) / 60000));
                const days = Math.floor(minutes / 1440);
                const hours = Math.floor(minutes / 60) % 24;
                const remainder = minutes % 60;
                const duration = [days && `${days} T`, hours && `${hours} Std.`, `${remainder} Min.`]
                    .filter(Boolean).join(' ');
                text.textContent = minutes === 0
                    ? 'Wartungsmodus aktiv · seit weniger als 1 Min.'
                    : `Wartungsmodus aktiv · seit ${duration}`;
            }

            updateDuration();
            setInterval(updateDuration, 1000);
        });
        return false;
    }

    const status = await statusRequest;
    if (status?.enabled !== true) return false;

    await ready;
    document.title = 'Wartungsarbeiten | Sandersdorfer Karnevalsverein e.V.';
    const notice = showNotice(
        `:host { position: fixed; inset: 0; z-index: 2147483647; overflow: auto;
                 isolation: isolate; background: #d3e4ff;
                 color: #172b4d; font: 1rem/1.6 system-ui, sans-serif; }
         .licht { position: fixed; inset: 0; overflow: hidden; pointer-events: none;
                  background: linear-gradient(145deg, #f8fbff, #d3e4ff 48%, #a3c4ff); }
         .licht::before, .licht::after {
             content: ""; position: absolute; width: 110vmax; height: 110vmax;
             background: radial-gradient(ellipse at center, var(--lichtfarbe), transparent 67%);
         }
         .licht::before { top: -55vmax; left: -47vmax; --lichtfarbe: #2a6ae0; }
         .licht::after { right: -48vmax; bottom: -53vmax; --lichtfarbe: #fff; }
         main { position: relative; box-sizing: border-box; min-height: 100%; display: grid;
                place-items: center; padding: 1.25rem; }
         section { box-sizing: border-box; width: min(100%, 36rem); text-align: center;
                   padding: clamp(1.5rem, 5vw, 3rem); background: #fff; border: 1px solid #d9e5fb;
                   border-radius: 1.75rem; box-shadow: 0 1rem 3rem #1f4ed81a; }
         img { display: block; width: 5rem; height: 5rem; object-fit: contain; margin: 0 auto 1rem; }
         .verein { color: #2446a6; font-weight: 700; }
         h1 { font-size: clamp(2rem, 7vw, 3.25rem); line-height: 1.1; margin-block: .4em; }
         p { margin: .75rem 0; }
         button { font: inherit; font-weight: 700; margin-top: .75rem; padding: .7rem 1.2rem;
                  border: 0; border-radius: 999px; background: #1f4ed8; color: #fff; cursor: pointer; }
         button:hover { background: #193ea9; }
         .kontakt { margin: 1.25rem 0 0; color: #355279; }
         .kontakt a { color: #1f4ed8; font-weight: 600; text-underline-offset: .2em; }
         button:focus-visible, .kontakt a:focus-visible { outline: 3px solid #1f4ed8; outline-offset: 3px; }
         @media (prefers-reduced-motion: no-preference) {
             .licht::before { animation: licht-oben 10s ease-in-out infinite alternate; }
             .licht::after { animation: licht-unten 13s ease-in-out infinite alternate; }
         }
         @keyframes licht-oben {
             from { transform: translate(-8vw, 8vh); }
             to { transform: translate(82vw, 38vh); }
         }
         @keyframes licht-unten {
             from { transform: translate(8vw, -8vh); }
             to { transform: translate(-76vw, -54vh); }
         }`,
        `<div class="licht" aria-hidden="true"></div><main><section>
            <img width="80" height="80" alt="">
            <p class="verein">Sandersdorfer Karnevalsverein e.V.</p>
            <h1>Wir sind bald wieder da!</h1>
            <p>Wir machen unsere Website gerade für euch fit. Danke für eure Geduld
               und bis gleich!</p>
            <button type="button" class="neu-laden">Seite neu laden</button>
            <p class="kontakt">Habt ihr eine Frage? Schreibt uns an
                <a href="mailto:info@skvonline.de">info@skvonline.de</a>.</p>
        </section></main>`
    );
    notice.querySelector('img').src = new URL('../img/logo.png', statusUrl).href;
    notice.querySelector('.neu-laden').addEventListener('click', () => location.reload());
    gate.textContent = 'body > :not(skv-wartungsmodus) { display: none !important; }';
    return true;
}

function parseWartungszeit(value) {
    if (typeof value !== 'string') return NaN;

    // Bereits gespeicherte ISO-Zeitstempel mit expliziter Zeitzone bleiben lesbar.
    if (/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return Date.parse(value);

    const match = /^(\d{4}-\d{2}-\d{2})-(\d{2}:\d{2}:\d{2})$/.exec(value);
    if (!match) return NaN;

    const wallTime = Date.parse(`${match[1]}T${match[2]}Z`);
    if (!Number.isFinite(wallTime)) return NaN;

    const berlin = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Berlin',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    });

    // Bei der Herbstumstellung kommt dieselbe Ortszeit zweimal vor.
    // Verwende in diesem Fall das erste Vorkommen (Sommerzeit).
    return [2, 1]
        .map(offset => wallTime - offset * 3600000)
        .find(candidate => berlin.format(candidate).replace(' ', '-') === value) ?? NaN;
}
