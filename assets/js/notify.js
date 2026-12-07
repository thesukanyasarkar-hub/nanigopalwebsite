/* Desktop notifications.
   - Foreground: browser Notification API (works on Vercel over https, while a tab of the site is open).
   - Background (browser closed): Web Push via sw.js + /api/push, enabled when VAPID keys are set (see README). */
(function () {
  const CFG = window.MANAN_CONFIG || {};
  let reg = null;
  const supported = () => 'Notification' in window;
  const permission = () => (supported() ? Notification.permission : 'unsupported');

  async function registerSW() {
    if (reg || !('serviceWorker' in navigator)) return reg;
    try { reg = await navigator.serviceWorker.register('sw.js'); } catch (e) { reg = null; }
    return reg;
  }
  function b64ToUint8(b64) {
    const p = '='.repeat((4 - (b64.length % 4)) % 4); const s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  }
  async function enable(user) {
    if (!supported()) throw new Error('This browser does not support desktop notifications.');
    let p = Notification.permission;
    if (p === 'default') p = await Notification.requestPermission();
    if (p !== 'granted') throw new Error('Notifications are blocked. Allow them from the padlock icon in the address bar.');
    await registerSW();
    if (reg && CFG.vapidPublicKey && DB.mode === 'live' && 'PushManager' in window) {
      try {
        const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(CFG.vapidPublicKey) }));
        await fetch((CFG.apiBase || '/api') + '/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'subscribe', user_id: user.id, role: user.role, subscription: sub }) });
      } catch (e) { console.warn('Background push not set up:', e.message); }
    }
    await DB.update('profiles', user.id, { notify: { ...(user.notify || {}), push: true } });
    show('Notifications are on', 'You will get a desktop alert for new activity.', location.href);
  }
  async function disable(user) { await DB.update('profiles', user.id, { notify: { ...(user.notify || {}), push: false } }); }
  async function show(title, body, url) {
    UI.toast(title, body);
    if (permission() !== 'granted') return;
    try {
      const r = reg || (await registerSW());
      if (r && r.showNotification) await r.showNotification(title, { body, icon: 'assets/img/icon.png', data: { url: url || location.href }, tag: title + body });
      else { const n = new Notification(title, { body }); n.onclick = () => { window.focus(); if (url) location.href = url; }; }
    } catch (e) { try { new Notification(title, { body }); } catch (e2) {} }
  }
  function watchAdmin(user) {
    DB.on((ev) => {
      if (ev.local || !ev.row || ev.op !== 'insert') return;
      if (ev.table === 'queries') show(({ guidance: 'New free guidance request', video: 'New video session request', message: 'New message' })[ev.row.type] || 'New query', (ev.row.name || '') + ' just got in touch', 'admin.html#inbox');
      if (ev.table === 'bookings') show('New booking request', (ev.row.name || '') + ' · ' + ev.row.date + ' ' + ev.row.time, 'admin.html#calendar');
      if (ev.table === 'messages' && ev.row.sender === 'client') show('New chat message', String(ev.row.body).slice(0, 80), 'admin.html#inbox');
      if (ev.table === 'applications') show('New therapist application', ev.row.name || '', 'admin.html#team');
      if (ev.table === 'profiles') show('New client registered', ev.row.name || '', 'admin.html#clients');
    });
  }
  function watchClient(user, chatId) {
    DB.on((ev) => {
      if (ev.local || !ev.row) return;
      if (ev.table === 'messages' && ev.op === 'insert' && ev.row.sender === 'admin' && (!chatId || ev.row.chat_id === chatId())) show('New reply from Nani Gopal Das', String(ev.row.body).slice(0, 80), 'account.html#chat');
      if (ev.table === 'bookings' && ev.op === 'update' && ev.row.user_id === user.id) show('Booking ' + ev.row.status, ev.row.date + ' at ' + ev.row.time, 'account.html#bookings');
    });
  }
  window.Notify = { supported, permission, enable, disable, show, watchAdmin, watchClient, registerSW };
})();
