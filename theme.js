// Runs before the first paint, so a dark or high-contrast page never flashes light. It is a file because the CSP allows no inline scripts.
(function () {
  var root = document.documentElement
  function get(k) { try { return localStorage.getItem('aram-caller.' + k) } catch (e) { return null } }
  function on(q) { return !!window.matchMedia && matchMedia(q).matches }
  var t = get('theme')
  root.dataset.theme = t === 'dark' || t === 'contrast' ? t : t !== 'system' ? 'light' : on('(prefers-contrast: more)') ? 'contrast' : on('(prefers-color-scheme: dark)') ? 'dark' : 'light'
  root.lang = get('lang') === 'ta' ? 'ta' : 'en'
})()
