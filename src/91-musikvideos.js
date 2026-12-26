  // ---------------------------------------------------------------------------
  // Musikvideos aus, solange gemixt wird: Spotify spielt bei Songs mit Video sonst
  // das Video, und darin funktionieren Übergänge und die Vorschau nicht.
  // Wieder an nur, wenn der Mixer sie selbst ausgeschaltet hat.
  // ---------------------------------------------------------------------------
  const VIDEO_KEY = "music-video-disabled";
  const mixMetaCache = new Map();
  async function playlistMixOn(uri) {
    const hit = mixMetaCache.get(uri);
    if (hit && Date.now() - hit.t < 60000) return hit.on;
    const md = await safe(() => P.PlaylistAPI.getMetadata(uri));
    const on = md?.formatListData?.attributes?.mix === "true";
    mixMetaCache.set(uri, { on, t: Date.now() });
    return on;
  }
  let videoBusy = false;
  async function syncMusicVideos() {
    if (videoBusy || !P.ProductStateAPI?.setValues) return;
    videoBusy = true;
    try {
      const st = P.PlayerAPI?.getState?.();
      const ctx = st?.context;
      let mixing = ctx?.metadata?.mix === "true";
      const pv = MIX.getTransitionPreviewState?.()?.status;
      if (!mixing) mixing = !!pv && pv !== "idle";
      if (!mixing) { const pg = playlistFromPath(); if (pg) mixing = await playlistMixOn(pg); } // Mix-Ansicht: Vorschau braucht es auch
      const cur = (await P.ProductStateAPI.getValues())?.[VIDEO_KEY];
      if (mixing && cur !== "1") {
        await P.ProductStateAPI.setValues({ [VIDEO_KEY]: "1" });
        store("videosOffByMixer", true);
      } else if (!mixing && cur === "1" && store("videosOffByMixer")) {
        await P.ProductStateAPI.setValues({ [VIDEO_KEY]: "0" });
        store("videosOffByMixer", false);
      }
    } catch (e) {
      console.warn("[PlaylistMixer] music videos", e);
    }
    videoBusy = false;
  }
  Spicetify.Player.addEventListener("songchange", () => syncMusicVideos());
  Spicetify.Player.addEventListener("onplaypause", () => syncMusicVideos());
  P.History?.listen?.(() => setTimeout(syncMusicVideos, 300));
  setInterval(syncMusicVideos, 15000);
  setTimeout(syncMusicVideos, 3000);

