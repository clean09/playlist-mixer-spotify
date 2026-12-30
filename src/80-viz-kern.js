  // ---------------------------------------------------------------------------
  // Song-Visualizer – abstrakt (WebGL, Rückkopplung wie die Xbox-360-/PS2-Visualizer), Oberfläche im Awwwards-Stil.
  // Reagiert auf Bass/Mitten/Höhen (20 ms), Beats/Taktanfänge, Gesang, Lyrics und Songteile (Drops),
  // Farben aus Stimmung, Thema und Cover.
  // ---------------------------------------------------------------------------
  const VIZ_SCENES = ["crystal", "tunnel", "gyroid", "blob", "terrain", "rings"];
  const VIZ_SCENE_NAMES = { crystal: "Kristall", tunnel: "Röhrenflug", gyroid: "Gyroid", blob: "Morph", terrain: "Klanglandschaft", rings: "Neon-Ringe" };
  const VIZ_CALM_SCENES = ["gyroid", "blob", "terrain", "rings"];
  const VIZ_MODES = { full: "Voll", calm: "Ruhig", dock: "Leiste unten" };
  // Themen: Farbstimmung (hues, wird mit den Coverfarben gemischt), flache Stil-Pools (styles), Wörter für die Erkennung
  // und eine eigene flache Effekt-Ebene (siehe FS_THEME)
  const VIZ_THEMES = {
    herbst: { label: "Herbst", hues: [24, 36, 10, 48], scenes: ["gyroid", "blob"], styles: ["feuer", "glut", "lava", "mosaik"], words: ["herbst", "autumn", "fall", "oktober", "october", "november", "laub", "leaves", "blätter", "cozy", "kürbis", "pumpkin"] },
    winter: { label: "Winter", hues: [205, 215, 190, 235], scenes: ["crystal", "terrain"], styles: ["regen", "lava", "mosaik", "neon"], words: ["winter", "schnee", "snow", "weihnacht", "christmas", "xmas", "dezember", "december", "frost", "ice", "eis", "kalt", "cold", "snowflake", "schneeflocke"] },
    sommer: { label: "Sommer", hues: [42, 28, 178, 190], scenes: ["blob", "tunnel"], styles: ["lava", "glut", "feuer", "mosaik"], words: ["sommer", "summer", "strand", "beach", "sun", "sonne", "sonnenschein", "urlaub", "vacation", "juli", "august", "tropical", "pool", "holiday"] },
    fruehling: { label: "Frühling", hues: [335, 95, 310, 55], scenes: ["blob", "gyroid"], styles: ["lava", "mosaik", "neon", "regen"], words: ["frühling", "fruehling", "spring", "blumen", "flower", "flowers", "blüte", "bloom", "april", "mai", "blossom", "petal"] },
    nacht: { label: "Nacht", hues: [238, 262, 215, 285], scenes: ["tunnel", "terrain"], styles: ["neon", "regen", "glut", "retro"], words: ["nacht", "night", "midnight", "mitternacht", "moon", "mond", "moonlight", "stars", "sterne", "late", "dunkel", "dark", "insomnia", "nachts", "tonight", "darkwave"] },
    regen: { label: "Regen", hues: [212, 200, 228, 190], scenes: ["gyroid", "terrain"], styles: ["regen", "glut", "lava"], words: ["regen", "rain", "sad", "traurig", "tränen", "tears", "grau", "grey", "storm", "sturm", "lonely", "einsam", "raindrop", "tropfen"] },
    party: { label: "Party", hues: [300, 185, 330, 200], scenes: ["tunnel", "rings"], styles: ["neon", "retro", "mosaik", "feuer"], words: ["party", "club", "rave", "techno", "house", "dance", "turn up", "hype", "workout", "gym", "banger", "festival", "edm", "tanzen", "feiern"] },
    liebe: { label: "Liebe", hues: [342, 352, 320, 12], scenes: ["blob", "rings"], styles: ["lava", "mosaik", "glut", "regen"], words: ["liebe", "love", "herz", "heart", "valentin", "crush", "romance", "kiss", "baby", "küssen", "verliebt"] },
    chill: { label: "Chill", hues: [165, 195, 140, 38], scenes: ["gyroid", "blob"], styles: ["lava", "regen", "glut", "mosaik"], words: ["chill", "lofi", "lo-fi", "relax", "sleep", "schlaf", "study", "focus", "calm", "acoustic", "morning", "sunday", "ambient", "entspannt"] },
    meer: { label: "Meer", hues: [195, 185, 210, 170], scenes: ["blob", "terrain"], styles: ["regen", "lava", "glut", "mosaik"], words: ["meer", "ocean", "sea", "ozean", "wellen", "waves", "tide", "ebbe", "flut", "anker", "anchor", "sail", "segel", "island", "insel", "tauchen", "diver", "küste", "coast", "surf"] },
    stadt: { label: "Stadt", hues: [290, 190, 330, 45], scenes: ["tunnel", "rings"], styles: ["neon", "retro", "mosaik", "glut"], words: ["city", "stadt", "urban", "street", "straße", "strasse", "downtown", "taxi", "metro", "berlin", "hood", "block", "highway", "autobahn", "traffic", "skyline", "hip hop", "rap", "trap", "drill"] },
    wald: { label: "Wald", hues: [120, 95, 150, 60], scenes: ["gyroid", "blob"], styles: ["lava", "regen", "glut", "mosaik"], words: ["wald", "forest", "tree", "baum", "bäume", "nature", "natur", "wolf", "moos", "fox", "fuchs", "pine", "wild", "mountain", "berg", "camp", "folk", "country"] },
    weltraum: { label: "Weltraum", hues: [265, 300, 225, 185], scenes: ["tunnel", "crystal"], styles: ["neon", "glut", "lava", "mosaik"], words: ["space", "weltall", "galaxy", "galaxie", "planet", "orbit", "astronaut", "rocket", "rakete", "cosmos", "kosmos", "universe", "universum", "mars", "alien", "moonwalk", "starship"] },
    wut: { label: "Wut & Feuer", hues: [8, 22, 0, 40], scenes: ["crystal", "tunnel"], styles: ["feuer", "glut", "neon", "retro"], words: ["feuer", "fire", "flame", "flamme", "burn", "brenn", "rage", "wut", "angry", "hass", "hate", "inferno", "hölle", "hell", "devil", "teufel", "glut", "furious", "metal"] },
    retro: { label: "Retro 80er", hues: [320, 45, 275, 190], scenes: ["tunnel", "rings"], styles: ["retro", "neon", "mosaik", "glut"], words: ["80s", "80er", "retro", "synthwave", "vhs", "arcade", "cassette", "kassette", "1984", "disco", "funk", "miami", "vaporwave", "pixel", "newwave", "eighties"] },
  };
  const VIZ_THEME_KEYS = Object.keys(VIZ_THEMES);

  // Jedes Wort im Text zählt je Thema höchstens einmal, auch wenn mehrere Listenwörter passen ("flower" und "flowers").
  // Trefferzahl: kurze Wörter nur als ganzes Wort, ab 5 Buchstaben auch als Wortanfang ("schneeflocken" trifft "schnee")
  function vizThemeCount(text, words) {
    const low = (text || "").toLowerCase();
    if (!low) return 0;
    const toks = low.split(/[^a-zäöüß0-9]+/).filter(Boolean);
    let n = 0;
    const single = [];
    for (const w of words) {
      if (w.includes(" ") || w.includes("-")) {
        const isWord = c => /[a-zäöüß0-9]/.test(c ?? "");
        let i = -1;
        while ((i = low.indexOf(w, i + 1)) >= 0) {
          if (!isWord(low[i - 1]) && !isWord(low[i + w.length])) n++;
        }
      }
      else single.push(w);
    }
    for (const t of toks) if (single.some((w) => t === w || (w.length >= 5 && t.startsWith(w)))) n++;
    return n;
  }
  // texts: [{ text, w, cap }] – Playlistname zählt am stärksten, dann Titel, Genres, Album, Lyrics (viele kleine Treffer), Künstler
  function vizDetectTheme(texts) {
    let best = null, bestScore = 0.85;
    for (const [key, th] of Object.entries(VIZ_THEMES)) {
      let sc = 0;
      for (const { text, w, cap } of texts) sc += Math.min(cap || 3, vizThemeCount(text, th.words)) * w;
      if (sc > bestScore) { bestScore = sc; best = key; }
    }
    return best;
  }
  const hexToHsl = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return null;
    const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    let h = 0, s = 0;
    if (mx !== mn) {
      const dd = mx - mn;
      s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn);
      h = (mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4) * 60;
    }
    return { h, s: s * 100, l: l * 100 };
  };
  const hueMix = (a, b, t) => { const dd = ((((b - a) % 360) + 540) % 360) - 180; return (a + dd * t + 360) % 360; };
  function hsl(h, s, l) { // -> [r,g,b] 0..1
    h = ((h % 360) + 360) % 360 / 360; s = Math.max(0, Math.min(1, s / 100)); l = Math.max(0, Math.min(1, l / 100));
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
  }

  function vizPalette(f, themeKey, albumHex) {
    const v = f?.valence ?? 0.5, e = f?.energy ?? 0.5;
    let h = (v < 0.5 ? 250 + (v / 0.5) * 70 : 320 + ((v - 0.5) / 0.5) * 85) % 360; // melancholisch blau → fröhlich gold
    const th = themeKey && VIZ_THEMES[themeKey];
    if (th) h = hueMix(h, th.hues[0], 0.75);
    const alb = hexToHsl(albumHex);
    if (alb && alb.s > 15) h = hueMix(h, alb.h, th ? 0.4 : 0.3); // Thema und Cover mischen
    return {
      h, h2: th ? hueMix(h, th.hues[1], 0.6) : (h + 40) % 360, h3: th ? th.hues[2] : (h + 180) % 360, h4: th ? th.hues[3] : (h + 300) % 360,
      s: 55 + e * 40, l: 50 + v * 8, energy: e, valence: v, dance: f?.dance ?? 0.5, acoustic: f?.acoustic ?? 0.3,
    };
  }
  function vizMoodWords(f) {
    if (!f?.known) return [];
    const w = [f.energy > 0.72 ? "energiegeladen" : f.energy < 0.38 ? "ruhig" : "lebendig", f.valence > 0.62 ? "fröhlich" : f.valence < 0.35 ? "melancholisch" : "nachdenklich"];
    if (f.dance > 0.72) w.push("tanzbar");
    if (f.acoustic > 0.6) w.push("akustisch");
    return w;
  }

  // Lyrics: Schlüsselwörter lösen abstrakte Effekte aus, Stimmung der Zeile färbt kurz um
  const LYRIC_FX = [
    { fx: "cool", words: ["regen", "rain", "träne", "tears", "tear", "wein", "weinen", "weint", "cry", "storm", "sturm", "schnee", "snow", "kalt", "cold", "eis", "ice"] },
    { fx: "warm", words: ["liebe", "love", "herz", "heart", "kuss", "kiss", "kisses", "feuer", "fire", "flamme", "brenn", "burn", "burning", "heiß", "hot", "sonne", "sun"] },
    { fx: "sky", words: ["stern", "star", "stars", "nacht", "night", "mond", "moon", "moonlight", "himmel", "sky", "galaxy", "fly", "flying", "flieg"] },
    { fx: "gold", words: ["geld", "money", "cash", "gold", "racks", "rich", "reich", "diamant", "diamond", "euro", "dollar"] },
    { fx: "flash", words: ["blitz", "lightning", "boom", "bang", "explo", "crash", "shot", "knall"] },
  ];
  const LYRIC_POS = ["glück", "happy", "lach", "lachen", "lacht", "smile", "schön", "beautiful", "frei", "freiheit", "free", "party", "feiern", "good", "love", "liebe", "high"];
  const LYRIC_NEG = ["traurig", "sad", "allein", "alone", "schmerz", "pain", "dunkel", "dark", "tot", "dead", "hass", "hate", "lonely", "einsam", "verloren", "lost"];
  function lyricEvents(text) {
    const toks = (text || "").toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
    const hit = (words) => words.some((w) => {
      const long = w.length >= 5;
      return toks.some((t) => t === w || (long && t.startsWith(w)));
    });
    const fx = LYRIC_FX.filter((g) => hit(g.words)).map((g) => g.fx);
    const pos = LYRIC_POS.filter((w) => hit([w])).length, neg = LYRIC_NEG.filter((w) => hit([w])).length;
    return { fx, mood: Math.max(-1, Math.min(1, (pos - neg) * 0.5)) };
  }

  let vizGenreCache = null;
  async function vizLoadTrack(item, opt = {}) {
    const uri = item?.uri;
    // direkt nach einem Liedwechsel fehlen dem Player manchmal noch Titel und Cover: kurz darauf warten statt ein Lied ohne Namen zu zeigen
    for (let i = 0; uri && !item.name && i < 12; i++) { const cur = Spicetify.Player.data?.item; if (cur?.uri === uri && cur.name) item = cur; else await sleep(250); }
    const d = { uri, ok: false, beats: [], beatIdx: 0, lyrics: [], sections: [] };
    if (!uri?.startsWith("spotify:track:")) return d;
    const me = MIX._metadataExtensionsAPI;
    const r = await safe(() => withTimeout(me.fetch([uri, KIND.BEATS, KIND.VOCALS, KIND.ATTR, KIND.WAVE]), 15000));
    const ext = r?.[uri] || {};
    const w = ext[KIND.WAVE];
    if (w?.lows?.length) {
      d.per = (w.sampleWindowSizeMs || 20) / 1000;
      d.low = normalize(Float32Array.from(w.lows));
      d.mid = normalize(Float32Array.from(w.mids));
      d.high = normalize(Float32Array.from(w.highs));
      d.ok = true;
    }
    d.beats = (ext[KIND.BEATS]?.beats || []).map((b) => ({ t: b.time, down: b.value === 1 }));
    const vb = asBytes(ext[KIND.VOCALS]);
    if (vb) {
      const f = pbFields(vb);
      const sr = f.find((x) => x.f === 1)?.v, hop = f.find((x) => x.f === 4)?.v, data = f.find((x) => x.f === 5)?.v;
      if (sr && hop && data instanceof Uint8Array) { d.voc = data; d.vocPer = hop / sr; }
    }
    d.bpm = ext[KIND.ATTR]?.bpm || null;
    d.key = ext[KIND.ATTR]?.key?.camelotKey?.value || "";
    d.dur = (item.duration?.milliseconds || Spicetify.Player.data?.duration || 0) / 1000 || (d.low ? d.low.length * d.per : 0);
    // Songteile: Energie pro 8 Takte vergleichen – große Sprünge (Drop, Refrain) = neuer Teil
    if (d.ok) {
      const downs = d.beats.filter((b) => b.down).map((b) => b.t);
      const block = d.bpm ? (240 / d.bpm) * 8 : 15;
      const n = Math.max(1, Math.floor(d.dur / block));
      const en = [];
      for (let k = 0; k < n; k++) {
        const a = Math.floor((k * block) / d.per), b = Math.floor(((k + 1) * block) / d.per);
        let s = 0, c = 0;
        for (let i = a; i < b && i < d.low.length; i++) { s += d.low[i] * 0.6 + d.mid[i] * 0.4; c++; }
        en.push(c ? s / c : 0);
      }
      let last = 0;
      for (let k = 1; k < n; k++) {
        if (Math.abs(en[k] - en[k - 1]) > 0.12 || k - last >= 4) {
          let t = k * block;
          const near = downs.reduce((p, q) => (Math.abs(q - t) < Math.abs(p - t) ? q : p), t);
          d.sections.push({ t: near, up: en[k] > en[k - 1] + 0.12 });
          last = k;
        }
      }
    }
    const t = { uri, id: idOf(uri), artists: [] };
    d.feat = await safe(() => features(t));
    const ly = await safe(() =>
      withTimeout(spGet(`https://spclient.wg.spotify.com/color-lyrics/v2/track/${idOf(uri)}?format=json&vocalRemoval=false&market=from_token`, { "app-platform": "WebPlayer" }), 10000)
    );
    const rawLines = (ly?.lyrics?.lines || []).map((l) => {
      const o = { t: +l.startTimeMs / 1000, text: (l.words || "").trim() };
      if (l.syllables?.length) o.syl = l.syllables.map((x) => [+x.startTimeMs / 1000, +x.numChars || 0]);
      if (+l.endTimeMs > 0) o.end = +l.endTimeMs / 1000;
      return o;
    }).filter((l) => l.text && l.text !== "♪");
    if (ly?.lyrics?.syncType && ly.lyrics.syncType !== "UNSYNCED") d.lyrics = rawLines;
    else if (rawLines.length && d.voc) {
      // Lyrics ohne Zeitangaben: Zeilen auf die Stellen verteilen, an denen laut Gesangserkennung gesungen wird
      const segs = [];
      let start = null;
      for (let i = 0; i <= d.voc.length; i++) {
        const on = i < d.voc.length && d.voc[i] > 50;
        const tt = i * d.vocPer;
        if (on && start == null) start = tt;
        if (!on && start != null) {
          if (segs.length && start - segs[segs.length - 1][1] < 0.6) segs[segs.length - 1][1] = tt;
          else segs.push([start, tt]);
          start = null;
        }
      }
      const sung = segs.filter(([a, b]) => b - a > 0.8);
      const total = sung.reduce((x, [a, b]) => x + b - a, 0);
      const words = rawLines.map((l) => l.text.split(/\s+/).length);
      const allWords = words.reduce((a, b) => a + b, 0);
      if (total > 10 && allWords) {
        let acc = 0;
        d.lyrics = rawLines.map((l, k) => {
          let pos = (acc / allWords) * total;
          acc += words[k];
          for (const [a, b] of sung) { if (pos <= b - a) return { t: a + pos, text: l.text }; pos -= b - a; }
          return { t: sung[sung.length - 1][1], text: l.text };
        });
        d.lyricsEstimated = true;
      }
    }
    const lc = ly?.colors?.background;
    d.albumHex = lc != null ? "#" + ((lc >>> 0) & 0xffffff).toString(16).padStart(6, "0") : null; // Spotifys Lyrics-Farbe passt zum Cover
    if (!d.albumHex) d.albumHex = (await safe(() => Spicetify.colorExtractor?.(uri)))?.VIBRANT || null;
    const ctxUri = Spicetify.Player.data?.context?.uri || Spicetify.Player.data?.context_uri || "";
    d.ctxName = ctxUri.startsWith("spotify:playlist:") ? (await safe(() => P.PlaylistAPI.getMetadata(ctxUri)))?.name || "" : "";
    // Genres des ersten Künstlers (gemerkt, damit nicht jedes Mal gefragt wird)
    const aid = (item.artists?.[0]?.uri || "").split(":")[2];
    if (aid) {
      vizGenreCache = vizGenreCache || new Map();
      if (!vizGenreCache.has(aid)) vizGenreCache.set(aid, (await safe(() => withTimeout(spGet(`https://api.spotify.com/v1/artists/${aid}`), 4000)))?.genres?.join(" , ") || "");
      d.genres = vizGenreCache.get(aid);
    }
    d.autoTheme = vizDetectTheme([
      { text: d.ctxName, w: 3, cap: 2 }, { text: item.name, w: 2, cap: 2 }, { text: d.genres, w: 1.5, cap: 2 }, { text: item.album?.name, w: 1, cap: 2 },
      { text: (d.lyrics || []).map((l) => l.text).join(" "), w: 0.25, cap: 5 }, { text: (item.artists || []).map((a) => a.name).join(" "), w: 0.5, cap: 1 },
    ]);
    d.title = item.name || "";
    d.artist = (item.artists || []).map((a) => a.name).join(", ");
    const imgs = item.album?.images || item.images || [];
    d.coverUrl = img((imgs.find((x) => x.label === "xlarge" || x.label === "large") || imgs[imgs.length - 1] || imgs[0])?.url);
    if (!opt.noCover) d.coverInfo = await safe(() => vizCover(d.coverUrl));
    return d;
  }

