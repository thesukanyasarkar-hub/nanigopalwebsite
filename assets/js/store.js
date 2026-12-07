/* Data layer: one interface, two backends.
   DEMO  -> localStorage (works anywhere, data stays in this browser)
   LIVE  -> Supabase (auth, Postgres, storage, realtime) when config.js has keys
   Every method returns a Promise so pages never care which backend is active. */
(function () {
  const CFG = window.MANAN_CONFIG || {};
  const LIVE = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase);
  const TABLES = ['profiles', 'queries', 'bookings', 'chats', 'messages', 'posts', 'settings', 'activity', 'applications', 'staff_notes'];
  const listeners = [];
  const emit = (ev) => listeners.forEach((f) => { try { f(ev); } catch (e) { console.error(e); } });
  const now = () => new Date().toISOString();
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));

  async function sha(s) {
    try {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('manan:' + s));
      return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
    } catch (e) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return 'x' + h; }
  }
  const safeLS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  /* ---------------- DEMO backend ---------------- */
  const KEY = 'manan_db_v1', SKEY = 'manan_session';
  let mem = null;
  const bc = ('BroadcastChannel' in window) ? new BroadcastChannel('manan') : null;
  if (bc) bc.onmessage = (m) => { mem = null; emit(m.data); };
  window.addEventListener('storage', (e) => { if (e.key === KEY) { mem = null; emit({ table: '*', op: 'sync' }); } });

  function load() {
    if (mem) return mem;
    const raw = safeLS.get(KEY);
    if (raw) { try { mem = JSON.parse(raw); } catch (e) { mem = null; } }
    if (!mem) { mem = {}; TABLES.forEach((t) => (mem[t] = [])); }
    TABLES.forEach((t) => { if (!mem[t]) mem[t] = []; });
    return mem;
  }
  function persist(ev) {
    if (!safeLS.set(KEY, JSON.stringify(mem))) console.warn('Storage full or blocked: changes kept for this visit only');
    if (ev) { if (bc) bc.postMessage(ev); emit({ ...ev, local: true }); }
  }
  function matches(row, eq) { return !eq || Object.keys(eq).every((k) => row[k] === eq[k]); }

  const demo = {
    async ready() { const db = load(); if (!db.profiles.length) await seed(); },
    async list(t, o = {}) {
      let r = load()[t].filter((x) => matches(x, o.eq));
      const ord = o.order || 'created_at';
      r.sort((a, b) => (a[ord] > b[ord] ? 1 : -1) * (o.desc ? -1 : 1));
      if (o.limit) r = r.slice(0, o.limit);
      return JSON.parse(JSON.stringify(r));
    },
    async get(t, id) { const r = load()[t].find((x) => x.id === id); return r ? JSON.parse(JSON.stringify(r)) : null; },
    async insert(t, row) {
      const r = { id: uid(), created_at: now(), ...row };
      load()[t].push(r); persist({ table: t, op: 'insert', row: r }); return r;
    },
    async update(t, id, patch) {
      const db = load(); const r = db[t].find((x) => x.id === id); if (!r) return null;
      Object.assign(r, patch); persist({ table: t, op: 'update', row: r }); return r;
    },
    async upsert(t, row) { const ex = load()[t].find((x) => x.id === row.id); return ex ? demo.update(t, row.id, row) : demo.insert(t, row); },
    async remove(t, id) { const db = load(); db[t] = db[t].filter((x) => x.id !== id); persist({ table: t, op: 'delete', row: { id } }); },
    async upload(file) {
      // Stores a resized copy as a data URL (demo only). Live mode uses Supabase Storage.
      return new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => {
          const img = new Image();
          img.onload = () => {
            const max = 1400, sc = Math.min(1, max / Math.max(img.width, img.height));
            const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            res(c.toDataURL('image/jpeg', 0.82));
          };
          img.onerror = rej; img.src = fr.result;
        };
        fr.onerror = rej; fr.readAsDataURL(file);
      });
    },
    auth: {
      async signUp({ email, password, name, phone }) {
        email = email.trim().toLowerCase();
        if (load().profiles.some((p) => p.email === email)) throw new Error('An account with this email already exists. Please sign in.');
        const p = await demo.insert('profiles', { email, name, phone: phone || '', role: 'client', pass_hash: await sha(password), photo: '', source: Track.source(), last_seen: now(), notify: { push: false, email: true } });
        safeLS.set(SKEY, p.id); return strip(p);
      },
      async signIn({ email, password }) {
        email = email.trim().toLowerCase();
        const p = load().profiles.find((x) => x.email === email);
        if (!p || p.pass_hash !== await sha(password)) throw new Error('Email or password is incorrect.');
        safeLS.set(SKEY, p.id); await demo.update('profiles', p.id, { last_seen: now() }); return strip(p);
      },
      async signOut() { safeLS.del(SKEY); },
      async user() { const id = safeLS.get(SKEY); if (!id) return null; const p = load().profiles.find((x) => x.id === id); return p ? strip(p) : null; },
      async updatePassword(oldPw, newPw) {
        const id = safeLS.get(SKEY); const p = load().profiles.find((x) => x.id === id);
        if (!p) throw new Error('Please sign in again.');
        if (p.pass_hash !== await sha(oldPw)) throw new Error('Current password is incorrect.');
        await demo.update('profiles', id, { pass_hash: await sha(newPw) });
      },
      async resetPassword(email) {
        const p = load().profiles.find((x) => x.email === email.trim().toLowerCase());
        if (!p) return; // never reveal whether an email exists
        await demo.update('profiles', p.id, { pass_hash: await sha('Reset@1234') });
        return 'DEMO: password reset to Reset@1234. In live mode a reset link is emailed.';
      }
    }
  };
  function strip(p) { const c = { ...p }; delete c.pass_hash; return c; }

  /* ---------------- LIVE backend (Supabase) ---------------- */
  let sb = null, profileCache = null;
  const live = {
    async ready() { sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey); },
    async list(t, o = {}) {
      let q = sb.from(t).select('*');
      if (o.eq) Object.keys(o.eq).forEach((k) => (q = q.eq(k, o.eq[k])));
      q = q.order(o.order || 'created_at', { ascending: !o.desc });
      if (o.limit) q = q.limit(o.limit);
      const { data, error } = await q; if (error) throw error; return data;
    },
    async get(t, id) { const { data, error } = await sb.from(t).select('*').eq('id', id).maybeSingle(); if (error) throw error; return data; },
    async insert(t, row) {
      // Guests and clients may write to these tables but not read them back, so skip the read.
      if (['queries', 'applications', 'activity'].includes(t)) { const { error } = await sb.from(t).insert(row); if (error) throw error; return row; }
      const { data, error } = await sb.from(t).insert(row).select().single(); if (error) throw error; return data;
    },
    async update(t, id, patch) { const { data, error } = await sb.from(t).update(patch).eq('id', id).select().single(); if (error) throw error; if (t === 'profiles') profileCache = null; return data; },
    async upsert(t, row) { const { data, error } = await sb.from(t).upsert(row).select().single(); if (error) throw error; return data; },
    async remove(t, id) { const { error } = await sb.from(t).delete().eq('id', id); if (error) throw error; },
    async upload(file) {
      const path = 'uploads/' + Date.now() + '-' + file.name.replace(/[^a-z0-9.]+/gi, '-').toLowerCase();
      const { error } = await sb.storage.from('media').upload(path, file, { upsert: true }); if (error) throw error;
      return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
    },
    auth: {
      async signUp({ email, password, name, phone }) {
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name, phone, source: Track.source() }, emailRedirectTo: location.origin + '/account.html' } });
        if (error) throw error; profileCache = null;
        if (!data.session) throw new Error('Check your email to confirm your account, then sign in.');
        return live.auth.user();
      },
      async signIn({ email, password }) {
        const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw new Error('Email or password is incorrect.');
        profileCache = null; const u = await live.auth.user(); if (u) live.update('profiles', u.id, { last_seen: now() }).catch(() => {}); return u;
      },
      async signOut() { profileCache = null; await sb.auth.signOut(); },
      async user() {
        if (profileCache) return profileCache;
        const { data } = await sb.auth.getUser(); if (!data.user) return null;
        profileCache = await live.get('profiles', data.user.id); return profileCache;
      },
      async updatePassword(oldPw, newPw) {
        const u = await live.auth.user(); if (!u) throw new Error('Please sign in again.');
        const chk = await sb.auth.signInWithPassword({ email: u.email, password: oldPw }); if (chk.error) throw new Error('Current password is incorrect.');
        const { error } = await sb.auth.updateUser({ password: newPw }); if (error) throw error;
      },
      async resetPassword(email) {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/login.html#newpass' }); if (error) throw error;
        return 'If an account exists for this email, a reset link is on its way.';
      },
      async setNewPassword(pw) { const { error } = await sb.auth.updateUser({ password: pw }); if (error) throw error; }
    },
    subscribe() {
      const tables = ['queries', 'bookings', 'messages', 'chats', 'profiles', 'applications'];
      if (CFG.proxied) {
        // Behind the /sb proxy websockets don't pass, so check for new rows every 15 seconds instead.
        let since = new Date().toISOString();
        setInterval(async () => {
          if (document.hidden) return;
          const { data: s } = await sb.auth.getSession().catch(() => ({ data: {} })); if (!s || !s.session) return;
          const mark = new Date().toISOString();
          for (const t of tables) {
            const { data } = await sb.from(t).select('*').gt('created_at', since).order('created_at', { ascending: true }).limit(20);
            (data || []).forEach((row) => emit({ table: t, op: 'insert', row }));
          }
          since = mark;
        }, 15000);
        return;
      }
      tables.forEach((t) => {
        sb.channel('rt-' + t).on('postgres_changes', { event: '*', schema: 'public', table: t }, (p) => {
          emit({ table: t, op: p.eventType.toLowerCase(), row: p.new && Object.keys(p.new).length ? p.new : p.old });
        }).subscribe();
      });
    }
  };

  /* ---------------- traffic source tracking ---------------- */
  const Track = {
    capture() {
      if (safeLS.get('manan_src')) return;
      const u = new URLSearchParams(location.search);
      let s = u.get('utm_source') || u.get('ref') || '';
      if (!s && document.referrer) { try { const h = new URL(document.referrer).hostname; if (h !== location.hostname) s = h.replace(/^www\./, ''); } catch (e) {} }
      safeLS.set('manan_src', s || 'Direct');
    },
    source() { return safeLS.get('manan_src') || 'Direct'; }
  };
  Track.capture();

  // In live mode, never let a failed read blank the page: log it, show one notice, return empty.
  let warned = false;
  function dbWarn(e) {
    console.error('Database error:', e);
    if (warned) return; warned = true;
    const msg = (e && (e.message || e.hint || e.code)) || String(e);
    const show = () => { const d = document.createElement('div'); d.className = 'demo-bar'; d.style.background = '#4a2a1a';
      d.textContent = 'Database not reachable: ' + msg + '. Showing built-in content.'; document.body.prepend(d); };
    document.body ? show() : document.addEventListener('DOMContentLoaded', show);
  }
  if (LIVE) {
    const timed = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('the database took too long to answer')), ms))]);
    const rl = live.list, rg = live.get;
    live.list = async (...a) => { try { return await timed(rl(...a), 5000); } catch (e) { dbWarn(e); return []; } };
    live.get = async (...a) => { try { return await timed(rg(...a), 5000); } catch (e) { dbWarn(e); return null; } };
    const ru = live.auth.user;
    live.auth.user = async () => { try { return await timed(ru(), 5000); } catch (e) { dbWarn(e); return null; } };
  }
  const B = LIVE ? live : demo;
  let readyP = null;
  window.DB = {
    mode: LIVE ? 'live' : 'demo',
    ready() { if (!readyP) readyP = B.ready().then(() => { if (LIVE) live.subscribe(); }); return readyP; },
    list: (...a) => window.DB.ready().then(() => B.list(...a)),
    get: (...a) => window.DB.ready().then(() => B.get(...a)),
    insert: (...a) => window.DB.ready().then(() => B.insert(...a)),
    update: (...a) => window.DB.ready().then(() => B.update(...a)),
    upsert: (...a) => window.DB.ready().then(() => B.upsert(...a)),
    remove: (...a) => window.DB.ready().then(() => B.remove(...a)),
    upload: (...a) => window.DB.ready().then(() => B.upload(...a)),
    on(f) { listeners.push(f); },
    auth: new Proxy({}, { get: (_, k) => (...a) => window.DB.ready().then(() => B.auth[k](...a)) }),
    async busySlots() {
      // Taken slots, without exposing who booked them (live mode uses a secure database function).
      await window.DB.ready();
      if (LIVE) { try { const { data, error } = await Promise.race([sb.rpc('busy_slots'), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000))]); if (error) { dbWarn(error); return []; } return data || []; } catch (e) { dbWarn(e); return []; } }
      return load().bookings.filter((b) => b.status !== 'cancelled').map((b) => ({ date: b.date, time: b.time }));
    },
    async log(user_id, event) { try { await window.DB.insert('activity', { user_id, event }); } catch (e) {} },
    settings() { return (this._sp = this._sp || this._settings()); },
    async _settings() {
      let s = null; try { s = await window.DB.get('settings', 'site'); } catch (e) { s = null; }
      const m = Object.assign({}, DEFAULT_SETTINGS, s || {});
      ['images', 'contact', 'availability'].forEach((k) => { m[k] = Object.assign({}, DEFAULT_SETTINGS[k], (s && s[k]) || {}); });
      return m;
    },
    async saveSettings(patch) { const s = await window.DB.settings(); const r = await window.DB.upsert('settings', { ...s, ...patch, id: 'site' }); this._sp = null; return r; },
    resetDemo() { safeLS.del(KEY); safeLS.del(SKEY); mem = null; },
    sha
  };

  const DEFAULT_SETTINGS = {
    id: 'site',
    images: {
      about: 'assets/img/therapist.jpg', approach: 'assets/img/room.jpg',
      connect: 'assets/img/session.jpg', guidance: 'assets/img/session.jpg', login: 'assets/img/room.jpg'
    },
    contact: { phone: '+91 62902 33048', whatsapp: '916290233048', email: 'das.nanigopal08@gmail.com',
      address: 'BHIVE Premium HSR Sector 6, L-148, 5th Main Road, near Rajesh Jewellers, Sector 6, HSR Layout, Bengaluru, Karnataka 560102' },
    calendly_url: '',
    free_call_mins: 15,
    availability: { days: [1, 2, 3, 4, 5, 6], start: '10:00', end: '19:00', slot: 60, blocked: [] }
  };
  window.DB.DEFAULT_SETTINGS = DEFAULT_SETTINGS;

  /* ---------------- demo seed ---------------- */
  async function seed() {
    const db = load(); TABLES.forEach((t) => (db[t] = []));
    const d = (days, h = 10) => { const x = new Date(); x.setDate(x.getDate() + days); x.setHours(h, 0, 0, 0); return x.toISOString(); };
    const ymd = (days) => { const x = new Date(); x.setDate(x.getDate() + days); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    const admin = { id: 'admin-1', created_at: d(-30), email: 'das.nanigopal08@gmail.com', name: 'Nani Gopal Das', phone: '+91 62902 33048', role: 'admin', pass_hash: await sha('Manan@2026'), photo: '', source: '-', last_seen: now(), notify: { push: false, email: true }, client_status: '' };
    const C = [
      ['Priya S.', 'priya@example.com', 'Google', 'New', -0.1],
      ['Rahul M.', 'rahul@example.com', 'Google', 'Free call done', -1],
      ['Anita Das', 'anita@example.com', 'Instagram', 'Contacted', -1.5],
      ['Mrs Banerjee', 'banerjee@example.com', 'Referral', 'Session booked', -5],
      ['Arjun K.', 'arjun@example.com', 'Instagram', 'Contacted', -2],
      ['Joydeep B.', 'joydeep@example.com', 'Referral', 'In therapy', -40]
    ];
    db.profiles.push(admin);
    const pw = await sha('Demo@1234');
    C.forEach((c, i) => db.profiles.push({ id: 'client-' + i, created_at: d(c[4]), email: c[1], name: c[0], phone: '+91 9' + (8000000000 + i * 1111111).toString().slice(0, 9), role: 'client', pass_hash: pw, photo: '', source: c[2], last_seen: d(c[4] / 2), notify: { push: false, email: true }, client_status: c[3] }));
    const Q = [
      ['client-0', 'guidance', 'New', -0.1, { for: 'Myself', concerns: ['Stress or anxiety', 'Work or job worries'], duration: '1 to 6 months', impact: 'Quite a lot', before: 'No, this is my first time', mode: 'WhatsApp', language: 'English', note: 'Deadlines are keeping me awake most nights.' }],
      ['client-2', 'guidance', 'Contacted', -1.5, { for: 'My partner and me', concerns: ['Relationship or marriage'], duration: '6 to 12 months', impact: 'Quite a lot', before: 'No, this is my first time', mode: 'Video call', language: 'Bengali', note: 'We live in different cities for work.' }],
      ['client-1', 'video', 'Contacted', -1, { preferred: 'Evenings after 7 pm', language: 'Hindi', concern: 'Low mood', note: 'Is the video session secure?' }],
      [null, 'message', 'New', -1.2, { topic: 'Legal anxiety', note: 'A court case is affecting my sleep and work. Do you help with this?' }],
      ['client-4', 'guidance', 'Contacted', -2, { for: 'Myself', concerns: ['Studies or exams'], duration: 'Less than a month', impact: 'A little', before: 'No, this is my first time', mode: 'Phone call', language: 'English', note: 'Board exams in March.' }]
    ];
    Q.forEach((q, i) => {
      const p = db.profiles.find((x) => x.id === q[0]);
      db.queries.push({ id: 'q-' + i, created_at: d(q[3]), user_id: q[0], type: q[1], status: q[2], name: p ? p.name : 'Vikram R.', email: p ? p.email : 'vikram@example.com', phone: p ? p.phone : '+91 99000 11223', data: q[4] });
    });
    db.bookings.push(
      { id: 'b-0', created_at: d(-1), user_id: 'client-1', name: 'Rahul M.', date: ymd(1), time: '11:00', mode: 'Video call', kind: 'Free guidance call', status: 'confirmed', note: '' },
      { id: 'b-1', created_at: d(-5), user_id: 'client-3', name: 'Mrs Banerjee', date: ymd(2), time: '15:00', mode: 'In person', kind: 'Session', status: 'confirmed', note: 'Family session' },
      { id: 'b-2', created_at: d(-0.1), user_id: 'client-0', name: 'Priya S.', date: ymd(3), time: '17:00', mode: 'WhatsApp', kind: 'Free guidance call', status: 'pending', note: '' }
    );
    const chats = [['client-0', [['client', 'Hello, I filled the questionnaire. Should I prepare anything?', -0.1]]],
      ['client-3', [['client', 'My father keeps forgetting things. Can you help us as a family?', -3], ['admin', 'Yes. Families are welcome together. I have confirmed Thursday at 3 pm.', -2.9]]],
      ['client-1', [['client', 'Is the video session secure?', -1], ['admin', 'Yes. You will receive a private link before the session.', -0.9]]]];
    chats.forEach((c, i) => {
      const p = db.profiles.find((x) => x.id === c[0]);
      const last = c[1][c[1].length - 1];
      db.chats.push({ id: 'c-' + i, created_at: d(c[1][0][2]), user_id: c[0], name: p.name, unread_admin: last[0] === 'client', unread_client: last[0] === 'admin', updated_at: d(last[2]), last: last[1] });
      c[1].forEach((m, j) => db.messages.push({ id: 'm-' + i + '-' + j, created_at: d(m[2]), chat_id: 'c-' + i, sender: m[0], body: m[1] }));
    });
    const posts = [
      ['five-signs-job-anxiety', 'Work & stress', 'Five signs your job anxiety needs attention', 'assets/img/job.jpg', 'Sunday-night dread, constant checking of email, trouble switching off. Here is how to tell ordinary pressure from anxiety that needs support.',
        'Most of us feel pressure at work. It becomes a problem when it does not switch off.\n\n1. You dread Sunday evenings every week.\n2. You check email late at night "just in case".\n3. Small mistakes keep you awake.\n4. You feel tired even after a full night of sleep.\n5. You have started avoiding colleagues or meetings.\n\nIf three or more sound familiar, it is worth talking to someone. A few sessions of CBT can teach practical ways to set limits, quieten worry and sleep better.'],
      ['legal-anxiety-coping', 'Legal stress', 'Legal anxiety is real. Here is how to cope', 'assets/img/session.jpg', 'Court dates, uncertainty and waiting can take over your life. Some ways to keep steady while a case runs its course.',
        'A legal case can last months or years. The uncertainty is often harder than the case itself.\n\nSeparate what you can control (preparing documents, speaking to your lawyer) from what you cannot (dates, the other side). Set a fixed "worry time" each day. Keep up sleep, food and movement.\n\nHaving practised at the Calcutta High Court, I understand how the process feels from the inside. Therapy can give you a steady place while it runs its course.'],
      ['exam-season-panic', 'Students', 'Exam season: keeping panic in check', 'assets/img/student.jpg', 'A simple plan for students and parents to get through exam weeks with less panic.',
        'Panic before exams is common, and it is manageable.\n\nBreak study into 45-minute blocks with real breaks. Sleep at least seven hours; memory needs it. Before the exam, try slow breathing: in for four counts, out for six.\n\nParents: ask how they are feeling, not only how much they studied.'],
      ['couples-five-minute-checkin', 'Relationships', 'The five-minute check-in that saves arguments', 'assets/img/couple.jpg', 'A small daily habit that helps couples stay close and catch problems early.',
        'Each evening, take five minutes, phones away. Each person shares one good thing from the day, one hard thing and one thing they need from the other.\n\nListen without fixing. Couples who keep this up often find small problems stop growing into big ones.']
    ];
    posts.forEach((p, i) => db.posts.push({ id: 'p-' + i, created_at: d(-3 - i * 4), slug: p[0], cat: p[1], title: p[2], img: p[3], excerpt: p[4], body: p[5], published: true, author: 'Nani Gopal Das' }));
    db.settings.push(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)));
    db.activity.push({ id: 'a-0', created_at: d(-0.1), user_id: 'client-0', event: 'Submitted free guidance questionnaire' }, { id: 'a-1', created_at: d(-0.1), user_id: 'client-0', event: 'Requested a free call' }, { id: 'a-2', created_at: d(-5), user_id: 'client-3', event: 'Booked a session' });
    db.applications.push({ id: 'ap-0', created_at: d(-4), name: 'Dr. Meera Iyer', email: 'meera@example.com', phone: '+91 98450 00000', degree: 'M.Phil Clinical Psychology', rci: 'A12345', experience: '8 years', languages: 'English, Tamil, Hindi', about: 'Specialises in anxiety and adolescent counselling.', status: 'pending' });
    persist(null);
  }
})();
