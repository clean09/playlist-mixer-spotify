  // ---------------------------------------------------------------------------
  // In Spotifys Mix-Ansicht: "Alle Übergänge verbessern" + ✨ an jedem Übergang
  // ---------------------------------------------------------------------------
  const mixBusy = new Set();
  async function quickImproveAll(uri, onProgress) {
    await loadSource(uri);
    const tracks = state.src.items;
    let d = 0;
    await pool(tracks, 6, async (t) => { await features(t); onProgress?.(`Analysiere … ${++d}/${tracks.length}`); });
    await analyzeTracks(tracks, (k, n) => onProgress?.(`Analysiere … ${k}/${n}`));
    state.ordered = keepOrder(tracks);
    await planAll((k, n) => onProgress?.(`Berechne Übergänge … ${k}/${n}`));
    const prevTarget = state.target;
    state.target = "keep";
    try {
      return await applyToExisting((m) => onProgress?.(m.replace("Schreibe Übergänge … ", "Speichere ")));
    } finally {
      state.target = prevTarget;
    }
  }

  // Index des ersten Songs eines Übergangs aus seiner Position in der Songliste
  function pairIndexFor(el) {
    const grid = el.closest('[role="grid"]');
    if (!grid) return null;
    const box = el.getBoundingClientRect();
    const cy = box.top + box.height / 2;
    let best = null, bd = Infinity;
    grid.querySelectorAll('[role="row"][aria-rowindex]').forEach((r) => {
      const idx = +r.getAttribute("aria-rowindex");
      if (idx < 2) return; // Kopfzeile
      const d = Math.abs(r.getBoundingClientRect().bottom - cy);
      if (d < bd) { bd = d; best = idx - 2; }
    });
    return best;
  }

  function injectMixUI() {
    const uri = playlistFromPath();
    if (!uri || !state.ownLists?.some((l) => l.uri === uri)) return;
    // 1) neben Spotifys "Mixen"-Button
    const mixBtn = [...document.querySelectorAll("main button")].find((b) => b.getAttribute("aria-label") === "Mixen");
    if (mixBtn && !mixBtn.parentElement.parentElement.querySelector(".pmx-mixall")) {
      const tpl = [...mixBtn.parentElement.parentElement.querySelectorAll("button")].find((b) => b !== mixBtn) || mixBtn;
      const b = document.createElement("button");
      b.className = tpl.className + " pmx-mixall";
      b.title = "Ersetzt Spotifys automatische Übergänge durch die des Playlist Mixers (deine eigenen bleiben, Reihenfolge bleibt)";
      b.innerHTML = `<span class="pmx-mixall-ic">${MIXER_ICON}</span><span class="pmx-mixall-txt">Mit Mixer verbessern</span>`;
      b.addEventListener("click", async () => {
        const u = playlistFromPath();
        if (!u || mixBusy.has(u)) return;
        mixBusy.add(u);
        const txt = b.querySelector(".pmx-mixall-txt");
        b.disabled = true;
        try {
          const r = await quickImproveAll(u, (m) => (txt.textContent = m));
          notify(`${r.ok} Übergänge verbessert${r.kept ? `, ${r.kept} eigene behalten` : ""}${r.skipped ? `, ${r.skipped} übersprungen` : ""}.`);
        } catch (e) {
          console.error(e);
          notify("Verbessern fehlgeschlagen: " + e.message, true);
        }
        txt.textContent = "Mit Mixer verbessern";
        b.disabled = false;
        mixBusy.delete(u);
      });
      mixBtn.parentElement.insertAdjacentElement("afterend", b);
    }
    // 2) ✨ an jedem Übergang in der Songliste
    document.querySelectorAll('main button[aria-label="Übergang abspielen"]').forEach((play) => {
      if (play.parentElement.querySelector(".pmx-tr-btn")) return;
      const b = document.createElement("button");
      b.className = "pmx-tr-btn";
      b.title = "Diesen Übergang mit dem Playlist Mixer berechnen (nochmal klicken = andere Variante)";
      b.textContent = "✨";
      b.addEventListener("click", async (e) => {
        e.stopPropagation();
        const u = playlistFromPath();
        const i = pairIndexFor(b);
        if (!u || i == null) return notify("Übergang nicht gefunden.", true);
        // Die Zeilennummer zählt auch lokale Dateien und Episoden. Erst das Paar wählen, dann filtern.
        const items = await playlistItems(u);
        const [a, c] = itemsToTracks(items.slice(i, i + 2));
        if (!a || !c) return notify("Übergang nicht gefunden.", true);
        const key = `${u}|${a.uid}`;
        (state.trImprove ||= {})[key] = (state.trImprove[key] || 0) + 1;
        b.textContent = "…";
        try {
          // ist schon ein Mixer-Übergang gesetzt, gleich eine andere Variante probieren
          const cur = a.hasAttr ? await safe(() => MIX.getCustomTransitionForTrackPair(u, a.uri, c.uri, { trackAUid: a.uid, trackBUid: c.uid })) : null;
          const txt = await improveTransition(u, a, c, state.trImprove[key] - (cur ? 0 : 1));
          notify(`„${a.name}“ → „${c.name}“: ${txt}`);
        } catch (err) {
          console.error(err);
          notify("Übergang konnte nicht berechnet werden: " + err.message, true);
        }
        b.textContent = "✨";
      });
      play.insertAdjacentElement("afterend", b);
    });
  }

  // ---------------------------------------------------------------------------
  // Oberfläche: Reiter, bestehende Playlist, neue Songs
  // ---------------------------------------------------------------------------
  function modeTabs() {
    const pend = (store("pending") || []).length;
    return `<div class="tabs">
      <button class="tab ${state.mode === "new" ? "on" : ""}" data-mode="new">Neue Playlist</button>
      <button class="tab ${state.mode === "existing" ? "on" : ""}" data-mode="existing">Bestehende Playlist</button>
      <button class="tab ${state.mode === "pending" ? "on" : ""}" data-mode="pending">Neue Songs${pend ? ` <span class="badge">${pend}</span>` : ""}</button>
    </div>`;
  }
  function bindModeTabs() {
    root.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
      state.mode = b.dataset.mode;
      if (state.mode === "existing") state.ownLists = null; // Liste neu laden (neue Playlists sollen sofort auftauchen)
      render();
    }));
  }

  // kleine Song-Suche mit Vorschlägen beim Tippen
  function bindTrackSearch(input, drop, onPick) {
    let results = [], sel = 0, timer, req = 0;
    const show = () => {
      drop.innerHTML = results
        .map((t, i) => `<div class="res ${i === sel ? "sel" : ""}" data-i="${i}"><img class="cov" src="${esc(t.image)}"><div class="meta"><div>${esc(t.name)}</div><div class="muted">${esc(t.artists.map((a) => a.name).join(", "))}</div></div></div>`)
        .join("");
      drop.querySelectorAll(".res").forEach((el) => el.addEventListener("mousedown", (e) => { e.preventDefault(); const i = +el.dataset.i; setTimeout(() => pick(i), 0); }));
    };
    const pick = (i) => { const t = results[i]; if (!t) return; results = []; input.value = ""; show(); onPick(t); };
    input.addEventListener("input", () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) { results = []; return show(); }
      timer = setTimeout(async () => {
        const my = ++req;
        const r = await safe(() => search(q, 12));
        if (my !== req || !r) return;
        results = r.tracks.slice(0, 7);
        sel = 0;
        show();
      }, 220);
    });
    input.addEventListener("keydown", (e) => {
      if (!results.length) return;
      if (e.key === "ArrowDown") { sel = (sel + 1) % results.length; show(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { sel = (sel - 1 + results.length) % results.length; show(); e.preventDefault(); }
      else if (e.key === "Enter") { pick(sel); e.preventDefault(); }
      else if (e.key === "Escape") { results = []; show(); }
    });
    input.addEventListener("blur", () => setTimeout(() => { results = []; show(); }, 150));
  }

  function renderExisting() {
    const src = state.src;
    const lists = state.ownLists;
    const backup = src && (store("backups") || {})[src.uri];
    const watch = src && (store("watches") || {})[src.uri];
    let html = modeTabs() + `<div>
        <label for="pmx-pl">Playlist</label>
        <select id="pmx-pl"><option value="">${lists ? "– auswählen –" : "Lade deine Playlists …"}</option>
          ${(lists || []).map((l) => `<option value="${esc(l.uri)}" ${src?.uri === l.uri ? "selected" : ""}>${esc(l.name)} (${l.n ?? "?"})</option>`).join("")}
          ${src && lists && !lists.some((l) => l.uri === src.uri) ? `<option value="${esc(src.uri)}" selected>${esc(src.name)} (nicht deine – wird als Kopie gespeichert)</option>` : ""}
        </select>
      </div>`;
    if (src) {
      const cnt = { yours: 0, ours: 0, broken: 0, auto: 0 };
      src.items.slice(0, -1).forEach((t) => cnt[t.customState || "auto"]++);
      const stateTxt = { yours: "dein eigener Übergang", ours: "Übergang von der Erweiterung", broken: "⚠ Übergang passt nicht mehr (Spotify spielt Automatik)", auto: "" };
      html += `<div class="note">📌 Song bleibt auf seinem Platz · 🔗 die zwei Songs bleiben zusammen, ihr Übergang bleibt · ✕ Song entfernen.<br>
          Übergänge jetzt: ${cnt.yours} von dir · ${cnt.ours} von der Erweiterung · ${cnt.broken + cnt.auto} automatisch/kaputt.
          ${src.skipped ? `<br>${src.skipped} Einträge (Podcasts, lokale Dateien oder mehr als 150 Songs) bleiben unverändert.` : ""}</div>
        <div class="list">${src.items
          .map((t, i) => {
            const pin = src.keepPos.has(t.uid), link = src.keepLink.has(t.uid), rm = src.removed.has(t.uid);
            const row = `<div class="trk ${rm ? "rm" : ""}">
              <span class="muted" style="width:22px;text-align:right;flex:none">${i + 1}</span>
              ${trackMeta(t)}
              <button class="ib ${pin ? "yes" : ""}" data-pin="${i}" title="Platz behalten" ${rm ? "disabled" : ""}>📌</button>
              <button class="ib ${src.confirmRm === t.uid ? "no wide" : ""}" data-rm="${i}" title="Aus der Playlist entfernen">${src.confirmRm === t.uid ? "Entfernen?" : "✕"}</button>
            </div>`;
            const between = i < src.items.length - 1
              ? `<div class="lnk"><button class="lb ${link ? "on" : ""}" data-link="${i}" title="Diese zwei Songs zusammen lassen">🔗 ${link ? "bleibt zusammen" : ""}</button><button class="lb" data-improve="${i}" title="Nur diesen Übergang neu berechnen (mehrmals = andere Variante)">✨ verbessern</button><span class="muted">${esc(stateTxt[t.customState || "auto"])}</span></div>`
              : "";
            return row + between;
          })
          .join("")}</div>
        <div class="ac">
          <label for="pmx-addsearch">Song hinzufügen</label>
          <input type="text" id="pmx-addsearch" placeholder="Song oder Künstler eingeben – Vorschläge erscheinen beim Tippen" autocomplete="off">
          <div class="drop" id="pmx-adddrop"></div>
          <div class="hint">Der Song wird sofort an der Stelle mit den besten Übergängen eingefügt – der Rest der Playlist bleibt, wie er ist.</div>
        </div>
        <div class="actions" style="justify-content:flex-start;align-items:center">
          <select id="pmx-suggmode" aria-label="Art der Song-Vorschläge" style="width:auto">${Object.entries(SUGG_MODES).map(([v, l]) => `<option value="${v}" ${state.suggMode === v ? "selected" : ""}>${l}</option>`).join("")}</select>
          <button class="btn sec" id="pmx-songsugg">${state.songSugg ? "Andere Vorschläge" : "Passende Songs vorschlagen"}</button>
        </div>
        ${state.songSugg ? `<div class="list" style="max-height:30vh">${state.songSugg.map((c, i) => `<div class="trk"><button class="ib" data-play-sugg="${i}" aria-label="Anhören" title="Anhören">▶</button>${trackMeta(c.track)}<div class="side" style="max-width:30%">${[...c.reasons].slice(0, 1).map((r) => `<span class="tag">${esc(r)}</span>`).join("")}</div><button class="ib yes" data-addsugg="${i}" title="An der besten Stelle einfügen">+</button></div>`).join("") || `<div class="muted">Keine Vorschläge gefunden.</div>`}</div>` : ""}
        <div class="grid">
          <div><label for="pmx-target">Ergebnis</label>
            <select id="pmx-target">
              ${!lists || lists.some((l) => l.uri === src.uri) ? `<option value="keep" ${state.target === "keep" ? "selected" : ""}>Reihenfolge behalten – nur Übergänge verbessern</option>
              <option value="inplace" ${state.target === "inplace" ? "selected" : ""}>Neu sortieren und mixen</option>` : ""}
              <option value="copy" ${state.target === "copy" ? "selected" : ""}>Neu sortiert als neue Playlist</option>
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
          <div><label for="pmx-watch">Neue Songs der Künstler</label>
            <select id="pmx-watch">
              <option value="off" ${!watch ? "selected" : ""}>Nicht beobachten</option>
              <option value="ask" ${watch?.mode === "ask" ? "selected" : ""}>Vorschlagen (mit Bestätigung)</option>
              <option value="auto" ${watch?.mode === "auto" ? "selected" : ""}>Automatisch hinzufügen</option>
            </select></div>
        </div>
        <div class="actions">
          ${backup ? `<button class="btn sec" id="pmx-restore" title="Stand vom ${esc(new Date(backup.at).toLocaleString())}">Vorherigen Stand wiederherstellen</button>` : ""}
          <button class="btn" id="pmx-remix" ${workingTracks().length >= 2 ? "" : "disabled"}>${state.target === "keep" ? "Übergänge verbessern" : "Neu sortieren & mixen"}</button>
        </div>`;
    }
    const y = $(".list")?.scrollTop || 0;
    root.innerHTML = html;
    if ($(".list")) $(".list").scrollTop = y;
    bindModeTabs();

    if (!lists) safe(async () => { state.ownLists = await ownPlaylists(); render(); });
    const saveOpts = () => {
      if (!$("#pmx-energy")) return;
      state.energyMode = $("#pmx-energy").value;
      state.lenPref = $("#pmx-len").value;
      state.depth = +$("#pmx-depth").value;
      state.bpmMode = $("#pmx-bpm")?.value || state.bpmMode;
      state.target = $("#pmx-target").value;
    };
    $("#pmx-pl").addEventListener("change", async (e) => {
      const uri = e.target.value;
      if (!uri) return;
      saveOpts();
      setBusy("Lade Playlist und prüfe die vorhandenen Übergänge …");
      try { await loadSource(uri); } catch (err) { console.error(err); notify("Playlist konnte nicht geladen werden.", true); }
      setBusy("");
    });
    if (!src) return;
    const toggle = (set, u) => (set.has(u) ? set.delete(u) : set.add(u));
    root.querySelectorAll("[data-pin]").forEach((b) => b.addEventListener("click", () => { saveOpts(); toggle(src.keepPos, src.items[+b.dataset.pin].uid); render(); }));
    root.querySelectorAll("[data-link]").forEach((b) => b.addEventListener("click", () => { saveOpts(); toggle(src.keepLink, src.items[+b.dataset.link].uid); render(); }));
    root.querySelectorAll("[data-rm]").forEach((b) => b.addEventListener("click", async () => {
      saveOpts();
      const t = src.items[+b.dataset.rm];
      if (src.confirmRm !== t.uid) { src.confirmRm = t.uid; return render(); } // erst nachfragen
      src.confirmRm = null;
      if (!state.ownLists?.some((l) => l.uri === src.uri)) return notify("Das ist nicht deine Playlist – hier kann nichts entfernt werden.", true);
      setBusy(`Entferne „${t.name}“ und passe den Übergang an …`);
      try {
        const keep = { keepPos: src.keepPos, keepLink: src.keepLink, improveN: src.improveN };
        await removeTrackSmart(src.uri, t);
        await loadSource(src.uri);
        Object.assign(state.src, keep);
        notify(`„${t.name}“ entfernt.`);
      } catch (e) { console.error(e); notify("Entfernen fehlgeschlagen: " + e.message, true); }
      setBusy("");
    }));
    root.querySelectorAll("[data-improve]").forEach((b) => b.addEventListener("click", async () => {
      saveOpts();
      const i = +b.dataset.improve;
      src.improveN = src.improveN || {};
      const n = (src.improveN[i] = (src.improveN[i] || 0) + 1);
      setBusy(`Verbessere den Übergang „${src.items[i].name}“ → „${src.items[i + 1].name}“ …`);
      try {
        const txt = await improveTransition(src.uri, src.items[i], src.items[i + 1], n - 1);
        const keep = { keepPos: src.keepPos, keepLink: src.keepLink, removed: src.removed, added: src.added, improveN: src.improveN };
        await loadSource(src.uri);
        Object.assign(state.src, keep);
        notify("Übergang verbessert: " + txt);
      } catch (e) { console.error(e); notify("Übergang konnte nicht verbessert werden: " + e.message, true); }
      setBusy("");
    }));
    root.querySelectorAll("[data-unadd]").forEach((b) => b.addEventListener("click", () => { saveOpts(); src.added.splice(+b.dataset.unadd, 1); render(); }));
    root.querySelectorAll("[data-play-add]").forEach((b) => b.addEventListener("click", () => playUri(src.added[+b.dataset.playAdd].uri)));
    root.querySelectorAll("[data-play-sugg]").forEach((b) => b.addEventListener("click", () => playUri(state.songSugg[+b.dataset.playSugg].track.uri)));
    // Song sofort an der besten Stelle einfügen (nur die zwei betroffenen Übergänge werden neu gesetzt)
    const addTrack = async (t) => {
      if (src.items.some((x) => x.uri === t.uri)) return notify("Der Song ist schon in der Playlist.");
      if (!state.ownLists?.some((l) => l.uri === src.uri)) return notify("Das ist nicht deine Playlist – hier kann nichts eingefügt werden.", true);
      setBusy(`Suche die beste Stelle für „${t.name}“ …`);
      try {
        const keep = { keepPos: src.keepPos, keepLink: src.keepLink, improveN: src.improveN };
        const pos = await insertTrack(src.uri, { ...t, uid: null });
        await loadSource(src.uri);
        Object.assign(state.src, keep, { lastAdded: t.uri });
        notify(pos ? `„${t.name}“ an Position ${pos} eingefügt – mit passenden Übergängen.` : "Der Song ist schon in der Playlist.");
      } catch (e) { console.error(e); notify("Einfügen fehlgeschlagen: " + e.message, true); }
      setBusy("");
    };
    root.querySelectorAll("[data-addsugg]").forEach((b) => b.addEventListener("click", () => {
      saveOpts();
      const [c] = state.songSugg.splice(+b.dataset.addsugg, 1);
      addTrack(c.track);
    }));
    bindSongArtistSearch($("#pmx-addsearch"), $("#pmx-adddrop"), (t) => { saveOpts(); addTrack(t); });
    $("#pmx-suggmode").addEventListener("change", (e) => (state.suggMode = e.target.value));
    $("#pmx-songsugg").addEventListener("click", async () => {
      saveOpts();
      state.suggMode = $("#pmx-suggmode").value;
      setBusy(state.suggMode === "otherlang" ? "Suche ähnlich klingende Songs aus anderen Ländern …" : state.suggMode === "newartists" ? "Suche neue Künstler im gleichen Stil …" : "Suche passende Songs für diese Playlist …");
      try {
        // bereits gezeigte Vorschläge nicht noch einmal anzeigen
        const before = (state.songSugg || []).map((c) => c.track.uri);
        (state.suggSeen ||= new Set());
        before.forEach((u) => state.suggSeen.add(u));
        let list = await suggestForPlaylistMode(workingTracks(), state.suggMode);
        list = list.filter((c) => !before.includes(c.track.uri));
        state.songSugg = list;
      } catch (err) { console.error(err); notify("Keine Vorschläge möglich.", true); }
      setBusy("");
    });
    $("#pmx-target").addEventListener("change", () => { saveOpts(); render(); });
    $("#pmx-watch").addEventListener("change", (e) => {
      setWatch(src.uri, src.name, e.target.value);
      notify(e.target.value === "off" ? "Beobachtung beendet." : "Wird beobachtet – neue Songs der Künstler werden alle 6 Stunden geprüft.");
      if (e.target.value !== "off") setTimeout(() => safe(() => checkWatches()), 3000);
    });
    $("#pmx-restore")?.addEventListener("click", async () => {
      setBusy("Stelle den vorherigen Stand wieder her …");
      try {
        await restoreOrder(src.uri, (m) => { state.busy = m; render(); });
        await loadSource(src.uri);
        notify("Vorheriger Stand wiederhergestellt.");
      } catch (err) { console.error(err); notify("Wiederherstellen fehlgeschlagen: " + err.message, true); }
      setBusy("");
    });
    $("#pmx-remix").addEventListener("click", async () => {
      saveOpts();
      const tracks = workingTracks();
      setBusy("Lade Audio-Merkmale …");
      try {
        let d = 0;
        await pool(tracks, 6, async (t) => { await features(t); state.busy = `Lade Audio-Merkmale … ${++d}/${tracks.length}`; render(); });
        await analyzeTracks(tracks, (k, n) => { state.busy = `Analysiere Beats, Gesang und Wellenformen … ${k}/${n}`; render(); });
        state.missing = tracks.filter((t) => !t.ana?.ok).length;
        state.ordered = state.target === "keep"
          ? keepOrder(tracks)
          : await optimizeMix(tracks, state.depth, (m) => { state.busy = m; render(); }, sourceConstraints(tracks));
        await planAll((k, n) => { state.busy = `Feinabstimmung der Übergänge … ${k}/${n}`; render(); });
        state.name = src.name + " (Mix)";
        state.step = "mix";
      } catch (err) {
        console.error(err);
        notify("Fehler beim Mixen: " + err.message, true);
      }
      setBusy("");
    });
  }

  function renderPending() {
    const pending = store("pending") || [];
    const watches = store("watches") || {};
    const wl = Object.entries(watches);
    let html = modeTabs() + `<div class="note">Für beobachtete Playlists prüft die Erweiterung alle 6 Stunden (solange Spotify läuft), ob Künstler aus der Playlist
      neue Songs veröffentlicht haben und ob diese vom Klang her zur Playlist passen. Passende Songs landen hier – oder direkt in der Playlist,
      an der Stelle mit den besten Übergängen. Beobachten stellst du unter „Bestehende Playlist“ ein.</div>`;
    html += wl.length
      ? `<div role="group" aria-labelledby="pmx-watched-label"><label id="pmx-watched-label">Beobachtet</label>${wl.map(([uri, w]) => `<div class="trk"><div class="meta"><div>${esc(w.name)}</div><div class="muted">${w.mode === "auto" ? "automatisch hinzufügen" : "mit Bestätigung"} · zuletzt geprüft: ${w.lastCheck ? new Date(w.lastCheck).toLocaleString() : "noch nie"}</div></div><button class="ib no" data-unwatch="${esc(uri)}" title="Nicht mehr beobachten">✕</button></div>`).join("")}</div>`
      : `<div class="muted">Noch keine Playlist wird beobachtet.</div>`;
    html += `<div role="group" aria-labelledby="pmx-pending-label"><label id="pmx-pending-label">Gefundene Songs (${pending.length})</label><div class="list">${pending
      .map((p, i) => `<div class="trk"><button class="ib" data-pplay="${i}" aria-label="Anhören" title="Anhören">▶</button>${trackMeta(p.track)}<div class="side">für „${esc(p.plName)}“</div>
        <button class="ib yes" data-paccept="${i}" title="Hinzufügen">✓</button><button class="ib no" data-preject="${i}" title="Ablehnen">✕</button></div>`)
      .join("") || `<div class="muted">Nichts Neues.</div>`}</div></div>
      <div class="actions"><button class="btn sec" id="pmx-checknow" ${wl.length ? "" : "disabled"}>Jetzt prüfen</button></div>`;
    root.innerHTML = html;
    bindModeTabs();
    const drop = (i) => { const pd = store("pending") || []; const [x] = pd.splice(i, 1); store("pending", pd); updateBadge(); return x; };
    root.querySelectorAll("[data-pplay]").forEach((b) => b.addEventListener("click", () => playUri(pending[+b.dataset.pplay].track.uri)));
    root.querySelectorAll("[data-preject]").forEach((b) => b.addEventListener("click", () => { drop(+b.dataset.preject); render(); }));
    root.querySelectorAll("[data-paccept]").forEach((b) => b.addEventListener("click", async () => {
      const p = pending[+b.dataset.paccept];
      setBusy(`Füge „${p.track.name}“ an der besten Stelle ein …`);
      try {
        const ok = await insertTrack(p.pl, p.track);
        drop(+b.dataset.paccept);
        notify(ok ? `„${p.track.name}“ zu „${p.plName}“ hinzugefügt.` : "Der Song ist schon in der Playlist.");
      } catch (err) { console.error(err); notify("Hinzufügen fehlgeschlagen: " + err.message, true); }
      setBusy("");
    }));
    root.querySelectorAll("[data-unwatch]").forEach((b) => b.addEventListener("click", () => { setWatch(b.dataset.unwatch, "", "off"); render(); }));
    $("#pmx-checknow")?.addEventListener("click", async () => {
      setBusy("Prüfe neue Veröffentlichungen …");
      try {
        const n = await checkWatches((m) => { state.busy = m; render(); });
        notify(n ? `${n} neue passende Songs gefunden.` : "Keine neuen passenden Songs gefunden.");
      } catch (err) { console.error(err); notify("Prüfen fehlgeschlagen: " + err.message, true); }
      setBusy("");
    });
  }

