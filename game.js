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
  const COMBO_GRACE = 0.25; // Seconds of wall/floor contact allowed before combo resets

  const urlParams = new URLSearchParams(window.location.search);
  const DEBUG_START_M = Math.max(0, parseInt(urlParams.get('m') || '0', 10) || 0);
  const DEBUG_OVERLAY = urlParams.get('debug') === '1';

  const STORAGE_KEYS = {
    bestScore: 'relic_ascent_best_score_v1',
    bestHeight: 'relic_ascent_best_height_v1',
    muted: 'relic_ascent_muted_v1',
    settings: 'relic_ascent_settings_v1',
    tutorialDone: 'relic_ascent_tutorial_done_v1',
    stats: 'relic_ascent_stats_v1',
    achievements: 'relic_ascent_achievements_v1',
    daily: 'relic_ascent_daily_v1',
    scarf: 'relic_ascent_scarf_v1',
  };

  const memoryStorage = new Map();
  const safeStorage = {
    get(key, fallback = null) {
      try {
        const val = window.localStorage.getItem(key);
        if (val !== null) return val;
      } catch (_) {
        // Fallback to memory storage if localStorage throws
      }
      return memoryStorage.has(key) ? memoryStorage.get(key) : fallback;
    },
    set(key, value) {
      const str = String(value);
      memoryStorage.set(key, str);
      try {
        window.localStorage.setItem(key, str);
      } catch (_) {
        // Ignore localStorage write errors
      }
    },
  };

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const titleOverlay = document.getElementById('titleOverlay');
  const gameOverOverlay = document.getElementById('gameOverOverlay');
  const pauseOverlay = document.getElementById('pauseOverlay');
  const settingsOverlay = document.getElementById('settingsOverlay');
  const achievementsOverlay = document.getElementById('achievementsOverlay');
  const scarfOverlay = document.getElementById('scarfOverlay');
  const startBtn = document.getElementById('startBtn');
  const dailyBtn = document.getElementById('dailyBtn');
  const dailyBtnSub = document.getElementById('dailyBtnSub');
  const scarfMenuBtn = document.getElementById('scarfMenuBtn');
  const achMenuBtn = document.getElementById('achMenuBtn');
  const titleSettingsBtn = document.getElementById('titleSettingsBtn');
  const retryBtn = document.getElementById('retryBtn');
  const goMenuBtn = document.getElementById('goMenuBtn');
  const achBackBtn = document.getElementById('achBackBtn');
  const scarfBackBtn = document.getElementById('scarfBackBtn');
  const cumStatsBox = document.getElementById('cumStatsBox');
  const achProgressLabel = document.getElementById('achProgressLabel');
  const achList = document.getElementById('achList');
  const scarfShardInfo = document.getElementById('scarfShardInfo');
  const scarfList = document.getElementById('scarfList');
  const pauseBtn = document.getElementById('pauseBtn');
  const skipTutorialBtn = document.getElementById('skipTutorialBtn');
  const resumeBtn = document.getElementById('resumeBtn');
  const pauseRestartBtn = document.getElementById('pauseRestartBtn');
  const pauseSettingsBtn = document.getElementById('pauseSettingsBtn');
  const pauseMenuBtn = document.getElementById('pauseMenuBtn');
  const optMusicBtn = document.getElementById('optMusicBtn');
  const optSfxBtn = document.getElementById('optSfxBtn');
  const optShakeBtn = document.getElementById('optShakeBtn');
  const optLightningBtn = document.getElementById('optLightningBtn');
  const settingsBackBtn = document.getElementById('settingsBackBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const muteBtn = document.getElementById('muteBtn');

  const prefersReducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const settings = (() => {
    const defaults = {
      music: true,
      sfx: true,
      shake: !prefersReducedMotion,
      lightning: !prefersReducedMotion,
    };
    try {
      const raw = safeStorage.get(STORAGE_KEYS.settings, '');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            music: parsed.music !== undefined ? !!parsed.music : defaults.music,
            sfx: parsed.sfx !== undefined ? !!parsed.sfx : defaults.sfx,
            shake: parsed.shake !== undefined ? !!parsed.shake : defaults.shake,
            lightning: parsed.lightning !== undefined ? !!parsed.lightning : defaults.lightning,
          };
        }
      }
    } catch (_) {
      // Ignore corrupt JSON
    }
    return defaults;
  })();

  function saveSettings() {
    safeStorage.set(STORAGE_KEYS.settings, JSON.stringify(settings));
  }

  function syncSettingsUI() {
    optMusicBtn.textContent = settings.music ? 'NYALA' : 'MATI';
    optMusicBtn.classList.toggle('off', !settings.music);
    optSfxBtn.textContent = settings.sfx ? 'NYALA' : 'MATI';
    optSfxBtn.classList.toggle('off', !settings.sfx);
    optShakeBtn.textContent = settings.shake ? 'NYALA' : 'MATI';
    optShakeBtn.classList.toggle('off', !settings.shake);
    optLightningBtn.textContent = settings.lightning ? 'PENUH' : 'KURANGI';
    optLightningBtn.classList.toggle('off', !settings.lightning);
  }

  const goHeightEl = document.getElementById('goHeight');
  const goBestHeightEl = document.getElementById('goBestHeight');
  const goScoreEl = document.getElementById('goScore');
  const goBestScoreEl = document.getElementById('goBestScore');
  const goModeTag = document.getElementById('goModeTag');
  const goMaxComboEl = document.getElementById('goMaxCombo');
  const goShardsEl = document.getElementById('goShards');
  const goEnemiesEl = document.getElementById('goEnemies');
  const goDurationEl = document.getElementById('goDuration');
  const goBlessingsEl = document.getElementById('goBlessings');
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
    '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
    ',': ['00000', '00000', '00000', '00000', '00100', '00100', '01000'],
    '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
    '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
    ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
    "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
    '<': ['00010', '00100', '01000', '10000', '01000', '00100', '00010'],
    '>': ['01000', '00100', '00010', '00001', '00010', '00100', '01000'],
    '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
    '*': ['00100', '10101', '01110', '11111', '01110', '10101', '00100'],
    '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
    '[': ['01110', '01000', '01000', '01000', '01000', '01000', '01110'],
    ']': ['01110', '00010', '00010', '00010', '00010', '00010', '01110'],
    'x': ['00000', '00000', '10001', '01010', '00100', '01010', '10001'],
    'm': ['00000', '00000', '11010', '10101', '10101', '10001', '10001'],
    ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  };

  const UNKNOWN_GLYPH = ['11111', '10001', '10001', '10001', '10001', '10001', '11111'];
  const warnedGlyphs = new Set();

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
        let glyph = FONT_5X7[ch] || FONT_5X7[ch.toUpperCase()];
        if (!glyph) {
          if (!warnedGlyphs.has(ch)) {
            warnedGlyphs.add(ch);
            console.warn('[FONT_5X7] Missing glyph:', ch);
          }
          glyph = UNKNOWN_GLYPH;
        }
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

  const SCARVES = [
    { id: 'crimson', name: 'MERAH KUNO', mid: '#b82535', hi: '#df414e', dark: '#781421', scarfA: '#df414e', scarfB: '#a81e2c', reqText: 'TERSEDIA SEJAK AWAL', check: () => true },
    { id: 'cyan', name: 'JIWA BIRU', mid: '#2694ad', hi: '#7af0ff', dark: '#155466', scarfA: '#7af0ff', scarfB: '#2694ad', reqText: 'KUMPULKAN 25 SERPIHAN', check: () => cumStats.totalShards >= 25 },
    { id: 'emerald', name: 'LUMUT ZAMRUD', mid: '#247a5c', hi: '#52e0a3', dark: '#134735', scarfA: '#52e0a3', scarfB: '#247a5c', reqText: 'CAPAI KETINGGIAN 300M', check: () => unlockedAchievements.has('h300') },
    { id: 'violet', name: 'BADAI UNGU', mid: '#6e3ab5', hi: '#c88cff', dark: '#3d1e6b', scarfA: '#c88cff', scarfB: '#6e3ab5', reqText: 'CAPAI KETINGGIAN 600M', check: () => unlockedAchievements.has('h600') },
    { id: 'gold', name: 'EMAS RELIK', mid: '#b87b1e', hi: '#ffd97d', dark: '#6e450c', scarfA: '#ffd97d', scarfB: '#b87b1e', reqText: 'RAIH DEMAM RELIK 8X', check: () => unlockedAchievements.has('fever1') },
  ];

  let selectedScarfId = safeStorage.get(STORAGE_KEYS.scarf, 'crimson');
  if (!SCARVES.some((s) => s.id === selectedScarfId)) selectedScarfId = 'crimson';

  function getActiveScarf() {
    return SCARVES.find((s) => s.id === selectedScarfId) || SCARVES[0];
  }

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

  function compilePlayerSprites() {
    const sc = getActiveScarf();
    const playerPal = {
      O: '#130b0e', // outline
      R: sc.mid,    // cloak mid
      H: sc.hi,     // cloak highlight
      D: sc.dark,   // cloak shadow
      S: '#f2e8cf', // skin/eyes
      M: '#3b414f', // dark boots/belt
      G: '#e0a952', // gold clasp
      B: '#7af0ff', // relic blade core
      W: '#ffffff', // blade gleam
    };
    SPRITES.playerIdleR = compileSprite(playerIdleRows, playerPal, false);
    SPRITES.playerIdleL = compileSprite(playerIdleRows, playerPal, true);
    SPRITES.playerSlideR = compileSprite(playerSlideRows, playerPal, false);
    SPRITES.playerSlideL = compileSprite(playerSlideRows, playerPal, true);
    SPRITES.playerJumpR = compileSprite(playerJumpRows, playerPal, false);
    SPRITES.playerJumpL = compileSprite(playerJumpRows, playerPal, true);
    SPRITES.playerDashR = compileSprite(playerDashRows, playerPal, false);
    SPRITES.playerDashL = compileSprite(playerDashRows, playerPal, true);
  }

  function initSprites() {
    compilePlayerSprites();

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
    SPRITES.totemSHIELD = compileSprite(totemBase, {
      O: '#0b0d12',
      D: '#172924',
      L: '#365e53',
      R: '#2eb88a',
      G: '#b8ffe6',
    });

    // Relic Bat (14x10, 2 frames)
    const batPal = {
      O: '#0d0912',
      W: '#4a2e5c',
      L: '#784e94',
      E: '#ff4726',
    };
    SPRITES.bat0 = compileSprite([
      'OO..........OO',
      'OWO..OOOO..OWO',
      'OWWOOLLLLOOOWW',
      '.OWWOLEELOOWW.',
      '..OLLLLLLLLO..',
      '...OLLLLLLO...',
      '....OO..OO....',
      '..............',
      '..............',
      '..............',
    ], batPal);
    SPRITES.bat1 = compileSprite([
      '..............',
      '.....OOOO.....',
      '...OOLLLLOO...',
      '..OWWOLEELOOW.',
      '.OWWLLLLLLLWWO',
      'OWO..OOOO..OWO',
      'OO..........OO',
      '..............',
      '..............',
      '..............',
    ], batPal);

    // Falling Stone Monolith (24x20)
    SPRITES.fallingStone = compileSprite([
      'OOOOOOOOOOOOOOOOOOOOOOOO',
      'OLLLLLLLLLLLLDDDDDDDDLLO',
      'OLMMMMMMMMMMCDDDDDDDMMLO',
      'OLMMCCMMMMMCCDDDDMMCMMLO',
      'OLMMMMCCMMMMMMMMCCMMMMLO',
      'ODDDDDDCCDDDDDDCCDDDDDDO',
      'OLMMMMMMCCMMMMCCMMMMMMLO',
      'OLMCCCCMMCCMMCCMMCCCCMLO',
      'OLMMMMMMDDDDDDDDMMMMMMLO',
      'ODDDDDDDMMMMMMMMDDDDDDDO',
      'OLMMCCMMMMCCMMMMCCMMMMLO',
      'OLMMMCCMMCCCCMMCCMMMMMLO',
      'ODDDDDCCDDDDDDCCDDDDDDDO',
      'OLMMMMMCCMMMMCCMMMMMMMLO',
      'OLMCCCLLLLLLLLLLCCCCMMLO',
      'ODDDDDDDDDDDDDDDDDDDDDDO',
      '.ODDDDDDDDDDDDDDDDDDDDO.',
      '..ODDD..ODDDDDDO..DDDO..',
      '...OO....OOOOOO....OO...',
      '........................',
    ], {
      O: '#0b0c10',
      D: '#252932',
      M: '#3c4252',
      L: '#636c82',
      C: '#ff7b3b',
    });

    // Mini-Boss Penjaga Altar (22x20)
    SPRITES.altarBoss = compileSprite([
      '..OO..............OO..',
      '.OGGO............OGGO.',
      '.OGDGO..OOOOOO..OGDGO.',
      '..OGGGOOLLLLLLOOGGGO..',
      '...OOLLDDDDDDDDLLOO...',
      '..OLLDDEERRRREEDDLL...',
      '..OLLDDDDDDDDDDDDLLO..',
      '.OLLLLDDGGGGGGDDLLLLO.',
      '.OLDDLLDGGGGGGDLLDDLO.',
      'OOLDDLLLLGGGGLLLLDDLOO',
      'O..ODDDDDDDDDDDDDDO..O',
      '...ODDLLLLGGLLLLDDO...',
      '...ODDDDLLGGLLDDDDO...',
      '....ODDDLLLLLLDDDO....',
      '....OODDDDDDDDDDOO....',
      '.....OO.OOOOOO.OO.....',
      '........O....O........',
      '.......OO....OO.......',
      '......................',
      '......................',
    ], {
      O: '#090a0e',
      D: '#2b1b2e',
      L: '#593b61',
      G: '#e0a952',
      E: '#ff3b30',
      R: '#ffd97d',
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
    muted: safeStorage.get(STORAGE_KEYS.muted, '0') === '1',
    noiseBuffer: null,
    musicReady: false,
    musicMasterGain: null,
    droneGain: null,
    droneFilter: null,
    droneOsc1: null,
    droneOsc2: null,
    windGain: null,
    windFilter: null,
    musicBiomeId: -1,
    musicStateMode: '',
    nextBellTimer: 1.4,

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        // Pre-build 1s white noise buffer for filtered bursts & wind ambience
        const sr = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, sr, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < sr; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
        this._initMusicGraph();
      }
      if (this.ctx.state === 'suspended' && gameState !== 'PAUSED') {
        this.ctx.resume().catch(() => {});
      }
    },

    _initMusicGraph() {
      if (!this.ctx || this.musicReady) return;
      const t = this.ctx.currentTime;

      this.musicMasterGain = this.ctx.createGain();
      this.musicMasterGain.gain.setValueAtTime(0, t);
      this.musicMasterGain.connect(this.ctx.destination);

      // Low ancient ruin drone pad (2 detuned warm oscillators -> lowpass)
      this.droneFilter = this.ctx.createBiquadFilter();
      this.droneFilter.type = 'lowpass';
      this.droneFilter.frequency.setValueAtTime(220, t);
      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.setValueAtTime(0.032, t);
      this.droneFilter.connect(this.droneGain).connect(this.musicMasterGain);

      this.droneOsc1 = this.ctx.createOscillator();
      this.droneOsc1.type = 'sine';
      this.droneOsc1.frequency.setValueAtTime(73.42, t);
      this.droneOsc1.connect(this.droneFilter);
      this.droneOsc1.start(t);

      this.droneOsc2 = this.ctx.createOscillator();
      this.droneOsc2.type = 'triangle';
      this.droneOsc2.frequency.setValueAtTime(110.0, t);
      this.droneOsc2.connect(this.droneFilter);
      this.droneOsc2.start(t);

      // Filtered wind ambience loop
      if (this.noiseBuffer) {
        const windSrc = this.ctx.createBufferSource();
        windSrc.buffer = this.noiseBuffer;
        windSrc.loop = true;
        this.windFilter = this.ctx.createBiquadFilter();
        this.windFilter.type = 'bandpass';
        this.windFilter.frequency.setValueAtTime(320, t);
        this.windFilter.Q.setValueAtTime(1.4, t);
        this.windGain = this.ctx.createGain();
        this.windGain.gain.setValueAtTime(0.016, t);
        windSrc.connect(this.windFilter).connect(this.windGain).connect(this.musicMasterGain);
        windSrc.start(t);
      }

      this.musicReady = true;
      this.musicBiomeId = -1;
    },

    syncMusicMix(state = gameState) {
      if (!this.ctx || !this.musicReady) return;
      const t = this.ctx.currentTime;
      let target = 0;
      if (!this.muted && settings.music) {
        if (state === 'PLAYING' || state === 'COUNTDOWN') target = 0.65;
        else if (state === 'TITLE') target = 0.36;
        else if (state === 'PAUSED') target = 0.14;
        else if (state === 'GAMEOVER') target = 0;
      }
      const tc = state === 'GAMEOVER' ? 0.35 : 0.16;
      this.musicMasterGain.gain.setTargetAtTime(target, t, tc);
    },

    updateMusic(dt, biomeId, state) {
      if (!this.ctx || !this.musicReady || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;

      if (this.musicStateMode !== state) {
        this.musicStateMode = state;
        this.syncMusicMix(state);
      }

      if (this.musicBiomeId !== biomeId) {
        this.musicBiomeId = biomeId;
        // Smoothly morph drone root, fifth, filter cutoff, and wind character per biome
        const profiles = [
          { f1: 73.42, f2: 110.00, df: 220, dg: 0.032, wf: 320, wg: 0.016 }, // Biome 0: D Pelog ruins
          { f1: 65.41, f2: 98.00,  df: 165, dg: 0.036, wf: 215, wg: 0.022 }, // Biome 1: C Dark caverns
          { f1: 82.41, f2: 123.47, df: 270, dg: 0.030, wf: 470, wg: 0.028 }, // Biome 2: E Stormy peak
        ];
        const p = profiles[biomeId] || profiles[0];
        this.droneOsc1.frequency.setTargetAtTime(p.f1, t, 0.85);
        this.droneOsc2.frequency.setTargetAtTime(p.f2, t, 0.85);
        this.droneFilter.frequency.setTargetAtTime(p.df, t, 0.85);
        this.droneGain.gain.setTargetAtTime(p.dg, t, 0.85);
        if (this.windFilter && this.windGain) {
          this.windFilter.frequency.setTargetAtTime(p.wf, t, 0.85);
          this.windGain.gain.setTargetAtTime(p.wg, t, 0.85);
        }
      }

      // Gentle pentatonic chimes during active gameplay or title
      if (!this.muted && settings.music && (state === 'PLAYING' || state === 'TITLE')) {
        this.nextBellTimer -= dt;
        if (this.nextBellTimer <= 0) {
          const scales = [
            [293.66, 329.63, 392.00, 440.00, 523.25, 587.33],
            [261.63, 277.18, 349.23, 392.00, 466.16, 523.25],
            [329.63, 392.00, 440.00, 493.88, 587.33, 659.25],
          ];
          const sc = scales[biomeId] || scales[0];
          const freq = sc[Math.floor(Math.random() * sc.length)];
          this._playAmbientBell(freq);
          this.nextBellTimer = (biomeId === 2 ? 1.8 : 2.3) + Math.random() * 2.1;
        }
      }
    },

    _playAmbientBell(freq) {
      if (!this.ctx || !this.musicMasterGain) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(0.036, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 1.45);
      osc.connect(g).connect(this.musicMasterGain);
      osc.start(t);
      osc.stop(t + 1.5);
    },

    setMuted(flag) {
      this.muted = flag;
      safeStorage.set(STORAGE_KEYS.muted, flag ? '1' : '0');
      muteBtn.classList.toggle('muted', flag);
      this.syncMusicMix();
    },

    suspend() {
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    },

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },

    _ready() {
      return this.ctx && !this.muted && settings.sfx && this.ctx.state === 'running';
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
    actionJustReleased: false,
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
      if (this.actionHeld) {
        this.actionJustReleased = true;
      }
      this.actionHeld = false;
    },

    consumeFrame() {
      this.actionJustPressed = false;
      this.actionJustReleased = false;
    },

    reset() {
      this.left = false;
      this.right = false;
      this.keyLeft = false;
      this.keyRight = false;
      this.touchLeft = false;
      this.touchRight = false;
      this.actionHeld = false;
      this.actionJustPressed = false;
      this.actionJustReleased = false;
      this.activeDirPointers.clear();
      this.activeActionPointers.clear();
      btnLeft.classList.remove('pressed');
      btnRight.classList.remove('pressed');
      btnAction.classList.remove('pressed');
    },
  };

  // Keyboard bindings
  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    SoundEngine.unlock();

    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      if (!settingsOverlay.classList.contains('hidden')) {
        closeSettings();
      } else if (!achievementsOverlay.classList.contains('hidden')) {
        closeSubModal(achievementsOverlay);
      } else if (!scarfOverlay.classList.contains('hidden')) {
        closeSubModal(scarfOverlay);
      } else if (gameState === 'PLAYING' || gameState === 'COUNTDOWN') {
        pauseGame();
      } else if (gameState === 'PAUSED') {
        resumeGame();
      }
      return;
    }

    if (gameState === 'GAMEOVER' && code === 'Space') {
      if (gameOverCooldown <= 0) {
        restartGame(false);
      }
      return;
    }

    if (
      gameState === 'TITLE' &&
      settingsOverlay.classList.contains('hidden') &&
      achievementsOverlay.classList.contains('hidden') &&
      scarfOverlay.classList.contains('hidden') &&
      (code === 'Space' || code === 'Enter')
    ) {
      startGame(false, 'NORMAL');
      return;
    }

    if (gameState !== 'PLAYING') return;

    if (code === 'KeyA' || code === 'ArrowLeft') Input.keyLeft = true;
    if (code === 'KeyD' || code === 'ArrowRight') Input.keyRight = true;
    if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp' || code === 'KeyJ') {
      if (!e.repeat) Input.triggerActionDown();
    }
    Input.syncMove();
  });

  window.addEventListener('blur', () => {
    Input.reset();
    if (gameState === 'PLAYING' || gameState === 'COUNTDOWN') {
      pauseGame();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      Input.reset();
      if (gameState === 'PLAYING' || gameState === 'COUNTDOWN') {
        pauseGame();
      }
    }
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
  let gameState = 'TITLE'; // 'TITLE' | 'PLAYING' | 'PAUSED' | 'COUNTDOWN' | 'GAMEOVER'
  let gameOverCooldown = 0;
  let countdownTimer = 0;
  let settingsReturnTo = 'TITLE';

  let bestScore = parseInt(safeStorage.get(STORAGE_KEYS.bestScore, '0'), 10) || 0;
  let bestHeight = parseInt(safeStorage.get(STORAGE_KEYS.bestHeight, '0'), 10) || 0;

  // Cumulative stats, Daily Challenge, and Achievements
  const cumStats = (() => {
    const def = { totalRuns: 0, totalShards: 0, totalMeters: 0, bestHeight, totalGargoyles: 0, totalBats: 0 };
    try {
      const raw = safeStorage.get(STORAGE_KEYS.stats, '');
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          return {
            totalRuns: Number(p.totalRuns) || 0,
            totalShards: Number(p.totalShards) || 0,
            totalMeters: Number(p.totalMeters) || 0,
            bestHeight: Math.max(bestHeight, Number(p.bestHeight) || 0),
            totalGargoyles: Number(p.totalGargoyles) || 0,
            totalBats: Number(p.totalBats) || 0,
          };
        }
      }
    } catch (_) {}
    return def;
  })();

  function saveCumStats() {
    safeStorage.set(STORAGE_KEYS.stats, JSON.stringify(cumStats));
  }

  function getLocalDateKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}${m}${day}`;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let runMode = 'NORMAL'; // 'NORMAL' | 'DAILY'
  let dailyRng = Math.random;

  function levelRand() {
    return runMode === 'DAILY' ? dailyRng() : Math.random();
  }

  let dailyRecord = (() => {
    const today = getLocalDateKey();
    try {
      const raw = safeStorage.get(STORAGE_KEYS.daily, '');
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.dateKey === today) {
          return { dateKey: today, bestScore: Number(p.bestScore) || 0, bestHeight: Number(p.bestHeight) || 0 };
        }
      }
    } catch (_) {}
    return { dateKey: today, bestScore: 0, bestHeight: 0 };
  })();

  function syncDailyRecordDate() {
    const today = getLocalDateKey();
    if (dailyRecord.dateKey !== today) {
      dailyRecord = { dateKey: today, bestScore: 0, bestHeight: 0 };
    }
    if (dailyRecord.bestHeight > 0 || dailyRecord.bestScore > 0) {
      dailyBtnSub.textContent = `(${dailyRecord.bestHeight}m)`;
    } else {
      dailyBtnSub.textContent = `(${today.slice(6)}/${today.slice(4, 6)})`;
    }
  }

  const ACHIEVEMENTS = [
    { id: 'h100', title: 'PENDAKI PEMULA', desc: 'Capai ketinggian 100m' },
    { id: 'h300', title: 'PENJELAJAH GELAP', desc: 'Masuki Lorong Obor Gelap (300m)' },
    { id: 'h600', title: 'PENANTANG BADAI', desc: 'Masuki Puncak Badai (600m)' },
    { id: 'h1000', title: 'LEGENDA MENARA', desc: 'Capai ketinggian 1000m' },
    { id: 'combo5', title: 'RITME UDARA', desc: 'Raih Kombo 5x di udara' },
    { id: 'fever1', title: 'DEMAM RELIK', desc: 'Aktifkan Demam Relik 8x pertama' },
    { id: 'gargoyle10', title: 'PEMBURU PATUNG', desc: 'Tebas total 10 Gargoyle' },
    { id: 'bless2', title: 'DIBERKAHI', desc: 'Ambil 2 berkah dalam 1 run' },
    { id: 'shards50', title: 'KOLEKTOR EMAS', desc: 'Kumpulkan total 50 Serpihan Emas' },
    { id: 'runs5', title: 'PANTANG MENYERAH', desc: 'Selesaikan 5 kali pendakian' },
    { id: 'bat5', title: 'PENAKLUK MALAM', desc: 'Tebas total 5 Kelelawar Relic' },
    { id: 'boss1', title: 'PENJAGA TUMBANG', desc: 'Kalahkan Penjaga Altar (500m+)' },
  ];

  const unlockedAchievements = (() => {
    try {
      const raw = safeStorage.get(STORAGE_KEYS.achievements, '');
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return new Set(arr);
      }
    } catch (_) {}
    return new Set();
  })();

  function unlockAchievement(id) {
    if (unlockedAchievements.has(id)) return;
    unlockedAchievements.add(id);
    safeStorage.set(STORAGE_KEYS.achievements, JSON.stringify([...unlockedAchievements]));
    const info = ACHIEVEMENTS.find((a) => a.id === id);
    if (info) showToast('PENCAPAIAN TERBUKA!', info.title);
  }

  // Per-run stats
  let runShards = 0;
  let runEnemiesSlashed = 0;
  let runGargoylesSlashed = 0;
  let runBatsSlashed = 0;
  let runDuration = 0;
  let runBlessingsCount = 0;
  let runBossDefeated = false;
  let toastQueue = [];

  let tutorialDone = safeStorage.get(STORAGE_KEYS.tutorialDone, '0') === '1';
  let tutorialActive = false;
  let tutorialStep = 0; // 0: move, 1: wall-jump, 2: slash lantern
  let tutorialMoveTime = 0;

  function isTouchDevice() {
    return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  function finishTutorial() {
    tutorialActive = false;
    tutorialDone = true;
    safeStorage.set(STORAGE_KEYS.tutorialDone, '1');
    skipTutorialBtn.classList.add('hidden');
  }

  // World & Camera
  const START_FLOOR_Y = 440;
  let cameraY = 0; // Top of screen in world coordinates (decreases as player climbs upward)
  let highestWorldY = START_FLOOR_Y;
  let heightMeters = 0;
  let score = 0;
  let bonusScore = 0;
  let combo = 0;
  let comboGraceTimer = COMBO_GRACE;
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

  // Totem stacking caps
  const MAX_AIR_DASHES = 4;
  const MAX_SLASH_RADIUS = 41;
  const MAX_MAGNET_RANGE = 170;

  // Entities & Level Structures
  let solids = [];    // { x, y, w, h, kind: 'wall'|'ledge'|'crumbly'|'moving', ... }
  let spikes = [];    // { x, y, w, h, dir: 'left'|'right'|'up', dead }
  let lanterns = [];  // { x, y, r, cooldown, bobOffset }
  let gargoyles = []; // { x, y, facing, aimTimer, shootCooldown, stunTimer, dead }
  let orbs = [];      // { x, y, vx, vy, r, owner, dead }
  let bats = [];      // { x, y, baseY, vx, ampY, freq, phase, w, h, dead }
  let fallingStones = []; // { x, y, w, h, state, telegraphTimer, vy, dead }
  let lightningStrikes = []; // { x, w, warnTimer, activeTimer, state }
  let miniBoss = null; // { x, y, hp, maxHp, timer, shootTimer, aimTimer, phase, pattern }
  let nextLightningHazardTimer = 4.2;
  let lastBiomeId = 0;
  let nextMiniBossMeter = 500;
  let shards = [];    // { x, y, dead, bobOffset }
  let totems = [];    // { x, y, type: 'WIND'|'BLADE'|'MAGNET'|'SHIELD', groupId, dead, fadeOut }
  let bgTorches = []; // { x, y }
  let bgVines = [];   // { x, y, len, phase }
  let particles = []; // { x, y, vx, vy, life, maxLife, color, size, grav }
  let afterimages = []; // { x, y, facing, life, maxLife, gold }
  let dustMotes = []; // Ambient title & gameplay dust particles

  let generatedTopY = START_FLOOR_Y + 64;
  let nextAltarMeter = 250;
  let totemGroupCounter = 1;
  let debugFps = 60;
  let debugFrameCount = 0;
  let debugFpsTimer = 0;

  // Continuous difficulty curve: rises smoothly to 1.0 at ~1200m, then climbs gently forever
  function getDifficulty(meters) {
    const m = Math.max(0, meters);
    const base = Math.min(1, m / 1200);
    const tail = m > 1200 ? Math.log1p((m - 1200) / 900) * 0.25 : 0;
    return base + tail;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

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
    hasShield: false,
    invulnTimer: 0,
    jumpCutEligible: false,
    groundSolid: null,
    scarf: [],
    afterimageTimer: 0,
    wallDustTimer: 0,
    blessings: { wind: 0, blade: 0, magnet: 0, shield: 0 },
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
      baseX: x,
      moveAmp: rims.moveAmp || 0,
      moveSpeed: rims.moveSpeed || 0,
      movePhase: rims.movePhase || 0,
      dx: 0,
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
    if (levelRand() < 0.75) {
      bgTorches.push({
        x: levelRand() < 0.5 ? 36 + levelRand() * 40 : W - 46 - levelRand() * 40,
        y: topY + 24 + levelRand() * Math.max(16, botY - topY - 48),
      });
    }
    if (levelRand() < 0.65) {
      bgVines.push({
        x: 28 + levelRand() * (W - 56),
        y: topY + levelRand() * 40,
        len: 26 + Math.floor(levelRand() * 34),
        phase: levelRand() * Math.PI * 2,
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

      // Pick 2 distinct random blessings (from 4 types, preferring non-capped blessings)
      const allTypes = ['WIND', 'BLADE', 'MAGNET', 'SHIELD'];
      const pool = allTypes.filter((t) => {
        if (t === 'WIND') return player.maxAirDashes < MAX_AIR_DASHES;
        if (t === 'BLADE') return player.slashRadius < MAX_SLASH_RADIUS;
        if (t === 'MAGNET') return player.magnetRange < MAX_MAGNET_RANGE;
        if (t === 'SHIELD') return !player.hasShield;
        return true;
      });
      const source = pool.length >= 2 ? pool : allTypes;
      const firstIdx = Math.floor(levelRand() * source.length);
      const t1 = source[firstIdx];
      const remaining = source.filter((t) => t !== t1);
      const t2 = remaining[Math.floor(levelRand() * remaining.length)];
      const gid = totemGroupCounter++;

      totems.push({ x: 80, y: chunkBottom - 44 - 24, w: 16, h: 24, type: t1, groupId: gid, dead: false, fadeOut: 0 });
      totems.push({ x: W - 80 - 16, y: chunkBottom - 44 - 24, w: 16, h: 24, type: t2, groupId: gid, dead: false, fadeOut: 0 });

      // Helpful center Soul Lantern above altar to keep flow fast
      lanterns.push({ x: W / 2, y: chunkTop + 26, r: 9, cooldown: 0, bobOffset: levelRand() * 6 });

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

    // Choose archetype weighted by altitude/difficulty
    // 0-110m preserves original feel; >=110m interpolates smoothly via getDifficulty(approxMeters)
    const roll = levelRand();
    const diff = getDifficulty(approxMeters);
    let archetype = 'twinLantern';
    if (approxMeters < 35) {
      archetype = roll < 0.55 ? 'twinLantern' : 'pillarHop';
    } else if (approxMeters < 110) {
      if (roll < 0.24) archetype = 'twinLantern';
      else if (roll < 0.49) archetype = 'spikeWeave';
      else if (roll < 0.73) archetype = 'crumblyShaft';
      else if (roll < 0.91 || approxMeters < 55) archetype = 'pillarHop';
      else archetype = 'movingLedge';
    } else {
      const t = Math.min(1, Math.max(0, (diff - 0.09) / 0.91));
      const inBiome1Plus = approxMeters >= 300;
      const weights = [
        ['twinLantern', lerp(0.16, 0.06, t)],
        ['spikeWeave', lerp(0.18, 0.14, t)],
        ['crumblyShaft', lerp(0.18, 0.15, t)],
        ['pillarHop', lerp(0.16, 0.12, t)],
        ['movingLedge', lerp(0.10, 0.12, t)],
        ['guardianGauntlet', lerp(0.12, 0.20, t)],
        ['lanternChain', lerp(0.10, 0.15, t)],
      ];
      if (inBiome1Plus) {
        weights.push(['batSwarm', lerp(0.08, 0.14, t)]);
        weights.push(['fallingStone', lerp(0.07, 0.12, t)]);
      }
      let totalW = 0;
      for (let i = 0; i < weights.length; i++) totalW += weights[i][1];
      let cursor = roll * totalW;
      archetype = weights[weights.length - 1][0];
      for (let i = 0; i < weights.length; i++) {
        cursor -= weights[i][1];
        if (cursor <= 0) {
          archetype = weights[i][0];
          break;
        }
      }
    }

    if (archetype === 'twinLantern') {
      addSideWalls(chunkTop, chunkBottom, false, false);
      const lx1 = 76 + levelRand() * 118;
      const lx2 = Math.max(68, Math.min(W - 68, lx1 + (levelRand() - 0.5) * 96));
      const lx3 = Math.max(68, Math.min(W - 68, lx2 + (levelRand() - 0.5) * 96));
      lanterns.push({ x: lx1, y: chunkBottom - 38, r: 9, cooldown: 0, bobOffset: levelRand() * 6 });
      lanterns.push({ x: lx2, y: chunkBottom - 86, r: 9, cooldown: 0, bobOffset: levelRand() * 6 });
      lanterns.push({ x: lx3, y: chunkBottom - 134, r: 9, cooldown: 0, bobOffset: levelRand() * 6 });
      shards.push({ x: (lx1 + lx2) * 0.5, y: chunkBottom - 62, dead: false, bobOffset: levelRand() * 6 });
      shards.push({ x: (lx2 + lx3) * 0.5, y: chunkBottom - 110, dead: false, bobOffset: levelRand() * 6 });
    } else if (archetype === 'spikeWeave') {
      addSideWalls(chunkTop, chunkBottom, false, false);
      const flip = levelRand() < 0.5;
      // Place spikes on one side lower, opposite side higher, with center lantern safety
      const lowWallX = flip ? WALL_W : W - WALL_W - 6;
      const highWallX = flip ? W - WALL_W - 6 : WALL_W;
      spikes.push({ x: lowWallX, y: chunkBottom - 64, w: 6, h: 32, dir: flip ? 'right' : 'left', dead: false });
      spikes.push({ x: highWallX, y: chunkBottom - 136, w: 6, h: 32, dir: flip ? 'left' : 'right', dead: false });
      lanterns.push({ x: W / 2 + (flip ? -18 : 18), y: chunkBottom - 50, r: 9, cooldown: 0, bobOffset: 0 });
      lanterns.push({ x: W / 2 + (flip ? 18 : -18), y: chunkBottom - 120, r: 9, cooldown: 0, bobOffset: 2 });
      shards.push({ x: W / 2, y: chunkBottom - 84, dead: false, bobOffset: 1 });
    } else if (archetype === 'crumblyShaft') {
      const leftCrumb = levelRand() < 0.5;
      addSideWalls(chunkTop, chunkBottom, leftCrumb, !leftCrumb);
      // Center lanterns guarantee an aerial route even if bricks crumble
      lanterns.push({ x: leftCrumb ? 95 : W - 95, y: chunkBottom - 58, r: 9, cooldown: 0, bobOffset: 1 });
      lanterns.push({ x: W / 2, y: chunkBottom - 118, r: 9, cooldown: 0, bobOffset: 3 });
      shards.push({ x: leftCrumb ? 52 : W - 52, y: chunkBottom - 88, dead: false, bobOffset: 0 });
    } else if (archetype === 'pillarHop') {
      addSideWalls(chunkTop, chunkBottom, false, false);
      const px = 98 + Math.floor(levelRand() * 44);
      addWallBlock(px, chunkBottom - 112, 32, 64, 'wall', { left: true, right: true, top: true });
      if (levelRand() < 0.45 && approxMeters > 45) {
        // Optional top spikes on inner block — wall sides stay safe!
        spikes.push({ x: px + 8, y: chunkBottom - 118, w: 16, h: 6, dir: 'up', dead: false });
      }
      lanterns.push({ x: px < W / 2 ? px + 62 : px - 30, y: chunkBottom - 76, r: 9, cooldown: 0, bobOffset: 2 });
      shards.push({ x: px + 16, y: chunkBottom - 134, dead: false, bobOffset: 0 });
    } else if (archetype === 'guardianGauntlet') {
      addSideWalls(chunkTop, chunkBottom, false, false);
      const onLeft = levelRand() < 0.5;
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
        shootCooldown: 1.1 + levelRand() * 0.7,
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
      const offsets = [-26, 26, -20, 20];
      for (let i = 0; i < 4; i++) {
        lanterns.push({
          x: W / 2 + offsets[i],
          y: chunkBottom - 32 - i * 36,
          r: 9,
          cooldown: 0,
          bobOffset: i * 1.4,
        });
      }
      shards.push({ x: W / 2, y: chunkBottom - 50, dead: false, bobOffset: 0 });
      shards.push({ x: W / 2, y: chunkBottom - 122, dead: false, bobOffset: 1 });
    } else if (archetype === 'movingLedge') {
      // Passable: Ledge width 46px with sinus amp <= 46px stays strictly inside walls;
      // vertical step 64px is within ground jump (59px) + wall-jump / air-dash (124px+), and walls remain unspiked.
      addSideWalls(chunkTop, chunkBottom, false, false);
      const amp1 = 36 + levelRand() * 14;
      const amp2 = 36 + levelRand() * 14;
      addWallBlock(W / 2 - 23, chunkBottom - 54, 46, 12, 'moving', {
        left: true,
        right: true,
        top: true,
        moveAmp: amp1,
        moveSpeed: 1.5 + diff * 0.7,
        movePhase: levelRand() * Math.PI * 2,
      });
      addWallBlock(W / 2 - 23, chunkBottom - 118, 46, 12, 'moving', {
        left: true,
        right: true,
        top: true,
        moveAmp: amp2,
        moveSpeed: 1.6 + diff * 0.75,
        movePhase: levelRand() * Math.PI * 2 + Math.PI,
      });
      lanterns.push({ x: W / 2, y: chunkBottom - 86, r: 9, cooldown: 0, bobOffset: 0.5 });
      shards.push({ x: W / 2, y: chunkBottom - 138, dead: false, bobOffset: 1 });
    } else if (archetype === 'batSwarm') {
      // Passable: Bats oscillate vertically by <=9px in a horizontal lane, leaving wide wall-jump
      // and aerial space, and can be slashed (+60 base) to refresh air-dash and extend combos.
      addSideWalls(chunkTop, chunkBottom, false, false);
      const dir1 = levelRand() < 0.5 ? 1 : -1;
      const spd = 46 + diff * 22;
      bats.push({
        x: W / 2 - 7 + dir1 * 28,
        y: chunkBottom - 82,
        baseY: chunkBottom - 82,
        vx: dir1 * spd,
        ampY: 8,
        freq: 3.4,
        phase: levelRand() * Math.PI * 2,
        w: 14,
        h: 10,
        dead: false,
      });
      if (diff > 0.45) {
        bats.push({
          x: W / 2 - 7 - dir1 * 28,
          y: chunkBottom - 132,
          baseY: chunkBottom - 132,
          vx: -dir1 * (spd * 0.95),
          ampY: 7,
          freq: 3.8,
          phase: levelRand() * Math.PI * 2,
          w: 14,
          h: 10,
          dead: false,
        });
      }
      lanterns.push({ x: W / 2 - 36, y: chunkBottom - 46, r: 9, cooldown: 0, bobOffset: 0 });
      lanterns.push({ x: W / 2 + 36, y: chunkBottom - 110, r: 9, cooldown: 0, bobOffset: 1.5 });
      shards.push({ x: W / 2, y: chunkBottom - 82, dead: false, bobOffset: 0 });
    } else if (archetype === 'fallingStone') {
      // Passable: Stone is 24px wide inside a 238px open shaft (>=95px clear side space),
      // telegraphs for 0.8s with shake + dust before falling, and side walls remain completely clear.
      addSideWalls(chunkTop, chunkBottom, false, false);
      const sx = 64 + Math.floor(levelRand() * (W - 128 - 24));
      fallingStones.push({
        x: sx,
        y: chunkBottom - 142,
        w: 24,
        h: 20,
        state: 'idle',
        telegraphTimer: 0.8,
        vy: 0,
        dead: false,
      });
      lanterns.push({ x: sx < W / 2 ? sx + 64 : sx - 40, y: chunkBottom - 62, r: 9, cooldown: 0, bobOffset: 0 });
      lanterns.push({ x: W / 2, y: chunkBottom - 112, r: 9, cooldown: 0, bobOffset: 2 });
      shards.push({ x: sx + 12, y: chunkBottom - 88, dead: false, bobOffset: 0 });
    }

    // Occasional Relic Bat bonus hazard in other Biome 1+ chunks
    if (approxMeters >= 300 && archetype !== 'batSwarm' && archetype !== 'guardianGauntlet' && levelRand() < 0.25) {
      const dir = levelRand() < 0.5 ? 1 : -1;
      bats.push({
        x: W / 2 - 7,
        y: chunkBottom - 96,
        baseY: chunkBottom - 96,
        vx: dir * (44 + diff * 18),
        ampY: 7,
        freq: 3.2,
        phase: levelRand() * Math.PI * 2,
        w: 14,
        h: 10,
        dead: false,
      });
    }

    generatedTopY = chunkTop;
  }

  function setupInitialWorld() {
    solids = [];
    spikes = [];
    lanterns = [];
    gargoyles = [];
    orbs = [];
    bats = [];
    fallingStones = [];
    lightningStrikes = [];
    miniBoss = null;
    shards = [];
    totems = [];
    bgTorches = [];
    bgVines = [];
    particles = [];
    afterimages = [];

    const startMeters = DEBUG_START_M;
    if (runMode === 'DAILY') {
      dailyRng = mulberry32(parseInt(getLocalDateKey(), 10) || 20260101);
    }
    const baseY = START_FLOOR_Y - startMeters * PX_PER_METER;
    generatedTopY = baseY;
    nextAltarMeter = Math.floor(startMeters / 250 + 1) * 250;
    nextMiniBossMeter = Math.floor(startMeters / 500 + 1) * 500;
    lastBiomeId = getBiome(startMeters).id;
    nextLightningHazardTimer = 4.0;

    // Starting temple floor & side walls below floor
    addWallBlock(0, baseY, W, 64, 'wall', { top: true });
    addSideWalls(baseY - 160, baseY, false, false);
    lanterns.push({ x: W / 2, y: baseY - 68, r: 9, cooldown: 0, bobOffset: 0 });
    lanterns.push({ x: W / 2 - 42, y: baseY - 126, r: 9, cooldown: 0, bobOffset: 1.5 });
    shards.push({ x: W / 2 + 44, y: baseY - 104, dead: false, bobOffset: 0 });
    bgTorches.push({ x: 48, y: baseY - 64 });
    bgTorches.push({ x: W - 56, y: baseY - 64 });
    generatedTopY = baseY - 160;

    while (generatedTopY > baseY - 1140) {
      generateNextChunk();
    }

    // Reset player
    player.x = W / 2 - player.w / 2;
    player.y = baseY - player.h;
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
    player.hasShield = false;
    player.invulnTimer = 0;
    player.jumpCutEligible = false;
    player.groundSolid = null;
    player.blessings = { wind: 0, blade: 0, magnet: 0, shield: 0 };
    resetScarf();

    cameraY = baseY - H + 56;
    highestWorldY = baseY;
    heightMeters = startMeters;
    score = heightMeters * 10;
    bonusScore = 0;
    combo = 0;
    comboGraceTimer = COMBO_GRACE;
    maxComboRun = 0;
    goldenAuraTimer = 0;
    hitStopTimer = 0;
    shakeMag = 0;
    hazardY = baseY + 95;
    toastTimer = 0;
    toastQueue = [];
    lightningAlpha = 0;
    nextLightningTimer = 3.0;

    runShards = 0;
    runEnemiesSlashed = 0;
    runGargoylesSlashed = 0;
    runBatsSlashed = 0;
    runDuration = 0;
    runBlessingsCount = 0;
    runBossDefeated = false;

    tutorialActive = !tutorialDone && DEBUG_START_M === 0;
    tutorialStep = 0;
    tutorialMoveTime = 0;
    skipTutorialBtn.classList.add('hidden');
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
    if (toastTimer > 0.4) {
      if (toastQueue.length < 4) toastQueue.push({ title, sub });
      return;
    }
    toastText = title;
    toastSub = sub;
    toastTimer = 2.4;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function formatBlessingsSummary() {
    const b = player.blessings;
    const parts = [];
    if (b.wind > 0) parts.push(`Angin x${b.wind}`);
    if (b.blade > 0) parts.push(`Bilah x${b.blade}`);
    if (b.magnet > 0) parts.push(`Magnet x${b.magnet}`);
    if (b.shield > 0) parts.push(`Perisai x${b.shield}`);
    return parts.length > 0 ? parts.join(', ') : '-';
  }

  function awardComboStrike(px, py, basePoints) {
    combo += 1;
    comboGraceTimer = COMBO_GRACE;
    if (combo > maxComboRun) maxComboRun = combo;
    bonusScore += basePoints * combo;
    player.airDashes = player.maxAirDashes;
    player.dashTimer = 0;
    player.jumpCutEligible = false;
    player.vy = -265;
    hitStopTimer = 0.035; // 35ms hit-stop
    shakeMag = Math.max(shakeMag, 4.2);
    SoundEngine.playComboChime(combo);

    if (combo >= 5) unlockAchievement('combo5');

    if (combo === 8 && goldenAuraTimer <= 0) {
      goldenAuraTimer = 8.0;
      unlockAchievement('fever1');
      showToast('DEMAM RELIK 8x!', 'AURA EMAS AKTIF');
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
    Input.reset();
    pauseBtn.classList.add('hidden');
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
    const climbedMeters = Math.max(0, heightMeters - DEBUG_START_M);

    // Update cumulative stats & achievements
    cumStats.totalRuns += 1;
    cumStats.totalShards += runShards;
    cumStats.totalMeters += climbedMeters;
    cumStats.totalGargoyles += runGargoylesSlashed;
    cumStats.totalBats += runBatsSlashed;
    if (heightMeters > cumStats.bestHeight) cumStats.bestHeight = heightMeters;
    saveCumStats();

    if (cumStats.totalRuns >= 5) unlockAchievement('runs5');
    if (cumStats.totalShards >= 50) unlockAchievement('shards50');
    if (cumStats.totalGargoyles >= 10) unlockAchievement('gargoyle10');
    if (cumStats.totalBats >= 5) unlockAchievement('bat5');

    let isNewRecord = false;
    if (runMode === 'DAILY') {
      syncDailyRecordDate();
      isNewRecord = finalScore > dailyRecord.bestScore || heightMeters > dailyRecord.bestHeight;
      if (finalScore > dailyRecord.bestScore) dailyRecord.bestScore = finalScore;
      if (heightMeters > dailyRecord.bestHeight) dailyRecord.bestHeight = heightMeters;
      safeStorage.set(STORAGE_KEYS.daily, JSON.stringify(dailyRecord));
      syncDailyRecordDate();
      goModeTag.classList.remove('hidden');
      goBestHeightEl.textContent = `${dailyRecord.bestHeight}m`;
      goBestScoreEl.textContent = String(dailyRecord.bestScore);
    } else {
      isNewRecord = finalScore > bestScore || heightMeters > bestHeight;
      if (finalScore > bestScore) {
        bestScore = finalScore;
        safeStorage.set(STORAGE_KEYS.bestScore, bestScore);
      }
      if (heightMeters > bestHeight) {
        bestHeight = heightMeters;
        safeStorage.set(STORAGE_KEYS.bestHeight, bestHeight);
      }
      goModeTag.classList.add('hidden');
      goBestHeightEl.textContent = `${bestHeight}m`;
      goBestScoreEl.textContent = String(bestScore);
    }

    goHeightEl.textContent = `${heightMeters}m`;
    goScoreEl.textContent = String(finalScore);
    goMaxComboEl.textContent = `${maxComboRun}x`;
    goShardsEl.textContent = String(runShards);
    goEnemiesEl.textContent = String(runEnemiesSlashed);
    goDurationEl.textContent = formatDuration(runDuration);
    goBlessingsEl.textContent = formatBlessingsSummary();
    newRecordBadge.textContent = runMode === 'DAILY' ? 'REKOR HARIAN BARU!' : 'REKOR BARU!';
    newRecordBadge.classList.toggle('hidden', !isNewRecord);

    SoundEngine.syncMusicMix('GAMEOVER');
    touchControlsEl.classList.add('gameplay-hidden');
    skipTutorialBtn.classList.add('hidden');
    gameOverOverlay.classList.remove('hidden');
  }

  function handlePlayerHit(sourceObj = null) {
    if (player.invulnTimer > 0) return false;
    if (player.hasShield) {
      player.hasShield = false;
      player.invulnTimer = 1.25;
      player.vy = Math.min(player.vy, -190);
      player.dashTimer = 0;
      hitStopTimer = 0.045;
      shakeMag = 6;
      SoundEngine.playCrumble();
      spawnParticles(player.x + player.w / 2, player.y + player.h / 2, 18, ['#2eb88a', '#b8ffe6', '#ffffff'], 45, 165, 130, 0.25, 0.55, 2);
      showToast('PERISAI PECAH!', 'KEBAL SESAAT');
      if (sourceObj) sourceObj.dead = true;
      return false;
    }
    triggerGameOver();
    return true;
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

    if (gameState === 'COUNTDOWN') {
      countdownTimer -= dt;
      if (countdownTimer <= 0) {
        countdownTimer = 0;
        gameState = 'PLAYING';
        if (tutorialActive) skipTutorialBtn.classList.remove('hidden');
      }
      return;
    }

    if (gameState !== 'PLAYING') {
      if (gameState === 'GAMEOVER' && gameOverCooldown > 0) {
        gameOverCooldown -= dt;
      }
      if (gameState !== 'PAUSED') {
        updateParticlesOnly(dt);
      }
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
    runDuration += dt;
    if (goldenAuraTimer > 0) goldenAuraTimer = Math.max(0, goldenAuraTimer - dt);
    if (toastTimer > 0) {
      toastTimer = Math.max(0, toastTimer - dt);
      if (toastTimer <= 0 && toastQueue.length > 0) {
        const next = toastQueue.shift();
        toastText = next.title;
        toastSub = next.sub;
        toastTimer = 2.2;
      }
    }
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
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

    // Tutorial progression (0-20m, first run only)
    if (tutorialActive) {
      if (heightMeters > 20) {
        finishTutorial();
      } else if (tutorialStep === 0 && moveInput !== 0) {
        tutorialMoveTime += dt;
        if (tutorialMoveTime >= 0.12) tutorialStep = 1;
      }
    }

    // Update Crumbly Bricks & Moving Ledges
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.kind === 'moving') {
        const prevX = s.x;
        s.x = s.baseX + Math.sin(globalTime * s.moveSpeed + s.movePhase) * s.moveAmp;
        s.dx = s.x - prevX;
        continue;
      }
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
        player.jumpCutEligible = true;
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
        player.jumpCutEligible = true;
        if (tutorialActive && tutorialStep === 1) {
          tutorialStep = 2;
        }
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
        player.jumpCutEligible = false;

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

    // Variable jump height (applies only to ground jump & wall-jump, not dash/combo/totem)
    if (Input.actionJustReleased && player.jumpCutEligible && player.vy < -120) {
      player.vy *= 0.5;
      player.jumpCutEligible = false;
    }
    if (player.vy >= 0 || player.dashTimer > 0) {
      player.jumpCutEligible = false;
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
    if (player.onGround && player.groundSolid && player.groundSolid.kind === 'moving') {
      player.x += player.groundSolid.dx;
    }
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
    let landedSolid = null;

    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.broken) continue;
      if (s.y > player.y + 40 || s.y + s.h < player.y - 40) continue;
      if (rectOverlap(player.x, player.y, player.w, player.h, s.x, s.y, s.w, s.h)) {
        if (player.vy > 0) {
          player.y = s.y - player.h;
          player.vy = 0;
          landed = true;
          landedSolid = s;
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
    player.groundSolid = landedSolid;
    player.wallDir = landed ? 0 : touchingWallDir;

    if (player.onGround || player.wallDir !== 0) {
      player.airDashes = player.maxAirDashes;
      if (combo > 0) {
        comboGraceTimer -= dt;
        if (comboGraceTimer <= 0) {
          combo = 0; // Reset combo streak after COMBO_GRACE contact duration
        }
      }
    } else {
      comboGraceTimer = COMBO_GRACE;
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
          if (tutorialActive && tutorialStep === 2) {
            finishTutorial();
          }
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
        // Apply Blessing (with caps & Shield totem)
        if (t.type === 'WIND') {
          player.blessings.wind += 1;
          if (player.maxAirDashes < MAX_AIR_DASHES) {
            player.maxAirDashes += 1;
            showToast('TOTEM ANGIN', '+1 TEBAS UDARA!');
          } else {
            bonusScore += 500;
            showToast('TOTEM ANGIN MAKS', '+500 SKOR BONUS!');
          }
        } else if (t.type === 'BLADE') {
          player.blessings.blade += 1;
          if (player.slashRadius < MAX_SLASH_RADIUS) {
            player.slashRadius = Math.min(MAX_SLASH_RADIUS, player.slashRadius + 8);
            showToast('TOTEM BILAH', 'TEBASAN LEBIH LUAS!');
          } else {
            bonusScore += 500;
            showToast('TOTEM BILAH MAKS', '+500 SKOR BONUS!');
          }
        } else if (t.type === 'MAGNET') {
          player.blessings.magnet += 1;
          if (player.magnetRange < MAX_MAGNET_RANGE) {
            player.magnetRange = Math.min(MAX_MAGNET_RANGE, player.magnetRange + 68);
            showToast('TOTEM MAGNET', 'MENARIK SERPIHAN EMAS!');
          } else {
            bonusScore += 500;
            showToast('TOTEM MAGNET MAKS', '+500 SKOR BONUS!');
          }
        } else {
          player.blessings.shield += 1;
          player.hasShield = true;
          showToast('TOTEM PERISAI', 'MENAHAN 1 SERANGAN!');
        }
        player.airDashes = player.maxAirDashes;
        player.jumpCutEligible = false;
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
            // Fire glowing energy orb toward player's current angle (scales with height)
            const gx = g.x + 8 + g.facing * 6;
            const gy = g.y + 7;
            const ang = Math.atan2(pCy - gy, pCx - gx);
            const spd = Math.min(120, 82 + (heightMeters / 1500) * 38);
            const doubleShot = heightMeters >= 800;
            const offsets = doubleShot ? [-0.14, 0.14] : [0];
            for (let oi = 0; oi < offsets.length; oi++) {
              const a = ang + offsets[oi];
              orbs.push({
                x: gx,
                y: gy,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                r: 5,
                owner: g,
                dead: false,
              });
            }
            g.shootCooldown = Math.max(1.85, 2.4 - (heightMeters / 2000) * 0.55);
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

    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      if (o.dead) {
        orbs.splice(i, 1);
        continue;
      }
      o.x += o.vx * dt;
      o.y += o.vy * dt;

      if (o.x < -12 || o.x > W + 12 || o.y < cameraY - 80 || o.y > cameraY + H + 80) {
        orbs.splice(i, 1);
        continue;
      }

      // Check slash deflect / destroy first — stuns owner or nearest gargoyle for 1.5s
      if (slashActive && Math.hypot(slashCx - o.x, slashCy - o.y) <= player.slashRadius + o.r + 3) {
        orbs.splice(i, 1);
        awardComboStrike(o.x, o.y, 75);
        spawnParticles(o.x, o.y, 12, ['#ff9642', '#ffd97d', '#ffffff'], 50, 140, 120, 0.2, 0.42, 2);

        let targetG = o.owner && !o.owner.dead ? o.owner : null;
        if (!targetG) {
          let bestDist = 240;
          for (let j = 0; j < gargoyles.length; j++) {
            const g = gargoyles[j];
            if (g.dead) continue;
            const d = Math.hypot(g.x + 8 - o.x, g.y + 8 - o.y);
            if (d < bestDist) {
              bestDist = d;
              targetG = g;
            }
          }
        }
        if (targetG) {
          targetG.stunTimer = 1.5;
          targetG.aimTimer = 0;
          spawnParticles(targetG.x + 8, targetG.y + 6, 10, ['#7af0ff', '#ffd97d', '#ffffff'], 35, 110, 90, 0.2, 0.45, 2);
        }
        continue;
      }

      // Hit player body (unless golden aura dash)
      if (circleRectOverlap(o.x, o.y, o.r - 1, player.x + 1, player.y + 1, player.w - 2, player.h - 2)) {
        if (goldenAuraTimer > 0 && player.dashTimer > 0) {
          orbs.splice(i, 1);
          awardComboStrike(o.x, o.y, 75);
        } else {
          orbs.splice(i, 1);
          if (handlePlayerHit()) return;
        }
      }
    }

    // 4b) Relic Bats (Biome 1+: 300m+)
    for (let i = bats.length - 1; i >= 0; i--) {
      const b = bats[i];
      if (b.dead) {
        bats.splice(i, 1);
        continue;
      }
      b.x += b.vx * dt;
      if (b.x <= WALL_W + 6) {
        b.x = WALL_W + 6;
        b.vx = Math.abs(b.vx);
      } else if (b.x + b.w >= W - WALL_W - 6) {
        b.x = W - WALL_W - 6 - b.w;
        b.vx = -Math.abs(b.vx);
      }
      b.y = b.baseY + Math.sin(globalTime * b.freq + b.phase) * b.ampY;

      if (slashActive && circleRectOverlap(slashCx, slashCy, player.slashRadius, b.x, b.y, b.w, b.h)) {
        bats.splice(i, 1);
        awardComboStrike(b.x + b.w / 2, b.y + b.h / 2, 60);
        spawnParticles(b.x + b.w / 2, b.y + b.h / 2, 12, ['#784e94', '#ff4726', '#ffd97d'], 40, 130, 160, 0.2, 0.45, 2);
        continue;
      }

      if (rectOverlap(player.x + 1, player.y + 1, player.w - 2, player.h - 2, b.x + 2, b.y + 2, b.w - 4, b.h - 3)) {
        if (goldenAuraTimer > 0 && player.dashTimer > 0) {
          bats.splice(i, 1);
          awardComboStrike(b.x + b.w / 2, b.y + b.h / 2, 60);
          spawnParticles(b.x + b.w / 2, b.y + b.h / 2, 12, ['#ffd97d', '#ffffff'], 40, 130, 160, 0.2, 0.45, 2);
        } else {
          if (handlePlayerHit(b)) return;
          bats.splice(i, 1);
        }
      }
    }

    // 4c) Falling Stones (Biome 1+: 300m+)
    for (let i = fallingStones.length - 1; i >= 0; i--) {
      const fs = fallingStones[i];
      if (fs.dead) {
        fallingStones.splice(i, 1);
        continue;
      }
      if (fs.state === 'idle') {
        if (fs.y > cameraY - 8 && fs.y < cameraY + H && player.y > fs.y) {
          fs.state = 'telegraph';
          fs.telegraphTimer = 0.8;
        }
      } else if (fs.state === 'telegraph') {
        fs.telegraphTimer -= dt;
        if (Math.random() < 0.45) {
          particles.push({
            x: fs.x + Math.random() * fs.w,
            y: fs.y + fs.h,
            vx: (Math.random() - 0.5) * 18,
            vy: 20 + Math.random() * 40,
            life: 0.25,
            maxLife: 0.25,
            color: '#9a968c',
            size: 1,
            grav: 160,
          });
        }
        if (fs.telegraphTimer <= 0) {
          fs.state = 'falling';
          fs.vy = 30;
        }
      } else if (fs.state === 'falling') {
        fs.vy = Math.min(260, fs.vy + 520 * dt);
        fs.y += fs.vy * dt;

        // Shatter on hitting solid ledges/floor or hazard
        let shattered = fs.y + fs.h >= hazardY;
        if (!shattered) {
          for (let j = 0; j < solids.length; j++) {
            const s = solids[j];
            if (s.broken || s.x === 0 || s.x >= W - WALL_W) continue;
            if (rectOverlap(fs.x, fs.y, fs.w, fs.h, s.x, s.y, s.w, s.h)) {
              shattered = true;
              break;
            }
          }
        }
        if (shattered) {
          SoundEngine.playCrumble();
          spawnParticles(fs.x + fs.w / 2, fs.y + fs.h / 2, 14, ['#636c82', '#3c4252', '#ff7b3b'], 35, 130, 220, 0.25, 0.5, 2);
          fallingStones.splice(i, 1);
          continue;
        }

        if (rectOverlap(player.x + 1, player.y + 1, player.w - 2, player.h - 2, fs.x + 2, fs.y + 2, fs.w - 4, fs.h - 3)) {
          if (goldenAuraTimer > 0 && player.dashTimer > 0) {
            SoundEngine.playCrumble();
            spawnParticles(fs.x + fs.w / 2, fs.y + fs.h / 2, 14, ['#ffd97d', '#636c82'], 40, 140, 200, 0.25, 0.5, 2);
            fallingStones.splice(i, 1);
            bonusScore += 80;
            continue;
          }
          if (handlePlayerHit(fs)) return;
          fallingStones.splice(i, 1);
          continue;
        }
      }
    }

    // 4d) Mini-Boss: Penjaga Altar (every 500m, ~12s encounter while hazard keeps rising)
    if (!miniBoss && heightMeters >= nextMiniBossMeter) {
      miniBoss = {
        x: W / 2 - 11,
        y: cameraY + 52,
        w: 22,
        h: 20,
        hp: 3,
        maxHp: 3,
        timer: 12.0,
        maxTimer: 12.0,
        shootTimer: 1.5,
        aimTimer: 0,
        pattern: 0,
      };
      nextMiniBossMeter += 500;
      showToast('PENJAGA ALTAR!', 'BERTAHAN ATAU TEBAS!');
    }
    if (miniBoss) {
      miniBoss.timer -= dt;
      miniBoss.x = W / 2 - 11 + Math.sin(globalTime * 1.4) * 68;
      miniBoss.y = cameraY + 52 + Math.cos(globalTime * 2.3) * 8;

      if (slashActive && circleRectOverlap(slashCx, slashCy, player.slashRadius, miniBoss.x, miniBoss.y, miniBoss.w, miniBoss.h)) {
        if (!miniBoss.hitCooldown || miniBoss.hitCooldown <= 0) {
          miniBoss.hp -= 1;
          miniBoss.hitCooldown = 0.28;
          awardComboStrike(miniBoss.x + 11, miniBoss.y + 10, 120);
          spawnParticles(miniBoss.x + 11, miniBoss.y + 10, 14, ['#ffd97d', '#ff4726', '#ffffff'], 45, 160, 140, 0.2, 0.5, 2);
        }
      }
      if (miniBoss.hitCooldown > 0) miniBoss.hitCooldown -= dt;

      if (miniBoss.aimTimer > 0) {
        miniBoss.aimTimer -= dt;
        if (miniBoss.aimTimer <= 0) {
          const bx = miniBoss.x + 11;
          const by = miniBoss.y + 14;
          const ang = Math.atan2(pCy - by, pCx - bx);
          const spd = Math.min(115, 86 + (heightMeters / 1500) * 24);
          const spread = miniBoss.pattern % 2 === 0 ? [-0.26, 0, 0.26] : [-0.4, -0.13, 0.13, 0.4];
          for (let si = 0; si < spread.length; si++) {
            const a = ang + spread[si];
            orbs.push({
              x: bx,
              y: by,
              vx: Math.cos(a) * spd,
              vy: Math.sin(a) * spd,
              r: 5,
              owner: null,
              dead: false,
            });
          }
          miniBoss.pattern += 1;
          miniBoss.shootTimer = 1.85;
        }
      } else {
        miniBoss.shootTimer -= dt;
        if (miniBoss.shootTimer <= 0) {
          miniBoss.aimTimer = 0.55;
        }
      }

      if (miniBoss.hp <= 0 || miniBoss.timer <= 0) {
        const defeated = miniBoss.hp <= 0;
        const reward = defeated ? 1000 : 600;
        bonusScore += reward;
        showToast(defeated ? 'PENJAGA KALAH!' : 'PENJAGA MUNDUR!', `+${reward} SKOR BONUS!`);
        SoundEngine.playTotem();
        spawnParticles(miniBoss.x + 11, miniBoss.y + 10, 22, ['#ffd97d', '#e0a952', '#ffffff'], 50, 180, 120, 0.3, 0.7, 2);
        miniBoss = null;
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
          if (handlePlayerHit()) return;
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

    // Biome Transition Toast
    const curBiome = getBiome(heightMeters);
    if (curBiome.id !== lastBiomeId) {
      lastBiomeId = curBiome.id;
      showToast('MEMASUKI', curBiome.name);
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
      orbs = orbs.filter((o) => !o.dead && o.y < pruneY && o.y > cameraY - 120);
      bats = bats.filter((b) => !b.dead && b.y < pruneY);
      fallingStones = fallingStones.filter((fs) => !fs.dead && fs.y < pruneY);
      shards = shards.filter((s) => !s.dead && s.y < pruneY);
      totems = totems.filter((t) => !t.dead && t.y < pruneY);
      bgTorches = bgTorches.filter((t) => t.y < pruneY);
      bgVines = bgVines.filter((v) => v.y < pruneY);
    }

    // 7) Rising Quicksand / Ancient Energy Threat (keeps rising past 72 px/s -> ~96 px/s at 1500m)
    const riseStarted = heightMeters >= 8 || player.y < START_FLOOR_Y - 110;
    if (riseStarted) {
      const baseRise = 22 + Math.min(heightMeters, 770) * 0.065;
      const extraRise = heightMeters > 770
        ? Math.min(48, (heightMeters - 770) * 0.031 + Math.sqrt(heightMeters - 770) * 0.05)
        : 0;
      const riseSpeed = baseRise + extraRise;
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

    // 8) Biome 3 Storm Lightning & Column Hazard (600m+)
    if (heightMeters >= 600) {
      if (lightningAlpha > 0) {
        lightningAlpha = Math.max(0, lightningAlpha - dt * (settings.lightning ? 2.8 : 1.4));
      }
      nextLightningTimer -= dt;
      if (nextLightningTimer <= 0) {
        lightningAlpha = settings.lightning ? 0.65 : 0.18;
        nextLightningTimer = settings.lightning
          ? 4.2 + Math.random() * 5.0
          : 7.5 + Math.random() * 6.0;
        SoundEngine.playThunder();
      }

      // Column lightning hazard (0.9s clear column marker -> 0.22s lethal strike)
      // Passable: 26px column with 0.9s telegraph lets player move up to 139px horizontally.
      nextLightningHazardTimer -= dt;
      if (nextLightningHazardTimer <= 0 && lightningStrikes.length === 0) {
        const colW = 26;
        const minX = WALL_W + 8;
        const maxX = W - WALL_W - 8 - colW;
        const targetX = Math.max(minX, Math.min(maxX, Math.round(player.x + player.w / 2 - colW / 2 + (Math.random() - 0.5) * 28)));
        lightningStrikes.push({
          x: targetX,
          w: colW,
          warnTimer: 0.9,
          activeTimer: 0.22,
          state: 'warn',
        });
        nextLightningHazardTimer = Math.max(2.6, 4.6 - getDifficulty(heightMeters) * 1.4);
      }
    } else {
      lightningAlpha = 0;
      lightningStrikes.length = 0;
    }

    for (let i = lightningStrikes.length - 1; i >= 0; i--) {
      const ls = lightningStrikes[i];
      if (ls.state === 'warn') {
        ls.warnTimer -= dt;
        if (ls.warnTimer <= 0) {
          ls.state = 'strike';
          SoundEngine.playThunder();
          lightningAlpha = Math.max(lightningAlpha, settings.lightning ? 0.72 : 0.20);
          shakeMag = Math.max(shakeMag, 4);
        }
      } else {
        ls.activeTimer -= dt;
        if (player.x + player.w - 2 > ls.x + 3 && player.x + 2 < ls.x + ls.w - 3) {
          if (!(goldenAuraTimer > 0 && player.dashTimer > 0)) {
            if (handlePlayerHit()) return;
          }
        }
        if (ls.activeTimer <= 0) {
          lightningStrikes.splice(i, 1);
        }
      }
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
    const titleViewY = (START_FLOOR_Y - DEBUG_START_M * PX_PER_METER) - H + 56;
    const viewY = gameState === 'TITLE' ? titleViewY : cameraY;
    const biome = getBiome(heightMeters);

    ctx.save();
    // Apply subtle screen shake
    if (settings.shake && shakeMag > 0.2) {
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
      const maxAlpha = settings.lightning ? lightningAlpha : Math.min(0.22, lightningAlpha);
      ctx.fillStyle = `rgba(210, 225, 255, ${maxAlpha * 0.36})`;
      ctx.fillRect(0, 0, W, H);
      if (settings.lightning && lightningAlpha > 0.45) {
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
      ctx.fillStyle = s.kind === 'crumbly' ? '#b89476' : s.kind === 'moving' ? '#7af0ff' : biome.rimColor;
      if (s.rimLeft) ctx.fillRect(sx, sy, 2, s.h);
      if (s.rimRight) ctx.fillRect(sx + s.w - 2, sy, 2, s.h);
      if (s.rimTop) ctx.fillRect(sx, sy, s.w, 2);
      if (s.kind === 'moving') {
        ctx.fillStyle = '#e0a952';
        ctx.fillRect(sx + 4, sy + s.h - 3, 4, 2);
        ctx.fillRect(sx + s.w - 8, sy + s.h - 3, 4, 2);
      }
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
      const glowColor = t.type === 'WIND'
        ? 'rgba(100, 245, 255, 0.28)'
        : t.type === 'BLADE'
          ? 'rgba(255, 200, 90, 0.28)'
          : t.type === 'MAGNET'
            ? 'rgba(180, 120, 255, 0.28)'
            : 'rgba(46, 210, 150, 0.30)';
      const grad = ctx.createRadialGradient(t.x + 8, sy + 10, 2, t.x + 8, sy + 10, 22);
      grad.addColorStop(0, glowColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(t.x - 14, sy - 12, 44, 44);
      ctx.restore();

      if (t.fadeOut <= 0) {
        const label = t.type === 'WIND' ? 'ANGIN' : t.type === 'BLADE' ? 'BILAH' : t.type === 'MAGNET' ? 'MAGNET' : 'PERISAI';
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

      if (g.stunTimer > 0) {
        const sxOff = Math.round(Math.sin(globalTime * 22 + i) * 4);
        ctx.fillStyle = '#7af0ff';
        ctx.fillRect(Math.round(g.x + 7 + sxOff), gy - 4, 2, 2);
        ctx.fillStyle = '#ffd97d';
        ctx.fillRect(Math.round(g.x + 7 - sxOff), gy - 6, 2, 2);
      }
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

    // 7b) Relic Bats
    for (let i = 0; i < bats.length; i++) {
      const b = bats[i];
      if (b.dead) continue;
      const by = Math.round(b.y - viewY);
      if (by < -20 || by > H + 20) continue;
      const bSprite = Math.floor(globalTime * 10 + i) % 2 === 0 ? SPRITES.bat0 : SPRITES.bat1;
      ctx.drawImage(bSprite, Math.round(b.x), by);
    }

    // 7c) Falling Stones & Telegraph
    for (let i = 0; i < fallingStones.length; i++) {
      const fs = fallingStones[i];
      if (fs.dead) continue;
      const fsy = Math.round(fs.y - viewY);
      if (fsy < -40 || fsy > H + 40) continue;
      const shakeX = fs.state === 'telegraph' ? Math.round(Math.sin(globalTime * 60) * 1.8) : 0;
      if (fs.state === 'telegraph') {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 110, 60, 0.14)';
        ctx.fillRect(Math.round(fs.x), fsy + fs.h, fs.w, H - (fsy + fs.h));
        ctx.restore();
        drawPixelText(ctx, '!', fs.x + fs.w / 2, fsy - 9, 1, '#ff7b3b', 'center', '#0d0e12');
      }
      ctx.drawImage(SPRITES.fallingStone, Math.round(fs.x + shakeX), fsy);
    }

    // 7d) Mini-Boss: Penjaga Altar
    if (miniBoss) {
      const my = Math.round(miniBoss.y - viewY);
      const mx = Math.round(miniBoss.x);
      if (miniBoss.aimTimer > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createRadialGradient(mx + 11, my + 12, 2, mx + 11, my + 12, 22);
        grad.addColorStop(0, 'rgba(255, 80, 50, 0.45)');
        grad.addColorStop(1, 'rgba(255, 80, 50, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(mx - 11, my - 10, 44, 44);
        ctx.restore();
      }
      ctx.drawImage(SPRITES.altarBoss, mx, my);
    }

    // 7e) Biome 2 Lightning Column Hazard (always clearly visible without full-screen strobe)
    for (let i = 0; i < lightningStrikes.length; i++) {
      const ls = lightningStrikes[i];
      if (ls.state === 'warn') {
        const pulse = 0.12 + 0.10 * Math.sin(globalTime * 22);
        ctx.fillStyle = `rgba(122, 240, 255, ${pulse})`;
        ctx.fillRect(ls.x, 0, ls.w, H);
        ctx.save();
        ctx.strokeStyle = 'rgba(156, 242, 255, 0.85)';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(ls.x, 0);
        ctx.lineTo(ls.x, H);
        ctx.moveTo(ls.x + ls.w, 0);
        ctx.lineTo(ls.x + ls.w, H);
        ctx.stroke();
        ctx.restore();
        drawPixelText(ctx, '!', ls.x + ls.w / 2, 34, 2, '#ffd97d', 'center', '#0d0e12');
      } else {
        ctx.fillStyle = 'rgba(180, 248, 255, 0.65)';
        ctx.fillRect(ls.x + 2, 0, ls.w - 4, H);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ls.x + Math.floor(ls.w / 2) - 3, 0, 6, H);
      }
    }

    const inRunView = gameState === 'PLAYING' || gameState === 'PAUSED' || gameState === 'COUNTDOWN';

    // 8) Player & Afterimages (when in run)
    if (inRunView) {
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

      if (player.invulnTimer <= 0 || Math.floor(globalTime * 20) % 2 === 0) {
        ctx.drawImage(pSprite, px, py);
      }
      if (player.hasShield) {
        ctx.strokeStyle = 'rgba(46, 210, 150, 0.78)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px - 1, py - 1, 14, 16);
      }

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
    if (inRunView) {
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
    } else if (inRunView) {
      renderPlayingHud(biome);
      if (gameState === 'COUNTDOWN') {
        const countNum = Math.max(1, Math.ceil(countdownTimer));
        ctx.fillStyle = 'rgba(13, 14, 18, 0.72)';
        ctx.fillRect(W / 2 - 28, H / 2 - 30, 56, 54);
        ctx.strokeStyle = '#ffd97d';
        ctx.lineWidth = 2;
        ctx.strokeRect(W / 2 - 28, H / 2 - 30, 56, 54);
        drawPixelText(ctx, String(countNum), W / 2, H / 2 - 17, 4, '#ffd97d', 'center', '#0d0e12');
      }
    }

    if (DEBUG_OVERLAY) {
      renderDebugOverlay();
    }

    ctx.restore();
  }

  function renderDebugOverlay() {
    const totalEntities = solids.length + spikes.length + lanterns.length + gargoyles.length + orbs.length + shards.length + totems.length;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(W - 116, 44, 110, 38);
    drawPixelText(ctx, `FPS:${Math.round(debugFps)}`, W - 112, 48, 1, '#8ff7ff', 'left');
    drawPixelText(ctx, `DIF:${getDifficulty(heightMeters).toFixed(2)}`, W - 112, 58, 1, '#ffd97d', 'left');
    drawPixelText(ctx, `ENT:${totalEntities} P:${particles.length}`, W - 112, 68, 1, '#f2ead9', 'left');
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
      drawPixelText(ctx, `REKOR ${bestHeight}m / ${bestScore}`, W / 2, 162, 1, '#e0a952', 'center', '#0d0e12');
    } else {
      drawPixelText(ctx, 'PEMANJAT TEBAS-DINDING', W / 2, 162, 1, '#9a968c', 'center', '#0d0e12');
    }
  }

  function renderPlayingHud(biome) {
    // Top-left height & score
    drawPixelText(ctx, `${heightMeters}m`, 10, 10, 2, '#ffd97d', 'left', '#0d0e12');
    drawPixelText(ctx, `SKOR ${Math.floor(score + bonusScore)}`, 10, 28, 1, '#f2ead9', 'left', '#0d0e12');

    // Biome name subtle indicator
    drawPixelText(ctx, biome.name, 10, 39, 1, biome.accent, 'left', '#0d0e12');

    // Air-dash charge pips + Shield icon
    for (let i = 0; i < player.maxAirDashes; i++) {
      const filled = i < player.airDashes;
      const px = 10 + i * 11;
      const py = 50;
      ctx.fillStyle = '#0d0e12';
      ctx.fillRect(px, py, 8, 8);
      ctx.fillStyle = filled ? (goldenAuraTimer > 0 ? '#ffd97d' : '#7af0ff') : '#2e3440';
      ctx.fillRect(px + 1, py + 1, 6, 6);
    }
    if (player.hasShield) {
      const sx = 10 + player.maxAirDashes * 11 + 3;
      const sy = 49;
      ctx.fillStyle = '#0d0e12';
      ctx.fillRect(sx, sy, 9, 10);
      ctx.fillStyle = '#2eb88a';
      ctx.fillRect(sx + 1, sy + 1, 7, 6);
      ctx.fillRect(sx + 2, sy + 7, 5, 2);
      ctx.fillStyle = '#b8ffe6';
      ctx.fillRect(sx + 3, sy + 2, 3, 4);
    }

    // Mini-boss bar
    if (miniBoss) {
      const bw = 96;
      const bx = W / 2 - bw / 2;
      drawPixelText(ctx, 'PENJAGA ALTAR', W / 2, 10, 1, '#ff7b3b', 'center', '#0d0e12');
      ctx.fillStyle = '#14171f';
      ctx.fillRect(bx, 20, bw, 6);
      ctx.fillStyle = '#ff4726';
      ctx.fillRect(bx + 1, 21, Math.round((bw - 2) * (miniBoss.hp / miniBoss.maxHp)), 4);
    }

    // Active Combo / Relic Fever Display
    if (combo >= 2 || goldenAuraTimer > 0) {
      const cx = W / 2;
      const cy = 58;
      if (goldenAuraTimer > 0) {
        const pulseColor = Math.floor(globalTime * 16) % 2 === 0 ? '#ffd97d' : '#ffffff';
        drawPixelText(ctx, `MEMBARA x${Math.max(8, combo)}`, cx, cy, 2, pulseColor, 'center', '#4a1808');
        // Golden Aura duration bar
        const barW = 72;
        const fillW = Math.round((goldenAuraTimer / 8.0) * barW);
        ctx.fillStyle = '#1b130a';
        ctx.fillRect(cx - barW / 2, cy + 17, barW, 4);
        ctx.fillStyle = '#ffd97d';
        ctx.fillRect(cx - barW / 2, cy + 17, fillW, 4);
      } else {
        drawPixelText(ctx, `KOMBO x${combo}`, cx, cy, 2, '#7af0ff', 'center', '#0d0e12');
      }
    }

    // Contextual first-run tutorial near player (0-20m)
    if (tutorialActive && heightMeters <= 20 && gameState === 'PLAYING') {
      const touch = isTouchDevice();
      let line1 = '';
      let line2 = '';
      if (tutorialStep === 0) {
        line1 = touch ? 'TEKAN < / > UNTUK GERAK' : 'A/D ATAU PANAH: GERAK';
        line2 = 'COBA JALAN KIRI/KANAN';
      } else if (tutorialStep === 1) {
        line1 = touch ? 'TEMPEL DINDING + TEBAS' : 'TEMPEL DINDING + SPASI';
        line2 = 'UNTUK LOMPAT DINDING';
      } else {
        line1 = 'TEBAS LENTERA DI UDARA';
        line2 = '= KOMBO & PANTULAN!';
      }
      const pyScreen = Math.round(player.y - cameraY);
      const boxY = Math.max(78, Math.min(H - 115, pyScreen - 42));
      ctx.fillStyle = 'rgba(13, 14, 18, 0.86)';
      ctx.fillRect(18, boxY, W - 36, 28);
      ctx.strokeStyle = '#7af0ff';
      ctx.lineWidth = 1;
      ctx.strokeRect(18, boxY, W - 36, 28);
      drawPixelText(ctx, line1, W / 2, boxY + 5, 1, '#ffd97d', 'center', '#000');
      drawPixelText(ctx, line2, W / 2, boxY + 16, 1, '#f2ead9', 'center', '#000');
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
  function pauseGame() {
    if (gameState !== 'PLAYING' && gameState !== 'COUNTDOWN') return;
    gameState = 'PAUSED';
    Input.reset();
    SoundEngine.syncMusicMix('PAUSED');
    SoundEngine.suspend();
    touchControlsEl.classList.add('gameplay-hidden');
    skipTutorialBtn.classList.add('hidden');
    pauseOverlay.classList.remove('hidden');
  }

  function resumeGame() {
    if (gameState !== 'PAUSED') return;
    Input.reset();
    SoundEngine.unlock();
    SoundEngine.resume();
    pauseOverlay.classList.add('hidden');
    settingsOverlay.classList.add('hidden');
    countdownTimer = 3.0;
    gameState = 'COUNTDOWN';
    SoundEngine.syncMusicMix('COUNTDOWN');
    touchControlsEl.classList.remove('gameplay-hidden');
  }

  function returnToMenu() {
    Input.reset();
    SoundEngine.resume();
    pauseOverlay.classList.add('hidden');
    settingsOverlay.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
    pauseBtn.classList.add('hidden');
    skipTutorialBtn.classList.add('hidden');
    touchControlsEl.classList.add('gameplay-hidden');
    setupInitialWorld();
    gameState = 'TITLE';
    SoundEngine.syncMusicMix('TITLE');
    titleOverlay.classList.remove('hidden');
  }

  function openSettings(from) {
    settingsReturnTo = from;
    syncSettingsUI();
    if (from === 'TITLE') titleOverlay.classList.add('hidden');
    if (from === 'PAUSED') pauseOverlay.classList.add('hidden');
    settingsOverlay.classList.remove('hidden');
  }

  function closeSettings() {
    settingsOverlay.classList.add('hidden');
    if (settingsReturnTo === 'TITLE') {
      titleOverlay.classList.remove('hidden');
    } else if (settingsReturnTo === 'PAUSED') {
      pauseOverlay.classList.remove('hidden');
    }
  }

  function startGame(withFullscreen = true) {
    SoundEngine.unlock();
    SoundEngine.resume();
    if (withFullscreen) enterFullscreenAndLock();
    Input.reset();
    setupInitialWorld();
    gameState = 'PLAYING';
    titleOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    settingsOverlay.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
    pauseBtn.classList.remove('hidden');
    if (tutorialActive) skipTutorialBtn.classList.remove('hidden');
    touchControlsEl.classList.remove('gameplay-hidden');
  }

  skipTutorialBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    finishTutorial();
  });

  function restartGame(withFullscreen = false) {
    startGame(withFullscreen);
  }

  startBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    startGame(true);
  });

  titleSettingsBtn.addEventListener('click', () => openSettings('TITLE'));
  pauseBtn.addEventListener('click', () => {
    if (gameState === 'PLAYING' || gameState === 'COUNTDOWN') pauseGame();
    else if (gameState === 'PAUSED') resumeGame();
  });
  resumeBtn.addEventListener('click', resumeGame);
  pauseRestartBtn.addEventListener('click', () => restartGame(false));
  pauseSettingsBtn.addEventListener('click', () => openSettings('PAUSED'));
  pauseMenuBtn.addEventListener('click', returnToMenu);
  settingsBackBtn.addEventListener('click', closeSettings);

  optMusicBtn.addEventListener('click', () => {
    settings.music = !settings.music;
    saveSettings();
    syncSettingsUI();
    SoundEngine.syncMusicMix();
  });
  optSfxBtn.addEventListener('click', () => {
    settings.sfx = !settings.sfx;
    saveSettings();
    syncSettingsUI();
  });
  optShakeBtn.addEventListener('click', () => {
    settings.shake = !settings.shake;
    saveSettings();
    syncSettingsUI();
  });
  optLightningBtn.addEventListener('click', () => {
    settings.lightning = !settings.lightning;
    saveSettings();
    syncSettingsUI();
  });

  retryBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (gameOverCooldown <= 0) restartGame(false);
  });
  fullscreenBtn.addEventListener('click', toggleFullscreen);
  muteBtn.addEventListener('click', () => {
    SoundEngine.unlock();
    SoundEngine.setMuted(!SoundEngine.muted);
  });

  // Initialize systems
  syncSettingsUI();
  SoundEngine.setMuted(SoundEngine.muted);
  initSprites();
  initAmbientDust();
  setupInitialWorld();
  touchControlsEl.classList.add('gameplay-hidden');

  let lastTime = performance.now();
  let accumulator = 0;

  function frame(now) {
    const rawElapsed = (now - lastTime) / 1000;
    const elapsed = Math.min(0.1, rawElapsed);
    lastTime = now;
    accumulator += elapsed;

    debugFrameCount += 1;
    debugFpsTimer += rawElapsed;
    if (debugFpsTimer >= 0.4) {
      debugFps = debugFrameCount / debugFpsTimer;
      debugFrameCount = 0;
      debugFpsTimer = 0;
    }

    while (accumulator >= FIXED_DT) {
      updateWorld(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    SoundEngine.updateMusic(elapsed, getBiome(heightMeters).id, gameState);
    render();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
