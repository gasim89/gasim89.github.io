(function () {
  if (document.querySelector('.bottom-nav')) return;
  var icons = {
    apps: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>',
    games: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8h10a5 5 0 0 1 5 5v1a3 3 0 0 1-5.4 1.8L15 14H9l-1.6 1.8A3 3 0 0 1 2 14v-1a5 5 0 0 1 5-5Z"/><path d="M7 11v4M5 13h4"/><circle cx="16.5" cy="11.5" r=".8" fill="currentColor"/><circle cx="19" cy="14" r=".8" fill="currentColor"/></svg>',
    books: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v17.5H7.5A2.5 2.5 0 0 0 5 22Z"/><path d="M5 19.5V4.5M20 19.5H7.5"/></svg>',
    account: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg>'
  };
  var path = location.pathname;
  var active = /upload|console|developer-guide/.test(path) ? 'account' : (location.hash || '').replace('#', '');
  var nav = document.createElement('nav');
  nav.className = 'bottom-nav';
  nav.setAttribute('aria-label', 'تنقل المتجر');
  nav.innerHTML = [
    ['apps', 'التطبيقات', '/index.html#apps'],
    ['games', 'الألعاب', '/index.html#games'],
    ['books', 'الكتب', '/index.html#books'],
    ['account', 'حسابي', '/upload.html']
  ].map(function (item) {
    return '<a class="bottom-nav-item' + (active === item[0] ? ' active' : '') + '" href="' + item[2] + '">' + icons[item[0]] + '<span>' + item[1] + '</span></a>';
  }).join('');
  document.body.appendChild(nav);
})();
