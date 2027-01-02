  // ---------------------------------------------------------------------------
  // Vorschläge sammeln
  // ---------------------------------------------------------------------------
  const MAX_PER_ARTIST = 3;
  const artistKey = (t) => (t.artists[0]?.name || "").toLowerCase();
  function seedTrackToTrack(s) {
    const artists = Array.isArray(s?.artists)
      ? s.artists.map((a) => typeof a === "string" ? { name: a } : a).filter((a) => a?.name)
      : [];
    return {
      uri: s?.uri,
      id: s?.id,
      name: s?.name,
      artists: artists.length ? artists : (s?.sub ? [{ name: s.sub }] : []),
      image: s?.image,
      duration: 0,
    };
  }

  const seedTrackArtists = (s) => seedTrackToTrack(s).artists.map((a) => a.name);

  async function collectCandidates() {
    const pool_ = new Map();
    const entry = (t) => {
      if (!t || state.rejected.has(t.uri)) return null;
      let e = pool_.get(t.uri);
      if (!e) pool_.set(t.uri, (e = { track: t, seedScore: 0, themeScore: 0, themeLists: 0, reasons: new Set() }));
      return e;
    };
    const addSeed = (t, s, reason) => { const e = entry(t); if (e) { e.seedScore += s; e.reasons.add(reason); } };
    const addTheme = (t, s, list) => { const e = entry(t); if (e) { e.themeScore += s; if (list) e.themeLists++; } };

    const seedArtists = state.seeds.filter((s) => s.type === "artist");
    const theme = state.theme.trim();
    const hasSeeds = state.seeds.length > 0;
    // "Umfeld" der Vorlagen: Vorlage-Künstler, ähnliche Künstler und Künstler aus dem Radio
    const sphere = new Set(seedArtists.map((a) => a.name.toLowerCase()));
    state.seeds.filter((s) => s.type === "track").forEach((s) => seedTrackArtists(s).forEach((n) => sphere.add(n.toLowerCase())));
    const inSphere = (t) => t.artists.some((a) => sphere.has((a.name || "").toLowerCase()));

    // 1) Vorlagen: Radio, Top-Songs, ähnliche Künstler
    await Promise.all([
      ...state.seeds.map((s) =>
        safe(async () =>
          (await radioTracks(s.uri)).forEach((t) => {
            addSeed(t, 3, `Radio: ${s.name}`);
            t.artists.forEach((a) => a.name && sphere.add(a.name.toLowerCase()));
          })
        )
      ),
      ...seedArtists.map((a) =>
        safe(async () => {
          const info = await artistInfo(a.uri);
          info.top.forEach((t) => addSeed(t, 2.5, "Artist"));
          if (a.want > 0) {
            const key = a.name.toLowerCase();
            const have = new Set(info.top.map((t) => t.uri));
            const rs = await Promise.all([`artist:"${a.name}"`, a.name].map((q) => safe(() => search(q, 30))));
            rs.filter(Boolean).forEach((r) => r.tracks.forEach((t) => {
              if (have.has(t.uri) || !t.artists.some((x) => (x.name || "").toLowerCase() === key)) return;
              have.add(t.uri);
              addSeed(t, 3, `More from ${a.name}`);
            }));
          }
          info.related.forEach((r) => r.name && sphere.add(r.name.toLowerCase()));
          const rel = await Promise.all(info.related.slice(0, 8).map((r) => artistInfo(r.uri)));
          rel.forEach((ri, k) => ri.top.slice(0, 4).forEach((t) => addSeed(t, 2, `Similar: ${info.related[k].name}`)));
        })
      ),
    ]);

    // 2) Thema: typische Songs = Songs, die in vielen Playlists zum Thema vorkommen
    if (theme) {
      const results = (await Promise.all([theme, `${theme} songs`].map((q) => safe(() => search(q, 30))))).filter(Boolean);
      results.forEach((r) => r.tracks.forEach((t) => addTheme(t, 0.5, false)));
      const seen = new Set();
      const pls = results.flatMap((r) => r.playlists).filter((p) => !seen.has(p.uri) && seen.add(p.uri)).slice(0, 10);
      const lists = await Promise.all(pls.map((p) => playlistTracks(p.uri, 100)));
      lists.forEach((ts) => {
        const uniq = new Set();
        ts.forEach((t) => {
          if (uniq.has(t.uri)) return;
          uniq.add(t.uri);
          addTheme(t, 1, true);
          if (hasSeeds && inSphere(t)) addSeed(t, 1.5, "Theme + artist");
        });
      });
      // Thema + Vorlage-Künstler kombiniert (nur Playlists, die wirklich zum Umfeld passen)
      await Promise.all(
        seedArtists.slice(0, 3).map((a) =>
          safe(async () => {
            const r = await search(`${theme} ${a.name}`, 12);
            const ls = await Promise.all(r.playlists.slice(0, 3).map((p) => playlistTracks(p.uri, 80)));
            ls.filter((ts) => ts.some(inSphere)).forEach((ts) => ts.forEach((t) => { addSeed(t, 2, "Theme + artist"); addTheme(t, 0.5, false); }));
          })
        )
      );
    }

    const seedTrackUris = new Set(state.seeds.filter((s) => s.type === "track").map((s) => s.uri));
    const all = [...pool_.values()].filter((c) => !seedTrackUris.has(c.track.uri));
    for (const c of all) {
      if (hasSeeds && inSphere(c.track) && c.seedScore > 0) c.seedScore += 1.5;
      if (c.themeLists >= 1) c.reasons.add(`${theme} · in ${c.themeLists} Playlist${c.themeLists > 1 ? "s" : ""}`);
      else if (c.themeScore > 0) c.reasons.add(theme);
      c.rand = Math.random() * 0.5;
    }

    // Stimmung abgleichen: Audio-Merkmale der besten Kandidaten mit den Vorlagen vergleichen
    const n2 = Math.max(40, state.count * 2);
    const bySeed = all.filter((c) => c.seedScore > 0).sort((a, b) => b.seedScore - a.seedScore).slice(0, n2);
    const byTheme = all.filter((c) => c.themeScore > 0).sort((a, b) => b.themeScore - a.themeScore).slice(0, n2);
    const top = [...new Set([...bySeed, ...byTheme])];
    const refTracks = [];
    for (const s of state.seeds) {
      if (s.type === "track") refTracks.push({ uri: s.uri, id: s.id, artists: [], name: s.name });
      else (await artistInfo(s.uri)).top.slice(0, 3).forEach((t) => refTracks.push(t));
    }
    await pool([...top.map((c) => c.track), ...refTracks], 6, (t) => features(t));
    const ref = (refTracks.length ? refTracks : byTheme.slice(0, 15).map((c) => c.track)).map((t) => t.feat).filter((f) => f?.known);
    if (ref.length) {
      const avg = (k) => ref.reduce((s, f) => s + f[k], 0) / ref.length;
      const m = { energy: avg("energy"), valence: avg("valence"), dance: avg("dance"), acoustic: avg("acoustic"), bpm: avg("bpm") };
      for (const x of top) {
        const f = x.track.feat;
        if (f?.known) x.vibe = Math.hypot(f.energy - m.energy, f.valence - m.valence, f.dance - m.dance, (f.acoustic - m.acoustic) * 0.7, (f.bpm - m.bpm) / 80);
      }
    }
    // Mix-freundlich: Songs bevorzugen, deren Tempo zum Kern der Auswahl passt (Spotify mischt nur bei ähnlichem Tempo im Takt)
    const bpms = (ref.length ? ref : top.map((c) => c.track.feat).filter((f) => f?.known)).map((f) => f.bpm).filter(Boolean).sort((a, b) => a - b);
    const coreBpm = bpms.length ? bpms[Math.floor(bpms.length / 2)] : null;
    for (const c of all) {
      const b = c.track.feat?.known ? c.track.feat.bpm : null;
      const pct = coreBpm && b ? (Math.abs(b - coreBpm) / coreBpm) * 100 : 0;
      const strict = state.bpmMode === "strict";
      c.tempoPen = Math.min(pct, 40) * 0.04 * (strict ? 3 : 1) + (strict && pct > 7 ? 1.5 : 0); // > ~8 %: kein Mix im Takt möglich
    }
    for (const c of all) {
      const v = (c.vibe || 0) + c.tempoPen / 4;
      c.sScore = c.seedScore - v * 4 + c.rand;
      // Thema: wie oft in Themen-Playlists + Bonus, wenn der Song auch zu den Vorlagen passt
      c.tScore = c.themeScore - v * (hasSeeds ? 1.5 : 3) + c.rand + (c.seedScore > 0 ? 1 : 0);
    }

    // beide Töpfe nach eingestelltem Verhältnis mischen
    const ratio = !theme ? 0 : !hasSeeds ? 1 : state.themeMix / 100;
    const S = all.filter((c) => c.seedScore > 0).sort((a, b) => b.sScore - a.sScore);
    const T = all.filter((c) => c.themeScore > 0).sort((a, b) => b.tScore - a.tScore);
    // Von jedem Song nur die beste Version (Single, Album, Remaster …); Song-Vorlagen sind schon dabei
    const out = [], used = new Set(state.seeds.filter((s) => s.type === "track").map((s) => songKey(seedTrackToTrack(s))));
    let si = 0, ti = 0, tCount = 0;
    const next = (list, idx) => { while (idx < list.length && used.has(songKey(list[idx].track))) idx++; return idx; };
    while (true) {
      si = next(S, si);
      ti = next(T, ti);
      if (si >= S.length && ti >= T.length) break;
      const wantTheme = ti < T.length && (si >= S.length || tCount < ratio * (out.length + 1));
      const c = wantTheme ? T[ti] : S[si];
      used.add(songKey(c.track));
      out.push(c);
      if (wantTheme) tCount++;
    }
    return out;
  }

  // focus: [{name (lowercase), want}] – Wunschanzahl pro Künstler; diese werden zuerst und ohne Max-Limit bis "want" aufgenommen
  // Gewünschte Songzahl je Künstler-Vorlage, als "focus" für pickDiverse
  const artistWishes = () => state.seeds.filter((x) => x.type === "artist" && x.want > 0).map((x) => ({ name: x.name.toLowerCase(), want: x.want }));

  function pickDiverse(sorted, n, existing = [], maxPer = MAX_PER_ARTIST, focus = []) {
    const per = new Map();
    const has = (c, name) => c.track.artists.some((a) => (a.name || "").toLowerCase() === name);
    const wishes = focus.filter((f) => f.want > 0);
    const wishedNames = new Set(wishes.map((f) => f.name));
    // Beim Auffüllen zählt der Hauptkünstler, bei Wunschkünstlern auch frühere Gastauftritte.
    const bump = (c) => {
      const main = artistKey(c.track);
      per.set(main, (per.get(main) || 0) + 1);
      for (const name of wishedNames) {
        if (name !== main && has(c, name)) per.set(name, (per.get(name) || 0) + 1);
      }
    };
    existing.forEach(bump);
    const taken = new Set(), picked = [], short = [];
    // Bedarf je Künstler (Song-Vorlagen zählen mit); bei Überschuss anteilig kürzen
    const fs_ = wishes.map((f) => {
      const seeded = per.get(f.name) || 0;
      const need = Math.max(0, f.want - seeded);
      return { ...f, seeded, need, origNeed: need };
    });
    const total = fs_.reduce((a, f) => a + f.need, 0);
    if (total > n) {
      fs_.forEach((f) => { f.need = Math.floor((f.need * n) / total); });
      let left = n - fs_.reduce((a, f) => a + f.need, 0);
      for (const f of fs_) if (left > 0 && f.need < f.origNeed) { f.need++; left--; }
    }
    for (const f of fs_) {
      let got = (per.get(f.name) || 0) - f.seeded;
      for (const c of sorted) {
        if (got >= f.need || picked.length >= n) break;
        if (taken.has(c) || !has(c, f.name)) continue;
        taken.add(c); picked.push(c); bump(c); got++;
      }
      if (got < f.need) short.push({ name: f.name, want: f.need, got });
    }
    const rest = [];
    for (const c of sorted) {
      if (taken.has(c)) continue;
      const k = artistKey(c.track);
      if (picked.length < n && (per.get(k) || 0) < maxPer) {
        taken.add(c); picked.push(c); bump(c);
      } else rest.push(c);
    }
    picked.sort((a, b) => sorted.indexOf(a) - sorted.indexOf(b));
    return { picked, rest, short };
  }

