// NAME: Playlist Mixer
// DESCRIPTION: Erstellt Playlists zu einem Thema (mit Song-/Künstler-Vorlagen), lässt dich jeden Vorschlag
//              annehmen oder ablehnen, sortiert sie wie ein DJ und schreibt die Übergänge direkt in Spotifys Mix.
//              Lernt aus echten Mix-Übergängen (deinen eigenen und gespeicherten Mixen).
// VERSION: 2.0

(function PlaylistMixer() {
  if (
    !(window.Spicetify && Spicetify.Player && Spicetify.PopupModal && Spicetify.GraphQL?.Definitions &&
      Spicetify.Platform?.PlaylistAPI && Spicetify.Platform?.PlaylistMixingAPI && Spicetify.Topbar)
  ) {
    setTimeout(PlaylistMixer, 500);
    return;
  }

  const P = Spicetify.Platform;
  // GraphQL erst beim Aufruf holen: Spotify stellt Request manchmal erst nach dem Start der Erweiterung bereit
  const G = { get Request() { return Spicetify.GraphQL.Request; }, get Definitions() { return Spicetify.GraphQL.Definitions; } };
  const MIX = P.PlaylistMixingAPI;
  const RECIPE = "automix.auto_transition_recipe";

  // ---------------------------------------------------------------------------
  // Hilfsfunktionen
  // ---------------------------------------------------------------------------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const notify = (msg, isError) => Spicetify.showNotification?.(msg, isError);
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtTime = (sec) => {
    sec = Math.max(0, Math.round(sec));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  };
  const img = (u) => (u && u.startsWith("spotify:image:") ? "https://i.scdn.co/image/" + u.slice(14) : u || "");
  const idOf = (uri) => uri.split(":").pop();
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const songKey = (t) => {
    let title = (t.name || "").trim().toLowerCase();
    const suffix = /(?:\s+-\s+.+|\s*\([^()]*\)|\s*\[[^[\]]*\])$/;
    // Auch kombinierte Versionszusätze abtrennen, ohne den Titel zu leeren.
    while (true) {
      const base = title.replace(suffix, "").trimEnd();
      if (!base || base === title) break;
      title = base;
    }
    return `${title}|${(t.artists?.[0]?.name || "").toLowerCase()}`;
  };

  // bricht nach ms ab (Spotify antwortet direkt nach Änderungen manchmal sehr langsam)
  const withTimeout = (promise, ms) => Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error("Zeitüberschreitung")), ms))]);

  // Anfrage an Spotifys interne Dienste (CosmosAsync gibt es in neueren Spotify-Versionen nicht mehr)
  async function spGet(url, headers = {}) {
    if (Spicetify.CosmosAsync?.get) return Spicetify.CosmosAsync.get(url, null, headers);
    const tok = P.AuthorizationAPI?.getState?.()?.token?.accessToken;
    const r = await fetch(url, { headers: { authorization: "Bearer " + tok, accept: "application/json", ...headers } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }

  // Abspielen – mit Ausweichweg, falls Spicetify.Player.playUri (noch) nicht bereit ist
  async function playUri(uri) {
    try { return await Spicetify.Player.playUri(uri); }
    catch { return P.PlayerAPI?.play?.({ uri }, { featureIdentifier: "playlist-mixer" }, {}); }
  }

  // Fenster nur schließen, wenn wirklich eines offen ist (sonst wirft Spotify "React error #40")
  function closeModal() {
    try { if (document.querySelector(".GenericModal__overlay, .GenericModal")) Spicetify.PopupModal.hide(); } catch {}
  }

  async function safe(fn) {
    try {
      return await fn();
    } catch (e) {
      console.warn("[PlaylistMixer]", e);
      return null;
    }
  }

  // führt fn für alle items mit begrenzter Parallelität aus
  async function pool(items, n, fn) {
    const queue = items.map((it, i) => [it, i]);
    const worker = async () => {
      while (queue.length) {
        const [it, i] = queue.shift();
        await fn(it, i);
      }
    };
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  }

  function store(key, value) {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem("playlistMixer:" + key) || "null");
      localStorage.setItem("playlistMixer:" + key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn("[PlaylistMixer] storage", e);
      return value === undefined ? null : false;
    }
  }

  // ---------------------------------------------------------------------------
  // Spotify-Daten (nur interne Schnittstellen des Clients – die Web-API ist für Erweiterungen gesperrt)
  // ---------------------------------------------------------------------------
  function artistsFromGql(t) {
    const artists = (t?.artists?.items || []).map((a) => ({ name: a.profile?.name || "", uri: a.uri })).filter((a) => a.name);
    if (!artists.length) {
      const first = t?.firstArtist?.items?.[0];
      if (first?.profile?.name) artists.push({ name: first.profile.name, uri: first.uri });
    }
    return artists;
  }

  function trackFromGql(t) {
    if (!t?.uri?.startsWith("spotify:track:")) return null;
    return {
      uri: t.uri,
      id: idOf(t.uri),
      name: t.name,
      artists: artistsFromGql(t),
      image: t.albumOfTrack?.coverArt?.sources?.slice().sort((a, b) => (a.width || 0) - (b.width || 0))[0]?.url || "",
      duration: (t.duration?.totalMilliseconds || 0) / 1000,
    };
  }

  function trackFromItem(i) {
    if (!i?.uri?.startsWith("spotify:track:") || i.isLocal) return null;
    const imgs = i.album?.images || [];
    return {
      uri: i.uri,
      id: idOf(i.uri),
      name: i.name,
      artists: (i.artists || []).map((a) => ({ name: a.name, uri: a.uri })),
      image: img((imgs.find((x) => x.label === "small") || imgs[0])?.url),
      duration: (i.duration?.milliseconds || 0) / 1000,
    };
  }

  async function search(term, n = 20) {
    const r = await G.Request(G.Definitions.searchModalResults, {
      searchTerm: term, offset: 0, limit: n, numberOfTopResults: n, includeAudiobooks: false, includePreReleases: false,
      includeLocalConcertsField: false, includeArtistHasConcertsField: false, includeAuthors: false, includeEpisodeContentRatingsV2: false,
    });
    const items = r?.data?.searchV2?.topResultsV2?.itemsV2 || [];
    const out = { artists: [], tracks: [], playlists: [] };
    for (const { item } of items) {
      const d = item?.data;
      if (!d?.uri) continue;
      if (item.__typename === "ArtistResponseWrapper")
        out.artists.push({
          type: "artist", uri: d.uri, id: idOf(d.uri), name: d.profile?.name, sub: "Künstler",
          image: d.visuals?.avatarImage?.sources?.slice().sort((a, b) => (a.width || 0) - (b.width || 0))[0]?.url || "",
        });
      else if (item.__typename === "TrackResponseWrapper") {
        const t = trackFromGql(d);
        if (t) out.tracks.push(t);
      } else if (item.__typename === "PlaylistResponseWrapper") out.playlists.push({ uri: d.uri, name: d.name });
    }
    return out;
  }

  async function playlistTracks(uri, limit = 80) {
    const r = await safe(() => P.PlaylistAPI.getContents(uri, { limit }));
    return (r?.items || []).map(trackFromItem).filter(Boolean);
  }

  const artistCache = new Map();
  async function artistInfo(uri) {
    if (artistCache.has(uri)) return artistCache.get(uri);
    const r = await safe(() => G.Request(G.Definitions.queryArtistOverview, { uri, locale: "", includePrerelease: false }));
    const a = r?.data?.artistUnion;
    const small = (src) => src?.slice().sort((p, q) => (p.width || 0) - (q.width || 0))[0]?.url || "";
    const d = a?.discography || {};
    const rels = [...(d.latest ? [d.latest] : []), ...(d.singles?.items || []).flatMap((x) => x.releases?.items || []), ...(d.albums?.items || []).flatMap((x) => x.releases?.items || [])];
    const cities = a?.stats?.topCities?.items || [];
    const byCountry = new Map();
    cities.forEach((c) => c.country && byCountry.set(c.country, (byCountry.get(c.country) || 0) + (c.numberOfListeners || 1)));
    const info = {
      discovered: (a?.relatedContent?.discoveredOnV2?.items || []).map((x) => x?.data?.name).filter(Boolean),
      country: [...byCountry.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || "",
      name: a?.profile?.name || "",
      image: small(a?.visuals?.avatarImage?.sources),
      top: (d.topTracks?.items || []).map((x) => trackFromGql(x.track)).filter(Boolean),
      related: (a?.relatedContent?.relatedArtists?.items || []).map((x) => ({ uri: x.uri, name: x.profile?.name, image: small(x.visuals?.avatarImage?.sources) })),
      releases: rels
        .filter((r) => r?.uri)
        .map((r) => ({ uri: r.uri, name: r.name, image: small(r.coverArt?.sources), date: r.date?.year ? new Date(r.date.year, (r.date.month || 1) - 1, r.date.day || 1).getTime() : 0 }))
        .filter((r, i, arr) => arr.findIndex((x) => x.uri === r.uri) === i),
    };
    if (a) artistCache.set(uri, info); // nach einer fehlgeschlagenen Anfrage beim nächsten Mal neu fragen
    return info;
  }

  async function radioTracks(seedUri, limit = 50) {
    const r = await safe(() =>
      spGet(`https://spclient.wg.spotify.com/inspiredby-mix/v2/seed_to_playlist/${seedUri}?response-format=json`)
    );
    const pl = r?.mediaItems?.[0]?.uri;
    return pl ? playlistTracks(pl, limit) : [];
  }

  // BPM, Tonart, Energie …
  const featCache = new Map();
  function camelot(key, mode) {
    if (key == null || key < 0) return null;
    const num = mode === 1 ? ((key * 7 + 7) % 12) + 1 : ((key * 7 + 4) % 12) + 1;
    return { num, letter: mode === 1 ? "B" : "A", label: `${num}${mode === 1 ? "B" : "A"}` };
  }
  async function features(track) {
    if (featCache.has(track.id)) return (track.feat = featCache.get(track.id));
    let failed = false;
    const f = await safe(async () => {
      try {
        return await spGet(`https://spclient.wg.spotify.com/audio-attributes/v1/audio-features/${track.id}?format=json`);
      } catch (e) {
        // 404 ist eine Antwort (Song ohne Audio-Merkmale), alles andere ein Fehler
        failed = (e?.status ?? e?.code) !== 404 && e?.message !== "HTTP 404";
        throw e;
      }
    });
    const feat = {
      known: !!f?.tempo,
      bpm: f?.tempo || null,
      key: f?.key ?? null,
      mode: f?.mode ?? null,
      energy: f?.energy ?? 0.5,
      valence: f?.valence ?? 0.5,
      dance: f?.danceability ?? 0.5,
      acoustic: f?.acousticness ?? 0.3,
      loudness: f?.loudness ?? -8,
    };
    feat.cam = camelot(feat.key, feat.mode);
    if (f?.duration_ms && !track.duration) track.duration = f.duration_ms / 1000;
    if (!failed) featCache.set(track.id, feat); // nach einem Fehler beim nächsten Mal neu fragen
    return (track.feat = feat);
  }

