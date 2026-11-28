/* ============================================================
   Toolbox 首页 — 主题与页脚
   ============================================================ */

(() => {
  'use strict';

  /* 填入仓库地址后，页头会显示 GitHub 链接 */
  const GITHUB_URL = '';

  const STORAGE = {
    theme: 'cronstudio.theme',
  };

  const $ = (id) => document.getElementById(id);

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

    $('themeToggle')?.addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      storeSet(STORAGE.theme, next);
    });
  }

  function init() {
    initTheme();

    const yearEl = $('year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    const github = $('githubLink');
    if (github) {
      github.href = GITHUB_URL || '#';
      if (GITHUB_URL) github.hidden = false;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
