/* Emu: involucro minimo intorno ai core mGBA e melonDS (RetroArch compilato in WebAssembly).
   Ogni partita crea un'istanza nuova del core con il proprio canvas. */
const Emu = (() => {
  // Un core per famiglia di console. sav: estensione del file in cui il core tiene il salvataggio.
  const MGBA = { core: 'mgba_libretro', bytes: 4593251, dir: 'mGBA', sav: 'srm', rewind: true };
  const CORES = { gb: MGBA, gbc: MGBA, gba: MGBA, nds: { core: 'melonds_libretro', bytes: 5312467, dir: 'melonDS', sav: 'sav', rewind: false } };
  const BTN = { b: 0, y: 1, select: 2, start: 3, up: 4, down: 5, left: 6, right: 7, a: 8, x: 9, l: 10, r: 11 };

  const CFG = C => `autosave_interval = 0
screenshot_directory = "/"
block_sram_overwrite = false
video_gpu_screenshot = false
audio_latency = 64
video_vsync = true
video_smooth = false
aspect_ratio_index = "24"
video_font_enable = false
fastforward_ratio = 3.0
rewind_enable = ${C.rewind}
rewind_granularity = 2
savefile_directory = "/data/saves"
`;

  function put(FS, path, data) {
    let cur = '';
    for (const p of path.split('/').slice(1, -1)) { cur += '/' + p; try { FS.mkdir(cur); } catch {} }
    FS.writeFile(path, data);
  }

  // Scarica il core una sola volta, segnalando i byte ricevuti.
  async function preload(ext, onBytes = () => {}) {
    const C = CORES[ext], ask = async f => { const r = await fetch('core/' + C.core + f); if (!r.ok) throw new Error('Core non raggiungibile (' + r.status + ')'); return r; };
    C.js ??= await (await ask('.js')).text();
    if (!C.wasm) {
      const rd = (await ask('.wasm')).body.getReader(), parts = []; let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); onBytes(n += value.length); }
      C.wasm = await new Blob(parts).arrayBuffer();
    }
    return C;
  }

  /* Il core non prevede di essere spento: lascia timer e ascoltatori che terrebbero in memoria la partita
     chiusa (centinaia di MB con un gioco DS). Ogni partita riceve timer suoi e registra gli ascoltatori
     passando da qui, così stop() può togliere tutto. */
  function sandbox(C) {
    const live = new Set(), heard = [], P = EventTarget.prototype, ADD = Symbol('ascolta'); let off = false;
    P[ADD] = function (t, f, o) { if (off) return; heard.push([this, t, f, o]); this.addEventListener(t, f, o); };
    const timer = (set, once) => (f, ms, ...a) => { if (off) return 0; const id = set(once ? () => { live.delete(id); f(...a); } : () => f(...a), ms); live.add(id); return id; };
    const clear = id => { live.delete(id); clearTimeout(id); };
    const runtime = new Function('setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'ADD', C.js.replaceAll('.addEventListener(', '[ADD](') + '\n;return EJS_Runtime;')(
      timer((f, ms) => setTimeout(f, ms), true), timer((f, ms) => setInterval(f, ms), false), clear, clear, f => off ? 0 : requestAnimationFrame(t => { if (!off) f(t); }), ADD);
    return {
      runtime,
      end() { off = true; live.forEach(clearTimeout); live.clear(); delete P[ADD]; for (const [e, t, f, o] of heard) e.removeEventListener(t, f, o); heard.length = 0; },
    };
  }

  class Game {
    static async start({ rom, ext, save, options, canvas, volume = 1 }) {
      const C = await preload(ext), box = sandbox(C), g = new Game();
      g.core = C; g.box = box;
      g.log = []; g.slow = 0; g.nextAt = 0;
      const M = g.M = await box.runtime({
        noInitialRun: true, preMainLoop: () => g.due(), wasmBinary: C.wasm, canvas, parent: canvas.parentElement,
        arguments: [], preRun: [], postRun: [], callbacks: {}, totalDependencies: 0,
        print: m => g.log.push(m), printErr: m => g.log.push(m),
        locateFile: f => 'core/' + f, getSavExt: () => '.srm',
      });
      const c = (n, r, a) => M.cwrap(n, r, a);
      g.f = {
        restart: c('system_restart', '', []), stateInfo: c('save_state_info', 'string', []),
        loadState: c('load_state', 'number', ['string', 'number']), shot: c('cmd_take_screenshot', '', []),
        input: c('simulate_input', 'null', ['number', 'number', 'number']), loop: c('toggleMainLoop', 'null', ['number']),
        options: c('get_core_options', 'string', []), set: c('ejs_set_variable', 'null', ['string', 'string']),
        savePath: c('save_file_path', 'string', []), flush: c('cmd_savefiles', '', []), reloadSave: c('refresh_save_files', 'null', []),
        ff: c('toggle_fastforward', 'null', ['number']), rew: c('toggle_rewind', 'null', ['number']),
        ffRatio: c('set_ff_ratio', 'null', ['number']), 
        frames: c('get_current_frame_count', 'number', []), kbd: c('ejs_set_keyboard_enabled', 'null', ['number']),
      };
      put(M.FS, '/home/web_user/.config/retroarch/retroarch.cfg', CFG(C));
      M.callbacks.setupCoreSettingFile = p => put(M.FS, p, Object.entries(options).map(([k, v]) => `${k} = "${v}"\n`).join(''));
      put(M.FS, '/data/saves/' + C.dir + '/.dir', '');         // la cartella deve esistere, o il core salva altrove
      if (save) put(M.FS, '/data/saves/' + C.dir + '/game.' + C.sav, save);
      if (rom.length > 4e7) M.FS.writeFile('/game.' + ext, rom, { canOwn: true }); else put(M.FS, '/game.' + ext, rom);   // canOwn: niente seconda copia in memoria
      M.callMain(['/game.' + ext]);
      M.resumeMainLoop();
      g.f.kbd(0);
      g.volume(volume);
      return g;
    }
    // un tocco dura almeno 3 fotogrammi, altrimenti il gioco può non vederlo
    press(name, on) {
      const i = BTN[name], T = this.held ??= {}, now = performance.now();
      clearTimeout(T['t' + i]);
      if (on) { T[i] = now; return this.f.input(0, i, 1); }
      const left = 50 - (now - (T[i] || 0));
      if (left <= 0) return this.f.input(0, i, 0);
      T['t' + i] = setTimeout(() => this.f?.input(0, i, 0), left);
    }
    pause(on) { this.f.loop(on ? 0 : 1); }
    /* 1 = normale, sopra accelera, sotto rallenta.
       Il core rilegge il moltiplicatore solo quando l'accelerazione passa da spenta ad accesa: prima si spegne.
       Il suo rallentatore è impreciso, quindi sotto 1 si saltano i giri del ciclo (vedi preMainLoop). */
    speed(v) {
      clearTimeout(this.spd); this.slow = v < 1 ? v : 0;
      this.f.ff(0); this.pitch(v < 1 ? v : 1);
      if (v > 1) this.spd = setTimeout(() => { if (this.f) { this.f.ffRatio(v); this.f.ff(1); } }, 60);
    }
    pitch(v) { const AL = this.M.AL; AL?.currentCtx?.sources.forEach(s => { try { AL.setSourceParam('', s.id, 0x1003, v); } catch {} }); }
    due() {                                    // tocca eseguire un fotogramma?
      if (!this.slow) return true;
      const now = performance.now(), step = 1000 / 60 / this.slow;
      if (now + 2 < this.nextAt) return false;
      this.nextAt = Math.max(this.nextAt + step, now); return true;
    }
    rewind(on) { if (this.core.rewind) this.f.rew(on ? 1 : 0); }
    restart() { this.f.restart(); }
    option(k, v) { this.f.set(k, v); }
    volume(v) { this.M.AL?.currentCtx?.sources.forEach(s => { s.gain.gain.value = v; }); }
    get audio() { return this.M.AL?.currentCtx?.audioCtx; }
    getState() {
      const [size, ptr, ok] = this.f.stateInfo().split('|');
      if (ok !== '1') throw new Error('Stato non disponibile');
      return this.M.HEAPU8.slice(+ptr, +ptr + +size);
    }
    setState(data) { this.M.FS.writeFile('/game.state', data); this.f.loadState('game.state', 0); }
    getSave() {
      this.f.flush();
      const p = '/data/saves/' + this.core.dir + '/game.' + this.core.sav;
      return this.M.FS.analyzePath(p).exists ? this.M.FS.readFile(p) : null;
    }
    async shot() {
      const p = '/screenshot.png', FS = this.M.FS;
      try { FS.unlink(p); } catch {}
      this.f.shot();
      for (let i = 0; i < 40; i++) {
        if (FS.analyzePath(p).exists) { const d = FS.readFile(p); if (d.length > 100) return new Blob([d], { type: 'image/png' }); }
        await new Promise(r => setTimeout(r, 25));
      }
      return null;
    }
    stop() {
      clearTimeout(this.spd);
      try { this.M.pauseMainLoop(); } catch {}
      try { this.audio?.close(); } catch {}
      this.box.end(); this.M = this.f = this.box = null;
    }
  }
  return { preload, Game, BTN: Object.keys(BTN), bytes: ext => CORES[ext].bytes };
})();
