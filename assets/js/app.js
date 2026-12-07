/* App shell (sidebar + hash routing) and the shared Profile / Password / Notifications panel */
(function () {
  const { esc, $, $$ } = UI;

  function Shell({ user, items, onRoute, homeLabel }) {
    const side = document.createElement('aside'); side.className = 'app-side'; side.id = 'side';
    side.innerHTML = `<div class="d-flex justify-content-between align-items-center mb-4 px-2"><a class="brand" href="index.html">manan<span>.</span> <small class="text-mute fw-normal" style="font-size:12px">${esc(homeLabel)}</small></a><button class="btn btn-ghost btn-sm d-lg-none" id="sideClose" aria-label="Close menu"><i class="bi bi-x-lg"></i></button></div>
      <nav id="sideNav">${items.map((i) => `<a class="nl" href="#${i.id}" data-id="${i.id}"><span><i class="bi ${i.icon} me-2"></i>${esc(i.label)}</span><span class="badge-c d-none" data-badge="${i.id}"></span></a>`).join('')}</nav>
      <div class="mt-4 pt-3 px-2" style="border-top:1px solid #1a2a36">
        <div class="d-flex align-items-center gap-2 mb-3"><span id="meAvatar"></span><div class="small"><div class="fw-medium" id="meName">${esc(user.name)}</div><div class="text-mute">${esc(user.role)}</div></div></div>
        <a class="nl" href="index.html"><span><i class="bi bi-house me-2"></i>Website</span></a>
        <a class="nl" href="#" id="logout"><span><i class="bi bi-box-arrow-right me-2"></i>Sign out</span></a>
      </div>`;
    const top = document.createElement('div'); top.className = 'app-top';
    top.innerHTML = `<a class="brand" href="index.html">manan<span>.</span></a><button class="btn btn-ghost btn-sm" id="sideOpen" aria-label="Open menu"><i class="bi bi-list"></i></button>`;
    const main = document.createElement('main'); main.className = 'app-main'; main.id = 'view';
    const app = document.createElement('div'); app.className = 'app'; app.append(side, main);
    if (DB.mode === 'demo') { const d = document.createElement('div'); d.className = 'demo-bar'; d.innerHTML = 'Demo mode: data is saved in this browser only.'; document.body.append(d); }
    document.body.append(top, app);
    avatar($('#meAvatar'), user, 36);
    $('#sideOpen').onclick = () => side.classList.add('open');
    $('#sideClose').onclick = () => side.classList.remove('open');
    $('#logout').onclick = async (e) => { e.preventDefault(); await DB.auth.signOut(); location.href = 'login.html'; };
    function route() {
      const id = (location.hash || '#' + items[0].id).slice(1).split('/')[0];
      const it = items.find((x) => x.id === id) || items[0];
      $$('#sideNav a').forEach((a) => a.classList.toggle('on', a.dataset.id === it.id));
      side.classList.remove('open');
      main.innerHTML = '<p class="text-mute">Loading…</p>';
      Promise.resolve(onRoute(it.id, main)).catch((e) => { main.innerHTML = '<div class="card-p">Something went wrong: ' + esc(e.message) + '</div>'; console.error(e); });
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', route);
    route();
    return {
      badge(id, n) { const b = $('[data-badge="' + id + '"]'); if (!b) return; b.textContent = n; b.classList.toggle('d-none', !n); },
      rerender: route
    };
  }

  function avatar(el, user, size) {
    if (!el) return;
    el.innerHTML = user.photo
      ? `<img src="${esc(user.photo)}" alt="" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;object-position:center 30%">`
      : `<span style="width:${size}px;height:${size}px;border-radius:50%;background:var(--panel2);color:var(--sky);display:inline-flex;align-items:center;justify-content:center;font-weight:600">${esc((user.name || '?').charAt(0).toUpperCase())}</span>`;
  }

  async function Profile(el, user, { onChange, allowDelete } = {}) {
    const perm = Notify.permission();
    const pushOn = !!(user.notify && user.notify.push) && perm === 'granted';
    el.innerHTML = `<h1 class="h3 mb-4">Profile &amp; settings</h1>
    <div class="row g-4">
      <div class="col-xl-6"><form class="card-d" id="pf" novalidate>
        <h2 class="h5 mb-3">Your details</h2>
        <div class="d-flex align-items-center gap-3 mb-3"><span id="pfAv"></span>
          <div><label class="btn btn-ghost btn-sm mb-0" for="pfPhoto">Change photo</label><input type="file" id="pfPhoto" accept="image/*" class="d-none">
          ${user.photo ? '<button type="button" class="btn btn-link btn-sm text-mute" id="pfRm">Remove</button>' : ''}</div></div>
        <div class="row g-3">
          <div class="col-sm-6"><label class="form-label" for="pfName">Name</label><input class="form-control" id="pfName" value="${esc(user.name)}"></div>
          <div class="col-sm-6"><label class="form-label" for="pfPhone">Phone</label><input class="form-control" id="pfPhone" value="${esc(user.phone || '')}"></div>
          <div class="col-12"><label class="form-label" for="pfEmail">Email</label><input class="form-control" id="pfEmail" value="${esc(user.email)}" disabled><div class="form-text text-mute">Email is your sign-in and can't be changed here.</div></div>
        </div>
        <button class="btn btn-coral mt-3" type="submit">Save details</button><span class="small ms-2" id="pfMsg" role="status"></span>
      </form></div>
      <div class="col-xl-6 d-flex flex-column gap-4">
        <form class="card-d" id="pw" novalidate>
          <h2 class="h5 mb-3">Change password</h2>
          <label class="form-label" for="pwOld">Current password</label><input class="form-control" type="password" id="pwOld" autocomplete="current-password">
          <div class="row g-3 mt-0"><div class="col-sm-6"><label class="form-label" for="pwNew">New password</label><input class="form-control" type="password" id="pwNew" autocomplete="new-password" placeholder="8+ characters"></div>
          <div class="col-sm-6"><label class="form-label" for="pwNew2">Repeat new password</label><input class="form-control" type="password" id="pwNew2" autocomplete="new-password"></div></div>
          <button class="btn btn-sky mt-3" type="submit">Update password</button><span class="small ms-2" id="pwMsg" role="status"></span>
        </form>
        <div class="card-d">
          <h2 class="h5 mb-1">Desktop notifications</h2>
          <p class="text-mute small">${user.role === 'client' ? 'Get an alert when you receive a reply or a booking is confirmed.' : 'Get an alert for new questionnaires, messages, bookings, chats and applications.'}</p>
          <div class="form-check form-switch fs-5"><input class="form-check-input" type="checkbox" role="switch" id="nfPush" ${pushOn ? 'checked' : ''} ${perm === 'unsupported' ? 'disabled' : ''}><label class="form-check-label fs-6" for="nfPush">Desktop push notifications</label></div>
          <div class="form-check form-switch fs-5"><input class="form-check-input" type="checkbox" role="switch" id="nfEmail" ${!user.notify || user.notify.email !== false ? 'checked' : ''}><label class="form-check-label fs-6" for="nfEmail">Email notifications</label></div>
          <div class="small text-mute mt-2" id="nfMsg">${perm === 'denied' ? 'Notifications are blocked in this browser. Allow them from the padlock icon in the address bar, then switch on again.' : perm === 'unsupported' ? 'This browser does not support desktop notifications.' : ''}</div>
          <button class="btn btn-ghost btn-sm mt-2" id="nfTest" type="button">Send a test notification</button>
        </div>
        ${allowDelete ? `<div class="card-d"><h2 class="h5">Your data</h2><p class="text-mute small">Download what we hold about you, or ask for it to be deleted.</p><button class="btn btn-ghost btn-sm" id="dlData" type="button">Copy my data</button> <button class="btn btn-ghost btn-sm" id="delData" type="button" style="border-color:#7a3a44">Request deletion</button><div class="small mt-2" id="dataMsg"></div></div>` : ''}
      </div>
    </div>`;
    avatar($('#pfAv', el), user, 64);
    const fresh = async () => (await DB.auth.user()) || user;
    $('#pfPhoto', el).onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 8e6) { $('#pfMsg', el).innerHTML = '<span class="text-coral">Please choose an image under 8 MB.</span>'; return; }
      $('#pfMsg', el).textContent = 'Uploading…';
      try { const url = await DB.upload(f); await DB.update('profiles', user.id, { photo: url }); user.photo = url; avatar($('#pfAv', el), user, 64); avatar($('#meAvatar'), user, 36); $('#pfMsg', el).innerHTML = '<span class="text-sky">Photo updated.</span>'; onChange && onChange(); }
      catch (err) { $('#pfMsg', el).innerHTML = '<span class="text-coral">' + esc(err.message) + '</span>'; }
    };
    const rm = $('#pfRm', el); if (rm) rm.onclick = async () => { await DB.update('profiles', user.id, { photo: '' }); user.photo = ''; Profile(el, user, { onChange, allowDelete }); avatar($('#meAvatar'), user, 36); };
    $('#pf', el).onsubmit = async (e) => {
      e.preventDefault(); const name = $('#pfName', el).value.trim(); if (!name) return;
      await DB.update('profiles', user.id, { name, phone: $('#pfPhone', el).value.trim() }); user.name = name; $('#meName').textContent = name;
      $('#pfMsg', el).innerHTML = '<span class="text-sky">Saved.</span>'; onChange && onChange();
    };
    $('#pw', el).onsubmit = async (e) => {
      e.preventDefault(); const m = $('#pwMsg', el); const o = $('#pwOld', el).value, n = $('#pwNew', el).value, n2 = $('#pwNew2', el).value;
      if (n.length < 8) return (m.innerHTML = '<span class="text-coral">New password needs 8+ characters.</span>');
      if (n !== n2) return (m.innerHTML = '<span class="text-coral">New passwords do not match.</span>');
      try { await DB.auth.updatePassword(o, n); e.target.reset(); m.innerHTML = '<span class="text-sky">Password updated.</span>'; DB.log(user.id, 'Changed password'); }
      catch (err) { m.innerHTML = '<span class="text-coral">' + esc(err.message) + '</span>'; }
    };
    $('#nfPush', el).onchange = async (e) => {
      const me = await fresh();
      try { if (e.target.checked) { await Notify.enable(me); $('#nfMsg', el).innerHTML = '<span class="text-sky">Desktop notifications are on for this browser.</span>'; } else { await Notify.disable(me); $('#nfMsg', el).textContent = 'Desktop notifications are off.'; } }
      catch (err) { e.target.checked = false; $('#nfMsg', el).innerHTML = '<span class="text-coral">' + esc(err.message) + '</span>'; }
    };
    $('#nfEmail', el).onchange = async (e) => { const me = await fresh(); await DB.update('profiles', user.id, { notify: { ...(me.notify || {}), email: e.target.checked } }); };
    $('#nfTest', el).onclick = () => Notify.show('Test notification', 'Notifications from Manan will look like this.', location.href);
    if (allowDelete) {
      $('#dlData', el).onclick = async () => {
        const data = { profile: await fresh(), requests: await DB.list('queries', { eq: { user_id: user.id } }), bookings: await DB.list('bookings', { eq: { user_id: user.id } }) };
        const txt = JSON.stringify(data, null, 2);
        try { await navigator.clipboard.writeText(txt); $('#dataMsg', el).innerHTML = '<span class="text-sky">Copied to clipboard.</span>'; } catch (e2) { $('#dataMsg', el).textContent = 'Could not copy automatically.'; }
      };
      $('#delData', el).onclick = async () => {
        if (!UI.confirmBox('Send a request to delete your account and data?')) return;
        await DB.insert('queries', { type: 'message', user_id: user.id, name: user.name, email: user.email, phone: user.phone || '', status: 'New', data: { topic: 'Data deletion request', note: 'Please delete my account and data.' } });
        $('#dataMsg', el).innerHTML = '<span class="text-sky">Request sent. You will receive a confirmation by email.</span>';
      };
    }
  }

  window.App = { Shell, Profile, avatar };
})();
