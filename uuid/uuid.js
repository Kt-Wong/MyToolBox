/* ============================================================
   UUID Studio — UUID 生成器
   纯前端 · Web Crypto · v4 / v7
   ============================================================ */

(() => {
  'use strict';

  const GITHUB_URL = '';

  const STORAGE = {
    theme: 'cronstudio.theme',
    settings: 'uuidstudio.settings',
  };

  const COUNTS = [1, 5, 10, 25, 100];

  const DEFAULTS = {
    version: 4,
    count: 1,
    format: { uppercase: false, hyphens: true, braces: false, urn: false },
  };

  const state = {
    version: DEFAULTS.version,
    count: DEFAULTS.count,
    format: { ...DEFAULTS.format },
    uuids: [],
  };

  const $ = (id) => document.getElementById(id);

  const els = {
    uuidList: $('uuidList'),
    uuidCount: $('uuidCount'),
    uuidMeta: $('uuidMeta'),
    copyAll: $('uuidCopyAll'),
    downloadBtn: $('uuidDownloadBtn'),
    generateBtn: $('uuidGenerateBtn'),
    versionDesc: $('versionDesc'),
    uuidStatus: $('uuidStatus'),
    fmtUpper: $('fmtUpper'),
    fmtHyphens: $('fmtHyphens'),
    fmtBraces: $('fmtBraces'),
    fmtUrn: $('fmtUrn'),
    toast: $('toast'),
    themeToggle: $('themeToggle'),
    githubLink: $('githubLink'),
  };

  const uuidRoot = $('uuidView');

  const cryptoApi = window.crypto || window.msCrypto;
  const canUseCrypto = !!(cryptoApi && typeof cryptoApi.getRandomValues === 'function');

  /* ------------------------------------------------------------
     基础工具
     ------------------------------------------------------------ */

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
     安全随机数 & UUID
     ------------------------------------------------------------ */

  function randomBytes(length) {
    const bytes = new Uint8Array(length);
    cryptoApi.getRandomValues(bytes);
    return bytes;
  }

  function bytesToUuid(bytes) {
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  function uuidV4() {
    const bytes = randomBytes(16);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    return bytesToUuid(bytes);
  }

  function uuidV7() {
    const bytes = randomBytes(16);

    let timestamp = Date.now();
    for (let i = 5; i >= 0; i -= 1) {
      bytes[i] = timestamp % 256;
      timestamp = Math.floor(timestamp / 256);
    }

    bytes[6] = (bytes[6] & 0x0f) | 0x70;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    return bytesToUuid(bytes);
  }

  /* ------------------------------------------------------------
     格式化与渲染
     ------------------------------------------------------------ */

  function formatUuid(raw) {
    let value = state.format.uppercase ? raw.toUpperCase() : raw;
    if (!state.format.hyphens) value = value.replace(/-/g, '');
    if (state.format.urn) return `urn:uuid:${value}`;
    if (state.format.braces) return `{${value}}`;
    return value;
  }

  function formattedList() {
    return state.uuids.map(formatUuid);
  }

  const COPY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';

  function renderList() {
    els.uuidList.replaceChildren();
    els.uuidList.classList.toggle('is-single', state.uuids.length === 1);

    if (!state.uuids.length) {
      const li = document.createElement('li');
      li.className = 'uuid-empty';
      li.textContent = '还没有生成 UUID';
      els.uuidList.appendChild(li);
      return;
    }

    const frag = document.createDocumentFragment();
    state.uuids.forEach((raw, index) => {
      const li = document.createElement('li');
      li.className = 'uuid-item';

      const number = document.createElement('span');
      number.className = 'uuid-index';
      number.textContent = pad2(index + 1);

      const value = document.createElement('code');
      value.className = 'uuid-value';
      value.textContent = formatUuid(raw);

      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'uuid-copy';
      copy.dataset.index = String(index);
      copy.setAttribute('aria-label', `复制第 ${index + 1} 个 UUID`);
      copy.title = '复制';
      copy.innerHTML = COPY_ICON;

      li.append(number, value, copy);
      frag.appendChild(li);
    });

    els.uuidList.appendChild(frag);
  }

  function updateMeta() {
    const count = state.uuids.length;
    els.uuidCount.textContent = `${count} 个`;

    const parts = [`v${state.version}`];
    parts.push(state.format.uppercase ? '大写' : '小写');
    parts.push(state.format.hyphens ? '带连字符' : '无连字符');
    if (state.format.urn) parts.push('URN');
    else if (state.format.braces) parts.push('花括号');

    els.uuidMeta.textContent = parts.join(' · ');
  }

  function announce() {
    els.uuidStatus.textContent = '';
    requestAnimationFrame(() => {
      els.uuidStatus.textContent = `已生成 ${state.uuids.length} 个 UUID v${state.version}`;
    });
  }

  /* ------------------------------------------------------------
     生成
     ------------------------------------------------------------ */

  function generate() {
    if (!canUseCrypto) {
      state.uuids = [];
      renderList();
      updateMeta();
      toast('当前浏览器不支持 Web Crypto，无法生成 UUID');
      return;
    }

    const total = COUNTS.includes(state.count) ? state.count : 1;
    const factory = state.version === 7 ? uuidV7 : uuidV4;
    state.uuids = Array.from({ length: total }, factory);

    renderList();
    updateMeta();
    announce();
  }

  /* ------------------------------------------------------------
     设置
     ------------------------------------------------------------ */

  function syncControls() {
    uuidRoot.querySelectorAll('[data-version]').forEach((btn) => {
      const active = Number(btn.dataset.version) === state.version;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    uuidRoot.querySelectorAll('[data-count]').forEach((btn) => {
      const active = Number(btn.dataset.count) === state.count;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    els.fmtUpper.checked = state.format.uppercase;
    els.fmtHyphens.checked = state.format.hyphens;
    els.fmtBraces.checked = state.format.braces;
    els.fmtUrn.checked = state.format.urn;

    els.versionDesc.textContent = state.version === 7
      ? '前 48 位是毫秒时间戳，可按生成时间排序，适合数据库主键。'
      : '122 位随机数，适合作为不可猜测的标识符。';

    updateMeta();
  }

  function saveSettings() {
    storeSet(STORAGE.settings, JSON.stringify({
      version: state.version,
      count: state.count,
      format: state.format,
    }));
  }

  function loadSettings() {
    const raw = storeGet(STORAGE.settings);
    if (!raw) return;

    try {
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return;

      if (saved.version === 4 || saved.version === 7) {
        state.version = saved.version;
      }
      if (COUNTS.includes(Number(saved.count))) {
        state.count = Number(saved.count);
      }
      if (saved.format && typeof saved.format === 'object') {
        const next = { ...DEFAULTS.format };
        Object.keys(next).forEach((key) => {
          if (typeof saved.format[key] === 'boolean') next[key] = saved.format[key];
        });
        if (next.braces && next.urn) next.braces = false;
        state.format = next;
      }
    } catch (err) {
      /* 忽略损坏的设置 */
    }
  }

  /* ------------------------------------------------------------
     复制 / 下载
     ------------------------------------------------------------ */

  async function copyAll() {
    if (!state.uuids.length) {
      toast('还没有生成 UUID');
      return;
    }
    const ok = await copyText(formattedList().join('\n'));
    toast(ok ? `已复制 ${state.uuids.length} 个 UUID` : '复制失败，请手动选择');
  }

  function download() {
    if (!state.uuids.length) {
      toast('还没有生成 UUID');
      return;
    }

    const content = `${formattedList().join('\n')}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uuid-v${state.version}-${state.uuids.length}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('已下载 UUID 列表');
  }

  /* ------------------------------------------------------------
     事件
     ------------------------------------------------------------ */

  function bindEvents() {
    uuidRoot.querySelectorAll('[data-version]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const version = Number(btn.dataset.version);
        if (version !== 4 && version !== 7) return;
        if (version === state.version) return;
        state.version = version;
        saveSettings();
        syncControls();
        generate();
      });
    });

    uuidRoot.querySelectorAll('[data-count]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const count = Number(btn.dataset.count);
        if (!COUNTS.includes(count) || count === state.count) return;
        state.count = count;
        saveSettings();
        syncControls();
        generate();
      });
    });

    const formatMap = {
      uppercase: els.fmtUpper,
      hyphens: els.fmtHyphens,
      braces: els.fmtBraces,
      urn: els.fmtUrn,
    };

    Object.keys(formatMap).forEach((key) => {
      formatMap[key].addEventListener('change', () => {
        const checked = formatMap[key].checked;

        if (key === 'braces' && checked && state.format.urn) {
          state.format.urn = false;
          els.fmtUrn.checked = false;
          toast('花括号与 URN 前缀只能选一个');
        }
        if (key === 'urn' && checked && state.format.braces) {
          state.format.braces = false;
          els.fmtBraces.checked = false;
          toast('花括号与 URN 前缀只能选一个');
        }

        state.format[key] = checked;
        saveSettings();
        renderList();
        updateMeta();
      });
    });

    els.generateBtn.addEventListener('click', generate);
    els.copyAll.addEventListener('click', copyAll);
    els.downloadBtn.addEventListener('click', download);

    els.uuidList.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-index]');
      if (!btn) return;
      const index = Number(btn.dataset.index);
      const raw = state.uuids[index];
      if (!raw) return;
      const ok = await copyText(formatUuid(raw));
      toast(ok ? 'UUID 已复制' : '复制失败，请手动选择');
    });
  }

  /* ------------------------------------------------------------
     初始化
     ------------------------------------------------------------ */

  function init() {
    if (!uuidRoot) return;

    initTheme();
    const yearEl = $('year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    els.githubLink.href = GITHUB_URL || '#';
    if (GITHUB_URL) els.githubLink.hidden = false;

    loadSettings();
    syncControls();
    bindEvents();
    generate();

    if (!canUseCrypto) {
      els.generateBtn.disabled = true;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
