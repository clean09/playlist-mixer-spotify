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
    if (!s.length) return "Nothing learned yet. The transitions follow DJ rules.";
    const own = s.filter((x) => x.own).length;
    return `${s.length} real transitions learned (${own} from your playlists, ${s.length - own} from other mixes).`;
  }

  function renderSetup() {
    if (state.mode === "existing") return renderExisting();
    if (state.mode === "pending") return renderPending();
    root.innerHTML = modeTabs() + `
      <div>
        <label for="pmx-theme">Theme</label>
        <input type="text" id="pmx-theme" placeholder="e.g. autumn, summer evening by the lake, deep house" value="${esc(state.theme)}">
        <div class="hint">Used to search for matching playlists and songs.</div>
      </div>
      <div class="ac">
        <label for="pmx-search">Artists or songs as examples (optional)</label>
        <input type="text" id="pmx-search" placeholder="Type a name, suggestions appear automatically" autocomplete="off">
        <div class="drop" id="pmx-drop"></div>
        <div class="chips" id="pmx-chips"></div>
      </div>
      <div class="note">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:space-between">
          <b>Artist suggestions</b>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <select id="pmx-afilter" aria-label="Filter artist suggestions" style="width:auto">
              ${[["all", "All that match"], ["new", "New artists only"], ["taste", "From my taste"]].map(([v, l]) => `<option value="${v}" ${state.artistFilter === v ? "selected" : ""}>${l}</option>`).join("")}
            </select>
            <button class="btn sec" id="pmx-asugg">Suggest</button>
          </div>
        </div>
        <div class="chips" id="pmx-asl"></div>
      </div>
      <div class="grid">
        <div><label for="pmx-name">Playlist name</label><input type="text" id="pmx-name" placeholder="e.g. Autumn Mix" value="${esc(state.name)}"></div>
        <div><label for="pmx-count">Number of songs</label><input type="number" id="pmx-count" min="5" max="100" value="${state.count}"></div>
        <div><label for="pmx-maxart">Max. per artist</label>
          <select id="pmx-maxart" title="How many songs by the same artist may appear at most">
            ${[[1, "1"], [2, "2"], [3, "3"], [5, "5"], [8, "8"], [99, "any"]].map(([v, l]) => `<option value="${v}" ${state.maxPerArtist === v ? "selected" : ""}>${l}</option>`).join("")}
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
      </div>
      <div>
        <label for="pmx-ratio">Balance: <span id="pmx-mixlbl"></span></label>
        <input type="range" id="pmx-ratio" min="0" max="100" step="10" value="${state.themeMix}" style="width:100%">
        <div class="hint">Left: songs that match your artists · Right: typical songs for the theme</div>
      </div>
      <div class="note learn">
        <div><b>Your mix style</b><br><span class="muted">${esc(learnSummary())}</span></div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <label class="chk" for="pmx-public"><input type="checkbox" id="pmx-public"> public mixes too</label>
          <button class="btn sec" id="pmx-learn">Learn from mixes</button>
        </div>
      </div>
      <div class="actions"><button class="btn" id="pmx-go">Find suggestions</button></div>`;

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
      $("#pmx-mixlbl").textContent = `${100 - v}% artist style · ${v}% typical of “${$("#pmx-theme").value.trim() || "theme"}”`;
    };
    mixLbl();
    $("#pmx-ratio").addEventListener("input", mixLbl);
    $("#pmx-theme").addEventListener("input", mixLbl);

    const renderChips = () => {
      $("#pmx-chips").innerHTML = state.seeds
        .map((s, i) => `<span class="chip">${s.image ? `<img src="${esc(s.image)}">` : s.type === "artist" ? "🎤" : "🎵"}<span>${esc(s.name)}</span>${s.type === "artist" ? `<select class="want" data-want="${i}" title="How many songs by this artist">${[null, 3, 5, 8, 12, 20, ...(s.want && ![3, 5, 8, 12, 20].includes(s.want) ? [s.want] : [])].map((v) => `<option value="${v || ""}" ${(s.want || null) === v ? "selected" : ""}>${v ? v + " songs" : "normal"}</option>`).join("")}</select>` : ""}<button data-rm="${i}" title="Remove">✕</button></span>`)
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
      box.innerHTML = !list ? `<span class="muted">Based on your theme and examples, including artists you don't know yet.</span>`
        : !list.length ? `<span class="muted">No suggestions found. Enter a theme or artist.</span>`
        : list.map((c, i) => `<button class="chip achip" data-as="${i}" title="${esc([...c.why].join(" · "))}">${c.image ? `<img src="${esc(c.image)}">` : "🎤"}<span>${esc(c.name)}</span><span class="tag">${c.isKnown ? "you know them" : "new"}</span></button>`).join("");
      box.querySelectorAll("[data-as]").forEach((b) => b.addEventListener("click", () => setTimeout(() => {
        const [c] = state.artistSugg.splice(+b.dataset.as, 1);
        if (!state.seeds.some((x) => x.uri === c.uri)) state.seeds.push({ type: "artist", uri: c.uri, id: idOf(c.uri), name: c.name, sub: "Artist", image: c.image });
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
      btn.textContent = "Searching …";
      try { state.artistSugg = await suggestArtists(state.artistFilter); } catch (e) { console.error(e); notify("No suggestions possible.", true); }
      btn.disabled = false;
      btn.textContent = "Suggest";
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
        ? (artists.length ? `<h4>Artists</h4>${artists.map(row).join("")}` : "") + (tracks.length ? `<h4>Songs</h4>${tracks.map(row).join("")}` : "")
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
      setBusy("Looking for mixed playlists …");
      try {
        const prev = profile;
        const pr = await learn(pub, (m) => { state.busy = m; render(); });
        if (pr === prev && prev.samples.length) {
          notify(`No transitions found. The saved profile (${prev.samples.length}) was kept.`);
        } else {
          notify(pr.samples.length ? `${pr.samples.length} transition${pr.samples.length === 1 ? "" : "s"} learned.` : "None of your own mix transitions were found.");
        }
      } catch (e) {
        console.error(e);
        notify("Could not learn from mixes: " + e.message, true);
      }
      setBusy("");
    });

    $("#pmx-go").addEventListener("click", async () => {
      saveFields();
      if (!state.theme.trim() && !state.seeds.length) return notify("Please enter a theme or at least one artist or song.", true);
      setBusy("Looking for matching songs …");
      try {
        state.rejected = new Set();
        const sorted = await collectCandidates();
        const seedTracks = state.seeds
          .filter((s) => s.type === "track")
          .map((s) => ({ track: seedTrackToTrack(s), score: 99, reasons: new Set(["Your example"]), accepted: true }));
        const { picked, rest, short } = pickDiverse(sorted, Math.max(0, state.count - seedTracks.length), seedTracks, state.maxPerArtist, artistWishes());
        if (short.length) notify("Fewer songs found than requested: " + short.map((x) => `${state.seeds.find((y) => y.name.toLowerCase() === x.name)?.name || x.name} (${x.got} of ${x.want})`).join(", "));
        state.candidates = [...seedTracks, ...picked.map((c) => ({ ...c, accepted: true }))];
        state.pool = rest;
        if (!picked.length) notify("No suggestions found. Try another theme.", true);
        else state.step = "review";
      } catch (e) {
        console.error(e);
        notify("Error while searching: " + e.message, true);
      }
      setBusy("");
    });
  }

  function renderReview() {
    const acc = state.candidates.filter((c) => c.accepted).length;
    const y = $(".list")?.scrollTop || 0;
    root.innerHTML = `
      <div class="note">▶ listen · ✓ keep · ✕ reject. “Replace rejected” brings new suggestions.</div>
      <div class="list">${state.candidates
        .map((c, i) => `<div class="trk ${c.accepted ? "" : "off"}">
            <button class="ib" data-play="${i}" title="Listen">▶</button>
            ${trackMeta(c.track)}
            <div class="side" style="max-width:34%">${[...c.reasons].slice(0, 2).map((r) => `<span class="tag">${esc(r)}</span>`).join("")}</div>
            <button class="ib ${c.accepted ? "yes" : ""}" data-yes="${i}" title="Keep">✓</button>
            <button class="ib ${c.accepted ? "" : "no"}" data-no="${i}" title="Reject">✕</button>
          </div>`)
        .join("")}</div>
      <div class="actions">
        <button class="btn sec" id="pmx-back">Back</button>
        <button class="btn sec" id="pmx-more" ${state.pool.length ? "" : "disabled"}>Replace rejected</button>
        <button class="btn" id="pmx-mix" ${acc >= 2 ? "" : "disabled"}>Continue to the mix (${acc})</button>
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
      if (!picked.length) notify("No more suggestions. Add a theme or examples.");
      render();
    });
    $("#pmx-mix").addEventListener("click", async () => {
      const tracks = state.candidates.filter((c) => c.accepted).map((c) => c.track);
      setBusy("Loading audio features …");
      try {
        let d = 0;
        await pool(tracks, 6, async (t) => { await features(t); state.busy = `Loading audio features … ${++d}/${tracks.length}`; render(); });
        await analyzeTracks(tracks, (k, n) => { state.busy = `Analyzing beats, vocals and waveforms … ${k}/${n}`; render(); });
        const missing = tracks.filter((t) => !t.ana?.ok).length;
        state.ordered = await optimizeMix(tracks, state.depth, (m) => { state.busy = m; render(); });
        await planAll((k, n) => { state.busy = `Fine-tuning the transitions … ${k}/${n}`; render(); });
        state.missing = missing;
        state.step = "mix";
      } catch (e) {
        console.error(e);
        notify("Error during the analysis: " + e.message, true);
      }
      setBusy("");
    });
  }

  const qColor = (q) => (q >= 75 ? "#1db954" : q >= 50 ? "#e8b430" : "#e2554f");

  function transitionInfo(p, a, b) {
    if (p.kept)
      return `<div>🔗 <b>Transition stays as it is</b>${p.orig ? ` · your own transition (${esc(presetName(p.orig.preset?.id))}, ${(p.orig.overlap?.durationMs / 1000 || 0).toFixed(1)} s)` : " · Spotify default"}</div>`;
    const c = p.cand;
    const tr = compose(p);
    if (!tr) return `<div class="muted">Spotify can't mix these two songs, so there is no transition here.</div>`;
    const o = tr.overlap;
    const notes = [];
    if (c) {
      notes.push(c.both < 0.5 && c.vo < 0.15 ? "✓ no overlapping vocals" : c.both < 2 ? `Vocals barely overlap (${c.both.toFixed(1)} s)` : `⚠ Vocals overlap for ${c.both.toFixed(1)} s`);
      if (c.cutA > 0.4) notes.push("⚠ A line in the old song gets cut off");
      if (c.midSentenceB > 0.4) notes.push("⚠ The new song starts in the middle of a line");
      if (c.crowd > 0.5) notes.push("✓ at points real listeners choose for these songs");
      if (c.bass > 0.45) notes.push("The basses overlap, so a preset with a bass swap is used");
      if (p.special) notes.unshift(p.special);
      if (p.vol) notes.push(`♪ Volume follows the vocals (${p.vol.count}×): whoever sings alone gets a little louder for a moment`);
      if (LOOP_DEF[p.loopStyle]?.note) notes.push(LOOP_DEF[p.loopStyle].note);
      else if (LOOP_DEF[p.loopStyle]) notes.push("Loop: a piece of the old song keeps playing");
      if (c.dropHit && p.presetId !== 13) notes.push("✓ The new song comes in on the drop");
      if (p.loopStyle === 5) notes.push("The loop roll builds tension before the new song comes in");
      if (p.fxId) notes.push(`${FX[p.fxId] || "Effect"} at the end of the old song`);
    } else notes.push("No analysis data, so Spotify's default points are used");
    const fa = a.ana, fb = b.ana;
    const keyTxt = fa?.cam && fb?.cam ? `${fa.cam.label} → ${fb.cam.label}` : "";
    const bpmTxt = fa?.bpm && fb?.bpm ? `${Math.round(fa.bpm)} → ${Math.round(fb.bpm)} BPM${p.beat ? "" : " · without beatmatching"}` : "";
    const ids = Object.keys(PRESETS).map(Number);
    if (!ids.includes(p.presetId)) ids.push(p.presetId);
    const lenOpts = p.beat ? [4, 8, 16, 32] : [2, 3, 4, 6, 8];
    const curLen = c ? c.bars : null;
    const ancSel = (side, S, cur, auto) => {
      const L = anchorOptions(S, side, p.beat);
      if (cur && !L.some((x) => x.t === cur.t && x.end === cur.end)) L.push({ label: fmtTime(cur.t), ...cur });
      return L.length ? `<select data-anc="${side}" title="${side === "out" ? "Anchor in the old song: the transition leaves here" : "Anchor in the new song: the transition enters here"}"><option value="">${auto}</option>${L.map((x) => `<option value="${x.t}|${x.end}" ${cur && x.t === cur.t && x.end === cur.end ? "selected" : ""}>${esc((side === "out" ? "Out: " : "In: ") + x.label)}</option>`).join("")}</select>` : "";
    };
    return `<div class="ctl">
        <select data-preset="${esc(String(ids.indexOf(p.presetId)))}" data-i>${ids.map((id) => `<option value="${id}" ${id === p.presetId ? "selected" : ""}>${esc(presetName(id))}</option>`).join("")}</select>
        <select data-len>${lenOpts.map((v) => `<option value="${v}" ${v === curLen ? "selected" : ""}>${v} ${p.beat ? "bars" : "sec"}</option>`).join("")}</select>
        <select data-fx>${Object.entries(FX).map(([v, l]) => `<option value="${v}" ${+v === p.fxId ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
        ${p.beat ? `<select data-loop>${Object.entries(LOOPS).map(([v, l]) => `<option value="${v}" ${+v === p.loopStyle ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>` : ""}
        ${c ? ancSel("out", fa, p.ancA, "Exit: free") + ancSel("in", fb, p.ancB, "Entry: free") : ""}
        ${p.learned ? `<span class="tag">learned</span>` : ""}${p.ancAuto ? `<span class="tag">automatic anchor</span>` : p.userPreset || p.userFx || p.ancA || p.ancB ? `<span class="tag">by you</span>` : ""}
        <span class="muted">Quality ${p.quality}/100</span>
      </div>
      <div>From <b>${fmtTime(o.startAMs / 1000)}</b> in the old song · ${(o.durationMs / 1000).toFixed(1)} s · new song from <b>${fmtTime(o.startBMs / 1000)}</b>${keyTxt ? " · " + esc(keyTxt) : ""}${bpmTxt ? " · " + esc(bpmTxt) : ""}</div>
      <div class="muted">${esc(notes.join(" · "))}</div>`;
  }

  function renderMix() {
    const scored = state.plan.filter((p) => !p.kept);
    const avg = scored.length ? Math.round(scored.reduce((s, p) => s + p.quality, 0) / scored.length) : 0;
    const clean = scored.filter((p) => p.cand && p.cand.both < 0.5 && p.cand.vo < 0.15).length;
    const inplace = state.mode === "existing" && state.src && state.target !== "copy";
    let html = `<div class="note">Order and transitions optimized for vocals, beat, phrases, bass, key and energy ·
      Average quality <b>${avg}/100</b> · ${clean}/${scored.length} new transitions without overlapping vocals${scored.length < state.plan.length ? ` · ${state.plan.length - scored.length} kept` : ""}.
      ${state.missing ? `<br>⚠ Spotify has no detailed analysis for ${state.missing} song(s), so simpler rules apply there.` : ""}</div><div class="list">`;
    state.ordered.forEach((t, i) => {
      const A = t.ana;
      html += `<div class="trk">
        <span class="muted" style="width:20px;text-align:right;flex:none">${i + 1}</span>
        ${trackMeta(t)}
        ${state.src?.keepPos?.has(t.uid) ? `<span title="Keeps its position">📌</span>` : ""}
        <div class="side">${A?.bpm ? Math.round(A.bpm) + " BPM" : "– BPM"} · ${A?.cam ? A.cam.label : "–"}<br>
          Energy <span class="bar"><i style="width:${Math.round((t.feat?.energy ?? 0.5) * 100)}%"></i></span></div>
        <button class="ib" data-up="${i}" ${i === 0 ? "disabled" : ""} title="Move up">↑</button>
        <button class="ib" data-down="${i}" ${i === state.ordered.length - 1 ? "disabled" : ""} title="Move down">↓</button>
      </div>`;
      const p = state.plan[i];
      if (p) html += `<div class="tr" data-tr="${i}" style="--q:${p.kept ? "var(--spice-subtext)" : qColor(p.quality)}">${transitionInfo(p, t, state.ordered[i + 1])}</div>`;
    });
    html += `</div>
      <div class="actions">
        <button class="btn sec" id="pmx-back">Back</button>
        <button class="btn sec" id="pmx-reopt">Optimize again</button>
        <button class="btn sec" id="pmx-anc" title="Picks a striking point for each transition (drop, chorus, start or end of vocals) if that doesn't make it worse, and varies them">Automatic anchors</button>
        ${inplace ? `<div class="muted" style="align-self:center">The current order is backed up and can be restored.</div>` : ""}
        <button class="btn" id="pmx-create">${inplace ? "Apply changes to “" + esc(state.src.name) + "”" : "Create playlist with mix"}</button>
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
      setBusy("Looking for striking anchor points …");
      try {
        const n = await autoAnchors((k, m) => { state.busy = `Looking for striking anchor points … ${k}/${m}`; render(); });
        Spicetify.showNotification(n ? `${n} transition${n === 1 ? " now uses" : "s now use"} a striking point.` : "No anchor was better than the free plan.");
      } catch (e) { console.warn("[PlaylistMixer] anchors", e); }
      state.busy = ""; render();
    });
    $("#pmx-reopt").addEventListener("click", async () => {
      setBusy("Looking for a better order …");
      try {
        const ex = state.mode === "existing" && state.src;
        const wt = ex ? workingTracks() : null;
        state.ordered = !ex
          ? await optimizeMix(state.ordered, state.depth, (m) => { state.busy = m; render(); })
          : state.target === "keep"
            ? keepOrder(wt)
            : await optimizeMix(wt, state.depth, (m) => { state.busy = m; render(); }, sourceConstraints(wt));
        await planAll((k, n) => { state.busy = `Fine-tuning the transitions … ${k}/${n}`; render(); });
      } catch (e) {
        console.error(e);
        notify("Error: " + e.message, true);
      }
      setBusy("");
    });
    $("#pmx-create").addEventListener("click", async () => {
      const name = state.mode === "existing" && state.src
        ? state.src.name + " (Mix)"
        : state.name.trim() || `${state.theme.trim() || "My"} Mix`;
      setBusy(inplace ? "Reordering the playlist …" : "Creating playlist …");
      try {
        const r = inplace
          ? await applyToExisting((m) => { state.busy = m; render(); })
          : await createMixedPlaylist(name, (m) => { state.busy = m; render(); });
        if (r.backupPartial) {
          notify(`“${state.src.name}” reordered, ${r.ok} transition${r.ok === 1 ? "" : "s"} set. Storage full: newly added songs will not be removed automatically when you restore.`, true);
        } else {
          notify(inplace
            ? `“${state.src.name}” reordered, ${r.ok} transition${r.ok === 1 ? "" : "s"} set${r.kept ? `, ${r.kept} kept` : ""}${r.skipped ? `, ${r.skipped} skipped` : ""}.`
            : `“${name}” created, ${r.ok} transition${r.ok === 1 ? "" : "s"} set${r.skipped ? `, ${r.skipped} skipped` : ""}.`);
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
        notify("The playlist could not be created: " + e.message, true);
      }
      setBusy("");
    });
  }

