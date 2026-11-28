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


  function init() {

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
