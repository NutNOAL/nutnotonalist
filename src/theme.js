const preferenceKey = 'nutnoal-theme';
const system = matchMedia('(prefers-color-scheme: dark)');
const control = document.createElement('button');
control.type = 'button';
control.id = 'themePreference';
let preference = 'system';
try { preference = localStorage.getItem(preferenceKey) || 'system'; } catch {}
if (!['light', 'dark', 'system'].includes(preference)) preference = 'system';
const icons = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.5 13.2A8.6 8.6 0 0 1 10.8 3.5a8.6 8.6 0 1 0 9.7 9.7Z"/>'
};
document.querySelector('.header-wallet').prepend(control);
function applyTheme() {
  const dark = preference === 'dark' || (preference === 'system' && system.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  control.setAttribute('aria-label', label);
  control.title = label;
  control.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dark ? icons.sun : icons.moon}</svg>`;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101c25' : '#172b3a');
}
control.addEventListener('click', () => {
  preference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(preferenceKey, preference); } catch {}
  applyTheme();
});
system.addEventListener('change', applyTheme);
applyTheme();
