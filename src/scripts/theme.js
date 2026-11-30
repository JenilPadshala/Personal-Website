export function initializeTheme() {
 const preference = matchMedia('(prefers-color-scheme: dark)');
 const refresh = () => {
  const dark = document.documentElement.dataset.theme === 'dark';
  document.querySelectorAll('.theme-toggle').forEach(button => {
   button.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
   button.setAttribute('aria-pressed',String(dark));
   button.querySelector('.theme-symbol').textContent = dark ? '☀' : '◐';
   button.querySelector('.theme-label').textContent = dark ? 'Light mode' : 'Dark mode';
  });
 };
 document.querySelectorAll('.theme-toggle').forEach(button => button.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('vault-theme',next); } catch {}
  refresh();
 }));
 preference.addEventListener('change', () => {try {if (localStorage.getItem('vault-theme')) return;} catch {} document.documentElement.dataset.theme = preference.matches ? 'dark' : 'light'; refresh();});
 window.addEventListener('storage',event => {if (event.key === 'vault-theme') {document.documentElement.dataset.theme = event.newValue === 'dark' ? 'dark' : event.newValue === 'light' ? 'light' : preference.matches ? 'dark' : 'light'; refresh();}});
 refresh();
}
