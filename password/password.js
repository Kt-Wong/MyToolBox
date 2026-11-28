/* ============================================================
   Password Studio — 随机密码生成器
   纯前端 · Web Crypto · 无依赖
   ============================================================ */

(() => {
  'use strict';

  /* 填入仓库地址后，页头会显示 GitHub 链接 */
  const GITHUB_URL = '';

  const STORAGE = {
    theme: 'cronstudio.theme',       // 与 Cron 工具共用，保持两页主题一致
    settings: 'passwordstudio.settings',
  };

  const MIN_LENGTH = 4;
  const MAX_LENGTH = 64;

  const POOLS = {
    lower: 'abcdefghijklmnopqrstuvwxyz',
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    digits: '0123456789',
    symbols: '!@#$%^&*()-_=+[]{};:,.?/',
  };

  const AMBIGUOUS_RE = /[0O1lI]/g;

  const DEFAULTS = {
    length: 16,
    sets: { lower: true, upper: true, digits: true, symbols: true },
    excludeAmbiguous: false,
  };

  const PRESETS = {
    strong: {
      length: 20,
      sets: { lower: true, upper: true, digits: true, symbols: true },
      excludeAmbiguous: false,
    },
    easy: {
      length: 16,
      sets: { lower: true, upper: true, digits: true, symbols: false },
      excludeAmbiguous: true,
    },
    pin: {
      length: 6,
      sets: { lower: false, upper: false, digits: true, symbols: false },
      excludeAmbiguous: false,
    },
    letters: {
      length: 12,
      sets: { lower: true, upper: true, digits: false, symbols: false },
      excludeAmbiguous: true,
    },
  };

  const state = {
    length: DEFAULTS.length,
    sets: { ...DEFAULTS.sets },
    excludeAmbiguous: DEFAULTS.excludeAmbiguous,
    masked: false,
    current: '',
    history: [],
  };

  const $ = (id) => document.getElementById(id);

  const els = {
    pwBox: $('pwBox'),
    password: $('password'),
    pwCount: $('pwCount'),
    visibilityBtn: $('visibilityBtn'),
    copyBtn: $('copyBtn'),
    generateBtn: $('generateBtn'),
    strengthCard: $('strengthCard'),
    strengthWord: $('strengthWord'),
    strengthBits: $('strengthBits'),
    crackTime: $('crackTime'),
    strengthBar: $('strengthBar'),
    lengthRange: $('lengthRange'),
    lengthValue: $('lengthValue'),
    chkLower: $('chkLower'),
    chkUpper: $('chkUpper'),
    chkDigits: $('chkDigits'),
    chkSymbols: $('chkSymbols'),
    chkAmbiguous: $('chkAmbiguous'),
    historyList: $('historyList'),
    clearHistory: $('clearHistory'),
    pwStatus: $('pwStatus'),
    toast: $('toast'),
    themeToggle: $('themeToggle'),
    githubLink: $('githubLink'),
  };

  const cryptoApi = window.crypto || window.msCrypto;
  const canUseCrypto = !!(cryptoApi && typeof cryptoApi.getRandomValues === 'function');

  /* ------------------------------------------------------------
     基础工具
     ------------------------------------------------------------ */

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const pad2 = (n) => String(n).padStart(2, '0');

  function storeGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function storeSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (err) {
      /* 隐私模式或存储被禁用时静默失败 */
    }
  }

  let toastTimer = 0;
  function toast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.hidden = false;
    requestAnimationFrame(() => els.toast.classList.add('is-show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('is-show');
      setTimeout(() => { els.toast.hidden = true; }, 220);
    }, 2200);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch (err2) {
        return false;
      }
    }
  }

  /* ------------------------------------------------------------
     主题
     ------------------------------------------------------------ */

  function currentTheme() {
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function initTheme() {
    const saved = storeGet(STORAGE.theme);
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.dataset.theme = saved;
    } else {
      document.documentElement.dataset.theme =
        window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }

    els.themeToggle?.addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      storeSet(STORAGE.theme, next);
    });
  }

  /* ------------------------------------------------------------
     安全随机数
     ------------------------------------------------------------ */

  function randomInt(max) {
    const buffer = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    let value;
    do {
      cryptoApi.getRandomValues(buffer);
      value = buffer[0];
    } while (value >= limit);
    return value % max;
  }

  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = randomInt(i + 1);
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }

  function activePools() {
    return Object.keys(POOLS)
      .filter((key) => state.sets[key])
      .map((key) => {
        const pool = POOLS[key];
        return state.excludeAmbiguous ? pool.replace(AMBIGUOUS_RE, '') : pool;
      })
      .filter(Boolean);
  }

  function poolSize() {
    return activePools().reduce((total, pool) => total + pool.length, 0);
  }

  function selectedSetCount() {
    return Object.values(state.sets).filter(Boolean).length;
  }

  /* ------------------------------------------------------------
     强度评估
     ------------------------------------------------------------ */

  function strengthFor(length, size) {
    const bits = length > 0 && size > 0 ? length * Math.log2(size) : 0;
    let level = 1;
    let label = '弱';
    if (bits >= 80) {
      level = 4;
      label = '极强';
    } else if (bits >= 60) {
      level = 3;
      label = '强';
    } else if (bits >= 40) {
      level = 2;
      label = '一般';
    }
    return { bits, level, label };
  }

  function crackTimeText(bits) {
    if (!Number.isFinite(bits) || bits <= 0) return '—';

    const seconds = Math.pow(2, bits - 1) / 1e10;
    if (!Number.isFinite(seconds)) return '极长时间';

    if (seconds < 1) return '不到 1 秒';
    if (seconds < 60) return `${Math.round(seconds)} 秒`;
    if (seconds < 3600) return `${Math.round(seconds / 60)} 分钟`;
    if (seconds < 86400) return `${Math.round(seconds / 3600)} 小时`;
    if (seconds < 31557600) return `${Math.round(seconds / 86400)} 天`;

    const years = seconds / 31557600;
    if (years < 1e4) return `${Math.round(years).toLocaleString('zh-CN')} 年`;
    if (years < 1e8) return `${(years / 1e4).toFixed(1)} 万年`;
    if (years < 1e12) return `${(years / 1e8).toFixed(1)} 亿年`;
    if (years < 1e16) return `${(years / 1e12).toFixed(1)} 万亿年`;
    return '远超宇宙年龄';
  }

  /* ------------------------------------------------------------
     渲染
     ------------------------------------------------------------ */

  function charClass(ch) {
    if (/[a-z]/.test(ch)) return 'ch-letter';
    if (/[A-Z]/.test(ch)) return 'ch-upper';
    if (/[0-9]/.test(ch)) return 'ch-digit';
    return 'ch-symbol';
  }

  function renderPassword() {
    const chars = [...state.current];
    els.password.replaceChildren();

    if (!chars.length) {
      els.password.textContent = '点击「刷新密码」生成';
      els.pwCount.textContent = '0 位';
      return;
    }

    chars.forEach((ch) => {
      const span = document.createElement('span');
      span.className = state.masked ? 'ch-mask' : charClass(ch);
      span.textContent = state.masked ? '•' : ch;
      els.password.appendChild(span);
    });

    els.pwCount.textContent = `${chars.length} 位`;
    els.pwBox.classList.toggle('is-masked', state.masked);
    els.visibilityBtn.setAttribute('aria-pressed', String(state.masked));
    els.visibilityBtn.setAttribute('aria-label', state.masked ? '显示密码' : '隐藏密码');
    els.visibilityBtn.title = state.masked ? '显示密码' : '隐藏密码';
    els.password.setAttribute('aria-label', state.masked ? '密码已隐藏' : '生成的密码');
  }

  function renderStrength() {
    const size = poolSize();
    const result = strengthFor(state.current.length, size);

    els.strengthWord.textContent = result.label;
    els.strengthBits.textContent = String(Math.round(result.bits));
    els.crackTime.textContent = crackTimeText(result.bits);

    els.strengthCard.dataset.level = String(result.level);
    els.strengthBar.dataset.level = String(result.level);
    els.strengthBar.setAttribute('aria-valuenow', String(Math.min(100, Math.round(result.bits))));
    els.strengthBar.setAttribute('aria-valuetext', `强度${result.label}，约 ${Math.round(result.bits)} bit`);
  }

  function formatTime(date) {
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }

  const COPY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';

  function renderHistory() {
    els.historyList.replaceChildren();
    els.clearHistory.disabled = state.history.length === 0;

    if (!state.history.length) {
      const li = document.createElement('li');
      li.className = 'history-empty';
      li.textContent = '还没有记录，生成后会显示最近 5 条。';
      els.historyList.appendChild(li);
      return;
    }

    state.history.forEach((item, index) => {
      const li = document.createElement('li');
      li.className = 'history-item';

      const time = document.createElement('span');
      time.className = 'history-time';
      time.textContent = formatTime(item.time);

      const code = document.createElement('code');
      code.className = 'history-pw';
      code.textContent = state.masked ? '•'.repeat(item.password.length) : item.password;

      const badge = document.createElement('span');
      badge.className = `history-badge s-${item.level}`;
      badge.textContent = item.label;

      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'icon-btn small history-copy';
      copy.dataset.index = String(index);
      copy.setAttribute('aria-label', `复制第 ${index + 1} 条密码`);
      copy.title = '复制';
      copy.innerHTML = COPY_ICON;

      li.append(time, code, badge, copy);
      els.historyList.appendChild(li);
    });
  }

  function announce() {
    const result = strengthFor(state.current.length, poolSize());
    els.pwStatus.textContent = '';
    requestAnimationFrame(() => {
      els.pwStatus.textContent = `已生成 ${state.current.length} 位密码，强度${result.label}`;
    });
  }

  /* ------------------------------------------------------------
     生成
     ------------------------------------------------------------ */

  function addHistory(password) {
    const result = strengthFor(password.length, poolSize());
    const entry = {
      password,
      bits: Math.round(result.bits),
      level: result.level,
      label: result.label,
      time: new Date(),
    };
    state.history = [entry, ...state.history.filter((item) => item.password !== password)].slice(0, 5);
    renderHistory();
  }

  function generate(addToHistory = true) {
    if (!canUseCrypto) {
      els.password.textContent = '当前浏览器不支持安全随机数';
      toast('当前浏览器不支持 Web Crypto，无法安全生成密码');
      return null;
    }

    const pools = activePools();
    if (!pools.length) {
      toast('请至少选择一组字符');
      return null;
    }

    const length = clamp(Math.round(state.length), MIN_LENGTH, MAX_LENGTH);
    const chars = [];

    pools.forEach((pool) => {
      chars.push(pool[randomInt(pool.length)]);
    });

    const all = pools.join('');
    while (chars.length < length) {
      chars.push(all[randomInt(all.length)]);
    }

    shuffle(chars);
    state.current = chars.slice(0, length).join('');

    renderPassword();
    renderStrength();
    if (addToHistory) addHistory(state.current);
    announce();
    return state.current;
  }

  /* ------------------------------------------------------------
     设置
     ------------------------------------------------------------ */

  function updateRangeFill() {
    const pct = ((state.length - MIN_LENGTH) / (MAX_LENGTH - MIN_LENGTH)) * 100;
    els.lengthRange.style.setProperty('--fill', `${pct}%`);
  }

  function syncControls() {
    els.lengthRange.value = String(state.length);
    els.lengthValue.textContent = String(state.length);
    els.chkLower.checked = state.sets.lower;
    els.chkUpper.checked = state.sets.upper;
    els.chkDigits.checked = state.sets.digits;
    els.chkSymbols.checked = state.sets.symbols;
    els.chkAmbiguous.checked = state.excludeAmbiguous;
    updateRangeFill();
  }

  function saveSettings() {
    storeSet(STORAGE.settings, JSON.stringify({
      length: state.length,
      sets: state.sets,
      excludeAmbiguous: state.excludeAmbiguous,
    }));
  }

  function loadSettings() {
    const raw = storeGet(STORAGE.settings);
    if (!raw) return;

    try {
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return;

      if (Number.isFinite(saved.length)) {
        state.length = clamp(Math.round(saved.length), MIN_LENGTH, MAX_LENGTH);
      }
      if (saved.sets && typeof saved.sets === 'object') {
        const next = { ...DEFAULTS.sets };
        Object.keys(next).forEach((key) => {
          if (typeof saved.sets[key] === 'boolean') next[key] = saved.sets[key];
        });
        if (Object.values(next).some(Boolean)) state.sets = next;
      }
      if (typeof saved.excludeAmbiguous === 'boolean') {
        state.excludeAmbiguous = saved.excludeAmbiguous;
      }
    } catch (err) {
      /* 忽略损坏的设置 */
    }
  }

  function applyPreset(name) {
    const preset = PRESETS[name];
    if (!preset) return;

    state.length = clamp(preset.length, MIN_LENGTH, MAX_LENGTH);
    state.sets = { ...preset.sets };
    state.excludeAmbiguous = preset.excludeAmbiguous;

    syncControls();
    saveSettings();
    generate(true);
    toast('已应用快捷设置');
  }

  /* ------------------------------------------------------------
     事件
     ------------------------------------------------------------ */

  function bindEvents() {
    els.lengthRange.addEventListener('input', () => {
      state.length = clamp(Number(els.lengthRange.value) || state.length, MIN_LENGTH, MAX_LENGTH);
      els.lengthValue.textContent = String(state.length);
      updateRangeFill();
    });

    els.lengthRange.addEventListener('change', () => {
      state.length = clamp(Number(els.lengthRange.value) || state.length, MIN_LENGTH, MAX_LENGTH);
      saveSettings();
      generate(true);
    });

    const setMap = {
      lower: els.chkLower,
      upper: els.chkUpper,
      digits: els.chkDigits,
      symbols: els.chkSymbols,
    };

    Object.keys(setMap).forEach((key) => {
      setMap[key].addEventListener('change', () => {
        const input = setMap[key];
        if (!input.checked && selectedSetCount() <= 1) {
          input.checked = true;
          toast('请至少选择一组字符');
          return;
        }
        state.sets[key] = input.checked;
        saveSettings();
        generate(true);
      });
    });

    els.chkAmbiguous.addEventListener('change', () => {
      state.excludeAmbiguous = els.chkAmbiguous.checked;
      saveSettings();
      generate(true);
    });

    els.generateBtn.addEventListener('click', () => generate(true));

    els.copyBtn.addEventListener('click', async () => {
      if (!state.current) {
        toast('还没有生成密码');
        return;
      }
      const ok = await copyText(state.current);
      toast(ok ? '密码已复制' : '复制失败，请手动选择密码');
    });

    els.visibilityBtn.addEventListener('click', () => {
      state.masked = !state.masked;
      renderPassword();
      renderHistory();
    });

    els.historyList.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-index]');
      if (!btn) return;
      const item = state.history[Number(btn.dataset.index)];
      if (!item) return;
      const ok = await copyText(item.password);
      toast(ok ? '密码已复制' : '复制失败，请手动选择密码');
    });

    els.clearHistory.addEventListener('click', () => {
      if (!state.history.length) return;
      state.history = [];
      renderHistory();
      toast('记录已清空');
    });

    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
    });

    els.githubLink.href = GITHUB_URL || '#';
    if (GITHUB_URL) els.githubLink.hidden = false;
  }

  /* ------------------------------------------------------------
     初始化
     ------------------------------------------------------------ */

  function init() {
    initTheme();
    $('year').textContent = String(new Date().getFullYear());

    loadSettings();
    syncControls();
    bindEvents();

    if (canUseCrypto) {
      generate(true);
    } else {
      els.generateBtn.disabled = true;
      els.password.textContent = '当前浏览器不支持安全随机数';
      toast('当前浏览器不支持 Web Crypto，无法安全生成密码');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
