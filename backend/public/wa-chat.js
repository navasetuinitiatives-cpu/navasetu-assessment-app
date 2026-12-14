/* Floating "Chat with NavaSetu on WhatsApp" button for the student pages. Replies are by a person, so the note says so politely. */
(function () {
  if (window.__nsWaLoaded) return; window.__nsWaLoaded = true;
  var NUM = '918448835109';
  var G = '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path fill="#fff" d="M16.04 3C9.4 3 4 8.38 4 15.01c0 2.12.55 4.18 1.6 6L4 29l8.2-1.56a12.03 12.03 0 0 0 3.84.62C22.68 28.06 28 22.66 28 16.03 28 9.4 22.68 3 16.04 3zm0 22.04c-1.2 0-2.38-.2-3.5-.6l-.5-.18-4.86.92.95-4.7-.2-.5a9.93 9.93 0 0 1-1.5-5.2c0-5.5 4.5-9.97 10.05-9.97 5.5 0 10 4.46 10 9.97 0 5.5-4.5 10.26-10.44 10.26zm5.5-7.5c-.3-.15-1.8-.9-2.08-1-.28-.1-.48-.15-.68.15-.2.3-.78 1-.96 1.2-.18.2-.35.22-.65.07-.3-.15-1.28-.47-2.44-1.5-.9-.8-1.5-1.8-1.68-2.1-.18-.3-.02-.46.13-.6.14-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.38-.03-.53-.07-.15-.68-1.65-.93-2.25-.25-.6-.5-.5-.68-.5h-.58c-.2 0-.53.08-.8.38-.28.3-1.06 1.03-1.06 2.5s1.08 2.9 1.23 3.1c.15.2 2.1 3.2 5.1 4.5.7.3 1.26.5 1.7.64.72.23 1.37.2 1.88.12.58-.08 1.8-.74 2.05-1.45.25-.7.25-1.3.18-1.45-.08-.14-.28-.22-.58-.37z"/></svg>';
  var css = '#nswa{position:fixed;right:16px;bottom:16px;z-index:60;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}' +
    '#nswa .fab{width:58px;height:58px;border-radius:50%;background:#25D366;border:0;box-shadow:0 6px 18px rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}' +
    '#nswa .fab:hover{transform:scale(1.05)}#nswa .pop{display:none;position:absolute;right:0;bottom:70px;width:min(320px,calc(100vw - 32px));background:#fff;color:#1f2937;border-radius:16px;box-shadow:0 12px 34px rgba(0,0,0,.28);overflow:hidden}' +
    '#nswa.open .pop{display:block}#nswa .ph{background:#075E54;color:#fff;padding:12px 14px;font-weight:600;font-size:.95rem}#nswa .pb{padding:14px;font-size:.88rem;line-height:1.5}' +
    '#nswa .pb p{margin:0 0 10px}#nswa .pb small{display:block;color:#6b7280;margin-bottom:12px}#nswa .go{display:block;text-align:center;background:#25D366;color:#fff;text-decoration:none;font-weight:700;border-radius:10px;padding:11px}' +
    '#nswa .x{float:right;background:none;border:0;color:#fff;font-size:1.2rem;cursor:pointer;line-height:1}@media print{#nswa{display:none}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var box = document.createElement('div'); box.id = 'nswa';
  box.innerHTML = '<div class="pop" role="dialog" aria-label="Chat with NavaSetu"><div class="ph"><button class="x" aria-label="Close">&times;</button>Chat with NavaSetu</div><div class="pb"><p>Hello! Tap below to start a WhatsApp chat with the NavaSetu team.</p><small>Our counsellors reply personally, by hand, so a response may take a little time. We read every message and will get back to you as soon as we can. Thank you for your patience.</small><a class="go" target="_blank" rel="noopener" href="#">Start WhatsApp chat</a></div></div><button class="fab" aria-label="Chat with NavaSetu on WhatsApp">' + G + '</button>';
  document.body.appendChild(box);
  var go = box.querySelector('.go');
  function msg() { var c = {}; try { c = (window.NSWA_CTX && window.NSWA_CTX()) || {}; } catch (e) {}
    var who = c.name ? 'I am ' + c.name + (c.cls ? ' (Class ' + c.cls + ')' : '') + (c.id ? ', Student ID ' + c.id : '') + '. ' : '';
    return 'Hello NavaSetu, ' + who + 'I would like some help with: '; }
  box.querySelector('.fab').onclick = function () { go.href = 'https://wa.me/' + NUM + '?text=' + encodeURIComponent(msg()); box.classList.toggle('open'); };
  box.querySelector('.x').onclick = function () { box.classList.remove('open'); };
})();
