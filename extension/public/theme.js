/** Dark or light: the person's pick, or else the system's. A plain script in the head, so nothing flashes before it is decided. */
(() => {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: light)');
  const apply = () => {
    const own = localStorage.getItem('theme');
    root.dataset.theme = own === 'light' || own === 'dark' ? own : system.matches ? 'light' : 'dark';
    dispatchEvent(new Event('themechange'));
  };
  apply();
  system.addEventListener('change', apply);
  // Picked in the popup while the SolveCommit page is open, or the other way round.
  addEventListener('storage', apply);
  addEventListener('themepick', apply);
})();
