(() => {
  'use strict';

  // =========================================================================
  // 1. CONSTANTS & DOM REFERENCES
  // =========================================================================
  const W = 270;
  const H = 480;
  const TILE = 16;
  const WALL_W = 16;
  const PX_PER_METER = 16;
  const FIXED_DT = 1 / 60;

  const STORAGE_KEYS = {
    bestScore: 'relic_ascent_best_score_v1',
    bestHeight: 'relic_ascent_best_height_v1',
    muted: 'relic_ascent_muted_v1',
  };

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const titleOverlay = document.getElementById('titleOverlay');
  const gameOverOverlay = document.getElementById('gameOverOverlay');
  const startBtn = document.getElementById('startBtn');
  const retryBtn = document.getElementById('retryBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const muteBtn = document.getElementById('muteBtn');

  const goHeightEl = document.getElementById('goHeight');
  const goBestHeightEl = document.getElementById('goBestHeight');
  const goScoreEl = document.getElementById('goScore');
  const goBestScoreEl = document.getElementById('goBestScore');
  const newRecordBadge = document.getElementById('newRecordBadge');

  const touchControlsEl = document.getElementById('touchControls');
  const dpadZone = document.getElementById('dpadZone');
  const btnLeft = document.getElementById('btnLeft');
  const btnRight = document.getElementById('btnRight');
  const btnAction = document.getElementById('btnAction');

  // Prevent context menu & browser drag gestures globally
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('selectstart', (e) => e.preventDefault());

  // =========================================================================
  // 2. BITMAP PIXEL FONT (5x7) FOR CRISP PIXEL TYPOGRAPHY
  // =========================================================================
  const FONT_5X7 = {
    A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
    B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
    C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
    D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
    E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
    F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
    G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
    H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
    I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
    J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
    K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
    L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
    M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
    N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
    O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
    P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
    Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
    R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
    S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
    T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
    U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
    V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
    W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
    X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
    Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
    Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
    '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
    '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
    '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
    '4': ['10001', '10001', '10001', '11111', '00001', '00001', '00001'],
    '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
    '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
    '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
    '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
    ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
    '.': ['00000', '00000', '00000', '00000', '00000', '00100', '00100'],
    '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
    '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
    '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
    '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
    'x': ['00000', '00000', '10001', '01010', '00100', '01010', '10001'],
    'm': ['00000', '00000', '11010', '10101', '10101', '10001', '10001'],
    ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  };

  function drawPixelText(targetCtx, text, x, y, scale = 1, color = '#f2ead9', align = 'left', shadowColor = null) {
    const str = String(text);
    const charW = 5 * scale;
    const gap = scale;
    const totalW = str.length * (charW + gap) - gap;
    let cursorX = Math.round(x);
    if (align === 'center') cursorX = Math.round(x - totalW / 2);
    else if (align === 'right') cursorX = Math.round(x - totalW);
    const startY = Math.round(y);

    const renderPass = (ox, oy, fill) => {
      targetCtx.fillStyle = fill;
      let cx = cursorX + ox;
      for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        const glyph = FONT_5X7[ch] || FONT_5X7[ch.toUpperCase()] || FONT_5X7[' '];
        for (let row = 0; row < 7; row++) {
          const line = glyph[row];
          for (let col = 0; col < 5; col++) {
            if (line[col] === '1') {
              targetCtx.fillRect(cx + col * scale, startY + oy + row * scale, scale, scale);
            }
          }
        }
        cx += charW + gap;
      }
    };

    if (shadowColor) renderPass(scale, scale, shadowColor);
    renderPass(0, 0, color);
  }

  // =========================================================================
  // 3. PIXEL SPRITE MATRIX COMPILER (OFFSCREEN CANVASES)
  // =========================================================================
  function compileSprite(rows, palette, flipX = false) {
    const h = rows.length;
    const w = rows[0].length;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');
    octx.imageSmoothingEnabled = false;
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < w; x++) {
        const key = row[x];
        if (key === '.' || !palette[key]) continue;
        octx.fillStyle = palette[key];
        const drawX = flipX ? w - 1 - x : x;
        octx.fillRect(drawX, y, 1, 1);
      }
    }
    return off;
  }

  const SPRITES = {};

  function initSprites() {
    // Player Palette: Crimson cloak, dark armor, pale eye/visor, glowing relic blade
    const playerPal = {
      O: '#130b0e', // outline
      R: '#b82535', // cloak mid
      H: '#df414e', // cloak highlight
      D: '#781421', // cloak shadow
      S: '#f2e8cf', // skin/eyes
      M: '#3b414f', // dark boots/belt
      G: '#e0a952', // gold clasp
      B: '#7af0ff', // relic blade core
      W: '#ffffff', // blade gleam
    };

    const playerIdleRows = [
      '....OOOO....',
      '...ORHHRO...',
      '..ORHHHHR...',
      '..ORODSSO...',
      '..ORRRRRDO..',
      '..DRHGGHRD..',
      '.ODRRRRRRDO.',
      '.ORRRHRRRRO.',
      '.ODRRRRRRDO.',
      '..ORRRRRDO..',
      '..ODRRRRDO..',
      '..OMMOOMMO..',
      '..OMMOOMMO..',
      '..O..OO..O..',
    ];

    const playerSlideRows = [
      '...OOOO.....',
      '..ORHHRO....',
      '.ORHHHHR....',
      '.ORODSSOO...',
      '.ORRRRRDO...',
      '.DRHGGHRDO..',
      '.ORRRRRRDO..',
      '.DRRRHRRRO..',
      '.ORRRRRRDO..',
      '..DRRRRRDO..',
      '..OMMOOMMO..',
      '..OMMO.OMMO.',
      '..O....O..O.',
      '............',
    ];

    const playerJumpRows = [
      '....OOOO....',
      '...ORHHRO...',
      '..ORHHHHR...',
      '..ORODSSO...',
      '..ORRRRRDO..',
      '.ODRHGGHRDO.',
      '.ORRRRRRRRO.',
      '..DRRRRRRDO.',
      '..ORRRRRDO..',
      '.OMMO..OMMO.',
      '.OMMO..OMMO.',
      '.O......O...',
      '............',
      '............',
    ];

    const playerDashRows = [
      '.....OOOO..W..',
      '....ORHHRO.BW.',
      '...ORHHHHRBBW.',
      '...ORODSSOBBW.',
      '..ORRRRRDOBW..',
      '.ODRHGGHRDB...',
      '.ORRRRRRRO....',
      '..DRRRRRDO....',
      '..OMMOOMMO....',
      '.OMMO..OMMO...',
      '..............',
      '..............',
    ];

    SPRITES.playerIdleR = compileSprite(playerIdleRows, playerPal, false);
    SPRITES.playerIdleL = compileSprite(playerIdleRows, playerPal, true);
    SPRITES.playerSlideR = compileSprite(playerSlideRows, playerPal, false);
    SPRITES.playerSlideL = compileSprite(playerSlideRows, playerPal, true);
    SPRITES.playerJumpR = compileSprite(playerJumpRows, playerPal, false);
    SPRITES.playerJumpL = compileSprite(playerJumpRows, playerPal, true);
    SPRITES.playerDashR = compileSprite(playerDashRows, playerPal, false);
    SPRITES.playerDashL = compileSprite(playerDashRows, playerPal, true);

    // Biome Stone Tiles (16x16)
    const stoneRows = [
      'LLLLLLLLDDDDDDDD',
      'LMMMMMMDLMMMMMMD',
      'LMGGGGMDLMGGGGMD',
      'LMMMMMMDLMMMMMMD',
      'LDDDDDDDLDDDDDDD',
      'DDDDDDDDDDDDDDDD',
      'MMMMDDDDMMMMMDDD',
      'MMGMDLLLMGGGGMMD',
      'MMMMDLMMMMMMMDDD',
      'DDDDDLDDDDDDDDDD',
      'LLLLLLDDDDLLLLLL',
      'LMMMMDLMMMMMMMDD',
      'LMGGMDLMGGGGGMDD',
      'LMMMMDLMMMMMMMDD',
      'LDDDDDLDDDDDDDDD',
      'DDDDDDDDDDDDDDDD',
    ];

    SPRITES.stoneMoss = compileSprite(stoneRows, {
      D: '#13161b',
      M: '#1c1f26',
      L: '#2b323d',
      G: '#2e6b56', // emerald moss veins
    });
    SPRITES.stoneDark = compileSprite(stoneRows, {
      D: '#0a0a0e',
      M: '#101014',
      L: '#21222c',
      G: '#181921',
    });
    SPRITES.stoneStorm = compileSprite(stoneRows, {
      D: '#100e20',
      M: '#19162e',
      L: '#2d294f',
      G: '#3b3768',
    });

    // Crumbly Brick (16x16)
    SPRITES.crumbly = compileSprite([
      'RRRRRRRRRRRRRRRR',
      'RMMMMMDRMMMMMMDR',
      'RMCCCMDRMMCCCMDR',
      'RMMMMCDRRMMMMCDR',
      'RDDCDDDRRDDDCDDR',
      'RRRRRRRRRRRRRRRR',
      'RMMMDRMMMMMMCDRR',
      'RMMCDRMMCCMMCDRR',
      'RMCDDRMMMMMMDDRR',
      'RCDDRRRRRRRRRRRR',
      'RRRRRMMMMMMDRMMR',
      'RMMMMMCCMMMDRMMR',
      'RMMMCCMMMMMDRMMR',
      'RDDDDDDDDDDRRDDR',
      'RRRRRRRRRRRRRRRR',
      'DDDDDDDDDDDDDDDD',
    ], {
      R: '#6b5344',
      M: '#4c3a30',
      D: '#2a1f1a',
      C: '#150f0d', // cracks
    });

    // Rusty Iron Spikes (#ff4726 ember red tips)
    const spikeUpRows = [
      '..R......R......',
      '.RRR....RRR.....',
      '.RTR....RTR.....',
      'RITIR..RITIR....',
      'IIIII..IIIII....',
      'DDDDDDDDDDDDDDDD',
    ];
    const spikePal = {
      R: '#ff4726',
      T: '#ff9666',
      I: '#6d302a',
      D: '#241416',
    };
    SPRITES.spikeUp = compileSprite(spikeUpRows, spikePal);

    const spikeRightRows = [
      'D.....',
      'DI....',
      'DITR..',
      'DITRRR',
      'DIITR.',
      'DI....',
      'D.....',
      'D.....',
      'DI....',
      'DITR..',
      'DITRRR',
      'DIITR.',
      'DI....',
      'D.....',
      '......',
      '......',
    ];
    SPRITES.spikeRight = compileSprite(spikeRightRows, spikePal, false);
    SPRITES.spikeLeft = compileSprite(spikeRightRows, spikePal, true);

    // Soul Lantern (14x16, 2 frames)
    const lanternPal = {
      O: '#0f1826',
      M: '#4f5d75',
      G: '#e0a952',
      C: '#45d9ff',
      B: '#a6f4ff',
      W: '#ffffff',
    };
    SPRITES.lantern0 = compileSprite([
      '......GG......',
      '.....OOOO.....',
      '....OGGGGO....',
      '...OOMMMMOO...',
      '..OMCCCCCCMO..',
      '..OCBBBBBBCO..',
      '.OCBBWWWWBBCO.',
      '.OCBBWWWWBBCO.',
      '.OCBBBBBBBBCO.',
      '..OCCCCCCCCO..',
      '..OMCCCCCCMO..',
      '...OOMMMMOO...',
      '....OGGGGO....',
      '.....OOOO.....',
      '......GG......',
      '..............',
    ], lanternPal);
    SPRITES.lantern1 = compileSprite([
      '......GG......',
      '.....OOOO.....',
      '....OGGGGO....',
      '...OOMMMMOO...',
      '..OMCCCCCCMO..',
      '..OCBWWWWBCO..',
      '.OCBWWWWWWBCO.',
      '.OCBBWWWWBBCO.',
      '.OCBBBBBBBBCO.',
      '..OCCCCCCCCO..',
      '..OMCCCCCCMO..',
      '...OOMMMMOO...',
      '....OGGGGO....',
      '.....OOOO.....',
      '.....OGGO.....',
      '..............',
    ], lanternPal);

    // Gargoyle Statue (16x16)
    const gargoyleRows = [
      '..OO........OO..',
      '.ODDO......ODDO.',
      '.ODLDOOOOOODLDO.',
      '..ODLLLLLLLLDO..',
      '..OLLDDDDDDLLO..',
      '.ODLDDERREDLLDO.',
      '.ODLDDDDDDDDLDO.',
      '..ODLLWWWWLLDO..',
      '..ODLLLLLLLLDO..',
      '.ODDLLLGGLLLDDDO',
      '.ODLLLLGGLLLLDO.',
      '..ODDLLLLLLDDO..',
      '..ODDDDDDDDDDO..',
      '.ODDLLL..LLLDDDO',
      '.ODDDDO..ODDDDDO',
      '.OOOOOO..OOOOOOO',
    ];
    const gargoylePal = {
      O: '#0b0c10',
      D: '#252934',
      L: '#474f63',
      E: '#ff3b30', // glowing eye
      R: '#ff8f70',
      W: '#9ca5b8', // fangs
      G: '#e0a952',
    };
    SPRITES.gargoyleR = compileSprite(gargoyleRows, gargoylePal, false);
    SPRITES.gargoyleL = compileSprite(gargoyleRows, gargoylePal, true);

    // Gold Relic Shard (8x10)
    SPRITES.shard = compileSprite([
      '...GG...',
      '..GWWG..',
      '.GWYYWG.',
      'GWYYYYWG',
      'GYYGGYYG',
      'GYYGGYYG',
      'GWYYYYWG',
      '.GWYYWG.',
      '..GWWG..',
      '...GG...',
    ], {
      G: '#a87022',
      Y: '#e0a952',
      W: '#fff1a8',
    });

    // Blessing Totems (16x24)
    const totemBase = [
      '....OOOOOOOO....',
      '...OLLLLLLLLOO..',
      '..OLDDDDDDDDLO..',
      '..OLDRRRRRRDLO..',
      '..OLDRGGGGGRLO..',
      '..OLDRGGGGGRLO..',
      '..OLDRRRRRRDLO..',
      '..OLDDDDDDDDLO..',
      '...OLLLLLLLLO...',
      '...OLDRRRRDLO...',
      '...OLDRGGRDLO...',
      '...OLDRGGRDLO...',
      '...OLDRRRRDLO...',
      '...OLDDDDDDLO...',
      '...OLLLLLLLLO...',
      '..OODDDDDDDDOO..',
      '.OLLLLLLLLLLLLO.',
      '.ODDDDDDDDDDDDO.',
      '.OOOOOOOOOOOOOO.',
    ];
    SPRITES.totemWIND = compileSprite(totemBase, {
      O: '#0b0d12',
      D: '#202632',
      L: '#455066',
      R: '#258a99',
      G: '#8ff7ff',
    });
    SPRITES.totemBLADE = compileSprite(totemBase, {
      O: '#0b0d12',
      D: '#2a2024',
      L: '#59424b',
      R: '#b82535',
      G: '#ffd97d',
    });
    SPRITES.totemMAGNET = compileSprite(totemBase, {
      O: '#0b0d12',
      D: '#241f30',
      L: '#4b4363',
      R: '#8952e0',
      G: '#ffe478',
    });

    // Wall Torch (8x14, 2 frames)
    const torchPal = {
      W: '#5c3c24',
      M: '#806444',
      O: '#ff6624',
      Y: '#ffcc44',
      C: '#fff6b3',
    };
    SPRITES.torch0 = compileSprite([
      '...CY...',
      '..CYYO..',
      '..YYYO..',
      '.OYYYO..',
      '.OOOOO..',
      '..MMM...',
      '..WWW...',
      '..WWW...',
      '...W....',
      '...W....',
    ], torchPal);
    SPRITES.torch1 = compileSprite([
      '..CY....',
      '..YYYO..',
      '.OYYYO..',
      '..YYYO..',
      '..OOOO..',
      '..MMM...',
      '..WWW...',
      '..WWW...',
      '...W....',
      '...W....',
    ], torchPal);
  }

  // =========================================================================
  // 4. PROCEDURAL WEB AUDIO ENGINE
  // =========================================================================
  const SoundEngine = {
    ctx: null,
    muted: localStorage.getItem(STORAGE_KEYS.muted) === '1',
    noiseBuffer: null,

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        // Pre-build 1s white noise buffer for filtered bursts
        const sr = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, sr, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < sr; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },

    setMuted(flag) {
      this.muted = flag;
      localStorage.setItem(STORAGE_KEYS.muted, flag ? '1' : '0');
      muteBtn.classList.toggle('muted', flag);
    },

    _ready() {
      return this.ctx && !this.muted && this.ctx.state === 'running';
    },

    playJump() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.08);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    },

    playDash() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      // Air slash noise sweep
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(2200, t);
        filter.frequency.exponentialRampToValueAtTime(520, t + 0.14);
        filter.Q.value = 1.6;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.24, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        src.connect(filter).connect(gain).connect(this.ctx.destination);
        src.start(t);
        src.stop(t + 0.16);
      }
      // Metallic blade glint
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(780, t);
      osc.frequency.exponentialRampToValueAtTime(240, t + 0.12);
      og.gain.setValueAtTime(0.08, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(og).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.14);
    },

    playComboChime(combo) {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      // Pelog / pentatonic ancient bronze bell scale ascending with combo
      const scale = [293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.5, 1174.66];
      const idx = Math.min(scale.length - 1, Math.max(0, combo - 1));
      const baseFreq = scale[idx];

      // Fundamental + bronze overtone (2.76x inharmonic bell partial)
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const g1 = this.ctx.createGain();
      const g2 = this.ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(baseFreq, t);
      g1.gain.setValueAtTime(0.2, t);
      g1.gain.exponentialRampToValueAtTime(0.001, t + 0.42);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(baseFreq * 2.756, t);
      g2.gain.setValueAtTime(0.07, t);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      osc1.connect(g1).connect(this.ctx.destination);
      osc2.connect(g2).connect(this.ctx.destination);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 0.44);
      osc2.stop(t + 0.2);
    },

    playCrumble() {
      if (!this._ready() || !this.noiseBuffer) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, t);
      filter.frequency.exponentialRampToValueAtTime(95, t + 0.28);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.26, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      src.connect(filter).connect(gain).connect(this.ctx.destination);
      src.start(t);
      src.stop(t + 0.31);
    },

    playHazard() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(115, t);
      osc.frequency.exponentialRampToValueAtTime(32, t + 0.38);
      gain.gain.setValueAtTime(0.32, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.42);

      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(550, t);
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.22, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        src.connect(filter).connect(ng).connect(this.ctx.destination);
        src.start(t);
        src.stop(t + 0.26);
      }
    },

    playTotem() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      [293.66, 440.0, 587.33, 880.0].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t + i * 0.045);
        g.gain.setValueAtTime(0.14, t + i * 0.045);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.55);
        osc.connect(g).connect(this.ctx.destination);
        osc.start(t + i * 0.045);
        osc.stop(t + i * 0.045 + 0.57);
      });
    },

    playShard() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, t);
      osc.frequency.setValueAtTime(1560, t + 0.04);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
    },

    playThunder() {
      if (!this._ready() || !this.noiseBuffer) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(190, t);
      filter.frequency.exponentialRampToValueAtTime(55, t + 0.8);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
      src.connect(filter).connect(g).connect(this.ctx.destination);
      src.start(t);
      src.stop(t + 0.88);
    },
  };

  // =========================================================================
  // 5. FULLSCREEN, ORIENTATION LOCK & DUAL-PLATFORM INPUT
  // =========================================================================
  async function enterFullscreenAndLock() {
    const el = document.documentElement;
    try {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
      }
    } catch (_) {
      // Ignore fullscreen denial on unsupported browsers
    }
    try {
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('portrait');
      }
    } catch (_) {
      // Orientation lock is only allowed on certain mobile fullscreen contexts
    }
  }

  function toggleFullscreen() {
    SoundEngine.unlock();
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } else {
      enterFullscreenAndLock();
    }
  }

  const Input = {
    left: false,
    right: false,
    actionHeld: false,
    actionJustPressed: false,
    keyLeft: false,
    keyRight: false,
    touchLeft: false,
    touchRight: false,
    activeDirPointers: new Map(),
    activeActionPointers: new Set(),

    syncMove() {
      this.left = this.keyLeft || this.touchLeft;
      this.right = this.keyRight || this.touchRight;
    },

    triggerActionDown() {
      if (!this.actionHeld) {
        this.actionJustPressed = true;
      }
      this.actionHeld = true;
    },

    triggerActionUp() {
      this.actionHeld = false;
    },

    consumeFrame() {
      this.actionJustPressed = false;
    },
  };

  // Keyboard bindings
  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    SoundEngine.unlock();

    if (gameState === 'GAMEOVER' && code === 'Space') {
      if (gameOverCooldown <= 0) {
        restartGame(false);
      }
      return;
    }

    if (gameState === 'TITLE' && (code === 'Space' || code === 'Enter')) {
      startGame(false);
      return;
    }

    if (code === 'KeyA' || code === 'ArrowLeft') Input.keyLeft = true;
    if (code === 'KeyD' || code === 'ArrowRight') Input.keyRight = true;
    if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp' || code === 'KeyJ') {
      if (!e.repeat) Input.triggerActionDown();
    }
    Input.syncMove();
  });

  window.addEventListener('keyup', (e) => {
    const code = e.code;
    if (code === 'KeyA' || code === 'ArrowLeft') Input.keyLeft = false;
    if (code === 'KeyD' || code === 'ArrowRight') Input.keyRight = false;
    if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp' || code === 'KeyJ') {
      Input.triggerActionUp();
    }
    Input.syncMove();
  });

  // Touch / Pointer Controls with seamless thumb-sliding on D-Pad
  function updateDirFromPointers() {
    let l = false;
    let r = false;
    for (const dir of Input.activeDirPointers.values()) {
      if (dir === -1) l = true;
      if (dir === 1) r = true;
    }
    Input.touchLeft = l;
    Input.touchRight = r;
    btnLeft.classList.toggle('pressed', l);
    btnRight.classList.toggle('pressed', r);
    Input.syncMove();
  }

  function resolveDpadDir(clientX) {
    const rect = dpadZone.getBoundingClientRect();
    const mid = rect.left + rect.width / 2;
    return clientX < mid ? -1 : 1;
  }

  dpadZone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    SoundEngine.unlock();
    touchControlsEl.classList.add('active');
    dpadZone.setPointerCapture(e.pointerId);
    Input.activeDirPointers.set(e.pointerId, resolveDpadDir(e.clientX));
    updateDirFromPointers();
  });

  dpadZone.addEventListener('pointermove', (e) => {
    if (!Input.activeDirPointers.has(e.pointerId)) return;
    e.preventDefault();
    Input.activeDirPointers.set(e.pointerId, resolveDpadDir(e.clientX));
    updateDirFromPointers();
  });

  const endDirPointer = (e) => {
    if (!Input.activeDirPointers.has(e.pointerId)) return;
    Input.activeDirPointers.delete(e.pointerId);
    updateDirFromPointers();
  };
  dpadZone.addEventListener('pointerup', endDirPointer);
  dpadZone.addEventListener('pointercancel', endDirPointer);

  btnAction.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    SoundEngine.unlock();
    touchControlsEl.classList.add('active');
    btnAction.setPointerCapture(e.pointerId);
    Input.activeActionPointers.add(e.pointerId);
    btnAction.classList.add('pressed');
    Input.triggerActionDown();
  });

  const endActionPointer = (e) => {
    if (!Input.activeActionPointers.has(e.pointerId)) return;
    Input.activeActionPointers.delete(e.pointerId);
    if (Input.activeActionPointers.size === 0) {
      btnAction.classList.remove('pressed');
      Input.triggerActionUp();
    }
  };
  btnAction.addEventListener('pointerup', endActionPointer);
  btnAction.addEventListener('pointercancel', endActionPointer);

  // =========================================================================
  // 6. GAME STATE, PALETTES & PARALLAX WORLD
  // =========================================================================
  let gameState = 'TITLE'; // 'TITLE' | 'PLAYING' | 'GAMEOVER'
  let gameOverCooldown = 0;

  let bestScore = parseInt(localStorage.getItem(STORAGE_KEYS.bestScore) || '0', 10) || 0;
  let bestHeight = parseInt(localStorage.getItem(STORAGE_KEYS.bestHeight) || '0', 10) || 0;

  // World & Camera
  const START_FLOOR_Y = 440;
  let cameraY = 0; // Top of screen in world coordinates (decreases as player climbs upward)
  let highestWorldY = START_FLOOR_Y;
  let heightMeters = 0;
  let score = 0;
  let bonusScore = 0;
  let combo = 0;
  let maxComboRun = 0;
  let goldenAuraTimer = 0;
  let hitStopTimer = 0;
  let shakeMag = 0;
  let hazardY = START_FLOOR_Y + 95;
  let globalTime = 0;

  // Blessing HUD toast
  let toastText = '';
  let toastSub = '';
  let toastTimer = 0;

  // Lightning state (Biome 3: 600m+)
  let lightningAlpha = 0;
  let nextLightningTimer = 3.5;

  // Entities & Level Structures
  let solids = [];    // { x, y, w, h, kind: 'wall'|'ledge'|'crumbly', crumbleTimer, broken, respawnTimer, rimLeft, rimRight, rimTop }
  let spikes = [];    // { x, y, w, h, dir: 'left'|'right'|'up', dead }
  let lanterns = [];  // { x, y, r, cooldown, bobOffset }
  let gargoyles = []; // { x, y, facing, aimTimer, shootCooldown, stunTimer, dead }
  let orbs = [];      // { x, y, vx, vy, r, dead }
  let shards = [];    // { x, y, dead, bobOffset }
  let totems = [];    // { x, y, type: 'WIND'|'BLADE'|'MAGNET', groupId, dead, fadeOut }
  let bgTorches = []; // { x, y }
  let bgVines = [];   // { x, y, len, phase }
  let particles = []; // { x, y, vx, vy, life, maxLife, color, size, grav }
  let afterimages = []; // { x, y, facing, life, maxLife, gold }
  let dustMotes = []; // Ambient title & gameplay dust particles

  let generatedTopY = START_FLOOR_Y + 64;
  let nextAltarMeter = 250;
  let totemGroupCounter = 1;

  // Player object
  const player = {
    x: W / 2 - 5,
    y: START_FLOOR_Y - 14,
    w: 10,
    h: 14,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    wallDir: 0, // -1 left, 1 right, 0 air
    coyoteTimer: 0,
    coyoteWallDir: 0,
    coyoteGround: false,
    jumpBufferTimer: 0,
    airDashes: 1,
    maxAirDashes: 1,
    dashTimer: 0,
    dashCooldown: 0,
    slashTimer: 0,
    slashAngle: -Math.PI / 2,
    slashRadius: 24,
    magnetRange: 0,
    scarf: [],
    afterimageTimer: 0,
    wallDustTimer: 0,
    blessings: { wind: 0, blade: 0, magnet: 0 },
  };

  function resetScarf() {
    player.scarf = [];
    for (let i = 0; i < 6; i++) {
      player.scarf.push({ x: player.x + 5, y: player.y + 4 });
    }
  }

  function initAmbientDust() {
    dustMotes = [];
    for (let i = 0; i < 28; i++) {
      dustMotes.push({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: (Math.random() - 0.5) * 8,
        vy: -4 - Math.random() * 10,
        size: Math.random() < 0.7 ? 1 : 2,
        alpha: 0.2 + Math.random() * 0.45,
      });
    }
  }

  function getBiome(meters) {
    if (meters < 300) {
      return {
        id: 0,
        name: 'PELATARAN LUMUT',
        bgTop: '#111419',
        bgBot: '#1c1f26',
        pillarFar: '#151820',
        pillarMid: '#181d22',
        rimColor: '#698a79',
        accent: '#e0a952',
        moss: '#2e6b56',
        stoneSprite: SPRITES.stoneMoss,
        rayColor: 'rgba(224, 169, 82, 0.055)',
      };
    }
    if (meters < 600) {
      return {
        id: 1,
        name: 'LORONG OBOR GELAP',
        bgTop: '#08080b',
        bgBot: '#101014',
        pillarFar: '#0c0c10',
        pillarMid: '#121217',
        rimColor: '#5c5246',
        accent: '#ff9642',
        moss: '#1f1c18',
        stoneSprite: SPRITES.stoneDark,
        rayColor: 'rgba(255, 130, 50, 0.03)',
      };
    }
    return {
      id: 2,
      name: 'PUNCAK BADAI',
      bgTop: '#0f0d1f',
      bgBot: '#19162e',
      pillarFar: '#131126',
      pillarMid: '#1d1a38',
      rimColor: '#7b74b8',
      accent: '#9cf2ff',
      moss: '#29244a',
      stoneSprite: SPRITES.stoneStorm,
      rayColor: 'rgba(140, 175, 255, 0.045)',
    };
  }

  // =========================================================================
  // 7. CHUNK-BASED PROCEDURAL LEVEL GENERATOR
  // =========================================================================
  function addWallBlock(x, y, w, h, kind = 'wall', rims = {}) {
    solids.push({
      x,
      y,
      w,
      h,
      kind,
      crumbleTimer: -1,
      broken: false,
      respawnTimer: 0,
      shakeOffset: 0,
      rimLeft: rims.left ?? false,
      rimRight: rims.right ?? false,
      rimTop: rims.top ?? false,
    });
  }

  function addSideWalls(topY, botY, leftCrumbly = false, rightCrumbly = false) {
    for (let y = topY; y < botY; y += TILE) {
      const h = Math.min(TILE, botY - y);
      addWallBlock(0, y, WALL_W, h, leftCrumbly ? 'crumbly' : 'wall', { right: true });
      addWallBlock(W - WALL_W, y, WALL_W, h, rightCrumbly ? 'crumbly' : 'wall', { left: true });
    }
  }

  function addBackgroundDecor(topY, botY) {
    if (Math.random() < 0.75) {
      bgTorches.push({
        x: Math.random() < 0.5 ? 36 + Math.random() * 40 : W - 46 - Math.random() * 40,
        y: topY + 24 + Math.random() * Math.max(16, botY - topY - 48),
      });
    }
    if (Math.random() < 0.65) {
      bgVines.push({
        x: 28 + Math.random() * (W - 56),
        y: topY + Math.random() * 40,
        len: 26 + Math.floor(Math.random() * 34),
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function generateNextChunk() {
    const chunkBottom = generatedTopY;
    const approxMeters = Math.max(0, (START_FLOOR_Y - chunkBottom) / PX_PER_METER);

    // Check if an Altar Berkah chamber should spawn at every 250m milestone
    if (approxMeters >= nextAltarMeter) {
      const chunkH = 144;
      const chunkTop = chunkBottom - chunkH;
      addSideWalls(chunkTop, chunkBottom, false, false);

      // Safe stone sanctuary ledges under the two totems
      addWallBlock(48, chunkBottom - 44, 64, 16, 'ledge', { left: true, right: true, top: true });
      addWallBlock(W - 48 - 64, chunkBottom - 44, 64, 16, 'ledge', { left: true, right: true, top: true });

      // Pick 2 distinct random blessings
      const types = ['WIND', 'BLADE', 'MAGNET'];
      const firstIdx = Math.floor(Math.random() * types.length);
      const t1 = types[firstIdx];
      types.splice(firstIdx, 1);
      const t2 = types[Math.floor(Math.random() * types.length)];
      const gid = totemGroupCounter++;

      totems.push({ x: 80, y: chunkBottom - 44 - 24, w: 16, h: 24, type: t1, groupId: gid, dead: false, fadeOut: 0 });
      totems.push({ x: W - 80 - 16, y: chunkBottom - 44 - 24, w: 16, h: 24, type: t2, groupId: gid, dead: false, fadeOut: 0 });

      // Helpful center Soul Lantern above altar to keep flow fast
      lanterns.push({ x: W / 2, y: chunkTop + 26, r: 9, cooldown: 0, bobOffset: Math.random() * 6 });

      bgTorches.push({ x: 56, y: chunkBottom - 84 });
      bgTorches.push({ x: W - 64, y: chunkBottom - 84 });

      generatedTopY = chunkTop;
      nextAltarMeter += 250;
      return;
    }

    // Standard procedural chunks (guaranteed passable)
    const chunkH = 160;
    const chunkTop = chunkBottom - chunkH;
    addBackgroundDecor(chunkTop, chunkBottom);

    // Choose archetype weighted by altitude
    const roll = Math.random();
    let archetype = 'twinLantern';
    if (approxMeters < 35) {
      archetype = roll < 0.55 ? 'twinLantern' : 'pillarHop';
    } else if (approxMeters < 110) {
      if (roll < 0.25) archetype = 'twinLantern';
      else if (roll < 0.52) archetype = 'spikeWeave';
      else if (roll < 0.78) archetype = 'crumblyShaft';
      else archetype = 'pillarHop';
    } else {
      if (roll < 0.16) archetype = 'twinLantern';
      else if (roll < 0.36) archetype = 'spikeWeave';
      else if (roll < 0.56) archetype = 'crumblyShaft';
      else if (roll < 0.74) archetype = 'pillarHop';
      else if (roll < 0.88) archetype = 'guardianGauntlet';
      else archetype = 'lanternChain';
    }

    if (archetype === 'twinLantern') {
      addSideWalls(chunkTop, chunkBottom, false, false);
      const lx1 = 80 + Math.random() * 110;
      const lx2 = 80 + Math.random() * 110;
      lanterns.push({ x: lx1, y: chunkBottom - 54, r: 9, cooldown: 0, bobOffset: Math.random() * 6 });
      lanterns.push({ x: lx2, y: chunkBottom - 118, r: 9, cooldown: 0, bobOffset: Math.random() * 6 });
      shards.push({ x: W / 2, y: chunkBottom - 86, dead: false, bobOffset: Math.random() * 6 });
    } else if (archetype === 'spikeWeave') {
      addSideWalls(chunkTop, chunkBottom, false, false);
      const flip = Math.random() < 0.5;
      // Place spikes on one side lower, opposite side higher, with center lantern safety
      const lowWallX = flip ? WALL_W : W - WALL_W - 6;
      const highWallX = flip ? W - WALL_W - 6 : WALL_W;
      spikes.push({ x: lowWallX, y: chunkBottom - 64, w: 6, h: 32, dir: flip ? 'right' : 'left', dead: false });
      spikes.push({ x: highWallX, y: chunkBottom - 136, w: 6, h: 32, dir: flip ? 'left' : 'right', dead: false });
      lanterns.push({ x: W / 2 + (flip ? -18 : 18), y: chunkBottom - 50, r: 9, cooldown: 0, bobOffset: 0 });
      lanterns.push({ x: W / 2 + (flip ? 18 : -18), y: chunkBottom - 120, r: 9, cooldown: 0, bobOffset: 2 });
      shards.push({ x: W / 2, y: chunkBottom - 84, dead: false, bobOffset: 1 });
    } else if (archetype === 'crumblyShaft') {
      const leftCrumb = Math.random() < 0.5;
      addSideWalls(chunkTop, chunkBottom, leftCrumb, !leftCrumb);
      // Center lanterns guarantee an aerial route even if bricks crumble
      lanterns.push({ x: leftCrumb ? 95 : W - 95, y: chunkBottom - 58, r: 9, cooldown: 0, bobOffset: 1 });
      lanterns.push({ x: W / 2, y: chunkBottom - 118, r: 9, cooldown: 0, bobOffset: 3 });
      shards.push({ x: leftCrumb ? 52 : W - 52, y: chunkBottom - 88, dead: false, bobOffset: 0 });
    } else if (archetype === 'pillarHop') {
      addSideWalls(chunkTop, chunkBottom, false, false);
      const px = 98 + Math.floor(Math.random() * 44);
      addWallBlock(px, chunkBottom - 112, 32, 64, 'wall', { left: true, right: true, top: true });
      if (Math.random() < 0.45 && approxMeters > 45) {
        // Optional top spikes on inner block — wall sides stay safe!
        spikes.push({ x: px + 8, y: chunkBottom - 118, w: 16, h: 6, dir: 'up', dead: false });
      }
      lanterns.push({ x: px < W / 2 ? px + 62 : px - 30, y: chunkBottom - 76, r: 9, cooldown: 0, bobOffset: 2 });
      shards.push({ x: px + 16, y: chunkBottom - 134, dead: false, bobOffset: 0 });
    } else if (archetype === 'guardianGauntlet') {
      addSideWalls(chunkTop, chunkBottom, false, false);
      const onLeft = Math.random() < 0.5;
      const gx = onLeft ? WALL_W : W - WALL_W - 16;
      // Small stone pedestal on wall for gargoyle
      addWallBlock(onLeft ? WALL_W : W - WALL_W - 18, chunkBottom - 82, 18, 16, 'ledge', {
        left: !onLeft,
        right: onLeft,
        top: true,
      });
      gargoyles.push({
        x: gx,
        y: chunkBottom - 98,
        w: 16,
        h: 16,
        facing: onLeft ? 1 : -1,
        aimTimer: 0,
        shootCooldown: 1.1 + Math.random() * 0.7,
        stunTimer: 0,
        dead: false,
      });
      lanterns.push({ x: W / 2 + (onLeft ? 28 : -28), y: chunkBottom - 48, r: 9, cooldown: 0, bobOffset: 0 });
      lanterns.push({ x: W / 2, y: chunkBottom - 132, r: 9, cooldown: 0, bobOffset: 2 });
    } else if (archetype === 'lanternChain') {
      addSideWalls(chunkTop, chunkBottom, false, false);
      // Spikes on outer walls encourage pure lantern-dash combo climbing!
      spikes.push({ x: WALL_W, y: chunkBottom - 120, w: 6, h: 64, dir: 'right', dead: false });
      spikes.push({ x: W - WALL_W - 6, y: chunkBottom - 120, w: 6, h: 64, dir: 'left', dead: false });
      const offsets = [-24, 24, -18, 12];
      for (let i = 0; i < 3; i++) {
        lanterns.push({
          x: W / 2 + offsets[i],
          y: chunkBottom - 40 - i * 44,
          r: 9,
          cooldown: 0,
          bobOffset: i * 1.4,
        });
      }
      shards.push({ x: W / 2, y: chunkBottom - 62, dead: false, bobOffset: 0 });
      shards.push({ x: W / 2, y: chunkBottom - 106, dead: false, bobOffset: 1 });
    }

    generatedTopY = chunkTop;
  }

  function setupInitialWorld() {
    solids = [];
    spikes = [];
    lanterns = [];
    gargoyles = [];
    orbs = [];
    shards = [];
    totems = [];
    bgTorches = [];
    bgVines = [];
    particles = [];
    afterimages = [];

    generatedTopY = START_FLOOR_Y;
    nextAltarMeter = 250;

    // Starting temple floor & side walls below floor
    addWallBlock(0, START_FLOOR_Y, W, 64, 'wall', { top: true });
    addSideWalls(START_FLOOR_Y - 160, START_FLOOR_Y, false, false);
    lanterns.push({ x: W / 2, y: START_FLOOR_Y - 68, r: 9, cooldown: 0, bobOffset: 0 });
    lanterns.push({ x: W / 2 - 42, y: START_FLOOR_Y - 126, r: 9, cooldown: 0, bobOffset: 1.5 });
    shards.push({ x: W / 2 + 44, y: START_FLOOR_Y - 104, dead: false, bobOffset: 0 });
    bgTorches.push({ x: 48, y: START_FLOOR_Y - 64 });
    bgTorches.push({ x: W - 56, y: START_FLOOR_Y - 64 });
    generatedTopY = START_FLOOR_Y - 160;

    while (generatedTopY > -700) {
      generateNextChunk();
    }

    // Reset player
    player.x = W / 2 - player.w / 2;
    player.y = START_FLOOR_Y - player.h;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.onGround = true;
    player.wallDir = 0;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.maxAirDashes = 1;
    player.airDashes = 1;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.slashTimer = 0;
    player.slashRadius = 25;
    player.magnetRange = 0;
    player.blessings = { wind: 0, blade: 0, magnet: 0 };
    resetScarf();

    cameraY = START_FLOOR_Y - H + 56;
    highestWorldY = START_FLOOR_Y;
    heightMeters = 0;
    score = 0;
    bonusScore = 0;
    combo = 0;
    maxComboRun = 0;
    goldenAuraTimer = 0;
    hitStopTimer = 0;
    shakeMag = 0;
    hazardY = START_FLOOR_Y + 95;
    toastTimer = 0;
    lightningAlpha = 0;
    nextLightningTimer = 3.0;
  }

  // =========================================================================
  // 8. PARTICLE & COMBAT HELPERS
  // =========================================================================
  function spawnParticles(x, y, count, colors, speedMin, speedMax, grav = 180, lifeMin = 0.2, lifeMax = 0.48, size = 2) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const life = lifeMin + Math.random() * (lifeMax - lifeMin);
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life,
        maxLife: life,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: Math.random() < 0.35 ? size + 1 : size,
        grav,
      });
    }
  }

  function showToast(title, sub) {
    toastText = title;
    toastSub = sub;
    toastTimer = 2.4;
  }

  function awardComboStrike(px, py, basePoints) {
    combo += 1;
    if (combo > maxComboRun) maxComboRun = combo;
    bonusScore += basePoints * combo;
    player.airDashes = player.maxAirDashes;
    player.dashTimer = 0;
    player.vy = -265;
    hitStopTimer = 0.035; // 35ms hit-stop
    shakeMag = Math.max(shakeMag, 4.2);
    SoundEngine.playComboChime(combo);

    if (combo === 8 && goldenAuraTimer <= 0) {
      goldenAuraTimer = 8.0;
      showToast('RELIC FEVER 8x!', 'AURA EMAS AKTIF');
      spawnParticles(px, py, 18, ['#ffd97d', '#fff6b3', '#e0a952'], 60, 170, 90, 0.3, 0.65, 2);
    } else if (combo > 8 && goldenAuraTimer > 0) {
      goldenAuraTimer = Math.min(8.5, goldenAuraTimer + 0.8);
    }
  }

  // =========================================================================
  // 9. CORE PHYSICS & GAMEPLAY LOOP
  // =========================================================================
  function rectOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function circleRectOverlap(cx, cy, cr, rx, ry, rw, rh) {
    const nearX = Math.max(rx, Math.min(cx, rx + rw));
    const nearY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - nearX;
    const dy = cy - nearY;
    return dx * dx + dy * dy <= cr * cr;
  }

  function triggerGameOver() {
    if (gameState !== 'PLAYING') return;
    gameState = 'GAMEOVER';
    gameOverCooldown = 0.38;
    SoundEngine.playHazard();
    shakeMag = 8;
    spawnParticles(
      player.x + player.w / 2,
      player.y + player.h / 2,
      26,
      ['#ff4726', '#ffd97d', '#b82535', '#ffffff'],
      40,
      200,
      240,
      0.3,
      0.7,
      2
    );

    const finalScore = Math.floor(score + bonusScore);
    const isNewRecord = finalScore > bestScore || heightMeters > bestHeight;
    if (finalScore > bestScore) {
      bestScore = finalScore;
      localStorage.setItem(STORAGE_KEYS.bestScore, String(bestScore));
    }
    if (heightMeters > bestHeight) {
      bestHeight = heightMeters;
      localStorage.setItem(STORAGE_KEYS.bestHeight, String(bestHeight));
    }

    goHeightEl.textContent = `${heightMeters}m`;
    goBestHeightEl.textContent = `${bestHeight}m`;
    goScoreEl.textContent = String(finalScore);
    goBestScoreEl.textContent = String(bestScore);
    newRecordBadge.classList.toggle('hidden', !isNewRecord);

    touchControlsEl.classList.add('gameplay-hidden');
    gameOverOverlay.classList.remove('hidden');
  }

  function updateWorld(dt) {
    globalTime += dt;

    // Ambient dust motion (runs in both TITLE and PLAYING)
    for (let i = 0; i < dustMotes.length; i++) {
      const m = dustMotes[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y < -4) {
        m.y = H + 4;
        m.x = Math.random() * W;
      }
      if (m.x < 0) m.x += W;
      if (m.x >= W) m.x -= W;
    }

    if (gameState !== 'PLAYING') {
      if (gameState === 'GAMEOVER' && gameOverCooldown > 0) {
        gameOverCooldown -= dt;
      }
      updateParticlesOnly(dt);
      return;
    }

    if (shakeMag > 0) {
      shakeMag = Math.max(0, shakeMag - dt * 26);
    }

    // Hit-stop freeze frame (35ms on slash impact)
    if (hitStopTimer > 0) {
      hitStopTimer -= dt;
      Input.consumeFrame();
      return;
    }

    // Timers
    if (goldenAuraTimer > 0) goldenAuraTimer = Math.max(0, goldenAuraTimer - dt);
    if (toastTimer > 0) toastTimer = Math.max(0, toastTimer - dt);
    if (player.dashCooldown > 0) player.dashCooldown -= dt;
    if (player.coyoteTimer > 0) player.coyoteTimer -= dt;

    // Input buffering (100ms)
    if (Input.actionJustPressed) {
      player.jumpBufferTimer = 0.10;
    } else if (player.jumpBufferTimer > 0) {
      player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
    }

    const moveInput = (Input.right ? 1 : 0) - (Input.left ? 1 : 0);
    if (moveInput !== 0) player.facing = moveInput;

    // Update Crumbly Bricks
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.kind !== 'crumbly') continue;
      if (!s.broken && s.crumbleTimer > 0) {
        s.crumbleTimer -= dt;
        s.shakeOffset = Math.sin(globalTime * 55) * 1.5;
        if (s.crumbleTimer <= 0) {
          s.broken = true;
          s.respawnTimer = 4.0;
          s.shakeOffset = 0;
          SoundEngine.playCrumble();
          spawnParticles(s.x + s.w / 2, s.y + s.h / 2, 10, ['#6b5344', '#4c3a30', '#2a1f1a'], 30, 110, 260, 0.25, 0.5, 2);
        }
      } else if (s.broken && s.respawnTimer > 0) {
        s.respawnTimer -= dt;
        if (s.respawnTimer <= 0) {
          s.broken = false;
          s.crumbleTimer = -1;
        }
      }
    }

    // Check Jump / Wall-Jump / Dash-Slash from buffer
    if (player.jumpBufferTimer > 0) {
      if (player.onGround || (player.coyoteTimer > 0 && player.coyoteGround)) {
        player.vy = -296;
        player.onGround = false;
        player.coyoteTimer = 0;
        player.jumpBufferTimer = 0;
        SoundEngine.playJump();
        spawnParticles(player.x + player.w / 2, player.y + player.h, 6, ['#9a968c', '#e0a952'], 20, 75, 160, 0.15, 0.3, 2);
      } else if (player.wallDir !== 0 || (player.coyoteTimer > 0 && player.coyoteWallDir !== 0)) {
        const wDir = player.wallDir !== 0 ? player.wallDir : player.coyoteWallDir;
        player.vx = -wDir * 195;
        player.vy = -275;
        player.facing = -wDir;
        player.wallDir = 0;
        player.coyoteTimer = 0;
        player.jumpBufferTimer = 0;
        player.dashTimer = 0;
        SoundEngine.playJump();
        spawnParticles(
          wDir === -1 ? player.x : player.x + player.w,
          player.y + player.h / 2,
          7,
          ['#8a929e', '#d6d0c4'],
          30,
          90,
          180,
          0.18,
          0.35,
          2
        );
      } else if (player.airDashes > 0 && player.dashCooldown <= 0) {
        // Trigger Dash-Slash in mid-air!
        player.airDashes -= 1;
        player.jumpBufferTimer = 0;
        player.dashTimer = 0.16;
        player.dashCooldown = 0.12;
        player.slashTimer = 0.18;

        const dashSpeed = goldenAuraTimer > 0 ? 460 : 365;
        if (moveInput !== 0) {
          player.vx = moveInput * dashSpeed * 0.72;
          player.vy = -dashSpeed * 0.80;
          player.slashAngle = moveInput > 0 ? -Math.PI * 0.28 : -Math.PI * 0.72;
        } else {
          player.vx = 0;
          player.vy = -dashSpeed * 0.96;
          player.slashAngle = -Math.PI / 2;
        }

        SoundEngine.playDash();
        spawnParticles(
          player.x + player.w / 2,
          player.y + player.h / 2,
          8,
          goldenAuraTimer > 0 ? ['#ffd97d', '#fff'] : ['#7af0ff', '#e0a952'],
          40,
          120,
          60,
          0.14,
          0.3,
          2
        );
      }
    }

    // Horizontal & Vertical Movement
    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      player.afterimageTimer -= dt;
      if (player.afterimageTimer <= 0) {
        player.afterimageTimer = 0.022;
        afterimages.push({
          x: player.x - 1,
          y: player.y - 1,
          facing: player.facing,
          life: 0.18,
          maxLife: 0.18,
          gold: true,
        });
      }
    } else {
      const targetVx = moveInput * 155;
      const accel = player.onGround ? 1400 : 980;
      if (player.vx < targetVx) {
        player.vx = Math.min(targetVx, player.vx + accel * dt);
      } else if (player.vx > targetVx) {
        player.vx = Math.max(targetVx, player.vx - accel * dt);
      }

      // Gravity & Wall-Slide
      const grav = player.vy < 0 ? 740 : 880;
      player.vy += grav * dt;

      if (player.wallDir !== 0 && player.vy > 48) {
        // Wall-slide slows descent cleanly
        const pressingTowardWall = moveInput === player.wallDir;
        const maxSlide = pressingTowardWall ? 44 : 74;
        player.vy = Math.min(player.vy, maxSlide);
        player.wallDustTimer -= dt;
        if (player.wallDustTimer <= 0) {
          player.wallDustTimer = 0.09;
          particles.push({
            x: player.wallDir === -1 ? player.x : player.x + player.w,
            y: player.y + player.h - 2,
            vx: -player.wallDir * (12 + Math.random() * 20),
            vy: -10 - Math.random() * 20,
            life: 0.25,
            maxLife: 0.25,
            color: '#9aa0ad',
            size: 1,
            grav: 80,
          });
        }
      } else {
        player.vy = Math.min(player.vy, 360);
      }
    }

    if (player.slashTimer > 0) {
      player.slashTimer = Math.max(0, player.slashTimer - dt);
    }

    // Move X & Resolve Solid Collisions
    player.x += player.vx * dt;
    let touchingWallDir = 0;

    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.broken) continue;
      if (s.y > player.y + 40 || s.y + s.h < player.y - 40) continue;
      if (rectOverlap(player.x, player.y, player.w, player.h, s.x, s.y, s.w, s.h)) {
        if (player.vx > 0) {
          player.x = s.x - player.w;
          player.vx = 0;
          touchingWallDir = 1;
        } else if (player.vx < 0) {
          player.x = s.x + s.w;
          player.vx = 0;
          touchingWallDir = -1;
        }
        if (s.kind === 'crumbly' && s.crumbleTimer < 0) {
          s.crumbleTimer = 0.8;
        }
      }
    }

    // Also detect clinging if adjacent (within 1px) and pressing into wall or sliding
    if (touchingWallDir === 0) {
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (s.broken) continue;
        if (s.y > player.y + 40 || s.y + s.h < player.y - 40) continue;
        if (player.y + player.h > s.y + 2 && player.y < s.y + s.h - 2) {
          if (Math.abs(player.x - (s.x + s.w)) <= 1.2 && moveInput <= 0) {
            touchingWallDir = -1;
            if (s.kind === 'crumbly' && s.crumbleTimer < 0) s.crumbleTimer = 0.8;
            break;
          }
          if (Math.abs(player.x + player.w - s.x) <= 1.2 && moveInput >= 0) {
            touchingWallDir = 1;
            if (s.kind === 'crumbly' && s.crumbleTimer < 0) s.crumbleTimer = 0.8;
            break;
          }
        }
      }
    }

    // Move Y & Resolve Solid Collisions
    player.y += player.vy * dt;
    let landed = false;

    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.broken) continue;
      if (s.y > player.y + 40 || s.y + s.h < player.y - 40) continue;
      if (rectOverlap(player.x, player.y, player.w, player.h, s.x, s.y, s.w, s.h)) {
        if (player.vy > 0) {
          player.y = s.y - player.h;
          player.vy = 0;
          landed = true;
          if (s.kind === 'crumbly' && s.crumbleTimer < 0) s.crumbleTimer = 0.8;
        } else if (player.vy < 0) {
          player.y = s.y + s.h;
          player.vy = 0;
        }
      }
    }

    // Update ground / wall / coyote / air-dash / combo state
    const prevGround = player.onGround;
    const prevWall = player.wallDir;
    player.onGround = landed;
    player.wallDir = landed ? 0 : touchingWallDir;

    if (player.onGround || player.wallDir !== 0) {
      player.airDashes = player.maxAirDashes;
      if (combo > 0) {
        combo = 0; // Reset combo streak on wall/floor contact
      }
    }

    if (prevGround && !player.onGround && player.vy >= 0) {
      player.coyoteTimer = 0.08; // 80ms Coyote Time
      player.coyoteGround = true;
      player.coyoteWallDir = 0;
    } else if (prevWall !== 0 && player.wallDir === 0 && !player.onGround) {
      player.coyoteTimer = 0.08; // 80ms Coyote Time
      player.coyoteGround = false;
      player.coyoteWallDir = prevWall;
    }

    // Update dynamic fluttering scarf chain
    const neckX = player.x + player.w / 2 - player.facing * 2;
    const neckY = player.y + 5;
    player.scarf[0].x = neckX;
    player.scarf[0].y = neckY;
    for (let i = 1; i < player.scarf.length; i++) {
      const prev = player.scarf[i - 1];
      const cur = player.scarf[i];
      cur.y += 38 * dt;
      cur.x -= player.facing * 24 * dt + Math.sin(globalTime * 12 + i) * 14 * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dist = Math.hypot(dx, dy) || 1;
      const maxLen = 2.6;
      if (dist > maxLen) {
        cur.x = prev.x + (dx / dist) * maxLen;
        cur.y = prev.y + (dy / dist) * maxLen;
      }
    }

    // Slash Hitbox Check
    const slashCx = player.x + player.w / 2 + Math.cos(player.slashAngle) * 8;
    const slashCy = player.y + player.h / 2 + Math.sin(player.slashAngle) * 8;
    const slashActive = player.slashTimer > 0;

    // 1) Soul Lanterns
    for (let i = 0; i < lanterns.length; i++) {
      const l = lanterns[i];
      if (l.cooldown > 0) {
        l.cooldown -= dt;
        continue;
      }
      const ly = l.y + Math.sin(globalTime * 3.5 + l.bobOffset) * 3;
      if (slashActive) {
        const d = Math.hypot(slashCx - l.x, slashCy - ly);
        if (d <= player.slashRadius + l.r) {
          l.cooldown = 2.4;
          awardComboStrike(l.x, ly, 50);
          spawnParticles(l.x, ly, 14, ['#45d9ff', '#a6f4ff', '#ffffff'], 45, 145, 110, 0.22, 0.45, 2);
        }
      }
    }

    // 2) Blessing Totems
    for (let i = 0; i < totems.length; i++) {
      const t = totems[i];
      if (t.dead) continue;
      if (t.fadeOut > 0) {
        t.fadeOut -= dt;
        if (t.fadeOut <= 0) t.dead = true;
        continue;
      }
      const hitBySlash = slashActive && circleRectOverlap(slashCx, slashCy, player.slashRadius, t.x, t.y, t.w, t.h);
      const hitByDash = player.dashTimer > 0 && rectOverlap(player.x, player.y, player.w, player.h, t.x, t.y, t.w, t.h);
      if (hitBySlash || hitByDash) {
        t.dead = true;
        // Fade out sibling totem in the same altar
        for (let j = 0; j < totems.length; j++) {
          if (totems[j] !== t && totems[j].groupId === t.groupId) {
            totems[j].fadeOut = 0.35;
          }
        }
        // Apply Blessing
        if (t.type === 'WIND') {
          player.blessings.wind += 1;
          player.maxAirDashes += 1;
          showToast('TOTEM ANGIN', '+1 EXTRA AIR-DASH!');
        } else if (t.type === 'BLADE') {
          player.blessings.blade += 1;
          player.slashRadius += 8;
          showToast('TOTEM BILAH', 'TEBASAN LEBIH LUAS!');
        } else {
          player.blessings.magnet += 1;
          player.magnetRange += 68;
          showToast('TOTEM MAGNET', 'MENARIK SERPIHAN EMAS!');
        }
        player.airDashes = player.maxAirDashes;
        player.vy = -255;
        hitStopTimer = 0.035;
        shakeMag = 5;
        SoundEngine.playTotem();
        spawnParticles(t.x + 8, t.y + 12, 20, ['#ffd97d', '#8ff7ff', '#ffffff'], 50, 165, 90, 0.3, 0.65, 2);
      }
    }

    // 3) Gold Relic Shards (Score + Magnet Blessing)
    const pCx = player.x + player.w / 2;
    const pCy = player.y + player.h / 2;
    for (let i = 0; i < shards.length; i++) {
      const sh = shards[i];
      if (sh.dead) continue;
      const sy = sh.y + Math.sin(globalTime * 4 + sh.bobOffset) * 2.5;
      const dx = pCx - sh.x;
      const dy = pCy - sy;
      const dist = Math.hypot(dx, dy);

      if (player.magnetRange > 0 && dist < player.magnetRange && dist > 1) {
        const pull = 210 * dt;
        sh.x += (dx / dist) * pull;
        sh.y += (dy / dist) * pull;
      }

      if (dist <= 13 || (slashActive && Math.hypot(slashCx - sh.x, slashCy - sy) <= player.slashRadius)) {
        sh.dead = true;
        bonusScore += 25 * Math.max(1, combo);
        SoundEngine.playShard();
        spawnParticles(sh.x, sy, 6, ['#ffd97d', '#fff1a8'], 25, 75, 100, 0.18, 0.35, 1);
      }
    }

    // 4) Gargoyle Guardians & Energy Orbs
    for (let i = 0; i < gargoyles.length; i++) {
      const g = gargoyles[i];
      if (g.dead) continue;
      if (g.stunTimer > 0) {
        g.stunTimer -= dt;
        continue;
      }

      // Check if player slashes the Gargoyle directly
      if (slashActive && circleRectOverlap(slashCx, slashCy, player.slashRadius, g.x, g.y, g.w, g.h)) {
        g.dead = true;
        awardComboStrike(g.x + 8, g.y + 8, 90);
        SoundEngine.playCrumble();
        spawnParticles(g.x + 8, g.y + 8, 16, ['#474f63', '#e0a952', '#ff4726'], 40, 150, 220, 0.25, 0.55, 2);
        continue;
      }

      // Line-of-sight aiming when near screen
      const onScreen = g.y > cameraY - 20 && g.y < cameraY + H + 20;
      if (onScreen) {
        if (g.aimTimer > 0) {
          g.aimTimer -= dt;
          if (g.aimTimer <= 0) {
            // Fire slow glowing energy orb toward player's current angle
            const gx = g.x + 8 + g.facing * 6;
            const gy = g.y + 7;
            const ang = Math.atan2(pCy - gy, pCx - gx);
            const spd = 82;
            orbs.push({
              x: gx,
              y: gy,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              r: 5,
              dead: false,
            });
            g.shootCooldown = 2.4;
          }
        } else {
          g.shootCooldown -= dt;
          if (g.shootCooldown <= 0 && Math.abs(pCy - g.y) < 190) {
            g.aimTimer = 0.6; // 0.6s warning laser line!
            g.facing = pCx >= g.x + 8 ? 1 : -1;
          }
        }
      }
    }

    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      if (o.dead) continue;
      o.x += o.vx * dt;
      o.y += o.vy * dt;

      if (o.x < 0 || o.x > W || o.y < cameraY - 80 || o.y > cameraY + H + 80) {
        o.dead = true;
        continue;
      }

      // Check slash deflect / destroy first
      if (slashActive && Math.hypot(slashCx - o.x, slashCy - o.y) <= player.slashRadius + o.r + 3) {
        o.dead = true;
        awardComboStrike(o.x, o.y, 75);
        spawnParticles(o.x, o.y, 12, ['#ff9642', '#ffd97d', '#ffffff'], 50, 140, 120, 0.2, 0.42, 2);
        continue;
      }

      // Hit player body (unless golden aura dash)
      if (circleRectOverlap(o.x, o.y, o.r - 1, player.x + 1, player.y + 1, player.w - 2, player.h - 2)) {
        if (goldenAuraTimer > 0 && player.dashTimer > 0) {
          o.dead = true;
          awardComboStrike(o.x, o.y, 75);
        } else {
          triggerGameOver();
          return;
        }
      }
    }

    // 5) Rusty Iron Spikes
    for (let i = 0; i < spikes.length; i++) {
      const sp = spikes[i];
      if (sp.dead) continue;
      if (rectOverlap(player.x + 1, player.y + 1, player.w - 2, player.h - 2, sp.x, sp.y, sp.w, sp.h)) {
        if (goldenAuraTimer > 0 && player.dashTimer > 0) {
          // 8x Golden Aura destroys spikes on dash!
          sp.dead = true;
          bonusScore += 60;
          hitStopTimer = 0.035;
          shakeMag = 4.5;
          SoundEngine.playCrumble();
          spawnParticles(sp.x + sp.w / 2, sp.y + sp.h / 2, 14, ['#ff4726', '#ffd97d', '#ffffff'], 40, 140, 200, 0.22, 0.45, 2);
        } else {
          triggerGameOver();
          return;
        }
      }
    }

    // 6) Camera Tracking, Height & Score
    if (player.y < highestWorldY) {
      highestWorldY = player.y;
      heightMeters = Math.max(heightMeters, Math.floor((START_FLOOR_Y - highestWorldY) / PX_PER_METER));
      score = heightMeters * 10;
    }

    const desiredCamY = player.y - H * 0.48;
    if (desiredCamY < cameraY) {
      cameraY += (desiredCamY - cameraY) * Math.min(1, dt * 10);
    } else if (player.y > cameraY + H * 0.72) {
      // Allow gentle downward pan if player drops, without going below floor
      const maxCam = START_FLOOR_Y - H + 56;
      cameraY = Math.min(maxCam, cameraY + (player.y - H * 0.72 - cameraY) * Math.min(1, dt * 6));
    }

    // Generate new chunks ahead & prune old offscreen objects far below hazard
    while (generatedTopY > cameraY - 520) {
      generateNextChunk();
    }
    const pruneY = Math.max(cameraY + H + 260, hazardY + 180);
    if (solids.length > 180) {
      solids = solids.filter((s) => s.y < pruneY);
      spikes = spikes.filter((s) => !s.dead && s.y < pruneY);
      lanterns = lanterns.filter((l) => l.y < pruneY);
      gargoyles = gargoyles.filter((g) => !g.dead && g.y < pruneY);
      shards = shards.filter((s) => !s.dead && s.y < pruneY);
      totems = totems.filter((t) => !t.dead && t.y < pruneY);
      bgTorches = bgTorches.filter((t) => t.y < pruneY);
      bgVines = bgVines.filter((v) => v.y < pruneY);
    }

    // 7) Rising Quicksand / Ancient Energy Threat
    const riseStarted = heightMeters >= 8 || player.y < START_FLOOR_Y - 110;
    if (riseStarted) {
      const riseSpeed = Math.min(72, 22 + heightMeters * 0.065);
      hazardY -= riseSpeed * dt;
      // Keep threat within fair rubber-band distance below screen so pace stays thrilling
      const maxLagY = cameraY + H + 85;
      if (hazardY > maxLagY) {
        hazardY += (maxLagY - hazardY) * Math.min(1, dt * 3.5);
      }
    }
    if (player.y + player.h >= hazardY + 4) {
      triggerGameOver();
      return;
    }

    // 8) Biome 3 Storm Lightning (600m+)
    if (heightMeters >= 600) {
      if (lightningAlpha > 0) {
        lightningAlpha = Math.max(0, lightningAlpha - dt * 2.8);
      }
      nextLightningTimer -= dt;
      if (nextLightningTimer <= 0) {
        lightningAlpha = 0.85;
        nextLightningTimer = 3.5 + Math.random() * 5.0;
        SoundEngine.playThunder();
      }
    } else {
      lightningAlpha = 0;
    }

    updateParticlesOnly(dt);
    Input.consumeFrame();
  }

  function updateParticlesOnly(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = afterimages.length - 1; i >= 0; i--) {
      afterimages[i].life -= dt;
      if (afterimages[i].life <= 0) afterimages.splice(i, 1);
    }
  }

  // =========================================================================
  // 10. PIXEL ART RENDERER (3-LAYER PARALLAX, BIOME PALETTES, LIGHTING)
  // =========================================================================
  function render() {
    const viewY = gameState === 'TITLE' ? START_FLOOR_Y - H + 56 : cameraY;
    const biome = getBiome(heightMeters);

    ctx.save();
    // Apply subtle screen shake
    if (shakeMag > 0.2) {
      const sx = Math.round((Math.random() - 0.5) * shakeMag * 2);
      const sy = Math.round((Math.random() - 0.5) * shakeMag * 2);
      ctx.translate(sx, sy);
    }

    // --- SKY / BACKDROP ---
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, biome.bgTop);
    bgGrad.addColorStop(1, biome.bgBot);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Storm Lightning Flash (600m+)
    if (lightningAlpha > 0.01) {
      ctx.fillStyle = `rgba(210, 225, 255, ${lightningAlpha * 0.36})`;
      ctx.fillRect(0, 0, W, H);
      if (lightningAlpha > 0.45) {
        // Jagged background lightning bolt silhouette
        ctx.strokeStyle = `rgba(235, 245, 255, ${lightningAlpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(85, 0);
        ctx.lineTo(108, 76);
        ctx.lineTo(94, 132);
        ctx.lineTo(122, 210);
        ctx.stroke();
      }
    }

    // --- PARALLAX LAYER 1 (FAR): Giant Ruined Pillars & Diagonal God Rays ---
    const farScroll = viewY * 0.18;
    const farPeriod = 240;
    const farStart = Math.floor(farScroll / farPeriod) * farPeriod - farPeriod;
    ctx.fillStyle = biome.pillarFar;
    for (let py = farStart; py < farScroll + H + farPeriod; py += farPeriod) {
      const sy = Math.round(py - farScroll);
      // Giant left & right distant columns + broken arch beam
      ctx.fillRect(36, sy, 34, farPeriod - 18);
      ctx.fillRect(200, sy + 28, 34, farPeriod - 28);
      ctx.fillRect(30, sy + 52, 92, 16);
      ctx.fillRect(156, sy + 140, 88, 14);
    }

    // Angled translucent God Rays
    ctx.save();
    ctx.fillStyle = biome.rayColor;
    for (let i = 0; i < 3; i++) {
      const rx = 20 + i * 78 + Math.sin(globalTime * 0.4 + i) * 6;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 28, 0);
      ctx.lineTo(rx + 120, H);
      ctx.lineTo(rx + 84, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // --- PARALLAX LAYER 2 (MID): Ancient Brick Bands, Swaying Vines & Torches ---
    const midScroll = viewY * 0.45;
    const midPeriod = 180;
    const midStart = Math.floor(midScroll / midPeriod) * midPeriod - midPeriod;
    ctx.fillStyle = biome.pillarMid;
    for (let py = midStart; py < midScroll + H + midPeriod; py += midPeriod) {
      const sy = Math.round(py - midScroll);
      ctx.fillRect(WALL_W + 8, sy + 20, 22, midPeriod - 36);
      ctx.fillRect(W - WALL_W - 30, sy + 55, 22, midPeriod - 40);
      // Mossy horizontal lintel hint
      ctx.fillStyle = biome.moss;
      ctx.fillRect(WALL_W + 8, sy + 20, 22, 3);
      ctx.fillRect(W - WALL_W - 30, sy + 55, 22, 3);
      ctx.fillStyle = biome.pillarMid;
    }

    // Swaying hanging vines
    for (let i = 0; i < bgVines.length; i++) {
      const v = bgVines[i];
      const vy = Math.round(v.y - viewY * 0.65);
      if (vy < -70 || vy > H + 20) continue;
      ctx.fillStyle = biome.id === 1 ? '#26231d' : '#2e6b56';
      for (let seg = 0; seg < v.len; seg += 3) {
        const sway = Math.round(Math.sin(globalTime * 2.2 + v.phase + seg * 0.12) * (seg * 0.08));
        ctx.fillRect(Math.round(v.x) + sway, vy + seg, 2, 3);
      }
    }

    // Wall Torches with flickering additive light (globalCompositeOperation = 'lighter')
    for (let i = 0; i < bgTorches.length; i++) {
      const t = bgTorches[i];
      const ty = Math.round(t.y - viewY * 0.85);
      if (ty < -40 || ty > H + 40) continue;
      const frame = Math.floor(globalTime * 8 + i) % 2 === 0 ? SPRITES.torch0 : SPRITES.torch1;
      ctx.drawImage(frame, Math.round(t.x), ty);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const flicker = 24 + Math.sin(globalTime * 16 + i * 3) * 4;
      const grad = ctx.createRadialGradient(t.x + 4, ty + 3, 2, t.x + 4, ty + 3, flicker);
      grad.addColorStop(0, 'rgba(255, 165, 65, 0.34)');
      grad.addColorStop(1, 'rgba(255, 100, 30, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(t.x + 4 - flicker, ty + 3 - flicker, flicker * 2, flicker * 2);
      ctx.restore();
    }

    // --- PARALLAX LAYER 3 (GAMEPLAY FOREGROUND) ---
    // 1) Solid Walls, Ledges & Crumbly Bricks with crisp Rim Lights
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.broken) continue;
      const sy = Math.round(s.y - viewY);
      if (sy + s.h < -8 || sy > H + 8) continue;
      const sx = Math.round(s.x + (s.shakeOffset || 0));

      const sprite = s.kind === 'crumbly' ? SPRITES.crumbly : biome.stoneSprite;
      for (let ty = 0; ty < s.h; ty += TILE) {
        for (let tx = 0; tx < s.w; tx += TILE) {
          const cw = Math.min(TILE, s.w - tx);
          const ch = Math.min(TILE, s.h - ty);
          ctx.drawImage(sprite, 0, 0, cw, ch, sx + tx, sy + ty, cw, ch);
        }
      }

      // High-contrast rim light on playable faces
      ctx.fillStyle = s.kind === 'crumbly' ? '#b89476' : biome.rimColor;
      if (s.rimLeft) ctx.fillRect(sx, sy, 2, s.h);
      if (s.rimRight) ctx.fillRect(sx + s.w - 2, sy, 2, s.h);
      if (s.rimTop) ctx.fillRect(sx, sy, s.w, 2);
    }

    // 2) Rusty Iron Spikes
    for (let i = 0; i < spikes.length; i++) {
      const sp = spikes[i];
      if (sp.dead) continue;
      const sy = Math.round(sp.y - viewY);
      if (sy + sp.h < -8 || sy > H + 8) continue;
      if (sp.dir === 'right') {
        for (let off = 0; off < sp.h; off += 16) {
          ctx.drawImage(SPRITES.spikeRight, Math.round(sp.x), sy + off);
        }
      } else if (sp.dir === 'left') {
        for (let off = 0; off < sp.h; off += 16) {
          ctx.drawImage(SPRITES.spikeLeft, Math.round(sp.x), sy + off);
        }
      } else {
        ctx.drawImage(SPRITES.spikeUp, Math.round(sp.x), sy);
      }
    }

    // 3) Gold Relic Shards
    for (let i = 0; i < shards.length; i++) {
      const sh = shards[i];
      if (sh.dead) continue;
      const sy = Math.round(sh.y - viewY + Math.sin(globalTime * 4 + sh.bobOffset) * 2.5);
      if (sy < -16 || sy > H + 16) continue;
      ctx.drawImage(SPRITES.shard, Math.round(sh.x - 4), sy - 5);
    }

    // 4) Blessing Totems
    for (let i = 0; i < totems.length; i++) {
      const t = totems[i];
      if (t.dead) continue;
      const sy = Math.round(t.y - viewY);
      if (sy < -32 || sy > H + 32) continue;

      ctx.save();
      if (t.fadeOut > 0) ctx.globalAlpha = Math.max(0, t.fadeOut / 0.35);
      const sp = SPRITES['totem' + t.type];
      ctx.drawImage(sp, Math.round(t.x), sy);

      // Additive glow aura
      ctx.globalCompositeOperation = 'lighter';
      const glowColor = t.type === 'WIND' ? 'rgba(100, 245, 255, 0.28)' : t.type === 'BLADE' ? 'rgba(255, 200, 90, 0.28)' : 'rgba(180, 120, 255, 0.28)';
      const grad = ctx.createRadialGradient(t.x + 8, sy + 10, 2, t.x + 8, sy + 10, 22);
      grad.addColorStop(0, glowColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(t.x - 14, sy - 12, 44, 44);
      ctx.restore();

      if (t.fadeOut <= 0) {
        const label = t.type === 'WIND' ? 'ANGIN' : t.type === 'BLADE' ? 'BILAH' : 'MAGNET';
        drawPixelText(ctx, label, t.x + 8, sy - 9, 1, '#fff6d6', 'center', '#0d0e12');
      }
    }

    // 5) Soul Lanterns
    for (let i = 0; i < lanterns.length; i++) {
      const l = lanterns[i];
      const ly = Math.round(l.y - viewY + Math.sin(globalTime * 3.5 + l.bobOffset) * 3);
      if (ly < -24 || ly > H + 24) continue;
      if (l.cooldown > 0) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.drawImage(SPRITES.lantern0, Math.round(l.x - 7), ly - 8);
        ctx.restore();
      } else {
        const frame = Math.floor(globalTime * 6 + i) % 2 === 0 ? SPRITES.lantern0 : SPRITES.lantern1;
        ctx.drawImage(frame, Math.round(l.x - 7), ly - 8);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createRadialGradient(l.x, ly, 2, l.x, ly, 20);
        grad.addColorStop(0, 'rgba(70, 220, 255, 0.35)');
        grad.addColorStop(1, 'rgba(70, 220, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(l.x - 20, ly - 20, 40, 40);
        ctx.restore();
      }
    }

    // 6) Gargoyle Guardians & 0.6s Aim Warning Line
    for (let i = 0; i < gargoyles.length; i++) {
      const g = gargoyles[i];
      if (g.dead) continue;
      const gy = Math.round(g.y - viewY);
      if (gy < -24 || gy > H + 24) continue;

      if (g.aimTimer > 0) {
        const gx = g.x + 8 + g.facing * 6;
        const aimY = gy + 7;
        const py = Math.round(player.y + player.h / 2 - viewY);
        const px = Math.round(player.x + player.w / 2);
        const blink = Math.floor(globalTime * 24) % 2 === 0;
        ctx.save();
        ctx.strokeStyle = blink ? 'rgba(255, 71, 38, 0.85)' : 'rgba(255, 200, 120, 0.5)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(gx, aimY);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.restore();
      }

      const gSprite = g.facing >= 0 ? SPRITES.gargoyleR : SPRITES.gargoyleL;
      ctx.drawImage(gSprite, Math.round(g.x), gy);
    }

    // 7) Gargoyle Energy Orbs
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      if (o.dead) continue;
      const oy = Math.round(o.y - viewY);
      ctx.fillStyle = '#ff4726';
      ctx.fillRect(Math.round(o.x - 4), oy - 4, 8, 8);
      ctx.fillStyle = '#ffd97d';
      ctx.fillRect(Math.round(o.x - 2), oy - 2, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(o.x - 1), oy - 1, 2, 2);
    }

    // 8) Player & Afterimages (when PLAYING)
    if (gameState === 'PLAYING') {
      // Golden Dash Afterimages
      for (let i = 0; i < afterimages.length; i++) {
        const a = afterimages[i];
        const ay = Math.round(a.y - viewY);
        ctx.save();
        ctx.globalAlpha = (a.life / a.maxLife) * 0.65;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = goldenAuraTimer > 0 ? '#ffd97d' : '#e0a952';
        ctx.fillRect(Math.round(a.x + 1), ay + 1, 10, 12);
        ctx.restore();
      }

      // Dynamic Fluttering Scarf
      for (let i = player.scarf.length - 1; i >= 1; i--) {
        const pt = player.scarf[i];
        ctx.fillStyle = goldenAuraTimer > 0 ? '#ffd97d' : i % 2 === 0 ? '#df414e' : '#a81e2c';
        ctx.fillRect(Math.round(pt.x - 1), Math.round(pt.y - viewY - 1), 3, 2);
      }

      // Choose Player Sprite Frame
      const py = Math.round(player.y - viewY);
      const px = Math.round(player.x - 1);
      let pSprite = player.facing >= 0 ? SPRITES.playerIdleR : SPRITES.playerIdleL;
      if (player.dashTimer > 0) {
        pSprite = player.facing >= 0 ? SPRITES.playerDashR : SPRITES.playerDashL;
      } else if (player.wallDir !== 0) {
        pSprite = player.wallDir === 1 ? SPRITES.playerSlideR : SPRITES.playerSlideL;
      } else if (!player.onGround) {
        pSprite = player.facing >= 0 ? SPRITES.playerJumpR : SPRITES.playerJumpL;
      }

      // Golden Fever Aura ring around player
      if (goldenAuraTimer > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const auraR = 22 + Math.sin(globalTime * 16) * 3;
        const grad = ctx.createRadialGradient(px + 6, py + 7, 2, px + 6, py + 7, auraR);
        grad.addColorStop(0, 'rgba(255, 224, 110, 0.5)');
        grad.addColorStop(1, 'rgba(255, 165, 40, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(px + 6 - auraR, py + 7 - auraR, auraR * 2, auraR * 2);
        ctx.restore();
      }

      ctx.drawImage(pSprite, px, py);

      // Active Relic Blade Slash Crescent Arc
      if (player.slashTimer > 0) {
        const prog = 1 - player.slashTimer / 0.18;
        const scx = Math.round(player.x + player.w / 2);
        const scy = Math.round(py + player.h / 2);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = goldenAuraTimer > 0 ? '#ffd97d' : '#7af0ff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(scx, scy, player.slashRadius - 3, player.slashAngle - 1.15, player.slashAngle + 1.15);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(scx, scy, player.slashRadius - 1, player.slashAngle - 0.8 + prog * 0.4, player.slashAngle + 0.9);
        ctx.stroke();
        ctx.restore();
      }

      // Biome 2 (300m-600m) Warm Radial Illumination Pool around Player
      if (biome.id === 1) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createRadialGradient(px + 6, py + 7, 6, px + 6, py + 7, 68);
        grad.addColorStop(0, 'rgba(255, 175, 95, 0.22)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(px + 6 - 68, py + 7 - 68, 136, 136);
        ctx.restore();
      }
    }

    // 9) Particles
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y - viewY), p.size, p.size);
    }

    // 10) Rising Threat (Glowing Quicksand / Ancient Surging Energy)
    if (gameState === 'PLAYING') {
      const hy = Math.round(hazardY - viewY);
      if (hy < H + 12) {
        ctx.save();
        const grad = ctx.createLinearGradient(0, hy, 0, hy + 64);
        grad.addColorStop(0, '#ff8d3b');
        grad.addColorStop(0.22, '#c9312b');
        grad.addColorStop(1, '#3d0d13');
        ctx.fillStyle = grad;
        ctx.fillRect(0, hy, W, H - hy + 30);

        // Pixelated surging crest
        ctx.fillStyle = '#ffe38f';
        for (let wx = 0; wx < W; wx += 4) {
          const wave = Math.round(Math.sin(globalTime * 11 + wx * 0.14) * 2);
          ctx.fillRect(wx, hy + wave, 4, 3);
        }
        ctx.restore();
      }
    }

    // 11) Ambient Floating Dust Motes
    for (let i = 0; i < dustMotes.length; i++) {
      const m = dustMotes[i];
      ctx.fillStyle = `rgba(242, 234, 217, ${m.alpha})`;
      ctx.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
    }

    // --- HUD OR TITLE CANVAS ART ---
    if (gameState === 'TITLE') {
      renderTitleCanvasArt();
    } else if (gameState === 'PLAYING') {
      renderPlayingHud(biome);
    }

    ctx.restore();
  }

  function renderTitleCanvasArt() {
    // Pixel-art hero standing at temple floor preview
    ctx.drawImage(SPRITES.playerIdleR, Math.round(W / 2 - 6), START_FLOOR_Y - 14 - (START_FLOOR_Y - H + 56));

    // Pixel Art Title "RELIC ASCENT"
    const bob = Math.round(Math.sin(globalTime * 2.2) * 2);
    // Decorative gold plaque bar
    ctx.fillStyle = 'rgba(13, 14, 18, 0.72)';
    ctx.fillRect(22, 68 + bob, W - 44, 78);
    ctx.strokeStyle = '#e0a952';
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 68 + bob, W - 44, 78);

    drawPixelText(ctx, 'RELIC', W / 2, 80 + bob, 4, '#ffd97d', 'center', '#3b1510');
    drawPixelText(ctx, 'ASCENT', W / 2, 114 + bob, 3, '#f2ead9', 'center', '#101218');

    // Best Record line on Title Screen
    if (bestScore > 0 || bestHeight > 0) {
      drawPixelText(ctx, `BEST ${bestHeight}m / ${bestScore}`, W / 2, 162, 1, '#e0a952', 'center', '#0d0e12');
    } else {
      drawPixelText(ctx, 'WALL-DASH CLIMBER', W / 2, 162, 1, '#9a968c', 'center', '#0d0e12');
    }
  }

  function renderPlayingHud(biome) {
    // Top-left height & score
    drawPixelText(ctx, `${heightMeters}m`, 10, 10, 2, '#ffd97d', 'left', '#0d0e12');
    drawPixelText(ctx, `SKOR ${Math.floor(score + bonusScore)}`, 10, 28, 1, '#f2ead9', 'left', '#0d0e12');

    // Biome name subtle indicator
    drawPixelText(ctx, biome.name, 10, 39, 1, biome.accent, 'left', '#0d0e12');

    // Air-dash charge pips
    for (let i = 0; i < player.maxAirDashes; i++) {
      const filled = i < player.airDashes;
      const px = 10 + i * 11;
      const py = 50;
      ctx.fillStyle = '#0d0e12';
      ctx.fillRect(px, py, 8, 8);
      ctx.fillStyle = filled ? (goldenAuraTimer > 0 ? '#ffd97d' : '#7af0ff') : '#2e3440';
      ctx.fillRect(px + 1, py + 1, 6, 6);
    }

    // Active Combo / Relic Fever Display
    if (combo >= 2 || goldenAuraTimer > 0) {
      const cx = W / 2;
      const cy = 58;
      if (goldenAuraTimer > 0) {
        const pulseColor = Math.floor(globalTime * 16) % 2 === 0 ? '#ffd97d' : '#ffffff';
        drawPixelText(ctx, `FEVER x${Math.max(8, combo)}`, cx, cy, 2, pulseColor, 'center', '#4a1808');
        // Golden Aura duration bar
        const barW = 72;
        const fillW = Math.round((goldenAuraTimer / 8.0) * barW);
        ctx.fillStyle = '#1b130a';
        ctx.fillRect(cx - barW / 2, cy + 17, barW, 4);
        ctx.fillStyle = '#ffd97d';
        ctx.fillRect(cx - barW / 2, cy + 17, fillW, 4);
      } else {
        drawPixelText(ctx, `COMBO x${combo}`, cx, cy, 2, '#7af0ff', 'center', '#0d0e12');
      }
    }

    // Blessing Toast (Totem pickup / Relic Fever)
    if (toastTimer > 0) {
      const ty = 92;
      ctx.fillStyle = 'rgba(13, 14, 18, 0.84)';
      ctx.fillRect(28, ty - 6, W - 56, 32);
      ctx.strokeStyle = '#ffd97d';
      ctx.lineWidth = 1;
      ctx.strokeRect(28, ty - 6, W - 56, 32);
      drawPixelText(ctx, toastText, W / 2, ty, 1, '#ffd97d', 'center', '#000');
      drawPixelText(ctx, toastSub, W / 2, ty + 11, 1, '#f2ead9', 'center', '#000');
    }
  }

  // =========================================================================
  // 11. GAME FLOW & FIXED-TIMESTEP MAIN LOOP
  // =========================================================================
  function startGame(withFullscreen = true) {
    SoundEngine.unlock();
    if (withFullscreen) enterFullscreenAndLock();
    setupInitialWorld();
    gameState = 'PLAYING';
    titleOverlay.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
    touchControlsEl.classList.remove('gameplay-hidden');
  }

  function restartGame(withFullscreen = false) {
    startGame(withFullscreen);
  }

  startBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    startGame(true);
  });
  titleOverlay.addEventListener('click', () => startGame(true));

  retryBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (gameOverCooldown <= 0) restartGame(false);
  });
  gameOverOverlay.addEventListener('click', () => {
    if (gameState === 'GAMEOVER' && gameOverCooldown <= 0) {
      restartGame(false);
    }
  });
  fullscreenBtn.addEventListener('click', toggleFullscreen);
  muteBtn.addEventListener('click', () => {
    SoundEngine.unlock();
    SoundEngine.setMuted(!SoundEngine.muted);
  });

  // Initialize systems
  SoundEngine.setMuted(SoundEngine.muted);
  initSprites();
  initAmbientDust();
  setupInitialWorld();
  touchControlsEl.classList.add('gameplay-hidden');

  let lastTime = performance.now();
  let accumulator = 0;

  function frame(now) {
    const elapsed = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    accumulator += elapsed;

    while (accumulator >= FIXED_DT) {
      updateWorld(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    render();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
