  // ---------------------------------------------------------------------------
  // Neue Songs beobachten (läuft, solange Spotify offen ist)
  // ---------------------------------------------------------------------------
  let checking = false;
  async function insertTrack(uri, t) {
    const items = await playlistItems(uri);
    const tracks = itemsToTracks(items);
    if (tracks.some((x) => x.uri === t.uri)) return false;
    const all = [...tracks, t];
    await pool(all, 6, (x) => features(x));
    await analyzeTracks(all);
    await markKeptPairs(uri, tracks);
    const g = bestGap(tracks, t);
    await addAndAssign(uri, [t], g === 0 ? { before: "start" } : { after: { uid: tracks[g - 1].uid } });
    if (!t.uid) throw new Error("Spotify hat den Song noch nicht in der Playlist angezeigt.");
    if (tracks.some((x) => x.hasAttr)) {
      const jobs = [];
      for (const [a, b] of [[tracks[g - 1], t], [t, tracks[g]]]) {
        if (!a || !b) continue;
        const p = await planPair(a, b);
        const tr = compose(p);
        if (tr) jobs.push({ a, b, tr, prev: p.tmpl });
      }
      if (jobs.length) await writeAll(uri, jobs);
    }
    return g + 1; // Position (1-basiert)
  }

  async function checkWatches(onProgress) {
    if (checking) return 0;
    checking = true;
    let found = 0;
    try {
      const watches = store("watches") || {};
      for (const [uri, w] of Object.entries(watches)) {
        if (!w.mode || w.mode === "off") continue;
        const tracks = itemsToTracks((await safe(() => playlistItems(uri))) || []);
        if (!tracks.length) continue;
        const inPl = new Set(tracks.map((t) => t.uri));
        const seen = new Set(w.seen || []);
        const freq = new Map();
        tracks.forEach((t) => t.artists.forEach((a) => a.uri && freq.set(a.uri, (freq.get(a.uri) || 0) + 1)));
        const artists = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map((x) => x[0]);
        const since = Math.max(Date.now() - 21 * 864e5, (w.since || Date.now()) - 14 * 864e5);
        const fresh = [];
        for (const [k, a] of artists.entries()) {
          onProgress?.(`Prüfe „${w.name}“ … ${k + 1}/${artists.length}`);
          artistCache.delete(a);
          const info = await artistInfo(a);
          for (const rel of info.releases.filter((r) => r.date >= since)) {
            const ts = await albumTracks(rel.uri, rel.image);
            ts.filter((t) => t.artists.some((x) => x.uri === a) && !inPl.has(t.uri) && !seen.has(t.uri) && !fresh.some((f) => f.uri === t.uri)).forEach((t) => fresh.push(t));
          }
        }
        if (fresh.length) {
          const prof = await playlistProfile(tracks);
          await pool(fresh, 6, (t) => features(t));
          for (const t of fresh) {
            // neue Songs von Künstlern, die schon in der Playlist sind, bekommen einen kleinen Bonus
            if (fitDistance(t, prof) - 0.08 > prof.threshold) { seen.add(t.uri); continue; }
            found++;
            if (w.mode === "auto") {
              try {
                if (await insertTrack(uri, t)) notify(`„${t.name}“ von ${t.artists[0]?.name} zu „${w.name}“ hinzugefügt.`);
              } catch (e) {
                console.warn("[PlaylistMixer] Automatisch hinzufügen", e);
                // Nicht als gesehen merken: Die nächste Prüfung versucht es noch einmal.
                // Mit uid ist der Song schon drin, nur sein Übergang fehlt.
                if (!t.uid) continue;
              }
            } else {
              const pending = store("pending") || [];
              if (!pending.some((p) => p.pl === uri && p.track.uri === t.uri)) pending.push({ pl: uri, plName: w.name, track: t, at: Date.now() });
              store("pending", pending);
            }
            seen.add(t.uri);
          }
        }
        const ws = store("watches") || {};
        if (ws[uri]) { ws[uri].seen = [...seen].slice(-3000); ws[uri].lastCheck = Date.now(); store("watches", ws); }
      }
      const pend = (store("pending") || []).length;
      updateBadge();
      if (found && pend) notify(`🎵 Neue passende Songs gefunden – im Playlist Mixer unter „Neue Songs“ bestätigen (${pend}).`);
    } finally {
      checking = false;
    }
    return found;
  }
  setTimeout(() => safe(() => checkWatches()), 90 * 1000);
  setInterval(() => safe(() => checkWatches()), 6 * 3600 * 1000);

  function setWatch(uri, name, mode) {
    const ws = store("watches") || {};
    if (mode === "off") delete ws[uri];
    else ws[uri] = { ...(ws[uri] || { since: Date.now(), seen: [] }), name, mode };
    store("watches", ws);
  }

  // ---------------------------------------------------------------------------
  // Einzelne Songs direkt einfügen/entfernen (ohne die Playlist umzusortieren)
  // ---------------------------------------------------------------------------
  // entfernt einen Song und setzt einen neuen Übergang zwischen seinen bisherigen Nachbarn
  async function removeTrackSmart(uri, t) {
    const tracks = itemsToTracks(await playlistItems(uri));
    const i = tracks.findIndex((x) => x.uid === t.uid);
    if (i < 0) return false;
    const prev = tracks[i - 1], next = tracks[i + 1];
    await P.PlaylistAPI.remove(uri, [{ uid: t.uid, uri: t.uri }]);
    if (prev && next && tracks.some((x) => x.hasAttr)) {
      await pool([prev, next], 2, (x) => features(x));
      await analyzeTracks([prev, next]);
      await sleep(800);
      const p = await planPair(prev, next);
      const tr = compose(p);
      if (tr) await writeAll(uri, [{ a: prev, b: next, tr, prev: p.tmpl }]);
    }
    return true;
  }

  // Song-/Künstler-Suche: beim Tippen erscheinen Songs und Künstler, ein Künstler klappt seine Songs auf
  function bindSongArtistSearch(input, drop, onPick) {
    let rows = [], sel = 0, timer, req = 0, artistView = null, lastQuery = "";
    const syncList = bindSearchList(input, drop, (i) => pick(i));
    const pickable = () => rows.filter((r) => r.kind === "track" || r.kind === "artist" || r.kind === "back");
    const show = () => {
      const pk = pickable();
      drop.innerHTML = rows
        .map((r) => {
          if (r.kind === "head") return `<h4>${esc(r.text)}</h4>`;
          const i = pk.indexOf(r);
          if (r.kind === "back") return `<div class="res ${i === sel ? "sel" : ""}" data-i="${i}"><div class="meta"><div>← zurück zu „${esc(lastQuery)}“</div></div></div>`;
          if (r.kind === "artist")
            return `<div class="res ${i === sel ? "sel" : ""}" data-i="${i}"><img class="cov round" alt="" src="${esc(r.a.image)}"><div class="meta"><div>${esc(r.a.name)}</div><div class="muted">Künstler · Songs anzeigen ›</div></div></div>`;
          const t = r.t;
          return `<div class="res ${i === sel ? "sel" : ""}" data-i="${i}"><img class="cov" alt="" src="${esc(t.image)}"><div class="meta"><div>${esc(t.name)}</div><div class="muted">${esc(t.artists.map((a) => a.name).join(", "))}</div></div><span class="tag">+ hinzufügen</span></div>`;
        })
        .join("");
      syncList(sel);
    };
    // Schließen macht auch eine laufende Suche ungültig, sonst öffnet die späte Antwort die Liste wieder.
    const close = () => { clearTimeout(timer); req++; rows = []; show(); };
    const runSearch = async (q) => {
      const my = ++req;
      const r = await safe(() => search(q, 25));
      if (my !== req || !r) return;
      artistView = null;
      rows = [];
      if (r.tracks.length) rows.push({ kind: "head", text: "Songs" }, ...r.tracks.slice(0, 6).map((t) => ({ kind: "track", t })));
      if (r.artists.length) rows.push({ kind: "head", text: "Künstler" }, ...r.artists.slice(0, 4).map((a) => ({ kind: "artist", a })));
      if (!rows.length) rows.push({ kind: "head", text: "Nichts gefunden" });
      sel = 0;
      show();
    };
    const openArtist = async (a) => {
      const my = ++req;
      rows = [{ kind: "head", text: `Songs von ${a.name} – lädt …` }];
      show();
      const info = await artistInfo(a.uri);
      if (my !== req) return;
      artistView = a;
      rows = [{ kind: "back" }, { kind: "head", text: `Beliebte Songs von ${a.name}` }, ...info.top.slice(0, 10).map((t) => ({ kind: "track", t }))];
      sel = info.top.length ? 1 : 0;
      show();
    };
    const pick = (i) => {
      const r = pickable()[i];
      if (!r) return;
      if (r.kind === "artist") return openArtist(r.a);
      if (r.kind === "back") return runSearch(lastQuery);
      input.value = "";
      close();
      onPick(r.t);
    };
    input.addEventListener("input", () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) return close();
      lastQuery = q;
      timer = setTimeout(() => runSearch(q), 220);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") return close();
      const n = pickable().length;
      if (!n) return;
      if (e.key === "ArrowDown") { sel = (sel + 1) % n; show(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { sel = (sel - 1 + n) % n; show(); e.preventDefault(); }
      else if (e.key === "Enter") { pick(sel); e.preventDefault(); }
    });
    input.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== input) close(); }, 200));
  }

  // Nur auswählbare Treffer zählen, nicht die Überschriften dazwischen.
  function bindSearchList(input, drop, pick) {
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", drop.id);
    input.setAttribute("aria-expanded", "false");
    drop.setAttribute("role", "listbox");
    drop.setAttribute("aria-label", "Suchvorschläge");
    return (sel) => {
      const options = drop.querySelectorAll(".res");
      let active;
      options.forEach((el) => {
        const i = +el.dataset.i;
        el.id = drop.id + "-option-" + i;
        el.setAttribute("role", "option");
        el.setAttribute("aria-selected", i === sel);
        el.setAttribute("aria-posinset", i + 1);
        el.setAttribute("aria-setsize", options.length);
        if (i === sel) active = el.id;
        el.addEventListener("mousedown", (e) => { e.preventDefault(); setTimeout(() => pick(i), 0); });
      });
      input.setAttribute("aria-expanded", options.length > 0);
      if (active) input.setAttribute("aria-activedescendant", active);
      else input.removeAttribute("aria-activedescendant");
    };
  }
