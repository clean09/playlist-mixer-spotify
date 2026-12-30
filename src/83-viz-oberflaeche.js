  // ---------------------------------------------------------------------------
  // Zustand, Öffnen/Schließen, Oberfläche (Awwwards-Stil)
  // ---------------------------------------------------------------------------
  const viz = { open: false };

  function vizOpen() {
    if (viz.open) return;
    const el = document.createElement("div");
    el.className = "pmx-viz ui";
    el.innerHTML = `
      <canvas class="pmx-viz-gl"></canvas>
      <div class="pmx-viz-grain"></div>
      <div class="pmx-viz-lines"><i></i><i></i><i></i><i></i></div>
      <header class="pmx-viz-top">
        <div class="pmx-viz-brand"><span>Playlist Mixer</span><span class="pmx-viz-dim">— Visualizer</span></div>
        <div class="pmx-viz-scene"><span class="pmx-viz-num">01</span><span class="pmx-viz-sname"></span></div>
        <div class="pmx-viz-stats">
          <div><span class="pmx-viz-dim">BPM</span><b class="pmx-viz-bpm">—</b></div>
          <div><span class="pmx-viz-dim">KEY</span><b class="pmx-viz-key">—</b></div>
          <div><span class="pmx-viz-dim">NRG</span><b class="pmx-viz-nrg">—</b></div>
          <div class="pmx-viz-meter"><i class="m-low"></i><i class="m-mid"></i><i class="m-high"></i><i class="m-voc"></i></div>
        </div>
      </header>
      <div class="pmx-viz-lyshade"></div>
      <div class="pmx-viz-lyrics"><div class="pv-lines"></div></div>
      <div class="pmx-viz-next"><img alt=""><div class="pn-t"><span class="pmx-viz-dim">→ Nächster Titel</span><b></b><span class="pn-sub"></span></div><div class="pn-cd"></div></div>
      <div class="pmx-viz-toast"></div>
      <div class="pmx-viz-help"><div class="ph-box"><h2>Tastenkürzel</h2><dl>
        <dt>Leertaste</dt><dd>Abspielen / Pause</dd><dt>← →</dt><dd>10 s zurück / vor</dd><dt>↑ ↓</dt><dd>Lautstärke</dd>
        <dt>S</dt><dd>Nächster Stil</dd><dt>+ −</dt><dd>Stil öfter / seltener zeigen</dd><dt>T</dt><dd>Stilwechsel nach Zeit</dd><dt>L</dt><dd>Lyrics an / aus</dd><dt>F</dt><dd>Vollbild</dd>
        <dt>M</dt><dd>Modus wechseln</dd><dt>?</dt><dd>Diese Übersicht</dd><dt>Esc</dt><dd>Schließen</dd></dl></div></div>
      <footer class="pmx-viz-bottom">
        <div class="pmx-viz-coverwrap"><img class="pmx-viz-cover" alt=""></div>
        <div class="pmx-viz-titlewrap"><h1 class="pmx-viz-title"></h1><div class="pmx-viz-artist"></div></div>
        <div class="pmx-viz-mood"></div>
      </footer>
      <div class="pmx-viz-player">
        <div class="pv-time"><span class="pv-cur">0:00</span>
          <div class="pv-track"><div class="pv-sections pmx-viz-marks"></div><div class="pv-trans"></div><i class="pv-fill"></i><i class="pv-knob"></i></div>
          <span class="pv-dur">0:00</span></div>
        <div class="pv-row">
          <div class="pv-next" title="Als Nächstes – klicken zum Überspringen"><img class="pv-nimg" alt=""><div class="pv-ntext"><span class="pmx-viz-dim">Als Nächstes</span><b class="pv-ntitle">—</b><span class="pv-nartist"></span></div></div>
          <div class="pv-ctl">
            <button data-p="shuffle" title="Zufällige Wiedergabe">${PV_ICON.shuffle}</button>
            <button data-p="back" title="Zurück">${PV_ICON.back}</button>
            <button data-p="play" class="pv-play" title="Abspielen / Pause">${PV_ICON.play}</button>
            <button data-p="next" title="Weiter">${PV_ICON.next}</button>
            <button data-p="repeat" title="Wiederholen">${PV_ICON.repeat}</button>
          </div>
          <div class="pv-right">
            <button data-p="improve" class="pv-improve" title="Übergang zum nächsten Song verbessern (mehrmals klicken = andere Variante)">${PV_ICON.spark}<span>Übergang</span></button>
            <button data-p="heart" title="Zu Lieblingssongs">${PV_ICON.heart}</button>
            <button data-p="mute" title="Ton an/aus">${PV_ICON.vol}</button>
            <input type="range" class="pv-vol" min="0" max="100" step="1" title="Lautstärke">
          </div>
        </div>
      </div>
      <nav class="pmx-viz-ctl">
        <button class="pmx-viz-pill pmx-viz-opt" data-c="opts">Optionen</button>
        <select class="pmx-viz-sel" data-c="style"><option value="auto">Stil · Auto</option>${VIZ_GROUPS.map(([g, ks]) => `<optgroup label="${g}">${ks.map((k) => `<option value="${k}">${VIZ_STYLES[k].replace("Neon · ", "")}</option>`).join("")}</optgroup>`).join("")}</select>
        <select class="pmx-viz-sel" data-c="mode">${Object.entries(VIZ_MODES).map(([k, l]) => `<option value="${k}">Modus · ${l}</option>`).join("")}</select>
        <select class="pmx-viz-sel" data-c="scene"><option value="auto">Szene · Auto</option>${VIZ_SCENES.map((k) => `<option value="${k}">${VIZ_SCENE_NAMES[k]}</option>`).join("")}</select>
        <select class="pmx-viz-sel" data-c="theme"><option value="auto">Thema · Auto</option>${Object.entries(VIZ_THEMES).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join("")}<option value="none">Ohne Thema</option></select>
        <button class="pmx-viz-pill" data-c="lyrics">Lyrics</button>
        <button class="pmx-viz-pill" data-c="themefx" title="Effekt-Ebene des Themas (Blätter, Schnee, Sterne …) an oder aus">Thema-Effekte</button>
        <button class="pmx-viz-pill" data-c="drops" title="Bei Drops und Refrains weich in einen anderen Stil wechseln (nur bei Stil · Auto)">Stilwechsel bei Drops</button>
        <select class="pmx-viz-sel" data-c="sync">${[-0.8, -0.6, -0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.6, 0.8].map((v) => `<option value="${v}">Lyrics-Sync · ${v > 0 ? "+" : ""}${v.toFixed(1).replace(".", ",")} s</option>`).join("")}</select>
        <button class="pmx-viz-pill" data-c="win" title="Ganzes Spotify-Fenster füllen (Taskleiste bleibt sichtbar)">Fenster</button>
        <button class="pmx-viz-pill" data-c="fs">Vollbild</button>
        <button class="pmx-viz-pill" data-c="close">Schließen ✕</button>
      </nav>
`;
    document.body.appendChild(el);
    const $v = (q) => el.querySelector(q);
    const canvas = $v(".pmx-viz-gl");
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: false });
    // Grafik-Kontext verloren (Treiber, Ruhezustand): Visualizer sauber neu aufbauen statt Streifen zu zeigen
    canvas.addEventListener("webglcontextlost", (e) => {
      if (viz.closing || viz.canvas !== canvas) return;
      e.preventDefault();
      setTimeout(() => { if (viz.open && viz.canvas === canvas) { vizClose(); vizOpen(); } }, 400);
    });
    if (!gl) { el.remove(); notify("WebGL ist nicht verfügbar – der Visualizer kann nicht starten.", true); return; }
    Object.assign(viz, {
      open: true, el, $v, canvas, gl, data: null, pal: null, palTarget: null,
      // Grafik-Objekte gehören zum alten (beim Schließen gelöschten) Kontext: neu anlegen, sonst nur Farbstreifen
      progTheme: null, thPrev: null, thFade: 0, thTime: 0, thBeat: 0, gust: 0, shoot: null, themeFx: store("vizThemeFx") ?? true, themeKey: null,
      targets: null, xt: null, specBytes: null, specTex: null, progBlit: null, lastProg: null, styleProgs: {},
      coverTex: null, coverBlurTex: null, coverTexB: null, coverBlurTexB: null, xf: null, ghost: null,
      sceneChoice: store("vizScene") || "auto", themeChoice: store("vizTheme") || "auto", showLyrics: store("vizLyrics") ?? true,
      mode: store("vizMode") || "full", dropSwitch: store("vizDrops") ?? true, timerMin: store("vizTimer") || 0, reduce: !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, mx: 0, my: 0, tx: 0, ty: 0, sB: vizMkS(), sceneVar: Math.random(), styleChoice: VIZ_STYLES[store("vizStyle")] ? store("vizStyle") : "auto", style: "3d", q: 1, fpsT: 0, fpsN: 0, fpsGood: 0,
      s: vizMkS(),
      xf: null, ghost: null, pre: null, preTried: null, xtr: null, fxs: [], hueOff: 0, hueTarget: 0,
      scene: "blob", segs: 1, sectionIdx: -1, lyricIdx: -1, lyricMood: 0, tint: [1, 1, 1], lastT: performance.now(), events: [],
    });
    try {
      viz.progFB = glProgram(gl, VS_QUAD, FS_FEEDBACK);
      viz.progComp = glProgram(gl, VS_QUAD, FS_COMPOSITE);
      viz.progGeo = glProgram(gl, VS_GEO, FS_GEO);
      viz.progRay = glProgram(gl, VS_QUAD, FS_RAY);
    } catch (e) {
      console.error(e);
      el.remove();
      viz.open = false;
      notify("Visualizer konnte nicht gestartet werden: " + e.message, true);
      return;
    }
    viz.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, viz.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    viz.geoBuf = gl.createBuffer();
    viz.histTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, viz.histTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    viz.histBytes = new Uint8Array(128 * 4);
    viz.styleProgs = {};
    for (const k of Object.keys(FS_STYLES)) viz.styleProgs[k] = glProgramAsync(gl, VS_QUAD, FS_STYLE_HEAD + FS_STYLES[k]);

    $v('[data-c="scene"]').value = viz.sceneChoice;
    $v('[data-c="mode"]').value = viz.mode;
    $v('[data-c="style"]').value = viz.styleChoice;
    $v('[data-c="style"]').addEventListener("change", (e) => {
      viz.styleChoice = e.target.value;
      store("vizStyle", viz.styleChoice);
      vizSetStyle(viz.styleChoice === "auto" ? vizPickStyle() : viz.styleChoice);
    });
    $v('[data-c="mode"]').addEventListener("change", (e) => vizSetMode(e.target.value));
    el.classList.toggle("dock", viz.mode === "dock");
    el.classList.toggle("calm", viz.mode === "calm");
    $v('[data-c="theme"]').value = viz.themeChoice;
    $v('[data-c="lyrics"]').classList.toggle("on", viz.showLyrics);
    viz.lyOff = +(store("vizLyOff2") ?? 0) || 0;
    $v('[data-c="sync"]').value = String(viz.lyOff);
    $v('[data-c="sync"]').addEventListener("change", (e) => { viz.lyOff = +e.target.value || 0; store("vizLyOff2", viz.lyOff); viz.lyricIdx = -2; });
    $v('[data-c="scene"]').addEventListener("change", (e) => { viz.sceneChoice = e.target.value; store("vizScene", viz.sceneChoice); if (viz.sceneChoice !== "auto") vizSetScene(viz.sceneChoice); });
    $v('[data-c="theme"]').addEventListener("change", (e) => { viz.themeChoice = e.target.value; store("vizTheme", viz.themeChoice); vizApplyTrack(); });
    const setLyrics = (on) => { viz.showLyrics = on; store("vizLyrics", on); $v('[data-c="lyrics"]').classList.toggle("on", on); };
    $v('[data-c="lyrics"]').addEventListener("click", () => setLyrics(!viz.showLyrics));
    $v('[data-c="themefx"]').classList.toggle("on", viz.themeFx);
    $v('[data-c="themefx"]').addEventListener("click", (e) => { viz.themeFx = !viz.themeFx; store("vizThemeFx", viz.themeFx); e.currentTarget.classList.toggle("on", viz.themeFx); });
    $v('[data-c="drops"]').classList.toggle("on", viz.dropSwitch);
    $v('[data-c="drops"]').addEventListener("click", (e) => { viz.dropSwitch = !viz.dropSwitch; store("vizDrops", viz.dropSwitch); e.currentTarget.classList.toggle("on", viz.dropSwitch); });
    el.querySelectorAll("select").forEach((sl) => sl.addEventListener("change", () => sl.blur())); // Fokus freigeben, damit Tastenkürzel gehen
    // Optionen ein-/ausklappen
    const setOpts = (open) => { el.classList.toggle("opts-closed", !open); $v('[data-c="opts"]').textContent = open ? "Optionen ×" : "Optionen"; store("vizOpts", open); };
    setOpts(store("vizOpts") ?? false);
    $v('[data-c="opts"]').addEventListener("click", () => setOpts(el.classList.contains("opts-closed")));
    // eigene Wiedergabeleiste
    const Pl = Spicetify.Player;
    const act = {
      play: () => Pl.togglePlay(), back: () => Pl.back(), next: () => Pl.next(), shuffle: () => Pl.toggleShuffle(), repeat: () => Pl.toggleRepeat(),
      heart: () => Pl.toggleHeart(), mute: () => Pl.toggleMute?.(), improve: () => vizImproveCurrent(),
    };
    el.querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => { safe(() => act[b.dataset.p]?.()); setTimeout(vizUpdatePlayer, 150); }));
    $v(".pv-next").addEventListener("click", () => { safe(() => Pl.next()); });
    const vol = $v(".pv-vol");
    vol.addEventListener("input", () => { viz.volDrag = true; Pl.setVolume(vol.value / 100); });
    vol.addEventListener("change", () => { viz.volDrag = false; });
    const track = $v(".pv-track");
    const seekAt = (e) => { const r = track.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); };
    track.addEventListener("pointerdown", (e) => { viz.seekDrag = seekAt(e); track.setPointerCapture(e.pointerId); vizUpdatePlayer(); });
    track.addEventListener("pointermove", (e) => { if (viz.seekDrag != null) { viz.seekDrag = seekAt(e); vizUpdatePlayer(); } });
    track.addEventListener("pointerup", (e) => { if (viz.seekDrag != null) { Pl.seek(seekAt(e) * Pl.getDuration()); viz.seekDrag = null; } });
    const fs = () => (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.());
    $v('[data-c="fs"]').addEventListener("click", fs);
    viz.win = !!store("vizWin");
    const setWin = (on) => { viz.win = on; store("vizWin", on); el.classList.toggle("win", on); $v('[data-c="win"]').classList.toggle("on", on); viz.onResize(); };
    $v('[data-c="win"]').addEventListener("click", () => setWin(!viz.win));
    viz.setWin = setWin;
    $v('[data-c="close"]').addEventListener("click", vizClose);
    canvas.addEventListener("dblclick", fs);
    let hideT = setTimeout(() => el.classList.remove("ui"), 4000);
    el.addEventListener("mousemove", (e) => {
      el.classList.add("ui");
      clearTimeout(hideT);
      hideT = setTimeout(() => el.classList.remove("ui"), 2500);
    });
    // Tastenkürzel (nicht, wenn ein Eingabefeld oder Auswahlmenü den Fokus hat)
    // Mit der Tastatur angesteuerter Knopf. Schon beim Fokussieren merken: Beim Tastendruck gilt :focus-visible
    // auch für einen Knopf, der mit der Maus angeklickt wurde.
    let keyFocus = null;
    el.addEventListener("focusin", (e) => { keyFocus = e.target.tagName === "BUTTON" && e.target.matches(":focus-visible") ? e.target : null; });
    viz.onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const ae = document.activeElement;
      if (ae && (/TEXTAREA|SELECT/.test(ae.tagName) || (ae.tagName === "INPUT" && ae.type !== "range") || ae.isContentEditable)) return;
      if (ae && ae === keyFocus && (e.key === " " || e.code === "Space")) { e.stopPropagation(); return; } // der Browser drückt den Knopf
      const Pl2 = Spicetify.Player, k = e.key, kl = k.length === 1 ? k.toLowerCase() : k;
      let used = true;
      if (k === "Escape") {
        if (el.classList.contains("help")) el.classList.remove("help");
        else if (!document.fullscreenElement) vizClose();
        else used = false;
      } else if (k === " " || e.code === "Space") { ae?.blur?.(); safe(() => Pl2.togglePlay()); setTimeout(vizUpdatePlayer, 150); }
      else if (k === "ArrowLeft" || k === "ArrowRight") {
        const dur = Pl2.getDuration?.() || 0, p = Math.min(Math.max(0, (Pl2.getProgress?.() || 0) + (k === "ArrowRight" ? 10000 : -10000)), Math.max(0, dur - 500));
        safe(() => Pl2.seek(p)); vizToast((k === "ArrowRight" ? "+10 s · " : "−10 s · ") + fmtMs(p));
      } else if (k === "ArrowUp" || k === "ArrowDown") {
        const v = Math.min(1, Math.max(0, Math.round(((Pl2.getVolume?.() ?? 0.5) + (k === "ArrowUp" ? 0.05 : -0.05)) * 100) / 100));
        safe(() => Pl2.setVolume(v)); vizToast("Lautstärke · " + Math.round(v * 100) + " %");
      } else if (kl === "s") {
        const keys = Object.keys(VIZ_STYLES), cur = viz.xf?.kind === "drop" ? viz.xf.style : viz.style, nx = keys[(keys.indexOf(cur) + 1) % keys.length];
        viz.styleChoice = nx; store("vizStyle", nx); $v('[data-c="style"]').value = nx; vizStartXf(nx, 1.2); vizToast("Stil · " + VIZ_STYLES[nx]);
      } else if (k === "+" || k === "=" || k === "-") vizLike(k === "-" ? -1 : 1);
      else if (kl === "t") {
        const steps = [0, 2, 5, 10]; viz.timerMin = steps[(steps.indexOf(viz.timerMin || 0) + 1) % steps.length]; store("vizTimer", viz.timerMin);
        viz.lastStyleAt = performance.now();
        vizToast(viz.timerMin ? `Stilwechsel alle ${viz.timerMin} min` + (viz.styleChoice === "auto" ? "" : " (nur bei Stil · Auto)") : "Stilwechsel nach Zeit · aus");
      } else if (kl === "l") { setLyrics(!viz.showLyrics); vizToast("Lyrics · " + (viz.showLyrics ? "an" : "aus")); }
      else if (kl === "f") fs();
      else if (kl === "m") { const ms = Object.keys(VIZ_MODES), nx = ms[(ms.indexOf(viz.mode) + 1) % ms.length]; $v('[data-c="mode"]').value = nx; vizSetMode(nx); vizToast("Modus · " + VIZ_MODES[nx]); }
      else if (k === "?") el.classList.toggle("help");
      else used = false;
      if (used) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener("keydown", viz.onKey, true);
    el.querySelector(".pmx-viz-help").addEventListener("click", () => el.classList.remove("help"));
    el.addEventListener("mousemove", (e) => { viz.mx = (e.clientX / window.innerWidth - 0.5) * 2; viz.my = (e.clientY / window.innerHeight - 0.5) * 2; });
    viz.coverWrap = $v(".pmx-viz-coverwrap");
    viz.onResize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      document.documentElement.classList.toggle("pmx-hidebar", viz.mode !== "dock");
      const bar = document.querySelector("[data-testid='now-playing-bar'], .Root__now-playing-bar");
      const barTop = viz.mode !== "dock" ? window.innerHeight - 8 : bar ? bar.getBoundingClientRect().top : window.innerHeight - 90;
      const main = document.querySelector(".Root__main-view, [data-testid='main-view'], main");
      const r = main?.getBoundingClientRect();
      if (document.fullscreenElement === el || (viz.win && viz.mode !== "dock")) {
        Object.assign(el.style, { top: "0px", left: "0px", width: "100%", height: "100%", bottom: "" });
      } else if (viz.mode === "dock") {
        const h = Math.min(window.innerHeight * 0.3, 280);
        Object.assign(el.style, { top: barTop - h + "px", left: "0px", width: "100%", height: h + "px", bottom: "" });
      } else if (r && r.width > 200) {
        Object.assign(el.style, { top: r.top + "px", left: r.left + "px", width: r.width + "px", height: Math.max(200, barTop - r.top) + "px", bottom: "" });
      }
      viz.W = el.clientWidth; viz.H = el.clientHeight;
      requestAnimationFrame(() => vizFitTitle());
      canvas.width = Math.round(viz.W * dpr); canvas.height = Math.round(viz.H * dpr);
      const maxW = viz.mode === "dock" ? 1400 : (STYLE_CFG[viz.style]?.maxW || 1700);
      const q = Math.min(1, maxW / canvas.width) * (viz.q || 1); // je nach Stil bis zu 4K, bei Ruckeln weniger
      const tw = Math.round(canvas.width * q), th = Math.round(canvas.height * q);
      if (viz.targets && viz.targets[0].w === tw && viz.targets[0].h === th && gl.isFramebuffer(viz.targets[0].fb)) return; // gleiche Größe: Bild behalten (kein Flackern)
      viz.targets = [glTarget(gl, tw, th), glTarget(gl, tw, th)];
    };
    window.addEventListener("resize", viz.onResize);
    document.addEventListener("fullscreenchange", viz.onResize);
    viz.ro = new ResizeObserver(() => { clearTimeout(viz.roT); viz.roT = setTimeout(viz.onResize, 120); });
    const mainEl = document.querySelector(".Root__main-view, [data-testid='main-view'], main");
    if (mainEl) viz.ro.observe(mainEl);
    el.classList.toggle("win", viz.win);
    $v('[data-c="win"]').classList.toggle("on", viz.win);
    viz.onResize();
    vizSongChange();
    viz.raf = requestAnimationFrame(vizFrame);
  }

  function vizClose() {
    if (!viz.open) return;
    cancelAnimationFrame(viz.raf);
    window.removeEventListener("keydown", viz.onKey, true);
    window.removeEventListener("resize", viz.onResize);
    document.removeEventListener("fullscreenchange", viz.onResize);
    viz.ro?.disconnect();
    document.documentElement.classList.remove("pmx-hidebar");
    if (document.fullscreenElement) document.exitFullscreen();
    viz.closing = true;
    viz.gl.getExtension("WEBGL_lose_context")?.loseContext();
    viz.el.remove();
    viz.open = false;
    setTimeout(() => { viz.closing = false; }, 0);
    if (vizBtn) vizBtn.active = false;
  }

  async function vizSongChange() {
    if (!viz.open) return;
    const item = Spicetify.Player.data?.item;
    viz.loadingUri = item?.uri;
    const oxt = viz.xtr; // Übergangsdaten des vorherigen Songs
    viz.xtr = null;
    const pre = viz.pre && viz.pre.uri === item?.uri ? viz.pre : null; // vorgeladen während des Übergangs
    const d = pre ? pre.d : await vizLoadTrack(item);
    if (!viz.open || viz.loadingUri !== item?.uri) return;
    if (pre) {
      // Rollen tauschen: Song B wird zum Hauptbild, Song A blendet noch kurz aus (kein harter Sprung)
      const kk = viz.xf && viz.xf.kind !== "drop" ? viz.xf.k : 0;
      [viz.coverTex, viz.coverTexB] = [viz.coverTexB, viz.coverTex];
      [viz.coverBlurTex, viz.coverBlurTexB] = [viz.coverBlurTexB, viz.coverBlurTex];
      // Spotify wechselt den Titel meist schon zu Beginn der Überblendung: dann blendet Song A über die Zeit von Song B (ab startB) aus
      viz.ghost = viz.data && kk < 0.97 ? { themeKey: viz.themeKey, style: viz.style, d: viz.data, pal: viz.pal, k: 1 - kk, ease: 1, xt: kk === 0 && oxt && oxt.next.uri === item?.uri ? oxt : null,
        S: { ...viz.s, hist: { low: viz.s.hist.low.slice(), mid: viz.s.hist.mid.slice(), high: viz.s.hist.high.slice() } } } : null;
    } else { viz.ghost = null; vizUploadCover(d.coverInfo); }
    viz.xf = null; viz.pre = null; viz.preTried = null;
    viz.data = d;
    const swapped = !!pre;
    viz.lastStyleAt = performance.now();
    viz.pvNext = null;
    viz.improveN = 0;
    viz.sectionIdx = -1;
    viz.lyricIdx = -1;
    vizApplyTrack();
    if (swapped) viz.thFade = 0; // das Geist-Bild trägt das alte Thema schon
    vizRenderTitle();
    vizRenderMarks();
  }

  function vizApplyTrack() {
    const d = viz.data;
    if (!d || !viz.el) return;
    const themeKey = viz.themeChoice === "auto" ? d.autoTheme : viz.themeChoice === "none" ? null : viz.themeChoice;
    if (viz.themeKey !== themeKey) { viz.thPrev = viz.themeKey; viz.thFade = 1; } // Thema wechselt: altes blendet aus
    viz.themeKey = themeKey;
    viz.palTarget = vizPalette(d.feat, themeKey, d.albumHex);
    viz.palBase = viz.palTarget;
    if (!viz.pal) viz.pal = { ...viz.palTarget };
    viz.s.keyNum = parseInt(d.key, 10) || 0;
    viz.$v(".pmx-viz-bpm").textContent = d.bpm ? Math.round(d.bpm) : "—";
    viz.$v(".pmx-viz-key").textContent = d.key || "—";
    viz.$v(".pmx-viz-nrg").textContent = d.feat?.known ? Math.round(d.feat.energy * 100) : "—";
    const mood = vizMoodWords(d.feat);
    viz.$v(".pmx-viz-mood").innerHTML = [
      ...mood.map((w) => `<span>${esc(w)}</span>`),
      themeKey ? `<span class="acc">${esc(VIZ_THEMES[themeKey].label)}${viz.themeChoice === "auto" && d.ctxName ? ` · ${esc(d.ctxName)}` : ""}</span>` : "",
      !d.ok ? `<span class="dim">ohne Detail-Analyse</span>` : "",
      !d.lyrics.length ? `<span class="dim">keine Lyrics</span>` : d.lyricsEstimated ? `<span class="dim">Lyrics-Timing geschätzt</span>` : "",
    ].join("");
    vizSetStyle(viz.styleChoice === "auto" ? vizPickStyle() : viz.styleChoice);
    if (viz.sceneChoice === "auto") vizSetScene(vizPickScene());
    else vizSetScene(viz.sceneChoice);
  }

  function vizPickScene() {
    let pool = viz.themeKey ? VIZ_THEMES[viz.themeKey].scenes : VIZ_SCENES;
    if (viz.mode === "calm") pool = pool.filter((k) => VIZ_CALM_SCENES.includes(k)).concat(pool.some((k) => VIZ_CALM_SCENES.includes(k)) ? [] : VIZ_CALM_SCENES);
    if (viz.mode === "dock") pool = ["terrain", "rings", "blob", "tunnel"];
    const choices = pool.filter((k) => k !== viz.scene);
    return choices[Math.floor(Math.random() * choices.length)] || pool[0];
  }
  function vizSetScene(k) {
    viz.scene = k;
    if (viz.style !== "3d") return;
    viz.s.sides = 3 + Math.floor(Math.random() * 5);
    const e = viz.pal?.energy ?? 0.5;
    const segOpts = e > 0.65 || viz.themeKey === "party" ? [1, 1, 1, 4, 6] : [1, 1, 1, 1, 4];
    viz.segs = 1; void segOpts; // 3D-Räume ohne Kaleidoskop (wirkt sonst unruhig)
    viz.sceneVar = Math.random();
    const idx = VIZ_SCENES.indexOf(k) + 1;
    if (viz.$v) {
      viz.$v(".pmx-viz-num").textContent = String(idx).padStart(2, "0");
      const nm = viz.$v(".pmx-viz-sname");
      nm.textContent = VIZ_SCENE_NAMES[k] + (viz.segs > 1 ? ` × ${viz.segs}` : "");
      nm.classList.remove("in"); void nm.offsetWidth; nm.classList.add("in");
    }
  }

  function vizSetStyle(st) {
    if (!VIZ_STYLES[st]) st = "lava";
    const changed = viz.style !== st;
    if (changed) viz.lastStyleAt = performance.now();
    viz.style = st;
    if (changed && viz.targets) viz.onResize();
    viz.segs = 1;
    viz.el.classList.toggle("style3d", st === "3d");
    viz.el.dataset.style = st;
    const nm = viz.$v(".pmx-viz-sname");
    if (st !== "3d" && nm) {
      viz.$v(".pmx-viz-num").textContent = String(Object.keys(VIZ_STYLES).indexOf(st) + 1).padStart(2, "0");
      nm.textContent = VIZ_STYLES[st] + (viz.segs > 1 ? ` × ${viz.segs}` : "");
      nm.classList.remove("in"); void nm.offsetWidth; nm.classList.add("in");
    }
    if (st === "3d") vizSetScene(viz.sceneChoice === "auto" ? vizPickScene() : viz.sceneChoice);
  }

  function vizSetMode(m) {
    viz.mode = m;
    store("vizMode", m);
    viz.el.classList.toggle("dock", m === "dock");
    viz.el.classList.toggle("calm", m === "calm");
    viz.onResize();
    vizApplyTrack();
  }

  // Stichwörter nur als ganze Wörter erkennen, mit häufigen Wortformen.
  function vizTitleKeyword(title) {
    const words = title.toLowerCase().normalize("NFC").match(/[\p{L}\p{M}\p{N}]+/gu) || [];
    const KEY = [
      ["drop", /^(?:regen|regnet|rain(?:s|y|ing?|ed)?|tr[äa]nen?|tear(?:s|ing|ful)?|wein(?:en|t|end)?|cr(?:y|ies|ied|ying?)|fall(?:s|ing?|en)?|wasser|water(?:s|y)?|oceans?|meer(?:e)?|st(?:u|ü)rm(?:e)?|storms?)$/u],
      ["flicker", /^(?:feuer|fires?|flames?|flammen?|burn(?:s|ing?|ed)?|brenn(?:en|t|end)?|hei(?:ß|ss)(?:e|er|es|en)?|hot|hottest|licht(?:er)?|lights?|blitz(?:e)?|glut|neon)$/u],
      ["pulse", /^(?:liebe|lieb(?:en|t)|love(?:s|d)?|loving?|herz(?:en)?|hearts?|kuss|küsse|kiss(?:es|ed|ing?)?|bab(?:y|ies)|babes?|crush(?:es|ed|ing?)?)$/u],
      ["decode", /^(?:nacht|nächte|nights?|midnight|codes?|digital|matrix|cyber|future|zukunft|robots?|system(?:s|e)?)$/u],
      ["float", /^(?:himmel|sk(?:y|ies)|stern(?:e|en)?|stars?|mond(?:e)?|moons?|fl(?:y|ies|ying?)|flieg(?:en|t|end)?|wolken?|cloud(?:s|y)?|dream(?:s|ing?|ed)?|traum|träume|space|orbit(?:s|ing?)?)$/u],
    ];
    return KEY.find(([kind, re]) => words.some((word) => re.test(word)) || (kind === "decode" && /\d/.test(title)))?.[0];
  }

  // großer Titel mit gestaffelt einfliegenden Buchstaben
  function vizRenderTitle() {
    const d = viz.data;
    const t = viz.$v(".pmx-viz-title");
    const m = /^(.*?)\s+(?:-\s+(.+)|\(([^()]+)\))$/.exec(d.title || "");
    const main = m ? m[1] : d.title || "", extra = m ? m[2] || m[3] : "";
    // Cover links neben dem Titel, blendet bei Songwechsel neu ein
    const cv = viz.$v(".pmx-viz-cover");
    if (cv && cv.dataset.src !== (d.coverUrl || "")) {
      cv.dataset.src = d.coverUrl || "";
      cv.classList.remove("in");
      cv.style.visibility = d.coverUrl ? "visible" : "hidden";
      if (d.coverUrl) { cv.onload = () => { void cv.offsetWidth; cv.classList.add("in"); }; cv.src = d.coverUrl; }
    }
    // Animation passend zum Titel: Stichwörter (Regen fällt, Feuer flackert, Liebe pulsiert, Nacht/Zahlen entschlüsseln,
    // Himmel schwebt), sonst wählt der Titel selbst eine Choreografie. Dieselbe Prüfsumme formt auch die Chrom-Skulptur.
    const tl = (d.title || "").toLowerCase();
    const hsh = [...tl].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7);
    viz.shape = [0.75 + (hsh % 61) / 100, ((hsh >>> 6) % 100) / 100, ((hsh >>> 13) % 2 ? 1 : -1) * (0.6 + ((hsh >>> 14) % 80) / 100), 0];
    const anim = vizTitleKeyword(d.title || "") || ["rise", "blur", "wave", "split"][hsh % 4];
    t.dataset.anim = anim;
    clearInterval(viz.decodeT);
    const letters = [...main.replace(/\s+/g, "")].length;
    let k = 0;
    const delay = (i) => anim === "wave" ? Math.abs(i - (letters - 1) / 2) * 45 : anim === "drop" ? ((i * 73) % 11) * 55 : anim === "flicker" ? ((i * 37) % 7) * 70 : anim === "float" ? i * 60 : i * 28;
    t.innerHTML = main.split(/\s+/).filter(Boolean)
      .map((w) => `<span class="w">${[...w].map((ch) => { const i = k++; return `<span class="${i % 2 ? "odd" : ""}" data-ch="${esc(ch)}" style="animation-delay:${Math.round(delay(i))}ms">${esc(ch)}</span>`; }).join("")}</span>`)
      .join(" ");
    if (anim === "decode") { // Zeichen „entschlüsseln“ sich nacheinander
      const sp = [...t.querySelectorAll(".w span")], GL = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789#%&*+=/<>";
      const t0 = performance.now();
      viz.decodeT = setInterval(() => {
        const el = performance.now() - t0;
        let done = true;
        sp.forEach((x, i) => { if (el > 250 + i * 55) x.textContent = x.dataset.ch; else { done = false; x.textContent = GL[Math.floor(Math.random() * GL.length)]; } });
        if (done) clearInterval(viz.decodeT);
      }, 45);
    }
    viz.$v(".pmx-viz-artist").textContent = d.artist + (extra ? "  —  " + extra : "");
    vizFitTitle();
  }
  // Titel in den freien Platz einpassen: so groß wie möglich, höchstens zwei Zeilen, nichts abgeschnitten
  function vizFitTitle() {
    const t = viz.$v?.(".pmx-viz-title"), wrap = viz.$v?.(".pmx-viz-titlewrap");
    if (!t || !wrap || !viz.W) return;
    const maxW = wrap.clientWidth || viz.W * 0.7;
    const maxH = Math.min(viz.H * 0.3, 360);
    let size = Math.min(170, viz.W * 0.12);
    t.style.fontSize = size + "px";
    for (let i = 0; i < 40 && size > 24; i++) {
      const lines = Math.round(t.offsetHeight / (size * 0.95));
      if (t.scrollWidth <= maxW + 1 && lines <= 2 && t.offsetHeight <= maxH) break;
      size *= 0.93;
      t.style.fontSize = size + "px";
    }
  }
  const PV_ICON = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24"><path d="M14.8 4H20v5.2l-1.9-1.9-4.2 4.2-1.4-1.4 4.2-4.2zM4 5.4 5.4 4 20 18.6 18.6 20zM20 14.8V20h-5.2l1.9-1.9-3.4-3.4 1.4-1.4 3.4 3.4z"/></svg>',
    repeat: '<svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20.5s-7.2-4.5-9.6-9.1C.8 8.3 2.6 4.8 6.2 4.8c2.1 0 3.3 1.2 3.8 2.1.5-.9 1.7-2.1 3.8-2.1 3.6 0 5.4 3.5 3.8 6.6-2.4 4.6-5.6 7.1-5.6 7.1z"/></svg>',
    vol: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4z"/></svg>',
    mute: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9zm16.6 3 2.4-2.4-1.4-1.4-2.4 2.4-2.4-2.4-1.4 1.4 2.4 2.4-2.4 2.4 1.4 1.4 2.4-2.4 2.4 2.4 1.4-1.4z"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z"/></svg>',
  };

  const fmtMs = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  function vizUpdatePlayer() {
    if (!viz.open || !viz.$v) return;
    const Pl = Spicetify.Player, $v = viz.$v;
    const dur = Pl.getDuration?.() || 0, pos = viz.seekDrag != null ? viz.seekDrag * dur : Pl.getProgress?.() || 0;
    const f = dur ? Math.min(1, pos / dur) : 0;
    $v(".pv-cur").textContent = fmtMs(pos);
    $v(".pv-dur").textContent = fmtMs(dur);
    $v(".pv-fill").style.transform = `scaleX(${f})`;
    $v(".pv-knob").style.left = f * 100 + "%";
    const playing = !!Pl.isPlaying?.();
    if (viz.pvPlaying !== playing) { viz.pvPlaying = playing; $v('[data-p="play"]').innerHTML = playing ? PV_ICON.pause : PV_ICON.play; }
    $v('[data-p="shuffle"]').classList.toggle("on", !!Pl.getShuffle?.());
    const rp = Pl.getRepeat?.() || 0;
    $v('[data-p="repeat"]').classList.toggle("on", rp > 0);
    $v('[data-p="repeat"]').classList.toggle("one", rp === 2);
    $v('[data-p="heart"]').classList.toggle("on", !!Pl.getHeart?.());
    const muted = !!Pl.getMute?.();
    if (viz.pvMuted !== muted) { viz.pvMuted = muted; $v('[data-p="mute"]').innerHTML = muted ? PV_ICON.mute : PV_ICON.vol; }
    if (!viz.volDrag) $v(".pv-vol").value = Math.round((Pl.getVolume?.() || 0) * 100);
    $v(".pv-vol").style.setProperty("--v", $v(".pv-vol").value + "%");
    const nx = Spicetify.Queue?.nextTracks?.find((q) => q?.contextTrack?.metadata?.title);
    const key = nx?.contextTrack?.uri || "";
    if (key !== viz.pvNext) {
      viz.pvNext = key;
      const md = nx?.contextTrack?.metadata || {};
      $v(".pv-ntitle").textContent = md.title || "—";
      $v(".pv-nartist").textContent = md.artist_name || "";
      const im = $v(".pv-nimg");
      im.src = img(md.image_url || "") || "";
      im.style.visibility = md.image_url ? "visible" : "hidden";
      vizLoadTransitions();
    }
  }

  // Übergänge des aktuellen Songs (aus Spotifys Mix) auf der Wiedergabespur markieren
  // Übergänge des aktuellen Songs (aus Spotifys Mix) als Abschnitte der Wiedergabespur
  async function vizTransInfo() {
    const out = { segs: [], curPair: null, own: false };
    const ctx = Spicetify.Player.data?.context?.uri || "";
    const cur = Spicetify.Player.data?.item;
    if (!ctx.startsWith("spotify:playlist:") || !cur?.uid) return out;
    const items = (await safe(() => playlistItems(ctx))) || [];
    const i = items.findIndex((x) => x.uid === cur.uid);
    if (i < 0) return out;
    const prev = items[i - 1], next = items[i + 1];
    if (next) {
      const t = await safe(() => MIX.getComposedTransitionForTrackPair(ctx, cur.uri, next.uri, { trackAUid: cur.uid, trackBUid: next.uid }));
      const own = await safe(() => MIX.getCustomTransitionForTrackPair(ctx, cur.uri, next.uri, { trackAUid: cur.uid, trackBUid: next.uid }));
      if (t?.overlap) out.xtr = { cur: cur.uri, a: t.overlap.startAMs, dur: Math.max(500, t.overlap.durationMs), startB: t.overlap.startBMs || 0, next, name: presetName(t.preset?.id) };
      if (t?.overlap) out.segs.push({ a: t.overlap.startAMs, b: t.overlap.startAMs + t.overlap.durationMs, cls: "out" + (own ? "" : " auto"), title: `Übergang zu „${next.name}“ · ${presetName(t.preset?.id)} · ${(t.overlap.durationMs / 1000).toFixed(1)} s${own ? "" : " (Spotify-Automatik)"}` });
      out.curPair = { ctx, a: items[i], b: next };
    }
    if (prev) {
      const t = await safe(() => MIX.getComposedTransitionForTrackPair(ctx, prev.uri, cur.uri, { trackAUid: prev.uid, trackBUid: cur.uid }));
      if (t?.overlap) out.segs.push({ a: t.overlap.startBMs, b: t.overlap.startBMs + t.overlap.durationMs * (t.overlap.speedB || 1), cls: "in", title: `Übergang von „${prev.name}“ · ${presetName(t.preset?.id)}` });
    }
    out.own = !!(state.ownLists?.some((l) => l.uri === ctx) ?? (await safe(async () => (state.ownLists = await ownPlaylists())))?.some?.((l) => l.uri === ctx));
    return out;
  }
  function vizTransHtml(segs, dur) {
    return segs.map((x) => { const l = Math.min(99.4, Math.max(0, (x.a / dur) * 100)), w = Math.min(100 - l, Math.max(0.6, ((x.b - x.a) / dur) * 100)); return `<i class="${x.cls}" title="${esc(x.title)}" style="left:${l}%;width:${w}%"></i>`; }).join(""); // nie über die Leiste hinaus
  }
  async function vizLoadTransitions() {
    const box = viz.$v?.(".pv-trans");
    if (!box) return;
    box.innerHTML = "";
    viz.curPair = null;
    const info = await vizTransInfo();
    if (!viz.$v) return;
    viz.curPair = info.curPair;
    viz.xtr = info.xtr && info.xtr.cur === Spicetify.Player.data?.item?.uri ? info.xtr : null;
    box.innerHTML = vizTransHtml(info.segs, Spicetify.Player.getDuration?.() || 1);
    viz.$v(".pv-improve").classList.toggle("off", !(info.curPair && info.own));
  }

  async function vizImproveCurrent() {
    const cp = viz.curPair;
    if (!cp) return notify("Übergänge lassen sich nur in deinen eigenen Playlists verbessern.");
    const btn = viz.$v(".pv-improve");
    btn.classList.add("busy");
    try {
      const [a, b] = itemsToTracks([cp.a, cp.b]);
      viz.improveN = (viz.improveN || 0) + 1;
      const txt = await improveTransition(cp.ctx, a, b, viz.improveN - 1);
      notify("Übergang verbessert: " + txt);
      vizLoadTransitions();
    } catch (e) {
      console.error(e);
      notify("Übergang konnte nicht verbessert werden: " + e.message, true);
    }
    btn.classList.remove("busy");
  }

  function vizRenderMarks() {
    const d = viz.data;
    viz.$v(".pmx-viz-marks").innerHTML = d.dur ? d.sections.map((s) => `<i style="left:${(s.t / d.dur) * 100}%"></i>`).join("") : "";
  }
  // Lyrics-Liste aufbauen. Jedes Wort bekommt eine Start-/Endzeit: aus Spotifys Silben-Zeiten, sonst verteilt auf die Stellen,
  // an denen laut Gesangserkennung gesungen wird (sonst gleichmäßig nach Buchstaben).
  function vizBuildLyrics() {
    const d = viz.data, box = viz.$v(".pv-lines");
    viz.lyricIdx = -2;
    viz.lyW = [];
    if (!box) return;
    if (!d?.lyrics?.length) { box.innerHTML = ""; viz.el.classList.remove("haslyrics"); return; }
    viz.el.classList.add("haslyrics");
    const L = d.lyrics;
    const voiced = (a, b) => { // gesungene Abschnitte zwischen a und b
      if (!d.voc || !d.vocPer) return null;
      const out = [];
      let st = null;
      for (let i = Math.max(0, Math.floor(a / d.vocPer)); i <= Math.min(d.voc.length, Math.ceil(b / d.vocPer)); i++) {
        const on = i < d.voc.length && d.voc[i] > 50, tt = Math.min(b, Math.max(a, i * d.vocPer));
        if (on && st == null) st = tt;
        if ((!on || tt >= b) && st != null) { if (tt - st > 0.08) out.push([st, tt]); st = null; }
      }
      return out;
    };
    box.innerHTML = L.map((l, i) => `<div class="ly" data-i="${i}">${l.text.split(/\s+/).map((w) => `<span class="w">${esc(w)}</span>`).join(" ")}</div>`).join("");
    L.forEach((l, i) => {
      const words = l.text.split(/\s+/);
      const next = L[i + 1]?.t ?? l.t + 6;
      const chars = words.map((w) => w.length + 1), total = chars.reduce((x, y) => x + y, 0);
      let times;
      if (l.syl?.length) { // Silben: Buchstaben-Position -> Zeit
        const marks = [];
        let c = 0;
        l.syl.forEach(([t, n]) => { marks.push([c, t]); c += n; });
        marks.push([c, l.end || Math.min(next, l.syl[l.syl.length - 1][0] + 0.6)]);
        const at = (ch) => { for (let k = marks.length - 1; k >= 0; k--) if (marks[k][0] <= ch) { const m2 = marks[k + 1] || marks[k]; const f = m2[0] > marks[k][0] ? (ch - marks[k][0]) / (m2[0] - marks[k][0]) : 0; return marks[k][1] + f * (m2[1] - marks[k][1]); } return l.t; };
        let c2 = 0;
        times = words.map((w) => { const a = at(c2); c2 += w.length + 1; return [a, at(c2 - 1)]; });
      } else if (viz.lyWordEstimate) {
        const end = l.end || Math.min(next, l.t + Math.max(1.4, total * 0.085));
        let segs = voiced(l.t - 0.15, end);
        const sung = segs ? segs.reduce((x, [a, b]) => x + b - a, 0) : 0;
        if (!segs || sung < (end - l.t) * 0.35) segs = [[l.t, end]];
        const sum = segs.reduce((x, [a, b]) => x + b - a, 0);
        const posAt = (frac) => { let r = frac * sum; for (const [a, b] of segs) { if (r <= b - a) return a + r; r -= b - a; } return segs[segs.length - 1][1]; };
        let c = 0;
        times = words.map((w, k) => { const a = posAt(c / total); c += chars[k]; return [a, posAt(c / total)]; });
        times[0][0] = Math.min(times[0][0], l.t + 0.05);
      } else {
        const sweep = Math.min(0.45, Math.max(0.15, (next - l.t) * 0.3));
        let c = 0;
        times = words.map((w, k) => { const a = l.t + (c / total) * sweep; c += chars[k]; return [a, l.t + (c / total) * sweep]; });
      }
      viz.lyW[i] = { end: times.length ? times[times.length - 1][1] : l.t + 1, words: times };
    });
  }
  function vizLyricsGoto(li) {
    const box = viz.$v(".pv-lines"), wrap = viz.$v(".pmx-viz-lyrics");
    if (!box) return;
    const lines = box.children;
    for (let k = 0; k < lines.length; k++) {
      const dd = k - li, el = lines[k];
      el.classList.toggle("cur", dd === 0);
      el.classList.toggle("past", dd < 0);
      el.classList.remove("done");
      const fade = viz.lyLite ? [1, 0.6, 0.38, 0.16, 0] : [1, 0.62, 0.49, 0.36, 0.23, 0.12]; // ohne Maske: weiter unten ganz ausblenden
      el.style.setProperty("--o", dd === 0 ? 1 : dd < 0 ? Math.max(0, 0.42 - (-dd - 1) * 0.14) : fade[Math.min(dd, fade.length - 1)]);
      el.style.setProperty("--b", dd === 0 ? "0px" : Math.min(4, Math.abs(dd) * (dd < 0 ? 1.2 : 0.75)) + "px");
      if (dd !== 0) for (const w of el.children) { w.style.removeProperty("--p"); w._p = -1; w.classList.remove("on"); }
    }
    const cur = lines[Math.max(0, li)];
    if (cur && wrap) box.style.transform = `translateY(${Math.round(wrap.clientHeight * 0.36 - cur.offsetTop - (li < 0 ? -cur.offsetHeight * 1.5 : 0))}px)`;
    viz.lyCur = li;
  }
  function vizLyricsTick(t) { // Wörter der aktuellen Zeile füllen sich weich von links nach rechts
    const li = viz.lyCur, info = viz.lyW?.[li], el = viz.$v(".pv-lines")?.children[li];
    if (!info || !el) return;
    const ws = el.children;
    info.words.forEach(([a, b], k) => {
      const p = t <= a ? 0 : t >= b ? 112 : Math.round(((t - a) / Math.max(0.05, b - a)) * 112);
      if (ws[k] && ws[k]._p !== p) {
        ws[k]._p = p;
        if (!viz.lyLite) ws[k].style.setProperty("--p", p + "%"); // weiche Füllung
        ws[k].classList.toggle("on", p >= 30);
      }
    });
    const nextT = viz.data.lyrics[li + 1]?.t ?? Infinity;
    el.classList.toggle("done", t > info.end + 1.2 && nextT - t > 2.5); // lange Pause: Zeile bleibt hell, aber ruhig
  }

  function vizNow() {
    let p = Spicetify.Player.getProgress?.() ?? 0;
    const now = performance.now();
    if (p !== viz.lastProg) { viz.lastProg = p; viz.progStamp = now; }
    if (Spicetify.Player.isPlaying?.()) p += Math.min(1000, now - (viz.progStamp || now));
    return p / 1000;
  }
  function vizLerpPal(a, b, k) {
    const o = { ...b };
    for (const key of ["s", "l", "energy", "valence", "dance", "acoustic"]) o[key] = a[key] + (b[key] - a[key]) * k;
    for (const key of ["h", "h2", "h3", "h4"]) o[key] = hueMix(a[key], b[key], k);
    return o;
  }

  // Zustand der Musikwerte (Song A = viz.s, Song B beim Übergang = viz.sB)
  function vizMkS() {
    return { time: 0, low: 0, mid: 0, high: 0, voc: 0, lowA: 0, midA: 0, highA: 0, pulse: 0, shock: 0, flash: 0, speed: 1, sides: 6, keyNum: 0,
      hist: { low: new Float32Array(150), mid: new Float32Array(150), high: new Float32Array(150) } };
  }
  function vizFollow(S, d, t, playing, dt) {
    let tl = 0, tm = 0, th = 0, tv = 0;
    if (d?.ok && playing) {
      const i = Math.floor(t / d.per);
      tl = d.low[i] ?? 0; tm = d.mid[i] ?? 0; th = d.high[i] ?? 0;
    } else if (playing) { tl = 0.45 + 0.2 * Math.sin(t * 6); tm = 0.4; th = 0.3; }
    if (d?.voc && playing) tv = (d.voc[Math.floor(t / d.vocPer)] ?? 0) / 100;
    const follow = (cur, tgt, up, down) => cur + (tgt - cur) * Math.min(1, dt * (tgt > cur ? up : down));
    S.low = follow(S.low, tl, 14, 4); S.mid = follow(S.mid, tm, 12, 3.5); S.high = follow(S.high, th, 16, 5); S.voc = follow(S.voc, tv, 5, 2);
    // langsam gemittelte Werte (über ~1–2 s) steuern Form und Bewegung, die schnellen nur Helligkeit
    S.lowA = follow(S.lowA ?? 0, S.low, 1.6, 0.8); S.midA = follow(S.midA ?? 0, S.mid, 1.6, 0.8); S.highA = follow(S.highA ?? 0, S.high, 2, 1);
    // Verlauf der letzten ~2,5 s für das Polar-Echo
    for (const b of ["low", "mid", "high"]) { const h = S.hist[b]; h.copyWithin(1, 0); h[0] = S[b]; }
  }
  function vizMixS(a, b, k) {
    const o = Object.create(a);
    for (const key of ["low", "mid", "high", "voc", "lowA", "midA", "highA"]) o[key] = a[key] + (b[key] - a[key]) * k;
    return o;
  }
  function vizToast(txt) {
    const t = viz.$v?.(".pmx-viz-toast");
    if (!t) return;
    t.textContent = txt;
    t.classList.add("on");
    clearTimeout(viz.toastT);
    viz.toastT = setTimeout(() => t.classList.remove("on"), 1400);
  }
  // Stil weich wechseln (zwei Stile werden kurz überblendet; bei 3D oder laufender Überblendung sofort)
  function vizStartXf(st, dur = 1.5) {
    if (!VIZ_STYLES[st] || st === viz.style) return;
    if (viz.xf || viz.ghost || st === "3d" || viz.style === "3d" || viz.reduce) { viz.xf = null; vizSetStyle(st); return; }
    viz.xf = { kind: "drop", style: st, k: 0, ease: 0, dur };
  }
  // Song B während des Übergangs vorladen (Wellenform, Beats, Cover, Palette, Stil)
  async function vizPreload(xt) {
    const uri = xt.next.uri, cur = viz.data?.uri;
    viz.preTried = uri;
    const d = await safe(() => vizLoadTrack(xt.next));
    if (!viz.open || !d || viz.data?.uri !== cur || viz.preTried !== uri) return;
    if (!xt.next.duration?.milliseconds && d.low) d.dur = d.low.length * d.per;
    vizUploadCover(d.coverInfo, "B");
    const themeKey = vizThemeKey(d);
    viz.pre = { uri, d, themeKey, pal: vizPalette(d.feat, themeKey, d.albumHex), style: viz.styleChoice === "auto" ? vizPickStyle(d, themeKey) : viz.styleChoice };
  }
  // Übergang zum nächsten Titel: Fortschritt, Mischung von Stil/Musik/Farbe, Hinweis oben
  function vizXfStep(dt, t, playing, calm) {
    const tMs = t * 1000, xt = viz.xtr;
    if (viz.ghost) {
      const g = viz.ghost;
      if (g.xt) g.k = Math.min(1, 1 - (tMs - g.xt.startB) / g.xt.dur); else g.k -= dt / 1.1;
      g.ease = g.k * g.k * (3 - 2 * Math.max(0, g.k));
      if (g.k <= 0) viz.ghost = null;
    }
    let nx = null;
    if (xt && viz.data && xt.cur === viz.data.uri) {
      if (!viz.pre && viz.preTried !== xt.next.uri && tMs > xt.a - 12000 && tMs < xt.a + xt.dur) vizPreload(xt);
      const kr = Math.min(1, Math.max(0, (tMs - xt.a) / xt.dur));
      if (viz.pre && viz.pre.uri === xt.next.uri && kr > 0) nx = { raw: kr, ease: kr * kr * (3 - 2 * kr) };
    }
    if (nx) {
      if (viz.xf && viz.xf.kind === "drop") { vizSetStyle(viz.xf.style); viz.xf = null; }
      const pre = viz.pre;
      const tB = (tMs - xt.a + xt.startB) / 1000;
      vizFollow(viz.sB, pre.d, tB, playing, dt);
      viz.sB.time = viz.s.time; viz.sB.pulse = viz.s.pulse; viz.sB.shock = viz.s.shock;
      const diff = pre.style !== viz.style && viz.style !== "3d" && pre.style !== "3d" && viz.styleChoice === "auto";
      viz.xf = { kind: diff ? "next" : "mix", style: pre.style, d: pre.d, S: viz.sB, pal: pre.pal, k: nx.ease, ease: nx.ease, tex: "B" };
      if (viz.palBase) viz.palTarget = vizLerpPal(viz.palBase, pre.pal, nx.ease);
    } else if (viz.xf && viz.xf.kind === "drop") {
      viz.xf.k += dt / viz.xf.dur;
      viz.xf.ease = viz.xf.k * viz.xf.k * (3 - 2 * viz.xf.k);
      if (viz.xf.k >= 1) { const st = viz.xf.style; viz.xf = null; vizSetStyle(st); }
    } else if (viz.xf) { viz.xf = null; if (viz.palBase) viz.palTarget = viz.palBase; }
    vizNextOverlay(tMs, xt);
  }
  function vizNextOverlay(tMs, xt) {
    const box = viz.$v?.(".pmx-viz-next");
    if (!box) return;
    const show = !!(xt && viz.data && xt.cur === viz.data.uri && tMs > xt.a - 10000 && tMs < xt.a + xt.dur + 800);
    if (show !== viz.nextOn) { viz.nextOn = show; box.classList.toggle("on", show); }
    if (!show) return;
    if (viz.nextFor !== xt.next.uri) {
      viz.nextFor = xt.next.uri;
      box.querySelector("b").textContent = xt.next.name || "—";
      box.querySelector(".pn-sub").textContent = [(xt.next.artists || []).map((a) => a.name).join(", "), xt.name].filter(Boolean).join(" · ");
      const im = box.querySelector("img"), u = img(((xt.next.album?.images || xt.next.images || []).slice(-1)[0] || {}).url || "");
      im.style.visibility = u ? "visible" : "hidden"; if (u) im.src = u;
    }
    const left = xt.a - tMs;
    const txt = left > 0 ? "in " + fmtMs(left + 500) : "Überblendung";
    if (viz.nextTxt !== txt) { viz.nextTxt = txt; box.querySelector(".pn-cd").textContent = txt; }
  }

