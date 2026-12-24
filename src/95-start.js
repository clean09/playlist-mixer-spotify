  // ---------------------------------------------------------------------------
  // Einbindung in Spotify: eigene Seite, Button auf Playlist-Seiten, Rechtsklick-Menüs
  // ---------------------------------------------------------------------------
  let pageMode = false;
  const hasPage = () => (Spicetify.Config?.custom_apps || []).includes("playlist-mixer");
  const MIXER_ICON = `<svg role="img" height="16" width="16" viewBox="0 0 24 24" fill="currentColor"><path d="M4 3h2v8H4zm0 12h2v6H4zm-2-3h6v2H2zm9-9h2v4h-2zm0 8h2v10h-2zm-2-3h6v2H9zm9-5h2v12h-2zm0 15h2v3h-2zm-2-3h6v2h-6z"/></svg>`;

  function makeRoot(page) {
    root = document.createElement("div");
    root.className = "pmx" + (page ? " page" : "");
    root.addEventListener("click", (e) => e.stopPropagation());
  }
  function openModal() {
    pageMode = false;
    makeRoot(false);
    render();
    Spicetify.PopupModal.display({ title: "Playlist Mixer", content: root, isLarge: true });
  }
  // öffnet den Mixer – als eigene Seite (falls installiert), sonst als Fenster
  function openMixer(opts = {}) {
    if (hasPage()) {
      if (pageMode && root?.isConnected) applyOpen(opts);
      else {
        state.pendingOpen = opts;
        P.History.push("/playlist-mixer");
      }
    } else {
      openModal();
      applyOpen(opts);
    }
  }
  const open = () => openMixer((store("pending") || []).length ? { mode: "pending" } : {});

  async function applyOpen(o = {}) {
    if (!o.mode) return render();
    state.step = "setup";
    state.mode = o.mode;
    if (o.mode === "new" && o.seed && !state.seeds.some((s) => s.uri === o.seed.uri)) state.seeds.push(o.seed);
    if (o.mode !== "existing" || !o.playlist) return render();
    if (o.target) state.target = o.target;
    setBusy("Lade Playlist und prüfe die vorhandenen Übergänge …");
    try {
      state.ownLists = await ownPlaylists(); // aktuell halten (auch für gerade erstellte Playlists)
      await loadSource(o.playlist);
      if (!state.ownLists.some((l) => l.uri === o.playlist)) state.target = "copy"; // fremde Playlist: nur als Kopie
      if (o.action === "suggest") {
        state.busy = "Suche passende Songs für diese Playlist …";
        render();
        state.songSugg = await suggestForPlaylist(workingTracks());
      }
    } catch (e) {
      console.error(e);
      notify("Playlist konnte nicht geladen werden: " + e.message, true);
    }
    setBusy("");
  }

  window.PlaylistMixer = {
    mount(el) {
      el.innerHTML = `<div class="pmx-head">${MIXER_ICON.replace('height="16" width="16"', 'height="32" width="32"')}<div><h1>Playlist Mixer</h1>
        <div class="pmx-sub">Playlists erstellen, wie ein DJ mixen und aktuell halten</div></div></div>`;
      pageMode = true;
      makeRoot(true);
      el.appendChild(root);
      const o = state.pendingOpen;
      state.pendingOpen = null;
      if (o) applyOpen(o);
      else render();
    },
    unmount() {
      if (pageMode) { root = null; pageMode = false; }
    },
    open: openMixer,
  };

  // Eigener Button oben nur, wenn die Seite nicht installiert ist (sonst zeigt Spotify schon deren Symbol)
  const topBtn = hasPage() ? null : new Spicetify.Topbar.Button("Playlist Mixer", MIXER_ICON, open);
  // Zähler für gefundene neue Songs am Symbol der Seite bzw. am Button
  function updateBadge() {
    const n = (store("pending") || []).length;
    if (topBtn) try { topBtn.label = n ? `Playlist Mixer – ${n} neue Songs` : "Playlist Mixer"; } catch {}
    const els = topBtn?.element ? [topBtn.element] : [...document.querySelectorAll('a[href="/playlist-mixer"], [aria-label="Playlist Mixer"], [aria-label^="Playlist Mixer –"]')].filter((e) => !e.closest(".pmx-page"));
    for (const el of els) {
      el.classList.add("pmx-top");
      el.dataset.pmxCount = n ? String(n) : "";
      el.title = n ? `Playlist Mixer – ${n} neue Songs` : "Playlist Mixer";
    }
  }
  updateBadge();
  setInterval(updateBadge, 30000);

  // Button auf Playlist-Seiten neben Shuffle & Co.
  function playlistFromPath() {
    const m = P.History.location?.pathname?.match(/^\/playlist\/([A-Za-z0-9]+)/);
    return m ? "spotify:playlist:" + m[1] : null;
  }
  function injectBarButton() {
    if (!playlistFromPath()) return;
    const slot = document.querySelector('[data-testid="action-bar-row-actions"]');
    if (!slot || slot.querySelector(".pmx-bar-btn")) return;
    const tpl = slot.querySelector("button");
    const b = document.createElement("button");
    b.className = (tpl?.className || "") + " pmx-bar-btn";
    b.setAttribute("aria-label", "Im Playlist Mixer öffnen");
    b.title = "Playlist Mixer: Übergänge verbessern, neu sortieren, Songs hinzufügen";
    const wrap = tpl?.querySelector("span")?.className || "";
    b.innerHTML = `<span class="${esc(wrap)}" aria-hidden="true">${MIXER_ICON.replace('height="16" width="16"', 'height="24" width="24"')}</span>`;
    b.addEventListener("click", () => {
      const uri = playlistFromPath();
      if (uri) openMixer({ mode: "existing", playlist: uri, target: "keep" });
    });
    slot.appendChild(b);
  }
  let barTimer;
  new MutationObserver(() => { clearTimeout(barTimer); barTimer = setTimeout(() => { injectBarButton(); updateBadge(); safe(async () => injectMixUI()); }, 200); }).observe(document.body, { childList: true, subtree: true });

  // Rechtsklick-Menüs
  safe(async () => (state.ownLists = await ownPlaylists()));
  if (Spicetify.ContextMenu?.Item) {
    const { Item, SubMenu } = Spicetify.ContextMenu;
    const one = (uris, kind) => uris.length === 1 && uris[0].startsWith(`spotify:${kind}:`);
    const own = (uri) => !!state.ownLists?.some((l) => l.uri === uri);
    const watched = (uri) => !!(store("watches") || {})[uri];
    const icon = "playlist";
    const plItems = [
      new Item("Übergänge verbessern", ([u]) => openMixer({ mode: "existing", playlist: u, target: "keep" }), ([u]) => own(u)),
      new Item("Neu sortieren & mixen", ([u]) => openMixer({ mode: "existing", playlist: u, target: own(u) ? "inplace" : "copy" })),
      new Item("Passende Songs hinzufügen", ([u]) => openMixer({ mode: "existing", playlist: u, target: "keep", action: "suggest" }), ([u]) => own(u)),
      new Item("Neue Songs der Künstler vorschlagen", ([u]) => {
        const name = state.ownLists?.find((l) => l.uri === u)?.name || "Playlist";
        setWatch(u, name, "ask");
        notify(`„${name}“ wird beobachtet – neue passende Songs erscheinen im Playlist Mixer.`);
        setTimeout(() => safe(() => checkWatches().then(updateBadge)), 2000);
      }, ([u]) => own(u) && !watched(u)),
      new Item("Beobachtung beenden", ([u]) => { setWatch(u, "", "off"); notify("Beobachtung beendet."); }, ([u]) => watched(u)),
    ];
    new SubMenu("Playlist Mixer", plItems, (uris) => one(uris, "playlist")).register();

    new Item("Playlist Mixer: neue Playlist mit diesem Künstler", async ([u]) => {
      const info = await artistInfo(u);
      openMixer({ mode: "new", seed: { type: "artist", uri: u, id: idOf(u), name: info.name || "Künstler", sub: "Künstler", image: info.image } });
    }, (uris) => one(uris, "artist"), icon).register();

    new Item("Playlist Mixer: neue Playlist aus diesem Song", async ([u]) => {
      const r = await safe(() => G.Request(G.Definitions.getTrack, { uri: u }));
      const t = r?.data?.trackUnion;
      const artists = artistsFromGql(t);
      openMixer({ mode: "new", seed: { type: "track", uri: u, id: idOf(u), name: t?.name || "Song", sub: artists.map((a) => a.name).join(", "), artists, image: t?.albumOfTrack?.coverArt?.sources?.[0]?.url || "" } });
    }, (uris) => one(uris, "track"), icon).register();
  }
})();
