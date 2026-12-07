// Vercel serverless function for background desktop push notifications.
//  POST {action:'subscribe', user_id, role, subscription}  -> saves a browser's push subscription
//  POST (Supabase Database Webhook, header x-webhook-secret)  -> sends a push for the new row
// Env vars: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:you@x.com), WEBHOOK_SECRET
const webpush = require('web-push');

const env = process.env;
const sbHeaders = () => ({ apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json' });
const sb = (path, opts = {}) => fetch(env.SUPABASE_URL + '/rest/v1/' + path, { ...opts, headers: { ...sbHeaders(), ...(opts.headers || {}) } });

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  if (!env.VAPID_PUBLIC_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) return res.status(200).json({ skipped: 'push not configured' });
  webpush.setVapidDetails(env.VAPID_SUBJECT || 'mailto:das.nanigopal08@gmail.com', env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  const body = req.body || {};

  if (body.action === 'subscribe') {
    const sub = body.subscription; if (!sub || !sub.endpoint || !body.user_id) return res.status(400).json({ error: 'bad subscription' });
    // confirm the user exists and take the role from the database, not from the browser
    const pr = await (await sb('profiles?select=id,role&id=eq.' + encodeURIComponent(body.user_id))).json();
    if (!pr[0]) return res.status(403).end();
    await sb('push_subs?on_conflict=endpoint', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ user_id: pr[0].id, role: pr[0].role, endpoint: sub.endpoint, subscription: sub }) });
    return res.status(200).json({ ok: true });
  }

  if (req.headers['x-webhook-secret'] !== env.WEBHOOK_SECRET) return res.status(401).end();
  const { table, type, record = {} } = body;
  let msg = null, target = 'staff';
  if (table === 'queries' && type === 'INSERT') msg = { title: record.priority ? 'PRIORITY request' : 'New ' + (record.type === 'guidance' ? 'free guidance request' : record.type), body: (record.name || '') + ' just got in touch', url: '/admin.html#inbox' };
  if (table === 'bookings' && type === 'INSERT') msg = { title: 'New booking request', body: record.name + ' · ' + record.date + ' ' + record.time, url: '/admin.html#calendar' };
  if (table === 'bookings' && type === 'UPDATE') { msg = { title: 'Booking ' + record.status, body: record.date + ' at ' + record.time, url: '/account.html#bookings' }; target = record.user_id; }
  if (table === 'applications' && type === 'INSERT') msg = { title: 'New therapist application', body: record.name, url: '/admin.html#team' };
  if (table === 'messages' && type === 'INSERT') {
    if (record.sender === 'client') msg = { title: 'New chat message', body: String(record.body).slice(0, 90), url: '/admin.html#inbox' };
    else { const c = await (await sb('chats?select=user_id&id=eq.' + record.chat_id)).json(); target = c[0] && c[0].user_id; msg = { title: 'New reply from your therapist', body: String(record.body).slice(0, 90), url: '/account.html#chat' }; }
  }
  if (!msg || !target) return res.status(200).json({ skipped: true });
  const q = target === 'staff' ? 'push_subs?select=*&role=in.(admin,therapist)' : 'push_subs?select=*&user_id=eq.' + target;
  const subs = await (await sb(q)).json();
  await Promise.all(subs.map((s) => webpush.sendNotification(s.subscription, JSON.stringify(msg)).catch((e) => {
    if (e.statusCode === 404 || e.statusCode === 410) return sb('push_subs?id=eq.' + s.id, { method: 'DELETE' });
  })));
  res.status(200).json({ sent: subs.length });
};
