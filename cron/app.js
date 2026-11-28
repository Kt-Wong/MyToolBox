/* ============================================================
   Cron Studio — Crontab 表达式生成器
   纯前端 · 无依赖
   ============================================================ */

(() => {
  'use strict';

  /* 把这里改成你的仓库地址后，页头会自动显示 GitHub 链接 */
  const GITHUB_URL = '';

  const STORAGE = {
    theme: 'cronstudio.theme',
    expr: 'cronstudio.expr',
    format: 'cronstudio.format',
    tz: 'cronstudio.tz',
    count: 'cronstudio.count',
  };

  const DOW_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const MONTH_NAMES = ['', '1 月', '2 月', '3 月', '4 月', '5 月', '6 月', '7 月', '8 月', '9 月', '10 月', '11 月', '12 月'];

  const FIELDS = {
    second: { key: 'second', label: '秒', min: 0, max: 59, unit: '秒', stepDefault: 10 },
    minute: { key: 'minute', label: '分钟', min: 0, max: 59, unit: '分钟', stepDefault: 5 },
    hour:   { key: 'hour',   label: '小时', min: 0, max: 23, unit: '小时', stepDefault: 2 },
    dom:    { key: 'dom',    label: '日',   min: 1, max: 31, unit: '天',   stepDefault: 2 },
    month:  { key: 'month',  label: '月',   min: 1, max: 12, unit: '个月', stepDefault: 2 },
    dow:    { key: 'dow',    label: '周',   min: 0, max: 6, unit: '天',   stepDefault: 2, inputMax: 7 },
  };

  const ORDER_5 = ['minute', 'hour', 'dom', 'month', 'dow'];
  const ORDER_6 = ['second', 'minute', 'hour', 'dom', 'month', 'dow'];

  const MODE_LABELS = [
    ['every', '任意 *'],
    ['step', '步长 */n'],
    ['range', '范围 a-b'],
    ['list', '指定值 a,b'],
  ];

  const COMMON_TZ = [
    'UTC',
    'Asia/Shanghai', 'Asia/Hong_Kong', 'Asia/Taipei', 'Asia/Tokyo', 'Asia/Seoul',
    'Asia/Singapore', 'Asia/Bangkok', 'Asia/Kolkata', 'Asia/Dubai',
    'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Moscow',
    'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
    'America/Sao_Paulo', 'Australia/Sydney', 'Pacific/Auckland',
  ];

  const PRESETS = [
    { label: '每分钟', cron: '* * * * *' },
    { label: '每 5 分钟', cron: '*/5 * * * *' },
    { label: '每 30 分钟', cron: '*/30 * * * *' },
    { label: '每小时整点', cron: '0 * * * *' },
    { label: '每天零点', cron: '0 0 * * *' },
    { label: '每天 09:00', cron: '0 9 * * *' },
    { label: '工作日 09:00', cron: '0 9 * * 1-5' },
    { label: '每周一 08:00', cron: '0 8 * * 1' },
    { label: '每月 1 日零点', cron: '0 0 1 * *' },
    { label: '每年 1 月 1 日', cron: '0 0 1 1 *' },
    { label: '每 10 秒（六字段）', cron: '*/10 * * * * *', format: 6 },
    { label: '每 5 秒（六字段）', cron: '*/5 * * * * *', format: 6 },
  ];

  const DEFAULT_EXPR = '*/5 * * * *';

  const state = {
    format: 5,
    fields: {},
    parsed: null,
    active: null,
    editorModel: null,
    count: 10,
    tz: '',
    lastExpr: '',
    expressionValid: false,
  };

  let inputTimer = 0;

  const $ = (id) => document.getElementById(id);

  const els = {
    fieldGrid: $('fieldGrid'),
    fieldEditor: $('fieldEditor'),
    exprInput: $('exprInput'),
    exprError: $('exprError'),
    description: $('description'),
    nextRuns: $('nextRuns'),
    runsTitle: $('runsTitle'),
    runsFoot: $('runsFoot'),
    tzSelect: $('tzSelect'),
    countSelect: $('countSelect'),
    presetBtn: $('presetBtn'),
    presetMenu: $('presetMenu'),
    toast: $('toast'),
    copyBtn: $('copyBtn'),
    shareBtn: $('shareBtn'),
    resetBtn: $('resetBtn'),
    refreshBtn: $('refreshBtn'),
    downloadBtn: $('downloadBtn'),
    commandInput: $('commandInput'),
    themeToggle: $('themeToggle'),
    githubLink: $('githubLink'),
    exprBox: document.querySelector('.expr-box'),
  };

  /* ------------------------------------------------------------
     工具函数
     ------------------------------------------------------------ */

  const pad2 = (n) => String(n).padStart(2, '0');
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const uniqueSorted = (iterable) => [...new Set(iterable)].sort((a, b) => a - b);
  const collapse = (text) => text.replace(/\s+/g, ' ').trim();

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

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[ch]));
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
    let theme = saved;
    if (theme !== 'light' && theme !== 'dark') {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.dataset.theme = theme;

    els.themeToggle?.addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      storeSet(STORAGE.theme, next);
      els.themeToggle.setAttribute('aria-label', next === 'dark' ? '切换为浅色主题' : '切换为深色主题');
    });
  }

  /* ------------------------------------------------------------
     字段解析与校验
     ------------------------------------------------------------ */

  function fieldMax(f) {
    return f.inputMax ?? f.max;
  }

  function normalizeValue(key, value) {
    if (key === 'dow' && value === 7) return 0;
    return value;
  }

  function allValues(f) {
    const out = [];
    for (let v = f.min; v <= f.max; v += 1) out.push(v);
    return out;
  }

  function parseTokenValues(token, f, key) {
    const any = token === '*' || token === '?';
    if (any) {
      return { any: true, set: new Set(allValues(f)), mode: 'every' };
    }

    const parts = token.split(',');
    if (parts.length === 0 || parts.some((p) => p === '')) {
      return { error: '取值列表中存在空项' };
    }

    const set = new Set();
    for (const part of parts) {
      let m;

      if ((m = part.match(/^\*\/(\d+)$/))) {
        const step = Number(m[1]);
        if (step < 1) return { error: '步长必须大于 0' };
        for (let v = f.min; v <= f.max; v += step) set.add(normalizeValue(key, v));
        continue;
      }

      if ((m = part.match(/^(\d+)-(\d+)(?:\/(\d+))?$/))) {
        const from = Number(m[1]);
        const to = Number(m[2]);
        const step = m[3] ? Number(m[3]) : 1;
        if (step < 1) return { error: '步长必须大于 0' };
        if (from > to) return { error: `范围 ${from}-${to} 的起始值大于结束值` };
        if (from < f.min || to > fieldMax(f)) {
          return { error: `范围 ${from}-${to} 超出允许范围 ${f.min}-${fieldMax(f)}` };
        }
        for (let v = from; v <= to; v += step) set.add(normalizeValue(key, v));
        continue;
      }

      if ((m = part.match(/^(\d+)$/))) {
        const v = Number(m[1]);
        if (v < f.min || v > fieldMax(f)) {
          return { error: `${v} 超出允许范围 ${f.min}-${fieldMax(f)}` };
        }
        set.add(normalizeValue(key, v));
        continue;
      }

      return { error: `无法识别「${part}」，仅支持 *、数字、a-b、*/n、a-b/n 以及逗号组合` };
    }

    if (!set.size) return { error: '没有可用的取值' };
    return { any: false, set, mode: /^\*\/\d+$/.test(token) ? 'step' : 'other' };
  }

  function tokenOrder() {
    return state.format === 6 ? ORDER_6 : ORDER_5;
  }

  function validateExpression(expr) {
    const text = String(expr).trim();
    if (!text) return { error: '请输入 Cron 表达式' };
    if (text.length > 300) return { error: '表达式过长，请检查输入' };

    const parts = text.split(/\s+/).filter(Boolean);
    const order = tokenOrder();

    if (parts.length !== order.length) {
      const extra = parts.length === 6 && order.length === 5
        ? '检测到 6 个字段，请先切换到「6 字段（含秒）」模式。'
        : parts.length === 5 && order.length === 6
          ? '当前为 6 字段模式，请切换到「5 字段」，或补上秒字段。'
          : `当前为 ${order.length} 字段模式，但输入了 ${parts.length} 个字段。`;
      return { error: extra };
    }

    const fields = {};
    for (let i = 0; i < order.length; i += 1) {
      const key = order[i];
      const f = FIELDS[key];
      const result = parseTokenValues(parts[i], f, key);
      if (result.error) {
        return {
          error: `「${f.label}」字段：${result.error}`,
          field: key,
        };
      }
      fields[key] = { ...result, raw: parts[i] };
    }

    return { fields };
  }

  /* ------------------------------------------------------------
     字段模型 → 表达式片段
     ------------------------------------------------------------ */

  function parseFieldToken(token, f) {
    if (token === '*' || token === '?') return { mode: 'every' };

    let m;
    if ((m = token.match(/^\*\/(\d+)$/))) {
      const step = Number(m[1]);
      const values = [];
      for (let v = f.min; v <= f.max; v += Math.max(1, step)) values.push(normalizeValue(f.key, v));
      return { mode: 'step', step, values };
    }
    if ((m = token.match(/^(\d+)-(\d+)(?:\/(\d+))?$/))) {
      const from = Number(m[1]);
      const to = Number(m[2]);
      const step = m[3] ? Number(m[3]) : 1;
      const values = [];
      for (let v = from; v <= to; v += Math.max(1, step)) values.push(normalizeValue(f.key, v));
      return { mode: 'range', from, to, step, values };
    }

    const parsed = parseTokenValues(token, f, f.key);
    const values = parsed.error
      ? [f.min]
      : uniqueSorted(parsed.set);

    return { mode: 'list', values: values.length ? values : [f.min] };
  }

  function tokenFromModel(model, f) {
    switch (model.mode) {
      case 'every':
        return '*';
      case 'step': {
        const step = clamp(Math.round(Number(model.step) || 1), 1, f.max);
        return `*/${step}`;
      }
      case 'range': {
        let from = clamp(Math.round(Number(model.from)), f.min, f.max);
        let to = clamp(Math.round(Number(model.to)), f.min, f.max);
        if (from > to) [from, to] = [to, from];
        const step = clamp(Math.round(Number(model.step) || 1), 1, f.max);
        return `${from}-${to}${step > 1 ? `/${step}` : ''}`;
      }
      case 'list': {
        const values = uniqueSorted(model.values)
          .filter((v) => v >= f.min && v <= f.max)
          .map((v) => normalizeValue(f.key, v));
        return values.length ? values.join(',') : '*';
      }
      default:
        return '*';
    }
  }

  function buildExpression() {
    return tokenOrder().map((key) => state.fields[key] || '*').join(' ');
  }

  /* ------------------------------------------------------------
     可读描述
     ------------------------------------------------------------ */

  function compressNumbers(values) {
    const arr = uniqueSorted(values);
    const out = [];
    let i = 0;
    while (i < arr.length) {
      let j = i;
      while (j + 1 < arr.length && arr[j + 1] === arr[j] + 1) j += 1;
      if (j - i >= 2) out.push(`${arr[i]}-${arr[j]}`);
      else for (let k = i; k <= j; k += 1) out.push(String(arr[k]));
      i = j + 1;
    }
    return out;
  }

  function listText(key, set, names) {
    if (names) {
      return uniqueSorted(set).map((v) => names[v] ?? v).join('、');
    }
    return compressNumbers(set).join('、');
  }

  function dowText(set) {
    const values = uniqueSorted(set);
    if (values.length === 7) return '每天';
    if (values.length === 5 && values.join(',') === '1,2,3,4,5') return '工作日';
    if (values.length === 2 && values.join(',') === '0,6') return '周末';
    return values.map((v) => DOW_NAMES[v]).join('、');
  }

  function hourScope(p) {
    const h = p.hour;
    if (h.any) return '';
    if (h.mode === 'step') {
      const step = Number(h.raw.match(/^\*\/(\d+)$/)?.[1] || 1);
      return `每 ${step} 小时`;
    }
    const values = uniqueSorted(h.set);
    if (values.length === 1) return `${pad2(values[0])} 点`;
    return `${listText('hour', h.set)} 点`;
  }

  function timePhrase(p, hasSeconds) {
    const min = p.minute;
    const hr = p.hour;
    const sec = hasSeconds ? p.second : null;
    const minValues = uniqueSorted(min.set);
    const hrValues = uniqueSorted(hr.set);
    const hh = hrValues[0] ?? 0;
    const mm = minValues[0] ?? 0;

    const minutePart = () => {
      if (min.mode === 'step') {
        const step = Number(min.raw.match(/^\*\/(\d+)$/)?.[1] || 1);
        return `每 ${step} 分钟`;
      }
      if (minValues.length === 1) return `第 ${minValues[0]} 分钟`;
      return `第 ${listText('minute', min.set)} 分钟`;
    };

    if (hasSeconds) {
      const secValues = uniqueSorted(sec.set);

      if (sec.any) {
        if (min.any && hr.any) return '每秒';
        if (hr.any) return `在 ${minutePart()}内每秒`;
        return `在 ${hourScope(p)}${min.any ? '' : ` ${minutePart()}`}内每秒`;
      }

      if (sec.mode === 'step') {
        const step = Number(sec.raw.match(/^\*\/(\d+)$/)?.[1] || 1);
        const limits = [];
        if (!hr.any) limits.push(hourScope(p));
        if (!min.any) limits.push(minutePart());
        return `每 ${step} 秒${limits.length ? `（${limits.join('，')}）` : ''}`;
      }

      const secText = secValues.length === 1 ? String(secValues[0]) : listText('second', sec.set);

      if (min.any && hr.any) return `每分钟的第 ${secText} 秒`;
      if (minValues.length === 1 && hrValues.length === 1) {
        return `${pad2(hh)}:${pad2(mm)}:${secValues.map((v) => pad2(v)).join('、')}`;
      }
      if (minValues.length === 1 && secValues.length === 1 && !hr.any && hrValues.length <= 4) {
        return hrValues.map((h) => `${pad2(h)}:${pad2(mm)}:${pad2(secValues[0])}`).join('、');
      }
      if (minValues.length === 1) {
        const clock = `${pad2(mm)}:${secValues.length === 1 ? pad2(secValues[0]) : secText}`;
        return hr.any ? `每小时的 ${clock}` : `${hourScope(p)} ${clock}`;
      }
      if (hr.any) return `每小时的第 ${listText('minute', min.set)} 分钟的第 ${secText} 秒`;
      return `${hourScope(p)}的第 ${listText('minute', min.set)} 分钟的第 ${secText} 秒`;
    }

    if (min.any) {
      if (hr.any) return '每分钟';
      return `在 ${hourScope(p)}内每分钟`;
    }

    if (min.mode === 'step') {
      const step = Number(min.raw.match(/^\*\/(\d+)$/)?.[1] || 1);
      return `每 ${step} 分钟${hr.any ? '' : `（${hourScope(p)}）`}`;
    }

    if (minValues.length === 1 && hrValues.length === 1) {
      return `${pad2(hh)}:${pad2(mm)}`;
    }
    if (minValues.length === 1 && !hr.any && hrValues.length <= 4) {
      return hrValues.map((h) => `${pad2(h)}:${pad2(mm)}`).join('、');
    }
    if (hr.any) return `每小时的第 ${listText('minute', min.set)} 分钟`;
    if (hrValues.length === 1) return `${pad2(hh)} 点的第 ${listText('minute', min.set)} 分钟`;
    if (hr.mode === 'step') {
      const step = Number(hr.raw.match(/^\*\/(\d+)$/)?.[1] || 1);
      return `每 ${step} 小时的第 ${listText('minute', min.set)} 分钟`;
    }
    return `${hourScope(p)}的第 ${listText('minute', min.set)} 分钟`;
  }

  function dayPhrase(p) {
    const domAny = p.dom.any;
    const dowAny = p.dow.any;
    const monthAny = p.month.any;

    const months = () => listText('month', p.month.set, MONTH_NAMES);
    const doms = () => listText('dom', p.dom.set);
    const dows = () => dowText(p.dow.set);

    if (!monthAny) {
      if (!domAny && !dowAny) return `每年 ${months()} ${doms()} 日或${dows()}`;
      if (!domAny) return `每年 ${months()} ${doms()} 日`;
      if (!dowAny) return `每年 ${months()} 的${dows()}`;
      return `每年 ${months()}`;
    }

    if (!domAny && !dowAny) return `每月 ${doms()} 日或${dows()}`;
    if (!domAny) return `每月 ${doms()} 日`;

    if (!dowAny) {
      const text = dows();
      if (text === '每天') return '每天';
      if (text === '工作日') return '工作日';
      if (text === '周末') return '每周末';
      return `每${text}`;
    }

    return '每天';
  }

  function describeSchedule(p, hasSeconds) {
    const day = dayPhrase(p);
    const time = timePhrase(p, hasSeconds);
    let text;

    if (day === '每天' && /^每/.test(time)) {
      text = time;
    } else {
      text = `${day} ${time}`;
    }

    if (/^每/.test(time)) text += '执行一次';
    else text += /\d$/.test(time) ? ' 执行' : '执行';

    return collapse(text);
  }

  /* ------------------------------------------------------------
     时区与时间计算
     ------------------------------------------------------------ */

  const dtfCache = new Map();

  function getDateTimeFormat(tz) {
    if (!dtfCache.has(tz)) {
      dtfCache.set(tz, new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hourCycle: 'h23',
      }));
    }
    return dtfCache.get(tz);
  }

  function getWallParts(date, tz) {
    const parts = getDateTimeFormat(tz).formatToParts(date);
    const map = {};
    for (const part of parts) {
      if (part.type !== 'literal') map[part.type] = part.value;
    }
    let hour = Number(map.hour);
    if (hour === 24) hour = 0;
    return {
      year: Number(map.year),
      month: Number(map.month),
      day: Number(map.day),
      hour,
      minute: Number(map.minute),
      second: Number(map.second),
    };
  }

  function getOffsetMs(timestamp, tz) {
    const floored = Math.floor(timestamp / 1000) * 1000;
    const p = getWallParts(new Date(floored), tz);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return asUtc - floored;
  }

  function zonedToUtc(year, month, day, hour, minute, second, tz) {
    const guess = Date.UTC(year, month - 1, day, hour, minute, second);
    const offset = getOffsetMs(guess, tz);
    let ts = guess - offset;
    const offset2 = getOffsetMs(ts, tz);
    if (offset2 !== offset) ts = guess - offset2;
    return ts;
  }

  function sameWallClock(timestamp, expected, tz) {
    const p = getWallParts(new Date(timestamp), tz);
    return p.year === expected.year
      && p.month === expected.month
      && p.day === expected.day
      && p.hour === expected.hour
      && p.minute === expected.minute
      && p.second === expected.second;
  }

  function buildSchedule(p) {
    const hasSeconds = state.format === 6;
    return {
      hasSeconds,
      months: p.month.set,
      doms: p.dom.set,
      dows: p.dow.set,
      hours: uniqueSorted(p.hour.set),
      minutes: uniqueSorted(p.minute.set),
      seconds: hasSeconds ? uniqueSorted(p.second.set) : [0],
      domRestricted: !p.dom.any,
      dowRestricted: !p.dow.any,
    };
  }

  function dayMatches(schedule, dayOfMonth, dayOfWeek) {
    const domOk = schedule.doms.has(dayOfMonth);
    const dowOk = schedule.dows.has(dayOfWeek);
    if (schedule.domRestricted && schedule.dowRestricted) return domOk || dowOk;
    return domOk && dowOk;
  }

  function nextRuns(schedule, startDate, tz, count, maxDays = 366 * Math.min(500, Math.max(16, count * 8))) {
    const out = [];
    const startMs = startDate.getTime();
    const start = getWallParts(startDate, tz);
    const startMinuteOfDay = start.hour * 60 + start.minute;
    const startSecond = start.second;

    const day = new Date(Date.UTC(start.year, start.month - 1, start.day));

    for (let d = 0; d < maxDays && out.length < count; d += 1) {
      const year = day.getUTCFullYear();
      const month = day.getUTCMonth() + 1;
      const dom = day.getUTCDate();
      const dow = day.getUTCDay();

      if (schedule.months.has(month) && dayMatches(schedule, dom, dow)) {
        for (const hour of schedule.hours) {
          const minuteBase = hour * 60;
          for (const minute of schedule.minutes) {
            if (d === 0 && minuteBase + minute < startMinuteOfDay) continue;

            for (const second of schedule.seconds) {
              if (d === 0) {
                const minuteOfDay = minuteBase + minute;
                if (minuteOfDay === startMinuteOfDay && second <= startSecond) continue;
              }

              const expected = { year, month, day: dom, hour, minute, second };
              const ts = zonedToUtc(year, month, dom, hour, minute, second, tz);

              if (ts <= startMs) continue;
              if (!sameWallClock(ts, expected, tz)) continue;

              const prev = out[out.length - 1];
              if (prev && prev.getTime() === ts) continue;

              out.push(new Date(ts));
              if (out.length >= count) return out;
            }
          }
        }
      }

      day.setUTCDate(dom + 1);
    }

    return out;
  }

  function formatRunDate(date, tz, hasSeconds) {
    const p = getWallParts(date, tz);
    const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'short', timeZone: tz }).format(date);
    const time = `${pad2(p.hour)}:${pad2(p.minute)}${hasSeconds ? `:${pad2(p.second)}` : ''}`;
    return {
      text: `${p.year}-${pad2(p.month)}-${pad2(p.day)} ${time}`,
      weekday,
      time,
      dateKey: `${p.year}-${p.month}-${p.day}`,
    };
  }

  function relativeText(date, now) {
    const diff = date.getTime() - now;
    if (diff < 0) return '已过期';
    if (diff < 60 * 1000) return `${Math.max(1, Math.round(diff / 1000))} 秒后`;
    if (diff < 60 * 60 * 1000) return `${Math.max(1, Math.round(diff / 60000))} 分钟后`;
    if (diff < 24 * 60 * 60 * 1000) {
      const hours = Math.floor(diff / 3600000);
      const minutes = Math.round((diff % 3600000) / 60000);
      return minutes > 0 ? `${hours} 小时 ${minutes} 分后` : `${hours} 小时后`;
    }
    const days = Math.floor(diff / 86400000);
    return `${days} 天后`;
  }

  function tzOffsetLabel(tz) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        timeZoneName: 'shortOffset',
      }).formatToParts(new Date());
      const name = parts.find((p) => p.type === 'timeZoneName')?.value || 'UTC';
      return name.replace('GMT', 'UTC');
    } catch (err) {
      return 'UTC';
    }
  }

  function isValidTz(tz) {
    if (!tz) return false;
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      return true;
    } catch (err) {
      return false;
    }
  }

  /* ------------------------------------------------------------
     渲染：字段卡片
     ------------------------------------------------------------ */

  function valueHint(key, value) {
    switch (key) {
      case 'dow': return DOW_NAMES[value] ?? String(value);
      case 'hour': return `${value} 点`;
      case 'dom': return `${value} 日`;
      case 'month': return `${value} 月`;
      case 'second': return `${value} 秒`;
      case 'minute': return `${value} 分`;
      default: return String(value);
    }
  }

  function shortHint(key, raw) {
    const f = FIELDS[key];
    if (raw === '*' || raw === '?') return '任意值';

    let m;
    if ((m = raw.match(/^\*\/(\d+)$/))) {
      return `每 ${m[1]} ${f.unit}`;
    }
    if ((m = raw.match(/^(\d+)-(\d+)(?:\/(\d+))?$/))) {
      const from = Number(m[1]);
      const to = Number(m[2]);
      const step = m[3] && m[3] !== '1' ? ` / ${m[3]}` : '';
      if (key === 'dow') {
        return `${DOW_NAMES[from] ?? from}–${DOW_NAMES[to] ?? to}${step}`;
      }
      const suffix = { hour: ' 点', dom: ' 日', month: ' 月' }[key] || '';
      return `${from}–${to}${suffix}${step}`;
    }

    const values = raw.split(',').filter(Boolean);
    if (key === 'dow') {
      const text = values.map((v) => DOW_NAMES[normalizeValue(key, Number(v))]).filter(Boolean);
      return text.length ? text.join('、') : '指定值';
    }
    if (values.length === 1) return valueHint(key, Number(values[0]));
    if (values.length <= 3) return values.join('、');
    return `${values.length} 个值`;
  }

  function renderFieldCards() {
    const order = tokenOrder();
    els.fieldGrid.innerHTML = order.map((key, index) => {
      const f = FIELDS[key];
      const raw = state.fields[key] || '*';
      const active = state.active === key;
      return `
        <button type="button" class="field-card${active ? ' is-active' : ''}" data-field="${key}"
          aria-expanded="${active}" aria-controls="fieldEditor">
          <span class="field-label"><span>${f.label}</span><span class="field-step">${index + 1}</span></span>
          <code class="field-token">${escapeHtml(raw)}</code>
          <span class="field-hint">${escapeHtml(shortHint(key, raw))}</span>
        </button>`;
    }).join('');
  }

  /* ------------------------------------------------------------
     渲染：字段编辑器
     ------------------------------------------------------------ */

  function modeDefaults(mode, current, f) {
    if (current.mode === mode) return current;

    switch (mode) {
      case 'every':
        return { mode: 'every' };
      case 'step':
        return { mode: 'step', step: f.stepDefault };
      case 'range': {
        const vals = current.values?.length
          ? current.values
          : (current.from !== undefined ? [current.from, current.to] : []);
        const lo = vals.length ? Math.min(...vals) : f.min;
        let hi = vals.length ? Math.max(...vals) : clamp(f.min + 4, f.min, f.max);
        if (hi === lo) hi = clamp(lo + 1, f.min, f.max);
        return { mode: 'range', from: lo, to: hi, step: 1 };
      }
      case 'list': {
        const values = current.values?.length
          ? current.values
          : (current.from !== undefined ? [current.from] : [f.min]);
        return { mode: 'list', values: uniqueSorted(values) };
      }
      default:
        return { mode: 'every' };
    }
  }

  function chipLabel(key, value) {
    if (key === 'dow') return DOW_NAMES[value] ?? value;
    if (key === 'month') return `${value}月`;
    return String(value);
  }

  function editorBody(key, model) {
    const f = FIELDS[key];

    if (model.mode === 'every') {
      return `<p class="editor-note">任意值 <code>*</code>，表示不限制该字段。若只设置此字段，请用「步长」或「指定值」描述频率。</p>`;
    }

    if (model.mode === 'step') {
      const step = clamp(Number(model.step) || 1, 1, f.max);
      return `
        <div class="inline-inputs">
          <span>每</span>
          <input class="num-input" type="number" inputmode="numeric" min="1" max="${f.max}" value="${step}" data-role="step" aria-label="步长">
          <span>${f.unit}</span>
          <span class="editor-note">生成 <code>*/${step}</code></span>
        </div>`;
    }

    if (model.mode === 'range') {
      return `
        <div class="inline-inputs">
          <span>从</span>
          <input class="num-input" type="number" inputmode="numeric" min="${f.min}" max="${f.max}" value="${model.from}" data-role="from" aria-label="起始值">
          <span>到</span>
          <input class="num-input" type="number" inputmode="numeric" min="${f.min}" max="${f.max}" value="${model.to}" data-role="to" aria-label="结束值">
          <span>，每隔</span>
          <input class="num-input" type="number" inputmode="numeric" min="1" max="${f.max}" value="${model.step || 1}" data-role="range-step" aria-label="范围步长">
          <span>${f.unit}</span>
        </div>
        <p class="editor-note">步长为 1 时可省略，最终生成 <code>a-b</code> 或 <code>a-b/n</code>。</p>`;
    }

    const selected = new Set(model.values || []);
    const chips = [];
    for (let v = f.min; v <= f.max; v += 1) {
      chips.push(`<button type="button" class="chip${selected.has(v) ? ' is-active' : ''}" data-value="${v}" aria-pressed="${selected.has(v)}">${chipLabel(key, v)}</button>`);
    }
    return `
      <div class="chips-bar">
        <span>已选 <b data-role="selected-count">${selected.size}</b> 个值</span>
        <span>点击切换，可多选</span>
      </div>
      <div class="chip-grid chips-${key}">${chips.join('')}</div>
      ${key === 'dow' ? '<p class="editor-note">标准 cron 中 0 和 7 都表示周日，本工具统一输出 0。</p>' : ''}`;
  }

  function renderEditor() {
    const key = state.active;
    if (!key) {
      els.fieldEditor.hidden = true;
      els.fieldEditor.innerHTML = '';
      return;
    }

    const f = FIELDS[key];
    const raw = state.fields[key] || '*';
    const model = parseFieldToken(raw, f);
    state.editorModel = model;

    els.fieldEditor.hidden = false;
    els.fieldEditor.dataset.field = key;
    els.fieldEditor.innerHTML = `
      <div class="editor-head">
        <strong>编辑「${f.label}」<span class="editor-range">${f.min} – ${fieldMax(f)}</span></strong>
        <button type="button" class="editor-close" data-action="close" aria-label="关闭编辑器">×</button>
      </div>
      <div class="mode-pills" role="group" aria-label="取值方式">
        ${MODE_LABELS.map(([value, label]) => `
          <button type="button" class="mode-pill${model.mode === value ? ' is-active' : ''}" data-mode="${value}" aria-pressed="${model.mode === value}">${label}</button>
        `).join('')}
      </div>
      <div class="editor-body">${editorBody(key, model)}</div>
      <div class="editor-preview"><span>字段表达式</span><code class="editor-preview-code">${escapeHtml(raw)}</code></div>
    `;

    els.fieldEditor.querySelector('.editor-preview-code').textContent = raw;
  }

  function renderEditorIfOpen() {
    if (state.active) renderEditor();
  }

  /* ------------------------------------------------------------
     渲染：摘要与执行时间
     ------------------------------------------------------------ */

  function setError(message) {
    if (!message) {
      els.exprError.hidden = true;
      els.exprError.textContent = '';
      els.exprBox.classList.remove('is-invalid');
      els.fieldGrid.classList.remove('is-stale');
      return;
    }
    els.exprError.hidden = false;
    els.exprError.textContent = message;
    els.exprBox.classList.add('is-invalid');
    els.fieldGrid.classList.add('is-stale');
  }

  function renderDescription() {
    if (!state.parsed) {
      els.description.textContent = '表达式有误，请修正后查看执行规则';
      return;
    }
    els.description.textContent = describeSchedule(state.parsed, state.format === 6);
  }

  function renderRuns() {
    if (!state.parsed) {
      els.nextRuns.innerHTML = '<li class="runs-empty">暂时无法计算执行时间，请先修正表达式。</li>';
      return;
    }

    const now = Date.now();
    const schedule = buildSchedule(state.parsed);
    const runs = nextRuns(schedule, new Date(now), state.tz, state.count);
    const todayKey = (() => {
      const p = getWallParts(new Date(now), state.tz);
      return `${p.year}-${p.month}-${p.day}`;
    })();

    if (!runs.length) {
      els.nextRuns.innerHTML = '<li class="runs-empty">没有找到未来的执行时间，请检查「日 / 月 / 周」的组合。</li>';
      return;
    }

    const frag = document.createDocumentFragment();
    runs.forEach((date, index) => {
      const info = formatRunDate(date, state.tz, schedule.hasSeconds);
      const li = document.createElement('li');
      li.className = 'run';

      const indexEl = document.createElement('span');
      indexEl.className = 'run-index';
      indexEl.textContent = String(index + 1);

      const timeEl = document.createElement('span');
      timeEl.className = 'run-time';
      timeEl.textContent = info.text;
      const weekEl = document.createElement('span');
      weekEl.className = 'run-weekday';
      weekEl.textContent = info.weekday;
      timeEl.appendChild(weekEl);
      timeEl.title = `${info.text} · ${state.tz}`;

      const relEl = document.createElement('span');
      relEl.className = 'run-rel';
      if (info.dateKey === todayKey) relEl.classList.add('is-today');
      relEl.textContent = relativeText(date, now);

      li.append(indexEl, timeEl, relEl);
      frag.appendChild(li);
    });

    els.nextRuns.replaceChildren(frag);
    els.runsFoot.textContent = `按 ${state.tz} 时区计算 · 预览基于当前时间，不会创建或执行任何定时任务。`;
  }

  /* ------------------------------------------------------------
     应用表达式
     ------------------------------------------------------------ */

  function cancelPendingInput() {
    if (inputTimer) {
      clearTimeout(inputTimer);
      inputTimer = 0;
    }
  }

  function flushPendingInput() {
    if (!inputTimer) return;
    cancelPendingInput();
    applyExpression(els.exprInput.value, { source: 'input' });
  }

  function applyExpression(expr, options = {}) {
    const source = options.source || 'input';
    const result = validateExpression(expr);
    state.expressionValid = !result.error;

    if (result.error) {
      setError(result.error);
      state.parsed = null;
      renderDescription();
      renderRuns();
      return false;
    }

    state.fields = {};
    for (const [key, value] of Object.entries(result.fields)) {
      state.fields[key] = value.raw;
    }
    state.parsed = result.fields;
    state.lastExpr = expr.trim().replace(/\s+/g, ' ');

    setError('');
    renderFieldCards();
    renderDescription();
    renderRuns();

    if (source !== 'editor') renderEditorIfOpen();

    storeSet(STORAGE.expr, state.lastExpr);
    storeSet(STORAGE.format, String(state.format));
    return true;
  }

  /* ------------------------------------------------------------
     格式切换
     ------------------------------------------------------------ */

  function updateFormatTabs() {
    document.querySelectorAll('[data-format]').forEach((btn) => {
      const active = Number(btn.dataset.format) === state.format;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    els.runsTitle.textContent = `接下来 ${state.count} 次执行时间`;
  }

  function switchFormat(format) {
    if (format === state.format) return;
    cancelPendingInput();

    const parts = els.exprInput.value.trim().split(/\s+/).filter(Boolean);
    let next = parts;

    if (format === 6 && parts.length === 5) {
      next = ['0', ...parts];
    } else if (format === 5 && parts.length === 6) {
      next = parts.slice(1);
      if (parts[0] !== '0' && parts[0] !== '00') {
        toast('已切换到 5 字段，原秒字段已移除');
      }
    }

    state.format = format;
    if (state.active && !tokenOrder().includes(state.active)) state.active = null;
    storeSet(STORAGE.format, String(format));

    els.exprInput.value = next.join(' ');
    updateFormatTabs();
    closeEditor(false);
    applyExpression(els.exprInput.value, { source: 'format' });
  }

  /* ------------------------------------------------------------
     时区
     ------------------------------------------------------------ */

  function populateTimezones() {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const list = [local, ...COMMON_TZ.filter((tz) => tz !== local)];

    els.tzSelect.innerHTML = list.map((tz) => {
      const label = `${tzOffsetLabel(tz)} · ${tz}${tz === local ? '（本地）' : ''}`;
      return `<option value="${escapeHtml(tz)}">${escapeHtml(label)}</option>`;
    }).join('');

    state.tz = local;
    const saved = storeGet(STORAGE.tz);
    if (saved && isValidTz(saved) && list.includes(saved)) {
      state.tz = saved;
    }
    els.tzSelect.value = state.tz;
  }

  /* ------------------------------------------------------------
     编辑器交互
     ------------------------------------------------------------ */

  function commitEditor() {
    const key = state.active;
    if (!key || !state.editorModel) return;

    cancelPendingInput();

    const token = tokenFromModel(state.editorModel, FIELDS[key]);
    state.fields[key] = token;
    els.exprInput.value = buildExpression();

    const preview = els.fieldEditor.querySelector('.editor-preview-code');
    if (preview) preview.textContent = token;

    applyExpression(els.exprInput.value, { source: 'editor' });
  }

  function updateSelectedCount() {
    const countEl = els.fieldEditor.querySelector('[data-role="selected-count"]');
    if (countEl && state.editorModel?.values) {
      countEl.textContent = String(state.editorModel.values.length);
    }
  }

  function closeEditor(render = true) {
    state.active = null;
    state.editorModel = null;
    els.fieldEditor.hidden = true;
    els.fieldEditor.innerHTML = '';
    if (render) renderFieldCards();
  }

  function openEditor(key) {
    flushPendingInput();
    state.active = key;
    renderEditor();
    renderFieldCards();
    els.fieldEditor.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function onFieldGridClick(event) {
    const card = event.target.closest('.field-card');
    if (!card) return;
    const key = card.dataset.field;
    if (!key || !FIELDS[key]) return;

    if (state.active === key) {
      closeEditor();
      return;
    }
    openEditor(key);
  }

  function onEditorClick(event) {
    const key = state.active;
    if (!key || !state.editorModel) return;

    if (event.target.closest('[data-action="close"]')) {
      closeEditor();
      return;
    }

    const modeBtn = event.target.closest('.mode-pill');
    if (modeBtn) {
      const mode = modeBtn.dataset.mode;
      if (!mode || state.editorModel.mode === mode) return;
      state.editorModel = modeDefaults(mode, state.editorModel, FIELDS[key]);
      commitEditor();
      renderEditor();
      return;
    }

    const chip = event.target.closest('.chip');
    if (chip) {
      const value = Number(chip.dataset.value);
      if (!Number.isFinite(value)) return;
      const model = state.editorModel;
      const set = new Set(model.values || []);
      if (set.has(value)) {
        if (set.size === 1) {
          toast('至少需要选择一个值');
          return;
        }
        set.delete(value);
      } else {
        set.add(value);
      }
      model.values = uniqueSorted(set);
      state.editorModel = model;
      chip.classList.toggle('is-active', model.values.includes(value));
      chip.setAttribute('aria-pressed', String(model.values.includes(value)));
      updateSelectedCount();
      commitEditor();
    }
  }

  function onEditorInput(event) {
    const key = state.active;
    const f = key ? FIELDS[key] : null;
    if (!key || !f || !state.editorModel) return;

    const role = event.target.dataset.role;
    if (!role || event.target.value === '') return;

    const raw = Number(event.target.value);
    if (!Number.isFinite(raw)) return;
    const value = Math.round(raw);
    const model = { ...state.editorModel };

    if (role === 'step') {
      model.mode = 'step';
      model.step = clamp(value, 1, f.max);
      if (model.step !== value) return;
    } else if (role === 'from') {
      model.mode = 'range';
      if (value < f.min || value > f.max) return;
      model.from = value;
      if (model.from > model.to) return;
    } else if (role === 'to') {
      model.mode = 'range';
      if (value < f.min || value > f.max) return;
      model.to = value;
      if (model.to < model.from) return;
    } else if (role === 'range-step') {
      model.mode = 'range';
      model.step = clamp(value, 1, f.max);
      if (model.step !== value) return;
    } else {
      return;
    }

    state.editorModel = model;
    commitEditor();
  }

  function onEditorChange(event) {
    const key = state.active;
    const f = key ? FIELDS[key] : null;
    if (!key || !f || !state.editorModel) return;

    const role = event.target.dataset.role;
    if (!role) return;

    let value = Math.round(Number(event.target.value));
    if (!Number.isFinite(value)) value = f.min;

    const model = { ...state.editorModel };

    if (role === 'step') {
      model.mode = 'step';
      model.step = clamp(value, 1, f.max);
      event.target.value = String(model.step);
    } else if (role === 'from') {
      model.mode = 'range';
      model.from = clamp(value, f.min, f.max);
      if (model.from > model.to) model.to = model.from;
      event.target.value = String(model.from);
    } else if (role === 'to') {
      model.mode = 'range';
      model.to = clamp(value, f.min, f.max);
      if (model.to < model.from) model.from = model.to;
      event.target.value = String(model.to);
    } else if (role === 'range-step') {
      model.mode = 'range';
      model.step = clamp(value, 1, f.max);
      event.target.value = String(model.step);
    } else {
      return;
    }

    state.editorModel = model;
    commitEditor();
    renderEditor();
  }

  /* ------------------------------------------------------------
     预设菜单
     ------------------------------------------------------------ */

  function renderPresets() {
    els.presetMenu.innerHTML = PRESETS.map((preset, index) => `
      <button type="button" class="preset-item" data-preset="${index}">
        <span>${escapeHtml(preset.label)}</span>
        <code>${escapeHtml(preset.cron)}</code>
      </button>
    `).join('');
  }

  function setPresetMenu(open) {
    els.presetMenu.hidden = !open;
    els.presetBtn.setAttribute('aria-expanded', String(open));
  }

  function applyPreset(expr, format) {
    cancelPendingInput();
    const parts = expr.trim().split(/\s+/).filter(Boolean);
    const targetFormat = format || (parts.length === 6 ? 6 : 5);

    state.format = targetFormat;
    updateFormatTabs();
    els.exprInput.value = parts.join(' ');
    closeEditor(false);
    applyExpression(els.exprInput.value, { source: 'preset' });
    toast('已应用示例');
  }

  /* ------------------------------------------------------------
     分享 / 下载
     ------------------------------------------------------------ */

  function buildShareUrl() {
    const url = new URL(window.location.href);
    const params = new URLSearchParams();
    params.set('cron', state.lastExpr || els.exprInput.value.trim());
    params.set('tz', state.tz);
    params.set('format', String(state.format));
    url.hash = params.toString();
    return url.toString();
  }

  function downloadCrontab() {
    flushPendingInput();
    if (!state.expressionValid) {
      toast('表达式有误，无法下载');
      return;
    }

    const expr = state.lastExpr;
    const command = els.commandInput.value.trim();
    const description = els.description.textContent;
    const tzLabel = `${state.tz}（${tzOffsetLabel(state.tz)}）`;
    const line = `${expr}${command ? ` ${command}` : ' <你的命令>'}`;

    const content = [
      '# 由 Cron Studio 生成',
      `# 规则：${description}`,
      `# 时区：${tzLabel}`,
      '# 提示：确认服务器时区与本页选择一致后再使用',
      '',
      line,
      '',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'crontab.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('已下载 crontab.txt');
  }

  /* ------------------------------------------------------------
     从 URL / 本地存储恢复
     ------------------------------------------------------------ */

  function readHash() {
    if (!window.location.hash) return null;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const cron = params.get('cron');
    if (!cron) return null;

    return {
      cron,
      tz: params.get('tz'),
      format: params.get('format') === '6' ? 6 : null,
    };
  }

  function readSavedExpression() {
    const saved = storeGet(STORAGE.expr);
    if (!saved) return null;
    const format = Number(storeGet(STORAGE.format)) === 6 ? 6 : 5;
    return { cron: saved, format };
  }

  function applyHashState() {
    const hash = readHash();
    if (!hash) return false;
    cancelPendingInput();

    const parts = hash.cron.trim().split(/\s+/).filter(Boolean);
    const format = parts.length === 6 ? 6 : parts.length === 5 ? 5 : (hash.format || 5);

    closeEditor(false);
    if (format !== state.format) {
      state.format = format;
      updateFormatTabs();
    }

    if (hash.tz && isValidTz(hash.tz)) {
      state.tz = hash.tz;
      els.tzSelect.value = state.tz;
    }

    els.exprInput.value = parts.join(' ');
    applyExpression(els.exprInput.value, { source: 'hash' });
    return true;
  }

  /* ------------------------------------------------------------
     初始化
     ------------------------------------------------------------ */

  function bindEvents() {
    document.querySelectorAll('[data-format]').forEach((btn) => {
      btn.addEventListener('click', () => switchFormat(Number(btn.dataset.format)));
    });

    els.exprInput.addEventListener('input', () => {
      clearTimeout(inputTimer);
      const value = els.exprInput.value;
      inputTimer = setTimeout(() => {
        inputTimer = 0;
        applyExpression(value, { source: 'input' });
      }, 220);
    });

    els.exprInput.addEventListener('blur', () => {
      const value = els.exprInput.value.trim().replace(/\s+/g, ' ');
      if (value && value !== els.exprInput.value) {
        cancelPendingInput();
        els.exprInput.value = value;
        applyExpression(value, { source: 'blur' });
      }
    });

    els.exprInput.addEventListener('paste', () => {
      setTimeout(() => {
        const parts = els.exprInput.value.trim().split(/\s+/).filter(Boolean);
        if (parts.length === 6 && state.format === 5) switchFormat(6);
        else if (parts.length === 5 && state.format === 6) switchFormat(5);
      }, 0);
    });

    els.copyBtn.addEventListener('click', async () => {
      flushPendingInput();
      if (!state.expressionValid) {
        toast('表达式有误，请先修正');
        return;
      }
      const ok = await copyText(els.exprInput.value.trim());
      toast(ok ? '表达式已复制' : '复制失败，请手动选择文本');
    });

    els.shareBtn.addEventListener('click', async () => {
      flushPendingInput();
      if (!state.expressionValid) {
        toast('表达式有误，无法分享');
        return;
      }
      const ok = await copyText(buildShareUrl());
      toast(ok ? '分享链接已复制' : '复制失败，请从地址栏复制');
    });

    els.resetBtn.addEventListener('click', () => {
      cancelPendingInput();
      state.format = 5;
      updateFormatTabs();
      els.exprInput.value = DEFAULT_EXPR;
      closeEditor(false);
      applyExpression(DEFAULT_EXPR, { source: 'reset' });
      if (window.location.hash) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      toast('已重置');
    });

    els.presetBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      setPresetMenu(els.presetMenu.hidden);
    });

    els.presetMenu.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-preset]');
      if (!btn) return;
      const preset = PRESETS[Number(btn.dataset.preset)];
      if (!preset) return;
      setPresetMenu(false);
      applyPreset(preset.cron, preset.format);
    });

    document.addEventListener('click', (event) => {
      if (!els.presetMenu.hidden && !event.target.closest('.preset-wrap')) {
        setPresetMenu(false);
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        setPresetMenu(false);
        if (state.active) closeEditor();
      }
    });

    els.fieldGrid.addEventListener('click', onFieldGridClick);
    els.fieldEditor.addEventListener('click', onEditorClick);
    els.fieldEditor.addEventListener('change', onEditorChange);
    els.fieldEditor.addEventListener('input', onEditorInput);

    els.tzSelect.addEventListener('change', () => {
      state.tz = els.tzSelect.value;
      storeSet(STORAGE.tz, state.tz);
      renderRuns();
    });

    els.countSelect.addEventListener('change', () => {
      state.count = Number(els.countSelect.value) || 10;
      storeSet(STORAGE.count, String(state.count));
      updateFormatTabs();
      renderRuns();
    });

    els.refreshBtn.addEventListener('click', () => {
      renderRuns();
      toast('已刷新预览');
    });

    els.downloadBtn.addEventListener('click', downloadCrontab);

    document.querySelectorAll('.example').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyPreset(btn.dataset.cron);
      });
    });

    els.githubLink.href = GITHUB_URL || '#';
    if (GITHUB_URL) els.githubLink.hidden = false;

    setInterval(() => {
      if (!document.hidden && state.expressionValid) renderRuns();
    }, 30000);

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.expressionValid) renderRuns();
    });

    window.addEventListener('hashchange', () => {
      applyHashState();
    });
  }

  function init() {
    initTheme();
    $('year').textContent = String(new Date().getFullYear());
    renderPresets();
    populateTimezones();

    const hash = readHash();
    const saved = hash ? null : readSavedExpression();
    const initial = hash?.cron || saved?.cron || DEFAULT_EXPR;

    if (hash?.tz && isValidTz(hash.tz)) {
      state.tz = hash.tz;
      els.tzSelect.value = state.tz;
    }

    const parts = initial.trim().split(/\s+/).filter(Boolean);
    let format = hash?.format || saved?.format || 5;
    if (parts.length === 6) format = 6;
    else if (parts.length === 5) format = 5;

    state.format = format;
    updateFormatTabs();
    els.exprInput.value = parts.join(' ');
    const savedCount = Number(storeGet(STORAGE.count));
    state.count = [5, 10, 20, 50].includes(savedCount) ? savedCount : 10;
    els.countSelect.value = String(state.count);
    updateFormatTabs();
    renderFieldCards();
    applyExpression(els.exprInput.value, { source: 'init' });
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
