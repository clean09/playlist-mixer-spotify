  // ---------------------------------------------------------------------------
  // In Spotifys Mix-Ansicht: "Alle Übergänge verbessern" + ✨ an jedem Übergang
  // ---------------------------------------------------------------------------
  const mixBusy = new Set();
  async function quickImproveAll(uri, onProgress) {
    await loadSource(uri);
    const tracks = state.src.items;
    let d = 0;
    await pool(tracks, 6, async (t) => { await features(t); onProgress?.(`Analyzing … ${++d}/${tracks.length}`); });
    await analyzeTracks(tracks, (k, n) => onProgress?.(`Analyzing … ${k}/${n}`));
    state.ordered = keepOrder(tracks);
    await planAll((k, n) => onProgress?.(`Calculating transitions … ${k}/${n}`));
    const prevTarget = state.target;
    state.target = "keep";
    try {
      return await applyToExisting((m) => onProgress?.(m.replace("Writing transitions … ", "Saving ")));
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

  // Spotify labels its own buttons in the user's language. Read the label from Spotify's dictionary, with English and German as a fallback.
  const spotifyLabels = (key, ...fallback) => new Set([Spicetify.Locale?._dictionary?.[key], ...fallback].filter((s) => typeof s === "string" && s));

  function injectMixUI() {
    const uri = playlistFromPath();
    if (!uri || !state.ownLists?.some((l) => l.uri === uri)) return;
    // 1) neben Spotifys "Mix"-Button
    const mixLabels = spotifyLabels("web-player.playlist-mixing.mix", "Mix", "Mixen");
    const mixBtn = [...document.querySelectorAll("main button")].find((b) => mixLabels.has(b.getAttribute("aria-label")));
    if (mixBtn && !mixBtn.parentElement.parentElement.querySelector(".pmx-mixall")) {
      const tpl = [...mixBtn.parentElement.parentElement.querySelectorAll("button")].find((b) => b !== mixBtn) || mixBtn;
      const b = document.createElement("button");
      b.className = tpl.className + " pmx-mixall";
      b.title = "Replaces Spotify's automatic transitions with those of Playlist Mixer (your own transitions and the order stay)";
      b.innerHTML = `<span class="pmx-mixall-ic">${MIXER_ICON}</span><span class="pmx-mixall-txt">Improve with Mixer</span>`;
      b.addEventListener("click", async () => {
        const u = playlistFromPath();
        if (!u || mixBusy.has(u)) return;
        mixBusy.add(u);
        const txt = b.querySelector(".pmx-mixall-txt");
        b.disabled = true;
        try {
          const r = await quickImproveAll(u, (m) => (txt.textContent = m));
          notify(`${r.ok} transition${r.ok === 1 ? "" : "s"} improved${r.kept ? `, ${r.kept} of your own kept` : ""}${r.skipped ? `, ${r.skipped} skipped` : ""}.`);
        } catch (e) {
          console.error(e);
          notify("Could not improve the transitions: " + e.message, true);
        }
        txt.textContent = "Improve with Mixer";
        b.disabled = false;
        mixBusy.delete(u);
      });
      mixBtn.parentElement.insertAdjacentElement("afterend", b);
    }
    // 2) ✨ an jedem Übergang in der Songliste
    const playLabels = spotifyLabels("web-player.playlist-mixing.tracklist-transition.play-transition", "Play transition", "Übergang abspielen");
    [...document.querySelectorAll("main button[aria-label]")].filter((b) => playLabels.has(b.getAttribute("aria-label"))).forEach((play) => {
      if (play.parentElement.querySelector(".pmx-tr-btn")) return;
      const b = document.createElement("button");
      b.className = "pmx-tr-btn";
      b.title = "Calculate this transition with Playlist Mixer (click again for another version)";
      b.textContent = "✨";
      b.addEventListener("click", async (e) => {
        e.stopPropagation();
        const u = playlistFromPath();
        const i = pairIndexFor(b);
        if (!u || i == null) return notify("Transition not found.", true);
        // Die Zeilennummer zählt auch lokale Dateien und Episoden. Erst das Paar wählen, dann filtern.
        const items = await playlistItems(u);
        const [a, c] = itemsToTracks(items.slice(i, i + 2));
        if (!a || !c) return notify("Transition not found.", true);
        const key = `${u}|${a.uid}`;
        (state.trImprove ||= {})[key] = (state.trImprove[key] || 0) + 1;
        b.textContent = "…";
        try {
          // ist schon ein Mixer-Übergang gesetzt, gleich eine andere Variante probieren
          const cur = a.hasAttr ? await safe(() => MIX.getCustomTransitionForTrackPair(u, a.uri, c.uri, { trackAUid: a.uid, trackBUid: c.uid })) : null;
          const txt = await improveTransition(u, a, c, state.trImprove[key] - (cur ? 0 : 1));
          notify(`“${a.name}” → “${c.name}”: ${txt}`);
        } catch (err) {
          console.error(err);
          notify("The transition could not be calculated: " + err.message, true);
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
      <button class="tab ${state.mode === "new" ? "on" : ""}" data-mode="new">New playlist</button>
      <button class="tab ${state.mode === "existing" ? "on" : ""}" data-mode="existing">Existing playlist</button>
      <button class="tab ${state.mode === "pending" ? "on" : ""}" data-mode="pending">New songs${pend ? ` <span class="badge">${pend}</span>` : ""}</button>
    </div>`;
  }
  function bindModeTabs() {
    root.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
      state.mode = b.dataset.mode;
      if (state.mode === "existing") state.ownLists = null; // Liste neu laden (neue Playlists sollen sofort auftauchen)
      render();
    }));
  }

  function renderExisting() {
    const src = state.src;
    const lists = state.ownLists;
    const backup = src && (store("backups") || {})[src.uri];
    const watch = src && (store("watches") || {})[src.uri];
    let html = modeTabs() + `<div>
        <label for="pmx-pl">Playlist</label>
        <select id="pmx-pl"><option value="">${lists ? "– choose –" : "Loading your playlists …"}</option>
          ${(lists || []).map((l) => `<option value="${esc(l.uri)}" ${src?.uri === l.uri ? "selected" : ""}>${esc(l.name)} (${l.n ?? "?"})</option>`).join("")}
          ${src && lists && !lists.some((l) => l.uri === src.uri) ? `<option value="${esc(src.uri)}" selected>${esc(src.name)} (not yours, will be saved as a copy)</option>` : ""}
        </select>
      </div>`;
    if (src) {
      const cnt = { yours: 0, ours: 0, broken: 0, auto: 0 };
      src.items.slice(0, -1).forEach((t) => cnt[t.customState || "auto"]++);
      const stateTxt = { yours: "your own transition", ours: "transition from the extension", broken: "⚠ transition no longer fits (Spotify plays its automatic one)", auto: "" };
      html += `<div class="note">📌 song keeps its position · 🔗 the two songs stay together and keep their transition · ✕ remove song.<br>
          Transitions now: ${cnt.yours} by you · ${cnt.ours} by the extension · ${cnt.broken + cnt.auto} automatic/broken.
          ${src.skipped ? `<br>${src.skipped} entries (podcasts, local files or more than 150 songs) stay unchanged.` : ""}</div>
        <div class="list">${src.items
          .map((t, i) => {
            const pin = src.keepPos.has(t.uid), link = src.keepLink.has(t.uid), rm = src.removed.has(t.uid);
            const row = `<div class="trk ${rm ? "rm" : ""}">
              <span class="muted" style="width:22px;text-align:right;flex:none">${i + 1}</span>
              ${trackMeta(t)}
              <button class="ib ${pin ? "yes" : ""}" data-pin="${i}" title="Keep position" ${rm ? "disabled" : ""}>📌</button>
              <button class="ib ${src.confirmRm === t.uid ? "no wide" : ""}" data-rm="${i}" title="Remove from playlist">${src.confirmRm === t.uid ? "Remove?" : "✕"}</button>
            </div>`;
            const between = i < src.items.length - 1
              ? `<div class="lnk"><button class="lb ${link ? "on" : ""}" data-link="${i}" title="Keep these two songs together">🔗 ${link ? "stay together" : ""}</button><button class="lb" data-improve="${i}" title="Recalculate only this transition (click again for another version)">✨ improve</button><span class="muted">${esc(stateTxt[t.customState || "auto"])}</span></div>`
              : "";
            return row + between;
          })
          .join("")}</div>
        <div class="ac">
          <label for="pmx-addsearch">Add a song</label>
          <input type="text" id="pmx-addsearch" placeholder="Type a song or artist, suggestions appear as you type" autocomplete="off">
          <div class="drop" id="pmx-adddrop"></div>
          <div class="hint">The song is added right away in the place with the best transitions. The rest of the playlist stays as it is.</div>
        </div>
        <div class="actions" style="justify-content:flex-start;align-items:center">
          <select id="pmx-suggmode" aria-label="Kind of song suggestions" style="width:auto">${Object.entries(SUGG_MODES).map(([v, l]) => `<option value="${v}" ${state.suggMode === v ? "selected" : ""}>${l}</option>`).join("")}</select>
          <button class="btn sec" id="pmx-songsugg">${state.songSugg ? "Other suggestions" : "Suggest matching songs"}</button>
        </div>
        ${state.songSugg ? `<div class="list" style="max-height:30vh">${state.songSugg.map((c, i) => `<div class="trk"><button class="ib" data-play-sugg="${i}" aria-label="Listen" title="Listen">▶</button>${trackMeta(c.track)}<div class="side" style="max-width:30%">${[...c.reasons].slice(0, 1).map((r) => `<span class="tag">${esc(r)}</span>`).join("")}</div><button class="ib yes" data-addsugg="${i}" title="Add in the best place">+</button></div>`).join("") || `<div class="muted">No suggestions found.</div>`}</div>` : ""}
        <div class="grid">
          <div><label for="pmx-target">Result</label>
            <select id="pmx-target">
              ${!lists || lists.some((l) => l.uri === src.uri) ? `<option value="keep" ${state.target === "keep" ? "selected" : ""}>Keep the order, only improve transitions</option>
              <option value="inplace" ${state.target === "inplace" ? "selected" : ""}>Reorder and mix</option>` : ""}
              <option value="copy" ${state.target === "copy" ? "selected" : ""}>Reordered as a new playlist</option>
            </select></div>
          <div><label for="pmx-energy">Energy curve</label>
            <select id="pmx-energy">
              <option value="rise" ${state.energyMode === "rise" ? "selected" : ""}>Building up (DJ set)</option>
              <option value="steady" ${state.energyMode === "steady" ? "selected" : ""}>Even</option>
              <option value="free" ${state.energyMode === "free" ? "selected" : ""}>Best transitions only</option>
            </select></div>
          <div><label for="pmx-len">Transition length</label>
            <select id="pmx-len">
              ${[["short", "Rather short"], ["balanced", "Balanced"], ["long", "Rather long"], ["xlong", "As long as possible"]].map(([v, l]) => `<option value="${v}" ${state.lenPref === v ? "selected" : ""}>${l}</option>`).join("")}
            </select></div>
          <div><label for="pmx-depth">Thoroughness</label>
            <select id="pmx-depth">
              ${[[5, "Fast"], [20, "Thorough"], [60, "Very thorough"], [180, "Extremely thorough (takes a while)"]].map(([v, l]) => `<option value="${v}" ${state.depth === v ? "selected" : ""}>${l}</option>`).join("")}
            </select></div>
            <div><label for="pmx-bpm">Tempo (BPM)</label>
              <select id="pmx-bpm" title="Spotify matches the beat if the tempos differ by no more than about 8%">
                ${[["fit", "On beat when it fits"], ["strict", "On beat as often as possible"]].map(([v, l]) => `<option value="${v}" ${state.bpmMode === v ? "selected" : ""}>${l}</option>`).join("")}
              </select></div>
          <div><label for="pmx-watch">New songs from the artists</label>
            <select id="pmx-watch">
              <option value="off" ${!watch ? "selected" : ""}>Don't watch</option>
              <option value="ask" ${watch?.mode === "ask" ? "selected" : ""}>Suggest (you confirm)</option>
              <option value="auto" ${watch?.mode === "auto" ? "selected" : ""}>Add automatically</option>
            </select></div>
        </div>
        <div class="actions">
          ${backup ? `<button class="btn sec" id="pmx-restore" title="Backup from ${esc(new Date(backup.at).toLocaleString())}">Restore previous state</button>` : ""}
          <button class="btn" id="pmx-remix" ${workingTracks().length >= 2 ? "" : "disabled"}>${state.target === "keep" ? "Improve transitions" : "Reorder & mix"}</button>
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
      setBusy("Loading the playlist and checking its transitions …");
      try { await loadSource(uri); } catch (err) { console.error(err); notify("The playlist could not be loaded.", true); }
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
      if (!state.ownLists?.some((l) => l.uri === src.uri)) return notify("This is not your playlist, so nothing can be removed here.", true);
      setBusy(`Removing “${t.name}” and adjusting the transition …`);
      try {
        const keep = { keepPos: src.keepPos, keepLink: src.keepLink, improveN: src.improveN };
        await removeTrackSmart(src.uri, t);
        await loadSource(src.uri);
        Object.assign(state.src, keep);
        notify(`“${t.name}” removed.`);
      } catch (e) { console.error(e); notify("Could not remove the song: " + e.message, true); }
      setBusy("");
    }));
    root.querySelectorAll("[data-improve]").forEach((b) => b.addEventListener("click", async () => {
      saveOpts();
      const i = +b.dataset.improve;
      src.improveN = src.improveN || {};
      const n = (src.improveN[i] = (src.improveN[i] || 0) + 1);
      setBusy(`Improving the transition “${src.items[i].name}” → “${src.items[i + 1].name}” …`);
      try {
        const txt = await improveTransition(src.uri, src.items[i], src.items[i + 1], n - 1);
        const keep = { keepPos: src.keepPos, keepLink: src.keepLink, removed: src.removed, added: src.added, improveN: src.improveN };
        await loadSource(src.uri);
        Object.assign(state.src, keep);
        notify("Transition improved: " + txt);
      } catch (e) { console.error(e); notify("The transition could not be improved: " + e.message, true); }
      setBusy("");
    }));
    root.querySelectorAll("[data-unadd]").forEach((b) => b.addEventListener("click", () => { saveOpts(); src.added.splice(+b.dataset.unadd, 1); render(); }));
    root.querySelectorAll("[data-play-add]").forEach((b) => b.addEventListener("click", () => playUri(src.added[+b.dataset.playAdd].uri)));
    root.querySelectorAll("[data-play-sugg]").forEach((b) => b.addEventListener("click", () => playUri(state.songSugg[+b.dataset.playSugg].track.uri)));
    // Song sofort an der besten Stelle einfügen (nur die zwei betroffenen Übergänge werden neu gesetzt)
    const addTrack = async (t) => {
      if (src.items.some((x) => x.uri === t.uri)) return notify("This song is already in the playlist.");
      if (!state.ownLists?.some((l) => l.uri === src.uri)) return notify("This is not your playlist, so nothing can be added here.", true);
      setBusy(`Looking for the best place for “${t.name}” …`);
      try {
        const keep = { keepPos: src.keepPos, keepLink: src.keepLink, improveN: src.improveN };
        const pos = await insertTrack(src.uri, { ...t, uid: null });
        await loadSource(src.uri);
        Object.assign(state.src, keep, { lastAdded: t.uri });
        notify(pos ? `“${t.name}” added at position ${pos} with matching transitions.` : "This song is already in the playlist.");
      } catch (e) { console.error(e); notify("Could not add the song: " + e.message, true); }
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
      setBusy(state.suggMode === "otherlang" ? "Looking for similar songs from other countries …" : state.suggMode === "newartists" ? "Looking for new artists in the same style …" : "Looking for songs that match this playlist …");
      try {
        // bereits gezeigte Vorschläge nicht noch einmal anzeigen
        const before = (state.songSugg || []).map((c) => c.track.uri);
        (state.suggSeen ||= new Set());
        before.forEach((u) => state.suggSeen.add(u));
        let list = await suggestForPlaylistMode(workingTracks(), state.suggMode);
        list = list.filter((c) => !before.includes(c.track.uri));
        state.songSugg = list;
      } catch (err) { console.error(err); notify("No suggestions possible.", true); }
      setBusy("");
    });
    $("#pmx-target").addEventListener("change", () => { saveOpts(); render(); });
    $("#pmx-watch").addEventListener("change", (e) => {
      setWatch(src.uri, src.name, e.target.value);
      notify(e.target.value === "off" ? "Stopped watching." : "Now watching: new songs from the artists are checked every 6 hours.");
      if (e.target.value !== "off") setTimeout(() => safe(() => checkWatches()), 3000);
    });
    $("#pmx-restore")?.addEventListener("click", async () => {
      setBusy("Restoring the previous state …");
      try {
        await restoreOrder(src.uri, (m) => { state.busy = m; render(); });
        await loadSource(src.uri);
        notify("Previous state restored.");
      } catch (err) { console.error(err); notify("Could not restore the playlist: " + err.message, true); }
      setBusy("");
    });
    $("#pmx-remix").addEventListener("click", async () => {
      saveOpts();
      const tracks = workingTracks();
      setBusy("Loading audio features …");
      try {
        let d = 0;
        await pool(tracks, 6, async (t) => { await features(t); state.busy = `Loading audio features … ${++d}/${tracks.length}`; render(); });
        await analyzeTracks(tracks, (k, n) => { state.busy = `Analyzing beats, vocals and waveforms … ${k}/${n}`; render(); });
        state.missing = tracks.filter((t) => !t.ana?.ok).length;
        state.ordered = state.target === "keep"
          ? keepOrder(tracks)
          : await optimizeMix(tracks, state.depth, (m) => { state.busy = m; render(); }, sourceConstraints(tracks));
        await planAll((k, n) => { state.busy = `Fine-tuning the transitions … ${k}/${n}`; render(); });
        state.name = src.name + " (Mix)";
        state.step = "mix";
      } catch (err) {
        console.error(err);
        notify("Error while mixing: " + err.message, true);
      }
      setBusy("");
    });
  }

  function renderPending() {
    const pending = store("pending") || [];
    const watches = store("watches") || {};
    const wl = Object.entries(watches);
    let html = modeTabs() + `<div class="note">For watched playlists, the extension checks every 6 hours (while Spotify is running) whether artists from the playlist
      have released new songs and whether those match the sound of the playlist. Matching songs appear here, or go straight into the playlist
      in the place with the best transitions. You turn on watching under “Existing playlist”.</div>`;
    html += wl.length
      ? `<div role="group" aria-labelledby="pmx-watched-label"><label id="pmx-watched-label">Watched</label>${wl.map(([uri, w]) => `<div class="trk"><div class="meta"><div>${esc(w.name)}</div><div class="muted">${w.mode === "auto" ? "add automatically" : "you confirm"} · last checked: ${w.lastCheck ? new Date(w.lastCheck).toLocaleString() : "never"}</div></div><button class="ib no" data-unwatch="${esc(uri)}" title="Stop watching">✕</button></div>`).join("")}</div>`
      : `<div class="muted">No playlist is being watched yet.</div>`;
    html += `<div role="group" aria-labelledby="pmx-pending-label"><label id="pmx-pending-label">Songs found (${pending.length})</label><div class="list">${pending
      .map((p, i) => `<div class="trk"><button class="ib" data-pplay="${i}" aria-label="Listen" title="Listen">▶</button>${trackMeta(p.track)}<div class="side">for “${esc(p.plName)}”</div>
        <button class="ib yes" data-paccept="${i}" title="Add">✓</button><button class="ib no" data-preject="${i}" title="Reject">✕</button></div>`)
      .join("") || `<div class="muted">Nothing new.</div>`}</div></div>
      <div class="actions"><button class="btn sec" id="pmx-checknow" ${wl.length ? "" : "disabled"}>Check now</button></div>`;
    root.innerHTML = html;
    bindModeTabs();
    const drop = (i) => { const pd = store("pending") || []; const [x] = pd.splice(i, 1); store("pending", pd); updateBadge(); return x; };
    root.querySelectorAll("[data-pplay]").forEach((b) => b.addEventListener("click", () => playUri(pending[+b.dataset.pplay].track.uri)));
    root.querySelectorAll("[data-preject]").forEach((b) => b.addEventListener("click", () => { drop(+b.dataset.preject); render(); }));
    root.querySelectorAll("[data-paccept]").forEach((b) => b.addEventListener("click", async () => {
      const p = pending[+b.dataset.paccept];
      setBusy(`Adding “${p.track.name}” in the best place …`);
      try {
        const ok = await insertTrack(p.pl, p.track);
        drop(+b.dataset.paccept);
        notify(ok ? `“${p.track.name}” added to “${p.plName}”.` : "This song is already in the playlist.");
      } catch (err) { console.error(err); notify("Could not add the song: " + err.message, true); }
      setBusy("");
    }));
    root.querySelectorAll("[data-unwatch]").forEach((b) => b.addEventListener("click", () => { setWatch(b.dataset.unwatch, "", "off"); render(); }));
    $("#pmx-checknow")?.addEventListener("click", async () => {
      setBusy("Checking new releases …");
      try {
        const n = await checkWatches((m) => { state.busy = m; render(); });
        notify(n ? `${n} new matching song${n === 1 ? "" : "s"} found.` : "No new matching songs found.");
      } catch (err) { console.error(err); notify("Could not check for new songs: " + err.message, true); }
      setBusy("");
    });
  }

