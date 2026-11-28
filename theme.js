(() => {
  const preference = window.matchMedia('(prefers-color-scheme: dark)');
  const sync = () => {
    document.documentElement.dataset.theme = preference.matches ? 'dark' : 'light';
  };
  sync();
  preference.addEventListener('change', sync);
})();
