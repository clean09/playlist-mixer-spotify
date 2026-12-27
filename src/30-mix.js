  // ---------------------------------------------------------------------------
  // Vorlagen (Presets) von Spotifys Mix
  // ---------------------------------------------------------------------------
  const PRESETS = {
    2: "Überblendung (Blend)",
    4: "Fließend (Melt)",
    17: "Welle (Wave)",
    1: "Ausblende (Fade)",
    3: "Einblende (Rise)",
    21: "Anstieg (Surge)",
    11: "Harter Übergang (Slam)",
    20: "Auflösen (Dissolve)",
    22: "Nachglühen (Afterglow)",
    10: "Filter ein und aus",
    19: "Tiefpass ein und aus",
    8: "Filter-Ausblende",
  };
  const MORE_PRESETS = {
    5: "Bass-Wechsel + Filter aus",
    6: "Bass-Wechsel + Echo",
    7: "Bass- und Mitten-Wechsel",
    9: "Filter-Einblende",
    12: "Hall-Schnitt",
    13: "Riser-Schnitt",
    14: "Hall + Riser-Schnitt",
    15: "Echo-Schnitt",
    16: "Bass-Wechsel am Ende",
    18: "Bass-Wechsel + Tiefpass aus",
  };
  const presetName = (id) => PRESETS[id] || MORE_PRESETS[id] || `Vorlage #${id}`;
  const BEAT_PRESETS = [2, 4, 17, 3, 21, 22, 10, 19, 13, 6, 7, 16, 15, 18];
  const NOBEAT_PRESETS = [1, 20, 11, 8, 22, 15, 12, 13, 14, 9];
  // Lautstärke folgt dem Gesang: singt ein Song allein, wird er kurz lauter und der andere leiser.
  // outC/inC: Spotifys Lautstärkekurven der Vorlage ({curves:[{points:[{x,y}], start, end}], …}), x lokal 0..1
  const CUT_PRESETS = [11, 12, 13, 14, 15]; // harte Schnitte – Kurve nicht verändern
  function curveAt(cv, x) {
    for (const seg of cv.curves || []) {
      if (x < seg.start - 1e-9 || x > seg.end + 1e-9) continue;
      const u = seg.end > seg.start ? (x - seg.start) / (seg.end - seg.start) : 0, pts = seg.points || [];
      if (!pts.length) return null;
      for (let k = 1; k < pts.length; k++)
        if (u <= pts[k].x + 1e-9) { const a = pts[k - 1], b = pts[k], f = b.x > a.x ? (u - a.x) / (b.x - a.x) : 1; return (a.y ?? 0) + f * ((b.y ?? 0) - (a.y ?? 0)); }
      return pts[pts.length - 1].y ?? 0;
    }
    return null;
  }
  function shapeVolume(outC, inC, c, A, B) {
    if (!outC?.curves?.length || !inC?.curves?.length || !c || !A?.voc || !B?.voc) return null;
    const ys = [outC, inC].flatMap((cv) => cv.curves.flatMap((g) => (g.points || []).map((q) => q.y ?? 0)));
    if (ys.some((y) => y < -1e-6 || y > 1 + 1e-6)) return null; // unbekannte Werte-Skala: lieber nichts ändern
    const D = c.D, sp = c.speedB || 1, dt = 0.1, N = Math.floor(D / dt) + 1;
    const def = c.loopId ? LOOP_DEF[c.loopId] : null;
    const segs = def ? loopSegs(def, c.sA, D, A.barLen / 4) : null;
    const posA = (t) => { if (!segs) return c.sA + t; for (const g of segs) if (t <= g.t1 + 1e-6) return g.len ? g.p0 + ((t - g.t0) % g.len) : g.p0 + (t - g.t0); return c.endA; };
    const solo = new Int8Array(N); // 1 = nur A singt, 2 = nur B singt
    for (let k = 0; k < N; k++) {
      const t = k * dt, va = at(A.voc, posA(t)), vb = at(B.voc, c.sB + t * sp);
      solo[k] = va > 0.55 && vb < 0.25 ? 1 : vb > 0.55 && va < 0.25 ? 2 : 0;
    }
    // zusammenhängende Gesangsstellen (kurze Pausen zwischen Wörtern überbrücken)
    const wins = [];
    for (let k = 0; k < N; ) {
      if (!solo[k]) { k++; continue; }
      const who = solo[k];
      let e = k, gap = 0;
      for (let j = k + 1; j < N; j++) { if (solo[j] === who) { e = j; gap = 0; } else if (solo[j] && solo[j] !== who) break; else if (++gap > 4) break; }
      const t0 = k * dt, t1 = e * dt;
      if (t1 - t0 >= 1.5 && t0 / D > 0.08 && t1 / D < 0.95) wins.push({ who, t0, t1 });
      k = e + 1;
    }
    const gainOf = (cv, x) => clamp(curveAt(cv, x) ?? 0, 0, 1);
    const env = new Float32Array(N), whoAt = new Int8Array(N);
    let used = 0;
    for (const w of wins.sort((x, y) => y.t1 - y.t0 - (x.t1 - x.t0))) {
      if (used >= 2) break;
      // lohnt sich nur, wenn der Sänger dort spürbar leiser ist, als er werden kann
      const xm = (w.t0 + w.t1) / 2 / D, g = gainOf(w.who === 1 ? outC : inC, xm);
      if ((1 - g) * 0.6 < 0.12) continue;
      used++;
      for (let k = 0; k < N; k++) {
        const t = k * dt;
        const e = t < w.t0 ? clamp(1 - (w.t0 - t) / 0.5, 0, 1) : t > w.t1 ? clamp(1 - (t - w.t1) / 0.8, 0, 1) : 1;
        const sm = e * e * (3 - 2 * e);
        if (sm > env[k]) { env[k] = sm; whoAt[k] = w.who; }
      }
    }
    if (!used) return null;
    const P = 64, outPts = [], inPts = [];
    for (let k = 0; k < P; k++) {
      const x = k / (P - 1), i = Math.min(N - 1, Math.round((x * D) / dt)), e = env[i], who = whoAt[i];
      let go = gainOf(outC, x), gi = gainOf(inC, x);
      if (e > 0) {
        if (who === 1) { go += (1 - go) * 0.6 * e; gi *= 1 - 0.35 * e; }
        else { gi += (1 - gi) * 0.6 * e; go *= 1 - 0.35 * e; }
      }
      outPts.push({ x, y: +go.toFixed(4) });
      inPts.push({ x, y: +gi.toFixed(4) });
    }
    return { out: { ...clone(outC), curves: [{ points: outPts, start: 0, end: 1 }] }, in: { ...clone(inC), curves: [{ points: inPts, start: 0, end: 1 }] }, count: used };
  }
  const volStyleCache = new Map();
  function volumeStyleFor(presetId, vidOverride) {
    const k = presetId + "|" + (vidOverride ?? "");
    if (!volStyleCache.has(k))
      volStyleCache.set(k, (async () => {
        let vid = vidOverride;
        if (vid == null) vid = (await MIX.getStylesForPresetIds([presetId]))?.presetStyles?.[0]?.volumeStyle?.id;
        if (!vid) return null;
        return (await MIX.getVolumeStylesForVolumeStyleIds([vid]))?.volumeStyles?.[0] || null;
      })().catch(() => null));
    return volStyleCache.get(k);
  }
  async function vocalVolume(p, A, B) {
    if (!p.cand || CUT_PRESETS.includes(p.presetId)) return null;
    const po = p.presetObj?.id === p.presetId ? p.presetObj : null;
    const st = await volumeStyleFor(p.presetId, po?.volumeStyleOverride?.id);
    const outC = po?.volumeOutCurveOverride || st?.fadeOutCurves, inC = po?.volumeInCurveOverride || st?.fadeInCurves;
    try { return shapeVolume(outC, inC, p.cand, A, B); } catch (e) { console.warn("[PMX] Lautstärkekurve", e); return null; }
  }

  // kurze Erklärung zu besonderen Übergängen (Vorlage + Situation)
  function specialNote(p) {
    const c = p.cand;
    if (!c) return "";
    if (p.presetId === 13 && c.dropHit) return p.beat ? "✦ Drop-Landung: Spannung baut sich auf, der neue Song setzt genau im Drop ein" : "✦ Riser-Schnitt direkt in den Drop des neuen Songs";
    return { 15: "✦ Echo-Schnitt: der alte Song friert als Echo ein, der neue startet kraftvoll", 12: "✦ Hall-Abgang in den ruhigeren Song",
      14: "✦ Hall und Riser: der alte Song verhallt, Spannung baut sich auf, dann setzt der neue ein",
      6: "✦ Bass-Wechsel mit Echo – kaschiert den Satzschnitt", 7: "✦ Bass und Mitten wechseln getrennt – die Tonarten reiben sich nicht",
      16: "✦ Der Bass des neuen Songs setzt erst am Ende ein", 18: "✦ Refrain läuft weiter, der neue Song übernimmt mit dem Bass",
      9: "✦ Filter-Einblende in ein leises Intro" }[p.presetId] || "";
  }

  // ---------------------------------------------------------------------------
  // Audio-Analyse: Beats, Gesang, Wellenform, typische Übergangspunkte (Spotify-intern)
  // ---------------------------------------------------------------------------
  const KIND = { BEATS: 217, VOCALS: 218, ATTR: 222, WAVE: 237, POINTS: 247 };
  const STEP = 0.1; // Raster der Analyse in Sekunden
  const anaCache = new Map();

  function pbFields(u8) {
    const out = [];
    let p = 0;
    const varint = () => {
      let r = 0, s = 0;
      while (p < u8.length) {
        const b = u8[p++];
        r += (b & 0x7f) * 2 ** s; s += 7;
        if (!(b & 0x80)) return r;
      }
      return null;
    };
    // A damaged block can still contain complete fields; stop at the first incomplete one.
    // Check the length of the view, not the backing buffer (a nested field may be a subarray).
    while (p < u8.length) {
      const key = varint();
      if (key === null) break;
      const f = Math.floor(key / 8), wt = key & 7;
      if (wt === 0) {
        const v = varint();
        if (v === null) break;
        out.push({ f, v });
      }
      else if (wt === 1) {
        if (u8.length - p < 8) break;
        out.push({ f, v: new DataView(u8.buffer, u8.byteOffset + p, 8).getFloat64(0, true) }); p += 8;
      }
      else if (wt === 5) {
        if (u8.length - p < 4) break;
        out.push({ f, v: new DataView(u8.buffer, u8.byteOffset + p, 4).getFloat32(0, true) }); p += 4;
      }
      else if (wt === 2) {
        const len = varint();
        if (!Number.isSafeInteger(len) || len > u8.length - p) break;
        out.push({ f, v: u8.subarray(p, p + len) }); p += len;
      }
      else break;
    }
    return out;
  }
  const asBytes = (v) => (v instanceof Uint8Array ? v : v?.value instanceof Uint8Array ? v.value : null);

  function resample(arr, period, N) {
    const out = new Float32Array(N);
    if (!arr?.length || !period) return out;
    for (let i = 0; i < N; i++) {
      const a = Math.floor((i * STEP) / period), b = Math.max(a, Math.floor(((i + 1) * STEP) / period) - 1);
      let m = 0, c = 0;
      for (let k = a; k <= b && k < arr.length; k++) { m += arr[k]; c++; }
      out[i] = c ? m / c : 0;
    }
    return out;
  }
  function normalize(a) {
    const s = Array.from(a).filter((_, i) => i % 7 === 0).sort((x, y) => x - y);
    const p = s[Math.floor(s.length * 0.95)] || 1;
    for (let i = 0; i < a.length; i++) a[i] = Math.min(1, a[i] / p);
    return a;
  }

  function buildAnalysis(t, d) {
    const A = { ok: false, uri: t.uri };
    const attr = d?.[KIND.ATTR];
    A.bpm = attr?.bpm || t.feat?.bpm || null;
    const cv = attr?.key?.camelotKey?.value;
    A.cam = cv ? { num: parseInt(cv, 10), letter: cv.slice(-1), label: cv } : t.feat?.cam || null;
    const beats = d?.[KIND.BEATS]?.beats || [];
    A.dur = t.duration || (beats.length ? beats[beats.length - 1].time + 2 : 0);
    if (!A.dur || beats.length < 32 || !A.bpm) return A;
    A.downbeats = beats.filter((b) => b.value === 1).map((b) => b.time);
    if (A.downbeats.length < 8) return A;
    const N = Math.ceil(A.dur / STEP) + 2;
    A.N = N;

    // Gesangsaktivität (0..1)
    A.voc = new Float32Array(N);
    const vb = asBytes(d?.[KIND.VOCALS]);
    if (vb) {
      const f = pbFields(vb);
      const sr = f.find((x) => x.f === 1)?.v, hop = f.find((x) => x.f === 4)?.v, data = f.find((x) => x.f === 5)?.v;
      if (sr && hop && data instanceof Uint8Array) {
        const v = resample(Array.from(data, (x) => x / 100), hop / sr, N);
        for (let i = 0; i < N; i++) A.voc[i] = Math.min(1, v[i]);
        A.hasVoc = true;
      }
    }
    // Wellenform: Bass / Mitten / Höhen (0..1)
    const w = d?.[KIND.WAVE];
    const per = (w?.sampleWindowSizeMs || 20) / 1000;
    A.low = normalize(resample(w?.lows, per, N));
    A.mid = normalize(resample(w?.mids, per, N));
    A.high = normalize(resample(w?.highs, per, N));
    A.en = new Float32Array(N);
    let sum = 0;
    for (let i = 0; i < N; i++) { A.en[i] = (A.low[i] + A.mid[i] + A.high[i]) / 3; sum += A.en[i]; }
    A.enMean = sum / N || 0.3;
    A.hasWave = !!w?.lows?.length;
    // typische Übergangspunkte aus echten Nutzer-Mixen: Typ 1/2 = Ausstieg (Start/Ende), 3/4 = Einstieg (Start/Ende)
    A.points = [];
    const pb = asBytes(d?.[KIND.POINTS]);
    if (pb)
      for (const e of pbFields(pb)) {
        if (e.f !== 1 || !(e.v instanceof Uint8Array)) continue;
        const g = pbFields(e.v);
        if (!g.length) continue;
        A.points.push({ type: g.find((x) => x.f === 1)?.v, t: (g.find((x) => x.f === 2)?.v || 0) / 1000, w: g.find((x) => x.f === 3)?.v || 0 });
      }
    // Phrasen: Taktanfänge im 4er-/8er-Raster + Stellen, an denen sich die Energie deutlich ändert
    const barLen = 240 / A.bpm;
    A.barLen = barLen;
    A.phrase = A.downbeats.map((tm, i) => {
      const before = meanOf(A.en, tm - 4 * barLen, tm), after = meanOf(A.en, tm, tm + 4 * barLen);
      const nov = Math.min(1, (Math.abs(after - before) / (A.enMean || 0.3)) * 1.5);
      const grid = i % 16 === 0 ? 1 : i % 8 === 0 ? 0.8 : i % 4 === 0 ? 0.45 : 0.1;
      return Math.min(1, grid * 0.6 + nov * 0.7);
    });
    const near = (tm, types) => A.points.some((p) => types.includes(p.type) && Math.abs(p.t - tm) < 1.5);
    A.outIdx = [], A.inIdx = [];
    A.downbeats.forEach((tm, i) => {
      const good = i % 4 === 0 || A.phrase[i] > 0.55;
      if (tm >= Math.max(A.dur * 0.45, A.dur - 150) && tm <= A.dur - 3 && (good || near(tm, [1, 2]))) A.outIdx.push(i);
      if (tm <= Math.min(A.dur * 0.4, 70) && (good || i === 0 || near(tm, [3, 4]))) A.inIdx.push(i);
    });
    // Drops: Energie und Bass setzen nach einem leiseren Teil stark ein (nur erste Hälfte – dort steigt der neue Song ein)
    A.dropIdx = [];
    A.downbeats.forEach((tm, i) => {
      if (tm < 6 || tm > A.dur * 0.55 || !(i % 4 === 0 || A.phrase[i] > 0.6) || (t.feat?.known && t.feat.energy < 0.5)) return;
      if (A.dropIdx.length && tm - A.downbeats[A.dropIdx[A.dropIdx.length - 1]] < 4 * barLen) return; // nur ein Drop pro Stelle
      const bE = meanOf(A.en, tm - 2 * barLen, tm), aE = meanOf(A.en, tm, tm + 2 * barLen);
      const bL = meanOf(A.low, tm - 2 * barLen, tm), aL = meanOf(A.low, tm, tm + 2 * barLen);
      if (aE > A.enMean * 1.05 && aE > bE * 1.35 && aL > bL * 1.4 + 0.05) A.dropIdx.push(i);
    });
    A.drops = A.dropIdx.map((i) => A.downbeats[i]);
    // Refrain: 8-Takt-Stücke, die sich im Song wiederholen und voll klingen
    A.hook = new Float32Array(A.downbeats.length);
    const H = 8, cands = [];
    for (let i = 0; i + H < A.downbeats.length; i += 2) cands.push(i);
    const vecs = cands.map((i) => {
      const v = [], t0 = A.downbeats[i];
      for (let k = 0; k < H * 2; k++) {
        const x = t0 + (k * barLen) / 2, y = x + barLen / 2;
        v.push(meanOf(A.en, x, y), meanOf(A.voc, x, y) * 0.8, meanOf(A.low, x, y) * 0.6, meanOf(A.high, x, y) * 0.6);
      }
      const m = v.reduce((q, z) => q + z, 0) / v.length;
      const c = v.map((z) => z - m), nrm = Math.hypot(...c) || 1;
      return c.map((z) => z / nrm);
    });
    cands.forEach((i, a) => {
      let best = 0;
      cands.forEach((j, b) => {
        if (Math.abs(A.downbeats[j] - A.downbeats[i]) < 14 * barLen) return;
        let d = 0;
        for (let k = 0; k < vecs[a].length; k++) d += vecs[a][k] * vecs[b][k];
        if (d > best) best = d;
      });
      const t0 = A.downbeats[i], t1 = t0 + H * barLen;
      const en = meanOf(A.en, t0, t1) / (A.enMean || 0.3);
      const vc = A.hasVoc ? Math.min(1, Math.max(0.3, meanOf(A.voc, t0, t1) * 1.6)) : 0.8;
      A.hook[i] = clamp((best - 0.6) / 0.35, 0, 1) * clamp((en - 0.8) / 0.5, 0, 1) * vc;
    });
    A.hookIdx = cands
      .filter((i) => A.hook[i] > 0.4 && A.downbeats[i] >= A.dur * 0.35 && A.downbeats[i] + H * barLen <= A.dur - 8)
      .sort((x, y) => A.hook[y] - A.hook[x])
      .slice(0, 8);
    A.ok = A.outIdx.length > 0 && A.inIdx.length > 0;
    return A;
  }

  function meanOf(arr, t0, t1) {
    if (!arr) return 0;
    const a = Math.max(0, Math.floor(t0 / STEP)), b = Math.min(arr.length - 1, Math.ceil(t1 / STEP));
    let m = 0, c = 0;
    for (let i = a; i <= b; i++) { m += arr[i]; c++; }
    return c ? m / c : 0;
  }
  const at = (arr, t) => arr[Math.min(arr.length - 1, Math.max(0, Math.round(t / STEP)))];

  async function analyzeTracks(tracks, onProgress) {
    const me = MIX._metadataExtensionsAPI;
    const todo = tracks.filter((t) => !anaCache.has(t.uri));
    let done = tracks.length - todo.length;
    for (let i = 0; i < todo.length; i += 8) {
      const chunk = todo.slice(i, i + 8);
      const res = await safe(() =>
        Promise.race([
          me.fetch(...chunk.map((t) => [t.uri, KIND.BEATS, KIND.VOCALS, KIND.ATTR, KIND.WAVE, KIND.POINTS])),
          sleep(30000).then(() => null),
        ])
      );
      // A failed or timed-out request must stay retryable. Caching an empty
      // analysis here permanently hides a transient Spotify/API failure.
      // A successful response may still omit a URI, which is a valid
      // no-analysis result and is intentionally cached below.
      if (res == null) continue;
      for (const t of chunk) {
        anaCache.set(t.uri, buildAnalysis(t, res?.[t.uri]));
        onProgress?.(++done, tracks.length);
      }
    }
    for (const t of tracks) t.ana = anaCache.get(t.uri);
  }

  // ---------------------------------------------------------------------------
  // Bewertung eines Übergangs – Kern der Optimierung
  // ---------------------------------------------------------------------------
  function camCost(a, b) {
    if (!a || !b) return 1.5;
    const d = Math.min(Math.abs(a.num - b.num), 12 - Math.abs(a.num - b.num));
    if (a.letter === b.letter) return d === 0 ? 0 : d === 1 ? 0.5 : d === 2 ? 2 : 3 + d * 0.3;
    return d === 0 ? 0.5 : d === 1 ? 2.5 : 3.5;
  }
  function bpmMatch(a, b) {
    let best = { pct: 99, ratio: 1 };
    if (!a || !b) return best;
    for (const r of [1, 2, 0.5]) {
      const pct = (Math.abs(a - b * r) / a) * 100;
      if (pct < best.pct) best = { pct, ratio: r };
    }
    return best;
  }
  function crowd(A, types, tm, tol) {
    let s = 0;
    for (const p of A.points) if (types.includes(p.type) && Math.abs(p.t - tm) <= tol) s += p.w;
    return Math.min(1, s * 2);
  }

  // Effekte (auf den ausklingenden Song) und Loops – IDs aus Spotifys Mix
  const FX = {
    0: "Kein Effekt",
    5: "Echo ½ Beat (ausklingen)",
    11: "Echo 1 Beat (ausklingen)",
    4: "Echo ½ Beat (mit Schnitt)",
    3: "Hall (ausklingen)",
    2: "Hall (mit Schnitt)",
    8: "Delay ½ Beat (mit Schnitt)",
  };
  const LOOPS = {
    0: "Kein Loop", 2: "Loop 4 Beats", 3: "Loop 8 Beats", 4: "Loop 16 Beats", 5: "Loop-Rolle (Aufbau)",
    32: "Phrasen-Loop (8 Takte)", 33: "Später Loop (Song läuft erst weiter)", 34: "Loop-Aufbau 16 → 2 Beats",
    35: "Refrain-Loop (8 Takte)", 36: "Refrain-Loop (4 Takte)",
  };
  // Ablauf eines Loops: Blöcke mit Länge in Beats, start/end = Anteil der Übergangsdauer.
  // 2–4 sind Spotifys eigene Loops; ab 32 eigene Block-Folgen (loopingOutBlocksOverride).
  const LOOP_DEF = {
    2: { blocks: [{ beats: 4, start: 0, end: 1 }], cost: 0.9 },
    3: { blocks: [{ beats: 8, start: 0, end: 1 }], cost: 0.7 },
    4: { blocks: [{ beats: 16, start: 0, end: 1 }], cost: 0.45 },
    32: { style: 4, blocks: [{ beats: 32, start: 0, end: 1 }], cost: 0.3,
      note: "Phrasen-Loop: eine ganze 8-Takt-Phrase des alten Songs läuft unter dem neuen weiter" },
    33: { style: 4, blocks: [{ beats: 16, start: 0.45, end: 1 }], cost: 0.3,
      note: "Später Loop: der alte Song läuft erst normal weiter, dann wiederholt sich seine letzte Phrase" },
    34: { style: 4, build: true, cost: 0.55,
      blocks: [{ beats: 16, start: 0.15, end: 0.55 }, { beats: 8, start: 0.55, end: 0.75 }, { beats: 4, start: 0.75, end: 0.9 }, { beats: 2, start: 0.9, end: 1 }],
      note: "Loop-Aufbau: die Wiederholung wird immer kürzer und baut Spannung auf" },
    35: { style: 4, hook: true, blocks: [{ beats: 32, start: 0, end: 1 }], cost: 0.5,
      note: "Refrain-Loop: der Refrain des alten Songs läuft als Loop über das Intro des neuen" },
    36: { style: 4, hook: true, blocks: [{ beats: 16, start: 0, end: 1 }], cost: 0.6,
      note: "Refrain-Loop: ein Stück aus dem Refrain des alten Songs läuft als Loop weiter" },
  };
  const AUTO_LOOPS = [0, 4, 32, 33, 34, 35, 36];
  // Abschnitte im alten Song während des Übergangs: frei (Song läuft) oder Loop (Stück wird wiederholt)
  function loopSegs(def, sA, D, beatLen) {
    const segs = [];
    let t = 0, cur = sA, L = null;
    for (const b of def.blocks) {
      const s0 = b.start * D, e0 = b.end * D;
      if (s0 > t + 1e-6) { segs.push({ t0: t, t1: s0, p0: cur }); cur += s0 - t; L = null; }
      if (L == null) L = cur; // der Loop greift an der Stelle, an der der Song gerade ist
      segs.push({ t0: s0, t1: e0, p0: L, len: b.beats * beatLen });
      t = e0;
    }
    return segs;
  }
  const LEN_BIAS = { short: 0.3, balanced: 0, long: -0.3, xlong: -0.6 };

  // bewertet einen konkreten Übergang; kleinere Kosten = besser
  // loopId: Teil des alten Songs wird wiederholt (nur im Takt), siehe LOOP_DEF
  function evalCand(A, B, iA, iB, bars, ctx, loopId = 0) {
    const sA = A.downbeats[iA], sB = B.downbeats[iB];
    if (sA == null || sB == null) return null;
    const D = ctx.beat ? bars * A.barLen : bars;
    const sp = ctx.speedB;
    const def = loopId ? LOOP_DEF[loopId] : null;
    if (loopId && !def) return null;
    let segs = null, loops = [], endA = sA + D;
    if (def) {
      segs = loopSegs(def, sA, D, A.barLen / 4);
      loops = segs.filter((g) => g.len);
      if (!loops.length || loops[0].t1 - loops[0].t0 < loops[0].len * 1.25) return null; // Loop muss sich hörbar wiederholen
      endA = Math.max(...segs.map((g) => g.p0 + (g.len ? Math.min(g.len, g.t1 - g.t0) : g.t1 - g.t0)));
    }
    const endB = sB + D * sp;
    if (endA > A.dur - 0.2 || endB > B.dur * 0.7) return null;
    const posA = (t) => {
      if (!segs) return sA + t;
      for (const g of segs) if (t <= g.t1 + 1e-6) return g.len ? g.p0 + ((t - g.t0) % g.len) : g.p0 + (t - g.t0);
      return endA;
    };
    let vo = 0, both = 0, bass = 0, mid = 0, n = 0;
    for (let t = 0; t <= D; t += 0.25) {
      const ta = posA(t), tb = sB + t * sp;
      const va = at(A.voc, ta), vb = at(B.voc, tb);
      const x = t / D, w = 1 - Math.abs(x - 0.5) * 1.2; // in der Mitte sind beide Songs am lautesten
      vo += Math.min(va, vb) * w;
      if (va > 0.5 && vb > 0.5) both += 0.25;
      bass += Math.min(at(A.low, ta), at(B.low, tb)) * w;
      mid += Math.min(at(A.mid, ta), at(B.mid, tb)) * w;
      n += w;
    }
    vo /= n; bass /= n; mid /= n;
    const tailA = A.dur - endA;
    let cutA, loopCost = 0;
    if (def) {
      // Nahtstellen des Loops: läuft dort gerade Gesang, hört man den Sprung
      const L = loops[0].p0, Lend = L + loops[0].len;
      cutA = Math.max(meanOf(A.voc, Lend - 0.4, Lend + 0.2), meanOf(A.voc, L - 0.3, L + 0.3)) * 1.5;
      const vocLoop = meanOf(A.voc, L, Lend);
      const loopEn = meanOf(A.en, L, Lend) / (A.enMean || 0.3);
      loopCost += def.cost + vocLoop * (def.hook ? 0.4 : 1.6);
      if (!def.hook) loopCost += Math.max(0, 0.75 - loopEn) * 2.2; // ausgedünntes Outro-Ende klingt als Loop leer
      if (def.hook) loopCost -= (A.hook?.[iA] || 0) * 1.8;
    } else cutA = tailA > 3 ? meanOf(A.voc, endA - 0.3, endA + 1.5) : 0;
    const midSentenceB = sB > 1.5 ? meanOf(B.voc, sB - 1.2, sB) : 0; // neuer Song setzt mitten im Satz ein
    const outroA = meanOf(A.en, sA, endA) / (A.enMean || 0.3);
    const tol = Math.max(0.6, A.barLen / 4);
    const crowdBonus =
      crowd(A, [1], sA, tol) * 1.6 + crowd(A, [2], sA + D, tol) * 0.8 + crowd(B, [3], sB, tol) * 1.6 + crowd(B, [4], endB, tol) * 0.8;
    // Drop des neuen Songs: Übergang endet genau dort (im Takt) bzw. neuer Song startet im Drop (ohne Takt)
    const dTol = Math.max(0.3, (B.barLen || 2) / 8);
    const dropHit = !!B.drops?.some((d) => Math.abs((ctx.beat ? endB : sB) - d) < dTol);
    const startEnB = meanOf(B.en, sB, sB + Math.min(4, D * sp * 0.3)) / (B.enMean || 0.3);
    const introBass = meanOf(B.low, sB, sB + D * sp * 0.5);
    // übersprungener Gesang: Sekunden mit Gesang am Ende von A bzw. am Anfang von B, die man durch den Übergang nie hört
    let lostA = 0, lostB = 0;
    if (tailA > 3) for (let t = endA + 1.5; t < A.dur - 0.5 && lostA < 20; t += 0.5) if (at(A.voc, t) > 0.5) lostA += 0.5;
    if (sB > 3) for (let t = 0.5; t < sB - 1.2 && lostB < 20; t += 0.5) if (at(B.voc, t) > 0.5) lostB += 0.5;
    const midB = Math.max(0, midSentenceB - 0.15); // 0.15 ist das Grundrauschen der Gesangserkennung

    let cost = 0;
    cost += vo * 9 + Math.min(both, 12) * 0.35; // Gesang überlagert sich
    cost += cutA * (ctx.echoOk ? 2.2 : 3.5) + midB * (ctx.beat ? 2.4 : 4.5); // ein Echo-Out kann einen Schnitt kaschieren
    cost += bass * (ctx.beat ? 1.3 : 3) + (ctx.kc > 1 ? mid * ctx.kc * 1.3 : 0);
    // nicht zu viel von den Songs überspringen – Loops dürfen früher aussteigen (Refrain-Loop am meisten)
    cost += (Math.max(0, tailA - 15) / 25) * 2 * (def?.hook ? 0.15 : def ? 0.55 : 1) + (Math.max(0, sB - 25) / 25) * 2 * (dropHit && !ctx.beat ? 0.4 : 1);
    if (!def) cost += Math.max(0, outroA - 0.9) * 1.2; // ohne Loop besser im Outro aussteigen
    if (ctx.beat) cost += (1 - A.phrase[iA]) * 0.9 + (1 - B.phrase[iB]) * 0.9 + (bars === 4 ? 0.35 : 0);
    cost += loopCost;
    cost += lostA * 0.2 + lostB * 0.2;
    if (ctx.beat) {
      // starke Tempo-Anpassung hört man am Gesang – je länger der Übergang, desto mehr
      if (ctx.stretch > 3) cost += (ctx.stretch - 3) * (D / 30) * 0.5;
    } else {
      cost += (Math.max(0, tailA - 6) / 20) * 1.5;                              // ohne Takt nah am Liedende aussteigen
      if (sB > 3) cost += (Math.min(sB, 30) / 30) * (dropHit ? 0.5 : 1.2);        // und das neue Lied möglichst von vorn
      cost += Math.max(0, D - 4) * 0.15 * Math.min(1, outroA) * Math.min(1, startEnB); // zwei volle Rhythmen ohne Takt nur kurz mischen
    }
    if (dropHit && (ctx.beat || midSentenceB < 0.3)) cost -= ctx.beat ? (def?.build ? 1.7 : 1.0) : 1.2;
    // Längen-Vorliebe (deine Einstellung + gelernte Länge)
    const lenUnits = ctx.beat ? Math.log2(bars / 4) : Math.log2(D / 2);
    cost += (LEN_BIAS[state.lenPref] ?? 0) * lenUnits;
    if (ctx.prefBars) cost += Math.abs(Math.log2(bars) - Math.log2(ctx.prefBars)) * 0.2;
    cost -= crowdBonus;
    cost += ctx.base;
    return { cost, iA, iB, sA, sB, D, bars, endA, endB, vo, both, bass, mid, cutA, midSentenceB, crowd: crowdBonus, loopId, tailA, dropHit, startEnB, introBass, lostA, lostB };
  }

  // sucht den besten Übergang für ein Song-Paar (coarse = schneller Durchlauf für die Reihenfolge)
  function pairEval(A, B, opt = {}) {
    if (!A?.ok || !B?.ok) return null;
    // Spotify gleicht das Tempo nur direkt an (kein halbes/doppeltes Tempo), etwa bis ±8 %
    const bm = { pct: (Math.abs(A.bpm - B.bpm) / A.bpm) * 100, ratio: 1 };
    const beat = opt.beat ?? bm.pct <= 8;
    const speedB = opt.speedB ?? (beat ? A.bpm / B.bpm : 1);
    const kc = camCost(A.cam, B.cam);
    const ctx = {
      beat, speedB, kc, pct: bm.pct, prefBars: opt.prefBars, echoOk: true, stretch: beat ? Math.abs(1 - speedB) * 100 : 0,
      base: (beat ? bm.pct * 0.08 : 2.5 + Math.min(bm.pct, 40) * 0.03) + kc * 0.45,
    };
    const maxD = maxLenMs / 1000 - 0.5;
    const barsList = opt.bars ? [opt.bars] : beat ? [4, 8, 16, 32] : [2, 3, 4, 6, 8];
    const loops = beat && !opt.coarse && opt.loops !== false ? (opt.loopId != null ? [opt.loopId] : AUTO_LOOPS) : [beat ? opt.loopId || 0 : 0];
    const step = opt.coarse ? 2 : 1;
    const drops = B.dropIdx || [];
    // Festpunkte (opt.ancA / opt.ancB = { t, end }): die Stelle im alten bzw. neuen Lied, an der sich der Übergang festhält.
    // end = der Übergang soll dort enden, sonst dort beginnen. Abweichung kostet je Takt 10 (mehr, als die Regeln je ausgleichen) – alles Übrige bleibt frei.
    const ancTarget = (anc, D, sp) => (anc.end ? anc.t - D * sp : anc.t);
    const ancPen = (c) =>
      (opt.ancA ? (Math.abs(c.sA - ancTarget(opt.ancA, c.D, 1)) / A.barLen) * 10 : 0) + (opt.ancB ? (Math.abs(c.sB - ancTarget(opt.ancB, c.D, speedB)) / B.barLen) * 10 : 0);
    const nearIdx = (S, tm) => { let b = 0; for (let i = 1; i < S.downbeats.length; i++) if (Math.abs(S.downbeats[i] - tm) < Math.abs(S.downbeats[b] - tm)) b = i; return [b - 1, b, b + 1].filter((i) => i >= 0 && i < S.downbeats.length); };
    const pick = (c) => {
      if (!c) return;
      c.sel = c.cost + ancPen(c);
      if (!best || c.sel < best.sel) best = c;
    };
    let best = null;
    for (const bars of barsList) {
      if ((beat ? bars * A.barLen : bars) > maxD) continue;
      // Einstiege: übliche Punkte + so, dass der Drop des neuen Songs genau am Ende des Übergangs kommt
      const Dn = beat ? bars * A.barLen : bars;
      const ins = opt.ancB ? nearIdx(B, ancTarget(opt.ancB, Dn, speedB)) : [...new Set([...B.inIdx, ...(beat ? drops.map((k) => k - bars).filter((i) => i >= 0) : drops)])];
      for (const lp of loops) {
        const outs = opt.ancA ? nearIdx(A, ancTarget(opt.ancA, Dn, 1)) : LOOP_DEF[lp]?.hook ? A.hookIdx || [] : A.outIdx;
        for (let a = 0; a < outs.length; a += opt.ancA ? 1 : step)
          for (let b = 0; b < ins.length; b += opt.ancB ? 1 : step) {
            pick(evalCand(A, B, outs[a], ins[b], bars, ctx, lp));
          }
      }
    }
    if (!best && opt.loopId) return pairEval(A, B, { ...opt, loopId: 0 }); // gewählter Loop passt hier nicht
    if (best && !opt.coarse) {
      // Feinsuche: jeden Takt rund um den besten Kandidaten prüfen
      const base = best, fr = state.depth >= 180 ? 8 : 4;
      for (const bars of barsList)
        for (let da = -fr; da <= fr; da++)
          for (let db = -fr; db <= fr; db++) {
            const iA = base.iA + da, iB = base.iB + db;
            if (iA < 0 || iB < 0 || iA >= A.downbeats.length || iB >= B.downbeats.length) continue;
            if ((beat ? bars * A.barLen : bars) > maxD) continue;
            pick(evalCand(A, B, iA, iB, bars, ctx, base.loopId));
          }
    }
    if (best) Object.assign(best, { beat, speedB, kc, bpmPct: bm.pct });
    return best;
  }

  // Festpunkte zur Auswahl in der Oberfläche: markante Stellen des alten (out) bzw. neuen Lieds (in)
  function anchorOptions(S, side, beat) {
    if (!S?.ok) return [];
    const L = [], add = (label, t, end, kind) => { if (t >= 0 && t <= S.dur && !L.some((x) => Math.abs(x.t - t) < 2.5 && x.end === end)) L.push({ label, t: Math.round(t * 10) / 10, end, kind }); };
    const top = (types) => S.points.filter((q) => types.includes(q.type)).sort((x, y) => y.w - x.w).slice(0, 3).sort((x, y) => x.t - y.t);
    if (side === "out") {
      add("Liedende", S.dur - 0.5, 1, "ende");
      (S.hookIdx || []).map((i) => S.downbeats[i] + 8 * S.barLen).filter((t) => t > S.dur * 0.45).sort((x, y) => y - x).slice(0, 2).reverse().forEach((t) => add("nach Refrain " + fmtTime(t), t, 0, "refrain"));
      let lastVoc = 0; for (let t = S.dur * 0.5; t < S.dur; t += 0.5) if (at(S.voc, t) > 0.5) lastVoc = t;
      if (S.hasVoc && lastVoc && lastVoc < S.dur - 6) add("nach letztem Gesang " + fmtTime(lastVoc + 1), lastVoc + 1, 0, "gesangAus");
      top([1]).forEach((q) => add("beliebter Ausstieg " + fmtTime(q.t), q.t, 0, "beliebtAus"));
    } else {
      add("Liedanfang", 0, 0, "anfang");
      (S.drops || []).filter((t) => t < 75).slice(0, 2).forEach((t) => add("Drop " + fmtTime(t), t, beat ? 1 : 0, "drop"));
      let first = -1; for (let t = 0; t < S.dur * 0.5; t += 0.5) if (at(S.voc, t) > 0.5) { first = t; break; }
      if (S.hasVoc && first > 4) add("vor erstem Gesang " + fmtTime(first), beat ? first : Math.max(0, first - 2), beat ? 1 : 0, "gesangEin");
      top([3]).forEach((q) => add("beliebter Einstieg " + fmtTime(q.t), q.t, 0, "beliebtEin"));
    }
    return L;
  }

  // Effekt und Loop passend zur Situation
  function chooseFxLoop(c, a, b) {
    const de = (b.feat?.energy ?? 0.5) - (a.feat?.energy ?? 0.5);
    const eA = a.feat?.energy ?? 0.5;
    let fx = 0, loop = c.loopId || 0;
    if (!c.beat) {
      // Tempo passt nicht: Echo-/Hall-Out statt einfachem Ausblenden
      fx = c.cutA > 0.25 ? 11 : eA >= 0.5 ? 5 : 3;
    } else if (!loop) {
      if (c.cutA > 0.3) fx = 11; // abgeschnittenen Satz mit Echo ausklingen lassen
      else if (de < -0.2) fx = 3; // sanft mit Hall in einen ruhigeren Song
      if ((c.dropHit || de > 0.2) && c.bars >= 8 && c.cutA < 0.2 && meanOf(b.ana.en, c.endB - 2, c.endB + 2) > (b.ana.enMean || 0.3) * 1.1) loop = 5; // Aufbau vor dem Einsatz
    }
    return { fxId: fx, loopStyle: loop };
  }

  // Ersatzbewertung, wenn Spotify für einen Song keine Analyse-Daten hat
  function fallbackCost(a, b) {
    const fa = a.feat || {}, fb = b.feat || {};
    return 4 + keyCost(fa, fb) * 0.8 + Math.min(bpmDiff(fa, fb).pct, 15) * 0.2;
  }

  // ---------------------------------------------------------------------------
  // Lernen aus echten Mixen (k-nächste-Nachbarn)
  // ---------------------------------------------------------------------------
  function pairVec(fa, fb, beat) {
    return { kc: keyCost(fa, fb), bpm: Math.min(bpmDiff(fa, fb).pct, 15), de: (fb.energy ?? 0.5) - (fa.energy ?? 0.5), ea: fa.energy ?? 0.5, eb: fb.energy ?? 0.5, beat: beat ? 1 : 0 };
  }
  const vecDist = (a, b) =>
    Math.abs(a.kc - b.kc) / 2 + Math.abs(a.bpm - b.bpm) / 5 + Math.abs(a.de - b.de) * 3 + Math.abs(a.ea - b.ea) * 1.5 + Math.abs(a.eb - b.eb) + Math.abs(a.beat - b.beat) * 2;

  let profile = store("profile") || { samples: [], updated: null };

  function weightedMedian(vals) {
    const v = vals.slice().sort((a, b) => a[0] - b[0]);
    const total = v.reduce((s, x) => s + x[1], 0);
    let acc = 0;
    for (const [val, w] of v) if ((acc += w) >= total / 2) return val;
    return v.length ? v[v.length - 1][0] : 0;
  }

  function predict(x) {
    const S = profile.samples;
    if (S.length < 6) return null;
    const nn = S.map((s) => ({ s, d: vecDist(x, s.x) })).sort((a, b) => a.d - b.d).slice(0, 9);
    const votes = new Map();
    let total = 0;
    for (const { s, d } of nn) {
      const w = s.w / (0.3 + d);
      votes.set(s.preset.id, (votes.get(s.preset.id) || 0) + w);
      total += w;
    }
    const bars = weightedMedian(nn.map(({ s, d }) => [s.bars, s.w / (0.3 + d)]));
    const objs = new Map();
    for (const { s } of nn) if (!objs.has(s.preset.id)) objs.set(s.preset.id, s.preset);
    return { votes, total, bars: [4, 8, 16, 32].reduce((p, c) => (Math.abs(c - bars) < Math.abs(p - bars) ? c : p), 8), objs, near: nn[0].d };
  }

  // wählt die Vorlage passend zur Situation – Regeln + gelernte Vorlieben
  function choosePreset(c, A, B, a, b, pred, recent = []) {
    const de = (b.feat?.energy ?? 0.5) - (a.feat?.energy ?? 0.5);
    const score = new Map();
    const add = (id, v) => score.set(id, (score.get(id) || 0) + v);
    if (c.beat) {
      add(2, 1 + (c.bass > 0.3 ? 0.4 : 0));
      add(4, 0.9 + (Math.abs(de) < 0.1 ? 0.3 : 0));
      add(17, 0.55 + (c.bars >= 16 ? 0.45 : 0));
      add(3, 0.5 + (de > 0.1 ? 0.8 : 0));
      add(21, 0.2 + (de > 0.25 ? 0.9 : 0));
      add(22, 0.2 + (de < -0.15 ? 0.8 : 0));
      add(19, 0.45 + c.vo * 2.5 + (c.kc > 1 ? 0.3 : 0));
      add(10, 0.35 + c.vo * 2 + (c.kc > 1 ? 0.2 : 0));
      // besondere Übergänge – nur wenn die zwei Songs dafür gemacht sind
      if (c.dropHit && de > -0.15) { add(13, 1.35 + (LOOP_DEF[c.loopId]?.build || c.loopId === 5 ? 0.5 : 0)); add(21, 0.5); }
      if (c.cutA > 0.3) add(6, 0.75 + c.cutA);
      if (c.kc > 1.2 && c.mid > 0.35) add(7, 0.8 + c.mid);
      if (c.bars >= 16 && c.introBass < 0.3) add(16, 1.2);
      if (LOOP_DEF[c.loopId]?.hook) { add(18, 1.4); add(19, 0.4); }
      if (!c.loopId && !c.dropHit && c.bars <= 8 && c.startEnB > 1.15 && de > 0.08) add(15, 1.5);
    } else {
      // Ohne Takt ist die reine Ausblende nur der Notnagel: Jede Vorlage mit eigenem Charakter hat einen Grundwert,
      // die Situation (Energie, Einstieg des neuen Lieds, abgeschnittener Gesang) hebt die passende hervor.
      const strong = c.startEnB > 1.1, soft = c.startEnB < 0.7;
      add(1, 0.8);
      add(20, 0.75 + (de < 0 ? 0.3 : 0));
      add(8, 0.75 + c.cutA * 1.5 + (soft ? 0.2 : 0));
      add(22, 0.45 + (de < -0.2 ? 0.6 : 0));
      add(11, 0.3 + (de > 0.15 ? 0.8 : 0) + (c.cutA < 0.2 ? 0.2 : 0) + (strong ? 0.2 : 0));
      add(15, 0.65 + (strong ? 0.55 : soft ? -0.3 : 0) + (c.cutA > 0.2 ? 0.35 : 0)); // Echo-Schnitt: am besten in einen kräftigen Einstieg
      add(12, 0.55 + (de < -0.25 || c.startEnB < 0.55 ? 0.75 : 0) + (strong ? -0.2 : 0)); // Hall-Schnitt: am besten in ein ruhigeres Lied
      add(9, 0.4 + (soft ? 0.5 : 0) + (soft && (a.feat?.energy ?? 0.5) > 0.6 ? 0.4 : 0)); // Filter-Einblende in ein leises Intro
      if (c.dropHit && de > -0.15) add(13, 1.6); // Riser-Schnitt direkt in den Drop
      else if (de > 0.15 && strong) { add(13, 0.9); add(14, 0.8); } // Spannung aufbauen, wenn es deutlich kräftiger weitergeht
    }
    const allowed = c.beat ? BEAT_PRESETS : NOBEAT_PRESETS;
    if (c.loopId) { add(2, 0.3); add(4, 0.3); } // Loop + Bass-Wechsel klingt sauber
    for (const id of [1, 2, 4, 20]) add(id, -0.35); // reine Lautstärke-Blenden nur, wenn nichts anderes besser passt
    // Abwechslung: Die Vorlagen der letzten drei Übergänge kosten am meisten (der direkte Vorgänger am stärksten),
    // dazu kostet jede Vorlage umso mehr, je größer ihr Anteil an der bisherigen Liste schon ist.
    recent.slice(-3).reverse().forEach((id, k) => add(id, -[0.55, 0.35, 0.2][k]));
    if (recent.length >= 6) {
      const cnt = new Map(); for (const id of recent) cnt.set(id, (cnt.get(id) || 0) + 1);
      for (const [id, n] of cnt) add(id, -Math.max(0, n / recent.length - 0.1) * 2.5);
    }
    if (pred && pred.near < 3)
      for (const [id, v] of pred.votes) if (allowed.includes(id)) add(id, (v / pred.total) * ([1, 2, 4, 20].includes(id) ? 0.5 : 1.8)); // gelernte Vorliebe; reine Blenden zählen wenig, sonst gewinnt immer die Ausblende
    const [id] = [...score.entries()].filter(([k]) => allowed.includes(k)).sort((x, y) => y[1] - x[1])[0];
    const obj = pred?.objs.get(id);
    return { presetId: id, presetObj: obj ? clone(obj) : null, learned: !!(pred && pred.near < 3 && pred.votes.has(id)) };
  }

  // ---------------------------------------------------------------------------
  // Reihenfolge nach echter Übergangsqualität optimieren
  // ---------------------------------------------------------------------------
  function arcCost(seq) {
    // Energieverlauf (aus Spotifys Audio-Merkmalen) + gleicher Künstler direkt hintereinander
    let c = 0;
    const n = seq.length;
    for (let i = 0; i < n - 1; i++) {
      const a = seq[i], b = seq[i + 1];
      const de = (b.feat?.energy ?? 0.5) - (a.feat?.energy ?? 0.5);
      c += Math.abs(de) * 1.5;
      if (state.energyMode === "rise") {
        if (i < n * 0.8 && de < -0.05) c += -de * 3;
        if (i >= n * 0.85 && de > 0.1) c += de * 1.5;
      } else if (state.energyMode === "steady") c += Math.abs(de) * 2;
      if (artistKey(a) && artistKey(a) === artistKey(b)) c += 1.5;
    }
    return c;
  }

  // cons.blocks: Gruppen von Songs (Indizes), die in dieser Reihenfolge zusammenbleiben müssen
  // cons.pinned: Map Song-Index -> Position, an der der Song bleiben soll
  // cons.initial: Ausgangsreihenfolge der Gruppen (z. B. bisherige Reihenfolge der Playlist)
  // cons.real: [i][j] echte Kosten einzelner Paare (ersetzen die Schätzung)
  async function optimizeMix(tracks, seconds, onProgress, cons = {}) {
    const n = tracks.length;
    const M = Array.from({ length: n }, () => new Float64Array(n));
    let done = 0;
    const total = n * (n - 1);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const c = pairEval(tracks[i].ana, tracks[j].ana, { coarse: !(seconds >= 180 && n <= 60) });
        const real = cons.real?.[i]?.[j]; // echte Plan-Kosten (mit Spotifys Vorlage), wo schon berechnet
        if (real != null) { M[i][j] = real; done++; continue; }
        M[i][j] = (cons.real ? 0.8 : 0) + (c ? c.cost : fallbackCost(tracks[i], tracks[j])) + (c && !c.beat ? (state.bpmMode === "strict" ? 4 : state.bpmMode === "prefer" ? 1.5 : 0) : 0); // prefer: ohne Schalter in der Oberfläche
        done++;
      }
      onProgress?.(`Bewerte alle möglichen Übergänge … ${Math.round((done / total) * 100)} %`);
      await sleep(0);
    }
    const units = cons.blocks?.length ? cons.blocks : tracks.map((_, i) => [i]);
    const pinned = cons.pinned || new Map();
    const U = units.length;
    const expand = (p) => p.flatMap((u) => units[u]);
    const cost = (p) => {
      const seq = expand(p);
      let c = 0;
      for (let k = 0; k < seq.length - 1; k++) c += M[seq[k]][seq[k + 1]];
      if (pinned.size)
        for (let pos = 0; pos < seq.length; pos++) {
          const tgt = pinned.get(seq[pos]);
          if (tgt != null && tgt !== pos) c += 30 + Math.abs(pos - tgt) * 10;
        }
      return c + arcCost(seq.map((k) => tracks[k]));
    };
    const improve = (p) => {
      let best = cost(p), better = true;
      while (better) {
        better = false;
        for (let i = 0; i < U - 1; i++)
          for (let j = i + 1; j < U; j++) {
            const q = p.slice(0, i).concat(p.slice(i, j + 1).reverse(), p.slice(j + 1)); // 2-opt
            const cq = cost(q);
            if (cq + 1e-9 < best) { p = q; best = cq; better = true; continue; }
            const r = p.slice(); // Or-opt
            const [x] = r.splice(i, 1);
            r.splice(j, 0, x);
            const cr = cost(r);
            if (cr + 1e-9 < best) { p = r; best = cr; better = true; }
          }
      }
      return [p, best];
    };
    const first = (u) => units[u][0], last = (u) => units[u][units[u].length - 1];
    const idx = [...Array(U).keys()];
    const starts = [];
    if (cons.initial) starts.push(cons.initial.slice());
    const byEnergy = idx.slice().sort((a, b) => (tracks[first(a)].feat?.energy ?? 0.5) - (tracks[first(b)].feat?.energy ?? 0.5));
    for (const s of byEnergy.slice(0, Math.min(U, 5))) {
      const p = [s], left = new Set(idx.filter((k) => k !== s));
      while (left.size) {
        const l = last(p[p.length - 1]);
        let nb = -1, nc = Infinity;
        for (const k of left) if (M[l][first(k)] < nc) { nc = M[l][first(k)]; nb = k; }
        p.push(nb);
        left.delete(nb);
      }
      starts.push(p);
    }
    let bestP = null, bestC = Infinity;
    for (const s of starts) {
      const [q, c] = improve(s);
      if (c < bestC) { bestC = c; bestP = q; }
      await sleep(0);
    }
    // Iterierte lokale Suche: zufällig stören, wieder verbessern – solange Zeit ist
    const t0 = Date.now();
    let cur = bestP, curC = bestC, rounds = 0;
    while (Date.now() - t0 < seconds * 1000 && U > 4) {
      const p = cur.slice();
      const k = 2 + Math.floor(Math.random() * 3);
      for (let s = 0; s < k; s++) {
        const i = Math.floor(Math.random() * U), j = Math.floor(Math.random() * U);
        [p[i], p[j]] = [p[j], p[i]];
      }
      const [q, c] = improve(p);
      if (c < curC || Math.random() < 0.05) { cur = q; curC = c; }
      if (c < bestC) { bestC = c; bestP = q; }
      if (++rounds % 3 === 0) {
        onProgress?.(`Suche die beste Reihenfolge … ${Math.min(100, Math.round(((Date.now() - t0) / (seconds * 1000)) * 100))} %`);
        await sleep(0);
      }
    }
    return expand(bestP).map((k) => tracks[k]);
  }

  // ---------------------------------------------------------------------------
  // Plan für die finalen Übergänge (mit Spotifys Vorlage als Grundlage)
  // ---------------------------------------------------------------------------
  const tmplCache = new Map(), rawCache = new Map();
  // noBeat: Vorlage ohne Taktangleich (Spotifys eigene, sonst aus der taktgenauen abgeleitet)
  async function templateFor(a, b, noBeat) {
    const k = a.uri + "|" + b.uri;
    if (noBeat) {
      const t = await templateFor(a, b), au = rawCache.get(k);
      const src = au?.overlap && au.overlap.isBeatmatched === false ? au : t;
      if (!src?.overlap || src.overlap.isBeatmatched === false) return src?.overlap ? src : null;
      const n = clone(src);
      Object.assign(n.overlap, { isBeatmatched: false, speedA: 1, speedB: 1, durationBars: 0 });
      return n;
    }
    if (!tmplCache.has(k)) {
      const r = await safe(() => MIX.getAutoTransitionCandidatesForTrackPair(a.uri, b.uri));
      let t = r?.autoTransition?.overlap?.isBeatmatched ? r.autoTransition : r?.beatmatchedCandidate || r?.autoTransition || null;
      if (!t) t = await safe(() => MIX.getAutoTransitionForTrackPair(a.uri, b.uri));
      tmplCache.set(k, t);
      rawCache.set(k, r?.autoTransition || null);
    }
    return tmplCache.get(k);
  }
  const autoFor = templateFor;
  let maxLenMs = 35000;
  safe(async () => (maxLenMs = (await MIX.getMaxTransitionLength()) || 35000));

  async function planPair(a, b, overrides = {}, recent = []) {
    let tmpl = await templateFor(a, b);
    const A = a.ana, B = b.ana;
    let beat = tmpl?.overlap ? tmpl.overlap.isBeatmatched !== false : !!(A?.bpm && B?.bpm && Math.abs(A.bpm - B.bpm) / A.bpm <= 0.08);
    const x = pairVec(a.feat || {}, b.feat || {}, beat);
    const pred = predict(x);
    const anc = { a: overrides.ancA, b: overrides.ancB };
    const run = (bt, tp, bars) => pairEval(A, B, {
      ancA: anc.a, ancB: anc.b,
      beat: bt,
      speedB: bt && tp?.overlap?.speedB ? tp.overlap.speedB : bt ? undefined : 1,
      bars,
      loopId: overrides.loopStyle != null ? (LOOP_DEF[overrides.loopStyle] ? overrides.loopStyle : 0) : undefined,
      prefBars: bt && pred && pred.near < 3 ? pred.bars : undefined,
    });
    let c = run(beat, tmpl, overrides.bars);
    if (!c && (anc.a || anc.b)) { anc.a = anc.b = undefined; c = run(beat, tmpl, overrides.bars); } // Festpunkt hier nicht möglich (z. B. zu nah am Liedende): frei planen
    // Spotifys "taktgenauer" Kandidat trifft das Tempo manchmal gar nicht (off) oder nur mit starker Dehnung:
    // dann auch ohne Takt rechnen und das Bessere nehmen
    const spT = beat ? tmpl?.overlap?.speedB || 1 : 1;
    const off = beat && A?.bpm && B?.bpm ? Math.abs((B.bpm * spT) / A.bpm - 1) : 0;
    const weak = beat && c && c.cost > 4.4; // taktgenau, aber schlecht bewertet: ohne Takt nur nehmen, wenn es klar besser ist
    if (beat && (off > 0.03 || Math.abs(spT - 1) > 0.085 || weak)) {
      const t2 = await templateFor(a, b, true);
      const c2 = t2 ? run(false, t2, overrides.bars ? Math.min(8, overrides.bars) : undefined) : null;
      if (c2 && (off > 0.03 || !c || c2.cost < c.cost - (off > 0.03 || Math.abs(spT - 1) > 0.085 ? 0 : 1))) { c = c2; tmpl = t2; beat = false; }
    }
    if (c && !beat && overrides.bars > 8) c = run(beat, tmpl, 8) || c; // ohne Takt höchstens 8 Sekunden
    const p = { tmpl, cand: c, beat, userPreset: overrides.presetId != null, ancA: anc.a, ancB: anc.b };
    if (c) {
      Object.assign(p, choosePreset(c, A, B, a, b, pred, recent));
      Object.assign(p, chooseFxLoop(c, a, b));
      p.quality = clamp(Math.round(100 - Math.max(0, c.cost) * 9), 3, 100);
    } else {
      p.presetId = beat ? 2 : 1;
      p.presetObj = null;
      p.quality = 40;
    }
    if (overrides.presetId != null) {
      p.presetId = overrides.presetId;
      if (p.presetObj?.id !== p.presetId) p.presetObj = null;
    }
    if (overrides.fxId != null) { p.fxId = overrides.fxId; p.userFx = true; }
    if (overrides.loopStyle != null) { p.loopStyle = overrides.loopStyle; p.userFx = true; }
    p.fxId ??= 0;
    p.loopStyle ??= 0;
    p.planFx = p.fxId;
    await applyPreset(p, A, B);
    return p;
  }

  // Alles, was von der Vorlage abhängt: Effekt, Beschreibung und Lautstärkekurve. Auch nach einer Auswahl von Hand nötig.
  async function applyPreset(p, A, B) {
    const id = p.presetId;
    if (!p.userFx) p.fxId = [15, 12, 6, 14].includes(id) ? 0 : p.planFx ?? p.fxId; // diese Vorlagen bringen Echo/Hall schon mit
    p.special = specialNote(p);
    p.vol = null;
    const vol = await vocalVolume(p, A, B);
    if (p.presetId === id) p.vol = vol; // sonst wurde inzwischen eine andere Vorlage gewählt
  }

  // Übergang an Position i planen – behaltene Übergänge (🔗) bleiben unverändert
  async function planAt(i, overrides = {}, recent = []) {
    const a = state.ordered[i], b = state.ordered[i + 1];
    if (isKept(a, b) && state.src) {
      const orig = a.hasCustom
        ? await safe(() => MIX.getCustomTransitionForTrackPair(state.src.uri, a.uri, b.uri, { trackAUid: a.uid, trackBUid: b.uid }))
        : null;
      return { kept: true, orig };
    }
    return planPair(a, b, overrides, recent);
  }

  async function planAll(onProgress) {
    const o = state.ordered;
    const plan = new Array(Math.max(0, o.length - 1));
    await pool(Array.from({ length: plan.length }, (_, i) => i), 4, (i) => (isKept(o[i], o[i + 1]) ? null : templateFor(o[i], o[i + 1])));
    for (let i = 0; i < plan.length; i++) {
      const recent = plan.slice(0, i).map((x) => x.presetId).filter(Boolean); // ganze bisherige Liste: für die Abwechslung
      plan[i] = await planAt(i, {}, recent);
      onProgress?.(i + 1, plan.length);
      if (i % 3 === 2) await sleep(0);
    }
    state.plan = plan;
  }

  // Festpunkte automatisch wählen: Je Übergang werden alle angebotenen Festpunkte durchgeplant. Genommen wird ein markanter
  // Punkt (Drop, Refrain, Gesangsgrenze …), wenn der Übergang damit höchstens ANC_TOL Punkte schlechter ist als frei geplant –
  // und möglichst ein anderer als bei den Übergängen davor, damit nicht alle gleich ablaufen. Von dir gesetzte Punkte bleiben.
  const ANC_BONUS = { drop: 6, refrain: 5, gesangEin: 4, gesangAus: 4, beliebtEin: 2, beliebtAus: 2, anfang: 0, ende: 0 };
  const ANC_TOL = 5;
  async function autoAnchors(onProgress) {
    const o = state.ordered, plan = state.plan;
    let n = 0;
    for (let i = 0; i < plan.length; i++) {
      onProgress?.(i + 1, plan.length);
      const p = plan[i], a = o[i], b = o[i + 1];
      if (!p?.cand || p.kept || ((p.ancA || p.ancB) && !p.ancAuto) || !a.ana?.ok || !b.ana?.ok) continue;
      const recent = plan.slice(0, i).map((x) => x?.presetId).filter(Boolean);
      const seen = plan.slice(Math.max(0, i - 2), i).flatMap((x) => x?.ancKinds || []);
      const base = p.ancAuto ? await planPair(a, b, {}, recent) : p; // Vergleich immer mit dem frei geplanten Übergang
      if (!base.cand) continue;
      const score = (q, kinds) => q.quality + kinds.reduce((s, k) => s + (ANC_BONUS[k] || 0) - (seen.includes(k) ? 5 : 0), 0);
      let best = base, bestS = base.quality, bestK = [];
      const tryIt = async (ov, kinds) => {
        const q = await planPair(a, b, ov, recent);
        if (!q.cand || q.beat !== base.beat || q.quality < Math.max(50, base.quality - ANC_TOL)) return null;
        const s = score(q, kinds);
        if (s > bestS + 0.5) { best = q; bestS = s; bestK = kinds; }
        return q;
      };
      const outs = anchorOptions(a.ana, "out", base.beat), ins = anchorOptions(b.ana, "in", base.beat);
      let bo = null, bi = null, so = -1e9, si = -1e9;
      for (const x of outs) { const q = await tryIt({ ancA: { t: x.t, end: x.end } }, [x.kind]); if (q && score(q, [x.kind]) > so) { so = score(q, [x.kind]); bo = x; } }
      for (const x of ins) { const q = await tryIt({ ancB: { t: x.t, end: x.end } }, [x.kind]); if (q && score(q, [x.kind]) > si) { si = score(q, [x.kind]); bi = x; } }
      if (bo && bi) await tryIt({ ancA: { t: bo.t, end: bo.end }, ancB: { t: bi.t, end: bi.end } }, [bo.kind, bi.kind]);
      best.ancAuto = best !== base; best.ancKinds = bestK;
      if (best !== p) plan[i] = best;
      if (best.ancAuto) n++;
      if (i % 2 === 1) await sleep(0);
    }
    return n;
  }

  // fertiger Übergang im Format von Spotifys Mix
  function compose(p) {
    if (!p?.tmpl?.overlap) return null;
    const tr = clone(p.tmpl);
    const o = tr.overlap;
    const c = p.cand;
    if (c) {
      o.startAMs = Math.round(c.sA * 1000);
      o.startBMs = Math.round(c.sB * 1000);
      o.durationMs = Math.round(Math.min(c.D * 1000, maxLenMs));
      o.durationBars = p.beat ? c.bars : 0;
    }
    tr.preset = p.presetObj && p.presetObj.id === p.presetId ? clone(p.presetObj) : { id: p.presetId, type: 0 };
    if (p.fxId || p.userFx) {
      tr.preset.fxStyleOverride = { id: p.fxId || 0 };
      delete tr.preset.fxOutCurveOverrides;
      delete tr.preset.fxInCurveOverrides;
    }
    if (p.loopStyle || p.userFx) {
      const def = LOOP_DEF[p.loopStyle];
      tr.preset.loopingStyleOverride = { id: def?.style ?? (p.loopStyle || 0) };
      if (def?.style) tr.preset.loopingOutBlocksOverride = { blocks: def.blocks.map((b) => ({ type: 1, ...b })) };
      else delete tr.preset.loopingOutBlocksOverride;
    }
    if (p.vol) {
      tr.preset.volumeOutCurveOverride = clone(p.vol.out);
      tr.preset.volumeInCurveOverride = clone(p.vol.in);
    }
    tr.isOverlapOverride = true;
    tr.isPresetIdOverride = true;
    return tr;
  }

  async function learn(includePublic, onProgress) {
    const written = store("written") || {};
    const lists = [];
    const root = await P.RootlistAPI.getContents();
    const walk = (arr) => arr.forEach((i) => (i.type === "folder" ? walk(i.items || []) : i.type === "playlist" && lists.push({ uri: i.uri, own: i.owner?.username === P.username })));
    walk(root.items || []);
    if (includePublic) {
      for (const term of ["spotify mixed playlist", "spotify mix transitions", "dj mix playlist mixed"]) {
        const r = await safe(() => search(term, 15));
        (r?.playlists || []).forEach((p) => !lists.some((l) => l.uri === p.uri) && lists.push({ uri: p.uri, own: false }));
      }
    }
    const pairs = [];
    for (const [li, l] of lists.slice(0, 120).entries()) {
      onProgress?.(`Durchsuche Playlists … ${li + 1}/${Math.min(lists.length, 120)}`);
      const c = await safe(() => P.PlaylistAPI.getContents(l.uri));
      const items = c?.items || [];
      for (let i = 0; i < items.length - 1; i++)
        if (items[i].formatListAttributes?.[RECIPE] && items[i + 1]?.uri?.startsWith("spotify:track:"))
          pairs.push({ l, a: items[i], b: items[i + 1] });
      if (pairs.length >= 1500) break;
    }
    const samples = [];
    let done = 0;
    await pool(pairs, 6, async ({ l, a, b }) => {
      onProgress?.(`Lerne aus echten Übergängen … ${++done}/${pairs.length}`);
      const custom = await safe(() => MIX.getCustomTransitionForTrackPair(l.uri, a.uri, b.uri, { trackAUid: a.uid, trackBUid: b.uid }));
      const o = custom?.overlap;
      if (!o || !custom.preset) return;
      const key = `${l.uri}|${a.uid}`;
      let w = l.own ? 2 : 1;
      if (written[key]) {
        if (written[key] === `${custom.preset.id}|${o.durationBars}|${o.startAMs}`) return; // unverändert von uns – nichts zu lernen
        w = 3; // du hast unseren Vorschlag korrigiert
      }
      const ta = trackFromItem(a), tb = trackFromItem(b);
      if (!ta || !tb) return;
      const [fa, fb] = [await features(ta), await features(tb)];
      const barA = 240000 / ((o.bpmA || fa.bpm || 120) * (o.speedA || 1));
      samples.push({
        x: pairVec(fa, fb, o.isBeatmatched),
        preset: clone(custom.preset),
        bars: o.durationBars || Math.max(1, Math.round(o.durationMs / barA)),
        w,
        own: l.own,
      });
    });
    if (!samples.length) return profile;
    profile = { samples, updated: new Date().toISOString() };
    store("profile", profile);
    return profile;
  }

