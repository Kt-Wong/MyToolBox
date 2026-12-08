(function () {
  const viewBtn = document.getElementById('toggle-ios-view');
  const themeBtn = document.getElementById('toggle-ios-theme');
  const htmlEl = document.documentElement;

  if (!viewBtn || !themeBtn) return;

  // 1. 切换 iOS 视口尺寸
  viewBtn.addEventListener('click', () => {
    const isIOS = document.body.classList.toggle('ios-preview-mode');
    viewBtn.classList.toggle('active', isIOS);
    viewBtn.textContent = isIOS ? '🖥️ 恢复桌面视图' : '📱 模拟 iOS 视图';
  });

  // 2. 切换深色/浅色主题（兼容 data-theme 属性与 .dark 类名）
  themeBtn.addEventListener('click', () => {
    const isDark =
      htmlEl.getAttribute('data-theme') === 'dark' ||
      htmlEl.classList.contains('dark');

    if (isDark) {
      htmlEl.setAttribute('data-theme', 'light');
      htmlEl.classList.remove('dark');
      themeBtn.textContent = '🌙 浅色模式';
    } else {
      htmlEl.setAttribute('data-theme', 'dark');
      htmlEl.classList.add('dark');
      themeBtn.textContent = '☀️ 深色模式';
    }
  });
})();
