/* ============================================================
   Toolbox — 本地文本处理
   ============================================================ */

(() => {
  'use strict';

  const STORAGE = { theme: 'cronstudio.theme' };
  const $ = (id) => document.getElementById(id);
  const els = {
    source: $('sourceText'),
    result: $('resultText'),
    sourceCount: $('sourceCount'),
    resultCount: $('resultCount'),
    spaceLeft: $('spaceLeft'),
    spaceRight: $('spaceRight'),
    spaceAll: $('spaceAll'),
    spaceBlank: $('spaceBlank'),
    find: $('findText'),
    replace: $('replaceText'),
    prefix: $('prefixText'),
    suffix: $('suffixText'),
    indentMode: $('indentMode'),
    indentSize: $('indentSize'),
    copy: $('copyBtn'),
    download: $('downloadBtn'),
    status: $('statusMessage'),
    toast: $('toast'),
  };

  function storeGet(key) {
    try { return localStorage.getItem(key); } catch (err) { return null; }
  }

  function storeSet(key, value) {
    try { localStorage.setItem(key, value); } catch (err) { /* 存储不可用时忽略 */ }
  }

  function currentTheme() {
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function initTheme() {
    const saved = storeGet(STORAGE.theme);
    document.documentElement.dataset.theme = saved === 'light' || saved === 'dark'
      ? saved
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

    $('themeToggle')?.addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      storeSet(STORAGE.theme, next);
    });
  }

  let toastTimer = 0;
  function toast(message) {
    els.status.textContent = message;
    els.toast.textContent = message;
    els.toast.hidden = false;
    requestAnimationFrame(() => els.toast.classList.add('is-show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('is-show');
      setTimeout(() => { els.toast.hidden = true; }, 220);
    }, 2100);
  }

  function countText(text) {
    const chars = Array.from(text).length;
    const lines = text.length ? text.split(/\r\n|\n|\r/).length : 0;
    return `${chars.toLocaleString('zh-CN')} 字符 · ${lines.toLocaleString('zh-CN')} 行`;
  }

  function updateCounts() {
    els.sourceCount.textContent = countText(els.source.value);
    els.resultCount.textContent = countText(els.result.value);
    const hasResult = els.result.value.length > 0;
    els.copy.disabled = !hasResult;
    els.download.disabled = !hasResult;
  }

  function mapLines(text, transform) {
    return text.split(/\r\n|\n|\r/).map(transform).join('\n');
  }

  const SMART_WORDS = new Set(('ai api app array async audio auth auto await backend base base64 binary bit body boolean bootstrap box browser build button byte cache callback card chat check cipher class client cloud code color config cookie copy cpu cron crypto css csv dark data database debug decode decrypt default delete deno deploy design dev devops docker document domain download edit element email encode encrypt end error event excel export fail file filter flex font footer form frontend function gemini get git go google grid gpu group hash head header hub hex hide html http https icon id image import index info input ios ip item java json js kafka key kotlin label lambda lan layout light line link linux list llm load local log login mac macos main map mark markdown menu message metadata micro mobile modal mode mongo mongodb mouse mysql name nav net network next nginx node nodejs npm number nuxt object open ops os page panel param parse pass password path pdf php pixel plugin png popup port post postgres ppt preview private promise prompt proxy public python qr query ram random react read redis regex render reset return rom router rsa ruby run rust salt save script sdk search secret select server service session set sha shell show sidebar site size smb socket sort sql sqlite ssh ssl stack start state static stop storage string style submit success svg swift table tag tailwind tcp test text theme thread tls token tool toolbox top touch ttl type udp ui upload url user username uuid ux value var video view vue vuejs vpn wan web webpack widget wifi window windows word write xml yaml yarn zip deep seek claude gpt model models opus sonnet').split(/\s+/));

  function smartParts(word) {
    const lower = word.toLowerCase();
    const parts = [];
    let i = 0;
    while (i < lower.length) {
      let matched = '';
      for (let len = Math.min(16, lower.length - i); len >= 2; len--) {
        const piece = lower.slice(i, i + len);
        if (SMART_WORDS.has(piece)) { matched = piece; break; }
      }
      if (!matched) return null;
      parts.push(matched);
      i += matched.length;
    }
    return parts.length > 1 ? parts : null;
  }

  function apply(action) {
    const source = els.source.value;
    if (!source) {
      toast('先输入要处理的文本');
      els.source.focus();
      return;
    }

    let result = source;
    switch (action) {
      case 'case': {
        const mode = $('caseMode').value;
        if (mode === 'smart-upper') {
          result = source.replace(/[A-Za-z]+(?:['’][A-Za-z]+)*/g, word => {
            if (/[A-Z]/.test(word)) return word[0].toUpperCase() + word.slice(1);
            const parts = smartParts(word);
            if (!parts) return word[0].toUpperCase() + word.slice(1);
            return parts.map(part => part[0].toUpperCase() + part.slice(1)).join('');
          });
          break;
        }
        const upper = mode === 'upper' || mode === 'initial-upper';
        const convert = letter => upper ? letter.toUpperCase() : letter.toLowerCase();
        if (mode.startsWith('initial-')) {
          result = source.replace(/[A-Za-z]+(?:['’][A-Za-z]+)*/g, word => convert(word[0]) + word.slice(1));
        } else {
          result = source.replace(/[A-Za-z]/g, convert);
        }
        break;
      }
      case 'spaces': {
        const removeLeft = els.spaceLeft.checked;
        const removeRight = els.spaceRight.checked;
        const removeAll = els.spaceAll.checked;
        const removeBlank = els.spaceBlank.checked;
        if (!removeLeft && !removeRight && !removeAll && !removeBlank) {
          toast('请先选择一种或多种去除方式');
          return;
        }

        let lines = source.split(/\r\n|\n|\r/u).map((line) => {
          if (removeAll) return line.replace(/[\t \u00a0\u3000]/gu, '');
          let next = line;
          if (removeLeft) next = next.replace(/^[\t \u00a0\u3000]+/u, '');
          if (removeRight) next = next.replace(/[\t \u00a0\u3000]+$/u, '');
          return next;
        });
        if (removeBlank) lines = lines.filter((line) => line.trim() !== '');
        result = lines.join('\n');
        break;
      }
      case 'replace': {
        const needle = els.find.value;
        if (!needle) {
          toast('请输入要查找的内容');
          els.find.focus();
          return;
        }
        result = source.split(needle).join(els.replace.value);
        break;
      }
      case 'add-affix':
      case 'remove-affix': {
        const prefix = els.prefix.value;
        const suffix = els.suffix.value;
        if (!prefix && !suffix) {
          toast('请至少填写前缀或后缀');
          els.prefix.focus();
          return;
        }
        result = mapLines(source, (line) => {
          if (!line) return line;
          if (action === 'add-affix') return `${prefix}${line}${suffix}`;
          let next = line;
          if (prefix && next.startsWith(prefix)) next = next.slice(prefix.length);
          if (suffix && next.endsWith(suffix)) next = next.slice(0, -suffix.length);
          return next;
        });
        break;
      }
      case 'indent':
      case 'unindent': {
        const isTab = els.indentMode.value === 'tab';
        const amount = Number(els.indentSize.value) || 4;
        const unit = isTab ? '\t' : ' '.repeat(amount);
        result = mapLines(source, (line) => {
          if (!line.trim()) return line;
          if (action === 'indent') return `${unit}${line}`;
          if (line.startsWith('\t')) return line.slice(1);
          if (isTab) return line;
          const leadingSpaces = line.match(/^ */u)[0].length;
          return line.slice(Math.min(amount, leadingSpaces));
        });
        break;
      }
      default:
        return;
    }

    els.result.value = result;
    updateCounts();
    toast(result === source ? '处理完成，文本没有变化' : '处理完成');
  }

  async function copyResult() {
    const text = els.result.value;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast('结果已复制');
      return;
    } catch (err) {
      try {
        els.result.focus();
        els.result.select();
        const copied = document.execCommand('copy');
        els.result.setSelectionRange(0, 0);
        if (copied) {
          toast('结果已复制');
          return;
        }
      } catch (fallbackError) { /* 显示错误提示 */ }
    }
    toast('复制失败，请手动选择文本');
  }

  function downloadResult() {
    const text = els.result.value;
    if (!text) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'text-result.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast('结果已下载');
  }

  function clearAll() {
    els.source.value = '';
    els.result.value = '';
    updateCounts();
    els.source.focus();
    toast('已清空');
  }

  function moveResultUp() {
    if (!els.result.value) {
      toast('目前没有可上移的结果');
      return;
    }
    els.source.value = els.result.value;
    els.result.value = '';
    updateCounts();
    els.source.focus();
    toast('结果已放回原文');
  }

  function init() {
    initTheme();
    $('year').textContent = String(new Date().getFullYear());

    const tabs = document.querySelectorAll('[data-operation]');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        tabs.forEach((item) => {
          const active = item === tab;
          item.classList.toggle('is-active', active);
          item.setAttribute('aria-pressed', String(active));
          document.querySelector(`[data-panel="${item.dataset.operation}"]`).hidden = !active;
        });
      });
    });

    document.querySelectorAll('[data-action]').forEach((button) => {
      button.addEventListener('click', () => apply(button.dataset.action));
    });
    els.source.addEventListener('input', updateCounts);
    els.result.addEventListener('input', updateCounts);
    els.copy.addEventListener('click', copyResult);
    els.download.addEventListener('click', downloadResult);
    $('clearBtn').addEventListener('click', clearAll);
    $('moveUpBtn').addEventListener('click', moveResultUp);
    updateCounts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
