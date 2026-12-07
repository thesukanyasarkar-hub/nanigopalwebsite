/* Shared UI: header, footer, toasts, helpers, image + contact binding */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function parseYmd(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  function fmtDate(s) { const d = parseYmd(s); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function ago(iso) {
    if (!iso) return '-';
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 172800) return 'yesterday'; const d = new Date(iso); return d.getDate() + ' ' + MONTHS[d.getMonth()];
  }
  function toast(title, body) {
    let w = $('.toast-wrap'); if (!w) { w = document.createElement('div'); w.className = 'toast-wrap'; w.setAttribute('aria-live', 'polite'); document.body.appendChild(w); }
    const t = document.createElement('div'); t.className = 'toast-x'; t.innerHTML = '<b>' + esc(title) + '</b>' + (body ? esc(body) : '');
    w.appendChild(t); setTimeout(() => t.remove(), 5000);
  }
  function setBusy(btn, on, label) {
    if (!btn) return; if (on) { btn.dataset.l = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>' + (label || 'Please wait'); }
    else { btn.disabled = false; if (btn.dataset.l) btn.innerHTML = btn.dataset.l; }
  }
  const qs = (k) => new URLSearchParams(location.search).get(k);

  async function header(active) {
    const u = await DB.auth.user();
    const s = await DB.settings();
    const links = [['concerns.html', 'Concerns'], ['therapies.html', 'Therapies'], ['about.html', 'About'], ['blog.html', 'Blog'], ['connect.html', 'Contact']];
    const right = u
      ? `<a class="btn btn-ghost btn-sm" href="${u.role === 'client' ? 'account.html' : 'admin.html'}"><i class="bi bi-person-circle me-1"></i>${u.role === 'client' ? 'My account' : 'Dashboard'}</a>`
      : `<a class="nav-link px-2" href="login.html">Sign in</a>`;
    const demo = DB.mode === 'demo' ? `<div class="demo-bar">Demo mode: data is saved in this browser only. Try admin <b>das.nanigopal08@gmail.com</b> / <b>Manan@2026</b>, or client <b>priya@example.com</b> / <b>Demo@1234</b>. <a href="#" id="resetDemo">Reset demo data</a></div>` : '';
    const el = document.createElement('div');
    el.innerHTML = `${demo}<nav class="navbar navbar-expand-lg site-nav"><div class="container-x w-100 d-flex flex-wrap align-items-center justify-content-between">
      <a class="brand" href="index.html">manan<span>.</span></a>
      <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-controls="mainNav" aria-expanded="false" aria-label="Menu"><span class="navbar-toggler-icon"></span></button>
      <div class="collapse navbar-collapse justify-content-end" id="mainNav">
        <ul class="navbar-nav me-lg-3">${links.map((l) => `<li class="nav-item"><a class="nav-link${active === l[0] ? ' active' : ''}" href="${l[0]}">${l[1]}</a></li>`).join('')}</ul>
        <div class="d-flex align-items-center gap-2 py-2 py-lg-0">${right}<a class="btn btn-coral btn-sm" href="book.html">Book now</a></div>
      </div></div></nav>`;
    document.body.prepend(el);
    const r = $('#resetDemo'); if (r) r.onclick = (e) => { e.preventDefault(); if (confirmBox('Reset all demo data in this browser?')) { DB.resetDemo(); location.reload(); } };
    bindSite(s);
    return u;
  }
  function confirmBox(msg) { try { return window.confirm(msg); } catch (e) { return true; } }

  async function footer() {
    reveal();
    const s = await DB.settings(); const c = s.contact;
    const f = document.createElement('footer'); f.className = 'site-foot';
    f.innerHTML = `<div class="container-x py-5"><div class="row g-4">
      <div class="col-md-4"><div class="brand mb-2">manan<span>.</span></div><div>Psychotherapy &amp; Counselling by Nani Gopal Das</div>
        <div class="mt-3 d-flex gap-2 flex-wrap"><a class="chip" href="free-guidance.html">Free guidance call</a><a class="chip" href="join.html">Join as a therapist</a></div></div>
      <div class="col-md-4"><div class="text-white fw-semibold mb-1">Visit</div>${esc(c.address)}</div>
      <div class="col-md-4"><div class="text-white fw-semibold mb-1">Contact</div>
        <a href="tel:${esc(c.phone.replace(/\s/g, ''))}">${esc(c.phone)}</a> (call / WhatsApp)<br><a href="mailto:${esc(c.email)}">${esc(c.email)}</a>
        <div class="mt-2"><a href="legal.html#privacy">Privacy</a> · <a href="legal.html#terms">Terms</a> · <a href="legal.html#disclaimer">Disclaimer</a></div></div>
    </div></div>
    <div class="container-x py-3" style="border-top:1px solid #1a2a36">Not for emergencies. In a crisis call <b class="text-white">Tele-MANAS 14416</b> (free, 24×7) or <b class="text-white">112</b>.</div>`;
    document.body.appendChild(f);
    const wa = document.createElement('a');
    wa.href = 'https://wa.me/' + c.whatsapp + '?text=' + encodeURIComponent("Hello, I'd like to know more about counselling.");
    wa.setAttribute('aria-label', 'Chat on WhatsApp'); wa.target = '_blank'; wa.rel = 'noopener';
    wa.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:1500;width:54px;height:54px;border-radius:50%;background:#25d366;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 24px rgba(0,0,0,.4)';
    wa.innerHTML = '<i class="bi bi-whatsapp" style="font-size:26px;color:#fff"></i>';
    document.body.appendChild(wa);
    reveal();
  }
  function bindSite(s) {
    $$('[data-img]').forEach((im) => { const k = im.dataset.img; if (s.images[k]) im.src = s.images[k]; });
    const c = s.contact;
    $$('[data-c]').forEach((el) => {
      const k = el.dataset.c;
      if (k === 'phone') { el.textContent = c.phone; if (el.tagName === 'A') el.href = 'tel:' + c.phone.replace(/\s/g, ''); }
      if (k === 'email') { el.textContent = c.email; if (el.tagName === 'A') el.href = 'mailto:' + c.email; }
      if (k === 'address') el.textContent = c.address;
      if (k === 'wa' && el.tagName === 'A') el.href = 'https://wa.me/' + c.whatsapp;
      if (k === 'tel' && el.tagName === 'A') el.href = 'tel:' + c.phone.replace(/\s/g, '');
      if (k === 'mins') el.textContent = s.free_call_mins;
    });
  }
  function reveal() {
    const els = $$('.reveal'); if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('shown')); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('shown'); io.unobserve(e.target); } }), { threshold: 0.12 });
    els.forEach((e) => io.observe(e));
  }
  async function requireAuth(roles) {
    const u = await DB.auth.user();
    if (!u) { location.href = 'login.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search + location.hash); return null; }
    if (roles && !roles.includes(u.role)) { location.href = u.role === 'client' ? 'account.html' : 'admin.html'; return null; }
    DB.update('profiles', u.id, { last_seen: new Date().toISOString() }).catch(() => {});
    return u;
  }
  async function notifyEmail(subject, text) {
    // Live mode only: asks the Vercel function to email the admin. Silent if not deployed.
    if (DB.mode !== 'live') return;
    try { await fetch((window.MANAN_CONFIG.apiBase || '/api') + '/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject, text }) }); } catch (e) {}
  }
  function icsFor(b) {
    const [y, m, d] = b.date.split('-'); const [hh, mm] = b.time.split(':');
    const st = y + m + d + 'T' + hh + mm + '00';
    const endD = new Date(+y, +m - 1, +d, +hh, +mm + 50);
    const en = endD.getFullYear() + pad(endD.getMonth() + 1) + pad(endD.getDate()) + 'T' + pad(endD.getHours()) + pad(endD.getMinutes()) + '00';
    return { st, en };
  }
  function gcalLink(b) {
    const t = icsFor(b);
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent((b.kind || 'Session') + ' with Nani Gopal Das') + '&dates=' + t.st + '/' + t.en + '&ctz=Asia/Kolkata&details=' + encodeURIComponent('Mode: ' + b.mode + '. Manan Psychotherapy & Counselling.');
  }
  window.UI = { esc, $, $$, toast, setBusy, header, footer, reveal, requireAuth, ago, fmtDate, ymd, parseYmd, MONTHS, DAYS, qs, notifyEmail, gcalLink, bindSite, confirmBox, pad };
})();
