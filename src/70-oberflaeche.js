  // ---------------------------------------------------------------------------
  // Oberfläche
  // ---------------------------------------------------------------------------
  let root = null;

  // Neuzeichnen erst nach dem laufenden Klick: Würde das geklickte Element sofort ersetzt,
  // hielte Spotify den Klick für einen Klick außerhalb des Fensters und schlösse es.
  let renderTimer = null;
  function render() {
    if (renderTimer) return;
    renderTimer = setTimeout(() => {
      renderTimer = null;
      if (!root) return (before = null);
      const shown = root.firstElementChild;
      if (shown && !shown.classList.contains("busy")) before = rememberPlace();
      if (state.busy) return (root.innerHTML = `<div class="busy">${esc(state.busy)}</div>`);
      ({ setup: renderSetup, review: renderReview, mix: renderMix })[state.step]();
      restorePlace(before);
      before = null;
    }, 0);
  }

  // Neuzeichnen ersetzt alle Elemente. Damit man mit der Tastatur nicht wieder oben anfängt, merkt sich
  // `before`, welches Element den Fokus hatte – auch über die Anzeige „busy“ hinweg.
  let before = null;
  let movedSong = null; // { from, to }: Der Fokus folgt einem verschobenen Song
  const viewName = () => `${state.step}/${state.mode}`;
  function rememberPlace() {
    const el = root.contains(document.activeElement) ? document.activeElement : null;
    const moved = movedSong;
    movedSong = null;
    const place = { view: viewName(), scroll: $(".list")?.scrollTop || 0 };
    if (!el) return place;
    if (el.id) return { ...place, id: el.id };
    const attr = [...el.attributes].find((a) => a.name.startsWith("data-"));
    if (!attr) return place;
    const box = el.closest("[data-tr]"); // Menüs eines Übergangs: Ihr Wert ändert sich, ihr Platz nicht
    if (box) return { ...place, name: attr.name, value: attr.name === "data-anc" ? attr.value : null, tr: box.dataset.tr };
    const follow = moved && +attr.value === moved.from && /^data-(up|down)$/.test(attr.name);
    return { ...place, name: attr.name, value: follow ? String(moved.to) : attr.value, follow };
  }
  function restorePlace(place) {
    if (!place) return;
    const sameView = place.view === viewName();
    if (sameView && $(".list")) $(".list").scrollTop = place.scroll;
    if (!place.id && !place.name) return;
    if (!sameView && place.name !== "data-mode") return; // nur die Reiter gibt es in mehreren Ansichten
    const now = document.activeElement;
    if (now && !now.contains(root)) return; // inzwischen steht der Fokus woanders
    const el = findPlace(place);
    if (!el) return;
    el.focus({ preventScroll: true });
    if (place.follow) el.scrollIntoView({ block: "nearest" });
  }
  // dasselbe Element, sonst das nächstliegende, das man bedienen kann
  function findPlace({ id, name, value, tr }) {
    const usable = (el) => el && !el.disabled;
    const named = (v) => [...root.querySelectorAll(`[${name}]`)].find((el) => el.getAttribute(name) === v);
    let el;
    if (id) el = root.querySelector("#" + id);
    else if (tr != null) {
      const box = root.querySelector(`[data-tr="${tr}"]`);
      el = [...(box?.querySelectorAll(`[${name}]`) || [])].find((x) => value == null || x.getAttribute(name) === value) || box?.querySelector("select");
    } else el = named(value);
    if (usable(el)) return el;
    const inRow = [...(el?.closest(".trk, .lnk")?.querySelectorAll("button") || [])].find(usable);
    if (inRow) return inRow;
    for (let i = parseInt(value, 10) - 1; !id && i >= 0; i--) if (usable(named(String(i)))) return named(String(i));
    return [...root.querySelectorAll(".list button, .actions button, .tab")].find(usable);
  }
  function setBusy(msg) {
    state.busy = msg;
    render();
  }
  const $ = (s) => root.querySelector(s);
  const trackMeta = (t) =>
    `<img class="cov" src="${esc(t.image)}"><div class="meta"><div>${esc(t.name)}</div><div class="muted">${esc(t.artists.map((a) => a.name).join(", "))}</div></div>`;

  function learnSummary() {
    const s = profile.samples;
    if (!s.length) return "Noch nichts gelernt – die Übergänge folgen DJ-Regeln.";
    const own = s.filter((x) => x.own).length;
    return `${s.length} echte Übergänge gelernt (${own} aus deinen Playlists, ${s.length - own} aus anderen Mixen).`;
  }

  function renderSetup() {
    if (state.mode === "existing") return renderExisting();
    if (state.mode === "pending") return renderPending();
    root.innerHTML = modeTabs() + `
      <div>
        <label for="pmx-theme">Thema</label>
        <input type="text" id="pmx-theme" placeholder="z. B. Herbst, Sommerabend am See, Deep House" value="${esc(state.theme)}">
        <div class="hint">Damit werden passende Playlists und Songs gesucht.</div>
      </div>
      <div class="ac">
        <label for="pmx-search">Künstler oder Songs als Vorlage (optional)</label>
        <input type="text" id="pmx-search" placeholder="Namen tippen – Vorschläge erscheinen automatisch" autocomplete="off">
        <div class="drop" id="pmx-drop"></div>
        <div class="chips" id="pmx-chips"></div>
      </div>
      <div class="note">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:space-between">
          <b>Künstler-Vorschläge</b>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <select id="pmx-afilter" aria-label="Künstler-Vorschläge filtern" style="width:auto">
              ${[["all", "Alle passenden"], ["new", "Nur neue Künstler"], ["taste", "Aus meinem Geschmack"]].map(([v, l]) => `<option value="${v}" ${state.artistFilter === v ? "selected" : ""}>${l}</option>`).join("")}
            </select>
            <button class="btn sec" id="pmx-asugg">Vorschlagen</button>
          </div>
        </div>
        <div class="chips" id="pmx-asl"></div>
      </div>
      <div class="grid">
        <div><label for="pmx-name">Name der Playlist</label><input type="text" id="pmx-name" placeholder="z. B. Herbst Mix" value="${esc(state.name)}"></div>
        <div><label for="pmx-count">Anzahl Songs</label><input type="number" id="pmx-count" min="5" max="100" value="${state.count}"></div>
        <div><label for="pmx-maxart">Max. pro Künstler</label>
          <select id="pmx-maxart" title="Wie viele Songs desselben Künstlers höchstens vorkommen">
            ${[[1, "1"], [2, "2"], [3, "3"], [5, "5"], [8, "8"], [99, "egal"]].map(([v, l]) => `<option value="${v}" ${state.maxPerArtist === v ? "selected" : ""}>${l}</option>`).join("")}
          </select></div>
        <div><label for="pmx-energy">Energieverlauf</label>
          <select id="pmx-energy">
            <option value="rise" ${state.energyMode === "rise" ? "selected" : ""}>Aufbauend (DJ-Set)</option>
            <option value="steady" ${state.energyMode === "steady" ? "selected" : ""}>Gleichmäßig</option>
            <option value="free" ${state.energyMode === "free" ? "selected" : ""}>Nur beste Übergänge</option>
          </select></div>
        <div><label for="pmx-len">Übergangslänge</label>
          <select id="pmx-len">
            ${[["short", "Eher kurz"], ["balanced", "Ausgewogen"], ["long", "Eher länger"], ["xlong", "Möglichst lang"]].map(([v, l]) => `<option value="${v}" ${state.lenPref === v ? "selected" : ""}>${l}</option>`).join("")}
          </select></div>
        <div><label for="pmx-depth">Gründlichkeit</label>
          <select id="pmx-depth">
            ${[[5, "Schnell"], [20, "Gründlich"], [60, "Sehr gründlich"], [180, "Extrem gründlich (dauert)"]].map(([v, l]) => `<option value="${v}" ${state.depth === v ? "selected" : ""}>${l}</option>`).join("")}
          </select></div>
          <div><label for="pmx-bpm">Tempo (BPM)</label>
            <select id="pmx-bpm" title="Spotify mischt im Takt, wenn sich das Tempo um höchstens etwa 8 % unterscheidet">
              ${[["fit", "Im Takt, wenn es passt"], ["strict", "Möglichst alles im Takt"]].map(([v, l]) => `<option value="${v}" ${state.bpmMode === v ? "selected" : ""}>${l}</option>`).join("")}
            </select></div>
      </div>
      <div>
        <label for="pmx-ratio">Mischung: <span id="pmx-mixlbl"></span></label>
        <input type="range" id="pmx-ratio" min="0" max="100" step="10" value="${state.themeMix}" style="width:100%">
        <div class="hint">Links: Songs passend zu deinen Künstlern · Rechts: typische Songs zum Thema</div>
      </div>
      <div class="note learn">
        <div><b>Dein Mix-Stil</b><br><span class="muted">${esc(learnSummary())}</span></div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <label class="chk" for="pmx-public"><input type="checkbox" id="pmx-public"> auch öffentliche Mixe</label>
          <button class="btn sec" id="pmx-learn">Aus Mixen lernen</button>
        </div>
      </div>
      <div class="actions"><button class="btn" id="pmx-go">Vorschläge suchen</button></div>`;

    bindModeTabs();
    const saveFields = () => {
      state.theme = $("#pmx-theme").value;
      state.name = $("#pmx-name").value;
      state.count = clamp(parseInt($("#pmx-count").value, 10) || 30, 5, 100);
      state.energyMode = $("#pmx-energy").value;
      state.maxPerArtist = +$("#pmx-maxart").value || 3;
      state.themeMix = +$("#pmx-ratio").value;
      state.depth = +$("#pmx-depth").value;
      state.bpmMode = $("#pmx-bpm")?.value || state.bpmMode;
      state.lenPref = $("#pmx-len").value;
    };
    const mixLbl = () => {
      const v = +$("#pmx-ratio").value;
      $("#pmx-mixlbl").textContent = `${100 - v} % Künstler-Richtung · ${v} % typisch „${$("#pmx-theme").value.trim() || "Thema"}“`;
    };
    mixLbl();
    $("#pmx-ratio").addEventListener("input", mixLbl);
    $("#pmx-theme").addEventListener("input", mixLbl);

    const renderChips = () => {
      $("#pmx-chips").innerHTML = state.seeds
        .map((s, i) => `<span class="chip">${s.image ? `<img src="${esc(s.image)}">` : s.type === "artist" ? "🎤" : "🎵"}<span>${esc(s.name)}</span>${s.type === "artist" ? `<select class="want" data-want="${i}" title="Wie viele Songs von diesem Künstler">${[null, 3, 5, 8, 12, 20, ...(s.want && ![3, 5, 8, 12, 20].includes(s.want) ? [s.want] : [])].map((v) => `<option value="${v || ""}" ${(s.want || null) === v ? "selected" : ""}>${v ? v + " Songs" : "normal"}</option>`).join("")}</select>` : ""}<button data-rm="${i}" title="Entfernen">✕</button></span>`)
        .join("");
      root.querySelectorAll("[data-want]").forEach((sel) => sel.addEventListener("change", () => setTimeout(() => { state.seeds[+sel.dataset.want].want = sel.value ? +sel.value : null; renderChips(); }, 0)));
      root.querySelectorAll("[data-rm]").forEach((b) => b.addEventListener("click", () => setTimeout(() => { state.seeds.splice(+b.dataset.rm, 1); renderChips(); }, 0)));
    };
    renderChips();

    // Künstler-Vorschläge: anklicken = als Vorlage übernehmen
    const renderArtistSugg = () => {
      const box = $("#pmx-asl");
      if (!box) return;
      const list = state.artistSugg;
      box.innerHTML = !list ? `<span class="muted">Passend zu Thema und Vorlagen – auch Künstler, die du noch nicht kennst.</span>`
        : !list.length ? `<span class="muted">Keine Vorschläge gefunden – gib ein Thema oder Künstler ein.</span>`
        : list.map((c, i) => `<button class="chip achip" data-as="${i}" title="${esc([...c.why].join(" · "))}">${c.image ? `<img src="${esc(c.image)}">` : "🎤"}<span>${esc(c.name)}</span><span class="tag">${c.isKnown ? "kennst du" : "neu"}</span></button>`).join("");
      box.querySelectorAll("[data-as]").forEach((b) => b.addEventListener("click", () => setTimeout(() => {
        const [c] = state.artistSugg.splice(+b.dataset.as, 1);
        if (!state.seeds.some((x) => x.uri === c.uri)) state.seeds.push({ type: "artist", uri: c.uri, id: idOf(c.uri), name: c.name, sub: "Künstler", image: c.image });
        renderChips();
        renderArtistSugg();
      }, 0)));
    };
    renderArtistSugg();
    $("#pmx-asugg").addEventListener("click", async () => {
      saveFields();
      state.artistFilter = $("#pmx-afilter").value;
      const btn = $("#pmx-asugg");
      btn.disabled = true;
      btn.textContent = "Suche …";
      try { state.artistSugg = await suggestArtists(state.artistFilter); } catch (e) { console.error(e); notify("Keine Vorschläge möglich.", true); }
      btn.disabled = false;
      btn.textContent = "Vorschlagen";
      renderArtistSugg();
    });

    // Autovervollständigung
    const input = $("#pmx-search"), drop = $("#pmx-drop");
    let results = [], sel = 0, timer, reqId = 0;
    const syncList = bindSearchList(input, drop, (i) => choose(i));
    const showDrop = () => {
      const artists = results.filter((r) => r.type === "artist"), tracks = results.filter((r) => r.type === "track");
      const row = (r) => {
        const i = results.indexOf(r);
        return `<div class="res ${i === sel ? "sel" : ""}" data-i="${i}"><img class="cov ${r.type === "artist" ? "round" : ""}" alt="" src="${esc(r.image)}">
          <div class="meta"><div>${esc(r.name)}</div><div class="muted">${esc(r.sub)}</div></div></div>`;
      };
      drop.innerHTML = results.length
        ? (artists.length ? `<h4>Künstler</h4>${artists.map(row).join("")}` : "") + (tracks.length ? `<h4>Songs</h4>${tracks.map(row).join("")}` : "")
        : "";
      syncList(sel);
    };
    const closeDrop = () => { clearTimeout(timer); reqId++; results = []; showDrop(); };
    const choose = (i) => {
      const r = results[i];
      if (!r) return;
      if (!state.seeds.some((s) => s.uri === r.uri)) state.seeds.push(r);
      input.value = "";
      closeDrop();
      renderChips();
      input.focus();
    };
    input.addEventListener("input", () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) return closeDrop();
      timer = setTimeout(async () => {
        const my = ++reqId;
        const r = await safe(() => search(q, 15));
        if (my !== reqId || !r) return;
        results = [
          ...r.artists.slice(0, 5),
          ...r.tracks.slice(0, 5).map((t) => ({ type: "track", uri: t.uri, id: t.id, name: t.name, sub: t.artists.map((a) => a.name).join(", "), artists: t.artists, image: t.image })),
        ];
        sel = 0;
        showDrop();
      }, 220);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") return closeDrop();
      if (!results.length) return;
      if (e.key === "ArrowDown") { sel = (sel + 1) % results.length; showDrop(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { sel = (sel - 1 + results.length) % results.length; showDrop(); e.preventDefault(); }
      else if (e.key === "Enter") { choose(sel); e.preventDefault(); }
    });
    input.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== input) closeDrop(); }, 150));

    $("#pmx-learn").addEventListener("click", async () => {
      saveFields();
      const pub = $("#pmx-public").checked;
      setBusy("Suche gemixte Playlists …");
      try {
        const prev = profile;
        const pr = await learn(pub, (m) => { state.busy = m; render(); });
        if (pr === prev && prev.samples.length) {
          notify(`Keine Übergänge gefunden – gespeichertes Profil (${prev.samples.length}) wurde behalten.`);
        } else {
          notify(pr.samples.length ? `${pr.samples.length} Übergänge gelernt.` : "Keine eigenen Mix-Übergänge gefunden.");
        }
      } catch (e) {
        console.error(e);
        notify("Lernen fehlgeschlagen: " + e.message, true);
      }
      setBusy("");
    });

    $("#pmx-go").addEventListener("click", async () => {
      saveFields();
      if (!state.theme.trim() && !state.seeds.length) return notify("Bitte ein Thema oder mindestens einen Künstler/Song angeben.", true);
      setBusy("Suche passende Songs …");
      try {
        state.rejected = new Set();
        const sorted = await collectCandidates();
        const seedTracks = state.seeds
          .filter((s) => s.type === "track")
          .map((s) => ({ track: seedTrackToTrack(s), score: 99, reasons: new Set(["Deine Vorlage"]), accepted: true }));
        const { picked, rest, short } = pickDiverse(sorted, Math.max(0, state.count - seedTracks.length), seedTracks, state.maxPerArtist, artistWishes());
        if (short.length) notify("Weniger Songs gefunden als gewünscht: " + short.map((x) => `${state.seeds.find((y) => y.name.toLowerCase() === x.name)?.name || x.name} (${x.got} von ${x.want})`).join(", "));
        state.candidates = [...seedTracks, ...picked.map((c) => ({ ...c, accepted: true }))];
        state.pool = rest;
        if (!picked.length) notify("Keine Vorschläge gefunden – versuch ein anderes Thema.", true);
        else state.step = "review";
      } catch (e) {
        console.error(e);
        notify("Fehler beim Suchen: " + e.message, true);
      }
      setBusy("");
    });
  }

  function renderReview() {
    const acc = state.candidates.filter((c) => c.accepted).length;
    const y = $(".list")?.scrollTop || 0;
    root.innerHTML = `
      <div class="note">▶ reinhören · ✓ behalten · ✕ rauswerfen. Mit „Abgelehnte ersetzen“ kommen neue Vorschläge.</div>
      <div class="list">${state.candidates
        .map((c, i) => `<div class="trk ${c.accepted ? "" : "off"}">
            <button class="ib" data-play="${i}" title="Anhören">▶</button>
            ${trackMeta(c.track)}
            <div class="side" style="max-width:34%">${[...c.reasons].slice(0, 2).map((r) => `<span class="tag">${esc(r)}</span>`).join("")}</div>
            <button class="ib ${c.accepted ? "yes" : ""}" data-yes="${i}" title="Behalten">✓</button>
            <button class="ib ${c.accepted ? "" : "no"}" data-no="${i}" title="Ablehnen">✕</button>
          </div>`)
        .join("")}</div>
      <div class="actions">
        <button class="btn sec" id="pmx-back">Zurück</button>
        <button class="btn sec" id="pmx-more" ${state.pool.length ? "" : "disabled"}>Abgelehnte ersetzen</button>
        <button class="btn" id="pmx-mix" ${acc >= 2 ? "" : "disabled"}>Weiter zum Mix (${acc})</button>
      </div>`;

    $(".list").scrollTop = y;
    const keepScroll = (fn) => fn;
    root.querySelectorAll("[data-play]").forEach((b) => b.addEventListener("click", () => playUri(state.candidates[+b.dataset.play].track.uri)));
    root.querySelectorAll("[data-yes]").forEach((b) => b.addEventListener("click", keepScroll(() => { state.candidates[+b.dataset.yes].accepted = true; render(); })));
    root.querySelectorAll("[data-no]").forEach((b) => b.addEventListener("click", keepScroll(() => { state.candidates[+b.dataset.no].accepted = false; render(); })));
    $("#pmx-back").addEventListener("click", () => { state.step = "setup"; render(); });
    $("#pmx-more").addEventListener("click", () => {
      const rejected = state.candidates.filter((c) => !c.accepted);
      rejected.forEach((c) => state.rejected.add(c.track.uri));
      const kept = state.candidates.filter((c) => c.accepted);
      const { picked, rest } = pickDiverse(state.pool.filter((c) => !state.rejected.has(c.track.uri)), rejected.length, kept, state.maxPerArtist, artistWishes());
      state.candidates = [...kept, ...picked.map((c) => ({ ...c, accepted: true }))];
      state.pool = rest;
      if (!picked.length) notify("Keine weiteren Vorschläge – ergänze Thema oder Vorlagen.");
      render();
    });
    $("#pmx-mix").addEventListener("click", async () => {
      const tracks = state.candidates.filter((c) => c.accepted).map((c) => c.track);
      setBusy("Lade Audio-Merkmale …");
      try {
        let d = 0;
        await pool(tracks, 6, async (t) => { await features(t); state.busy = `Lade Audio-Merkmale … ${++d}/${tracks.length}`; render(); });
        await analyzeTracks(tracks, (k, n) => { state.busy = `Analysiere Beats, Gesang und Wellenformen … ${k}/${n}`; render(); });
        const missing = tracks.filter((t) => !t.ana?.ok).length;
        state.ordered = await optimizeMix(tracks, state.depth, (m) => { state.busy = m; render(); });
        await planAll((k, n) => { state.busy = `Feinabstimmung der Übergänge … ${k}/${n}`; render(); });
        state.missing = missing;
        state.step = "mix";
      } catch (e) {
        console.error(e);
        notify("Fehler bei der Analyse: " + e.message, true);
      }
      setBusy("");
    });
  }

  const qColor = (q) => (q >= 75 ? "#1db954" : q >= 50 ? "#e8b430" : "#e2554f");

  function transitionInfo(p, a, b) {
    if (p.kept)
      return `<div>🔗 <b>Übergang bleibt wie bisher</b>${p.orig ? ` · eigener Übergang (${esc(presetName(p.orig.preset?.id))}, ${(p.orig.overlap?.durationMs / 1000 || 0).toFixed(1)} s)` : " · Spotify-Standard"}</div>`;
    const c = p.cand;
    const tr = compose(p);
    if (!tr) return `<div class="muted">Spotify kann diese zwei Songs nicht mixen – hier gibt es keinen Übergang.</div>`;
    const o = tr.overlap;
    const notes = [];
    if (c) {
      notes.push(c.both < 0.5 && c.vo < 0.15 ? "✓ kein Gesang übereinander" : c.both < 2 ? `Gesang überlagert kaum (${c.both.toFixed(1)} s)` : `⚠ Gesang überlagert ${c.both.toFixed(1)} s`);
      if (c.cutA > 0.4) notes.push("⚠ Satz im alten Song wird abgeschnitten");
      if (c.midSentenceB > 0.4) notes.push("⚠ neuer Song setzt im Satz ein");
      if (c.crowd > 0.5) notes.push("✓ an Punkten, die echte Nutzer für diese Songs wählen");
      if (c.bass > 0.45) notes.push("Bässe überlagern sich – Vorlage mit Bass-Wechsel");
      if (p.special) notes.unshift(p.special);
      if (p.vol) notes.push(`♪ Lautstärke folgt dem Gesang (${p.vol.count}×): wer allein singt, wird kurz lauter`);
      if (LOOP_DEF[p.loopStyle]?.note) notes.push(LOOP_DEF[p.loopStyle].note);
      else if (LOOP_DEF[p.loopStyle]) notes.push("Loop: ein Stück des alten Songs läuft weiter");
      if (c.dropHit && p.presetId !== 13) notes.push("✓ neuer Song setzt im Drop ein");
      if (p.loopStyle === 5) notes.push("Loop-Rolle baut Spannung vor dem Einsatz auf");
      if (p.fxId) notes.push(`${FX[p.fxId] || "Effekt"} am Ende des alten Songs`);
    } else notes.push("Keine Analyse-Daten – Spotifys Standardpunkte");
    const fa = a.ana, fb = b.ana;
    const keyTxt = fa?.cam && fb?.cam ? `${fa.cam.label} → ${fb.cam.label}` : "";
    const bpmTxt = fa?.bpm && fb?.bpm ? `${Math.round(fa.bpm)} → ${Math.round(fb.bpm)} BPM${p.beat ? "" : " · ohne Beatmatch"}` : "";
    const ids = Object.keys(PRESETS).map(Number);
    if (!ids.includes(p.presetId)) ids.push(p.presetId);
    const lenOpts = p.beat ? [4, 8, 16, 32] : [2, 3, 4, 6, 8];
    const curLen = c ? c.bars : null;
    const ancSel = (side, S, cur, auto) => {
      const L = anchorOptions(S, side, p.beat);
      if (cur && !L.some((x) => x.t === cur.t && x.end === cur.end)) L.push({ label: fmtTime(cur.t), ...cur });
      return L.length ? `<select data-anc="${side}" title="${side === "out" ? "Festpunkt im alten Lied: Hier steigt der Übergang aus" : "Festpunkt im neuen Lied: Hier steigt der Übergang ein"}"><option value="">${auto}</option>${L.map((x) => `<option value="${x.t}|${x.end}" ${cur && x.t === cur.t && x.end === cur.end ? "selected" : ""}>${esc((side === "out" ? "Aus: " : "Ein: ") + x.label)}</option>`).join("")}</select>` : "";
    };
    return `<div class="ctl">
        <select data-preset="${esc(String(ids.indexOf(p.presetId)))}" data-i>${ids.map((id) => `<option value="${id}" ${id === p.presetId ? "selected" : ""}>${esc(presetName(id))}</option>`).join("")}</select>
        <select data-len>${lenOpts.map((v) => `<option value="${v}" ${v === curLen ? "selected" : ""}>${v} ${p.beat ? "Takte" : "Sek."}</option>`).join("")}</select>
        <select data-fx>${Object.entries(FX).map(([v, l]) => `<option value="${v}" ${+v === p.fxId ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
        ${p.beat ? `<select data-loop>${Object.entries(LOOPS).map(([v, l]) => `<option value="${v}" ${+v === p.loopStyle ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>` : ""}
        ${c ? ancSel("out", fa, p.ancA, "Ausstieg: frei") + ancSel("in", fb, p.ancB, "Einstieg: frei") : ""}
        ${p.learned ? `<span class="tag">gelernt</span>` : ""}${p.ancAuto ? `<span class="tag">Festpunkt automatisch</span>` : p.userPreset || p.userFx || p.ancA || p.ancB ? `<span class="tag">von dir</span>` : ""}
        <span class="muted">Qualität ${p.quality}/100</span>
      </div>
      <div>Ab <b>${fmtTime(o.startAMs / 1000)}</b> im alten Song · ${(o.durationMs / 1000).toFixed(1)} s · neuer Song ab <b>${fmtTime(o.startBMs / 1000)}</b>${keyTxt ? " · " + esc(keyTxt) : ""}${bpmTxt ? " · " + esc(bpmTxt) : ""}</div>
      <div class="muted">${esc(notes.join(" · "))}</div>`;
  }

  function renderMix() {
    const scored = state.plan.filter((p) => !p.kept);
    const avg = scored.length ? Math.round(scored.reduce((s, p) => s + p.quality, 0) / scored.length) : 0;
    const clean = scored.filter((p) => p.cand && p.cand.both < 0.5 && p.cand.vo < 0.15).length;
    const inplace = state.mode === "existing" && state.src && state.target !== "copy";
    let html = `<div class="note">Reihenfolge und Übergänge nach Gesang, Takt, Phrasen, Bass, Tonart und Energie optimiert ·
      Ø Qualität <b>${avg}/100</b> · ${clean}/${scored.length} neue Übergänge ohne Gesang übereinander${scored.length < state.plan.length ? ` · ${state.plan.length - scored.length} behalten` : ""}.
      ${state.missing ? `<br>⚠ Für ${state.missing} Song(s) hat Spotify keine Detail-Analyse – dort gelten einfachere Regeln.` : ""}</div><div class="list">`;
    state.ordered.forEach((t, i) => {
      const A = t.ana;
      html += `<div class="trk">
        <span class="muted" style="width:20px;text-align:right;flex:none">${i + 1}</span>
        ${trackMeta(t)}
        ${state.src?.keepPos?.has(t.uid) ? `<span title="Platz behalten">📌</span>` : ""}
        <div class="side">${A?.bpm ? Math.round(A.bpm) + " BPM" : "– BPM"} · ${A?.cam ? A.cam.label : "–"}<br>
          Energie <span class="bar"><i style="width:${Math.round((t.feat?.energy ?? 0.5) * 100)}%"></i></span></div>
        <button class="ib" data-up="${i}" ${i === 0 ? "disabled" : ""} title="Nach oben">↑</button>
        <button class="ib" data-down="${i}" ${i === state.ordered.length - 1 ? "disabled" : ""} title="Nach unten">↓</button>
      </div>`;
      const p = state.plan[i];
      if (p) html += `<div class="tr" data-tr="${i}" style="--q:${p.kept ? "var(--spice-subtext)" : qColor(p.quality)}">${transitionInfo(p, t, state.ordered[i + 1])}</div>`;
    });
    html += `</div>
      <div class="actions">
        <button class="btn sec" id="pmx-back">Zurück</button>
        <button class="btn sec" id="pmx-reopt">Nochmal optimieren</button>
        <button class="btn sec" id="pmx-anc" title="Wählt je Übergang einen markanten Punkt (Drop, Refrain, Gesangsgrenze), wenn er dadurch nicht schlechter wird – und wechselt dabei ab">Festpunkte automatisch</button>
        ${inplace ? `<div class="muted" style="align-self:center">Die bisherige Reihenfolge wird gesichert und lässt sich wiederherstellen.</div>` : ""}
        <button class="btn" id="pmx-create">${inplace ? "Änderungen in „" + esc(state.src.name) + "“ übernehmen" : "Playlist mit Mix erstellen"}</button>
      </div>`;
    const y = $(".list")?.scrollTop || 0;
    root.innerHTML = html;
    $(".list").scrollTop = y;

    const replan = async (i, overrides) => {
      state.plan[i] = await planAt(i, overrides);
      render();
    };
    const move = async (i, d) => {
      const o = state.ordered;
      [o[i], o[i + d]] = [o[i + d], o[i]];
      const lo = Math.max(0, Math.min(i, i + d) - 1), hi = Math.min(o.length - 2, Math.max(i, i + d));
      for (let k = lo; k <= hi; k++) state.plan[k] = await planAt(k);
      movedSong = { from: i, to: i + d };
      render();
    };
    root.querySelectorAll("[data-up]").forEach((b) => b.addEventListener("click", () => move(+b.dataset.up, -1)));
    root.querySelectorAll("[data-down]").forEach((b) => b.addEventListener("click", () => move(+b.dataset.down, 1)));
    root.querySelectorAll(".tr[data-tr]").forEach((box) => {
      const i = +box.dataset.tr;
      const p = state.plan[i];
      box.querySelector("select[data-preset]")?.addEventListener("change", async (e) => {
        p.presetId = +e.target.value;
        if (p.presetObj?.id !== p.presetId) p.presetObj = null;
        p.userPreset = true;
        await applyPreset(p, state.ordered[i]?.ana, state.ordered[i + 1]?.ana);
        render();
      });
      const keep = () => ({ presetId: p.userPreset ? p.presetId : undefined, fxId: p.userFx ? p.fxId : undefined, loopStyle: p.userFx ? p.loopStyle : undefined, ancA: p.ancA, ancB: p.ancB });
      box.querySelectorAll("select[data-anc]").forEach((sel) => sel.addEventListener("change", (e) => {
        const [t, end] = e.target.value.split("|").map(Number), anc = e.target.value ? { t, end } : undefined;
        replan(i, { ...keep(), [sel.dataset.anc === "out" ? "ancA" : "ancB"]: anc }); // Länge und Stelle sucht der Planer um den Festpunkt neu
      }));
      box.querySelector("select[data-len]")?.addEventListener("change", (e) => replan(i, { ...keep(), bars: +e.target.value }));
      box.querySelector("select[data-fx]")?.addEventListener("change", (e) => { p.fxId = +e.target.value; p.userFx = true; render(); });
      box.querySelector("select[data-loop]")?.addEventListener("change", (e) =>
        replan(i, { ...keep(), bars: p.cand?.bars, loopStyle: +e.target.value, fxId: p.fxId })
      );
    });
    $("#pmx-back").addEventListener("click", () => { state.step = state.mode === "existing" ? "setup" : "review"; render(); });
    $("#pmx-anc").addEventListener("click", async () => {
      setBusy("Suche markante Festpunkte …");
      try {
        const n = await autoAnchors((k, m) => { state.busy = `Suche markante Festpunkte … ${k}/${m}`; render(); });
        Spicetify.showNotification(n ? `${n} Übergänge halten sich jetzt an einem markanten Punkt fest.` : "Kein Festpunkt war besser als die freie Planung.");
      } catch (e) { console.warn("[PlaylistMixer] Festpunkte", e); }
      state.busy = ""; render();
    });
    $("#pmx-reopt").addEventListener("click", async () => {
      setBusy("Suche eine bessere Reihenfolge …");
      try {
        const ex = state.mode === "existing" && state.src;
        const wt = ex ? workingTracks() : null;
        state.ordered = !ex
          ? await optimizeMix(state.ordered, state.depth, (m) => { state.busy = m; render(); })
          : state.target === "keep"
            ? keepOrder(wt)
            : await optimizeMix(wt, state.depth, (m) => { state.busy = m; render(); }, sourceConstraints(wt));
        await planAll((k, n) => { state.busy = `Feinabstimmung der Übergänge … ${k}/${n}`; render(); });
      } catch (e) {
        console.error(e);
        notify("Fehler: " + e.message, true);
      }
      setBusy("");
    });
    $("#pmx-create").addEventListener("click", async () => {
      const name = state.name.trim() || `${state.theme.trim() || "Mein"} Mix`;
      setBusy(inplace ? "Sortiere die Playlist um …" : "Erstelle Playlist …");
      try {
        const r = inplace
          ? await applyToExisting((m) => { state.busy = m; render(); })
          : await createMixedPlaylist(name, (m) => { state.busy = m; render(); });
        if (r.backupPartial) {
          notify(`„${state.src.name}“ neu sortiert – ${r.ok} Übergänge gesetzt. Speicher voll: Neu hinzugefügte Songs werden beim Wiederherstellen nicht automatisch entfernt.`, true);
        } else {
          notify(inplace
            ? `„${state.src.name}“ neu sortiert – ${r.ok} Übergänge gesetzt${r.kept ? `, ${r.kept} behalten` : ""}${r.skipped ? `, ${r.skipped} übersprungen` : ""}.`
            : `„${name}“ erstellt – ${r.ok} Übergänge gesetzt${r.skipped ? `, ${r.skipped} übersprungen` : ""}.`);
        }
        if (inplace) state.src = null;
        closeModal();
        P.History.push(`/playlist/${idOf(r.pl)}`);
        root = null;
        state.busy = "";
        state.step = "setup";
        return;
      } catch (e) {
        console.error(e);
        notify("Playlist konnte nicht erstellt werden: " + e.message, true);
      }
      setBusy("");
    });
  }

