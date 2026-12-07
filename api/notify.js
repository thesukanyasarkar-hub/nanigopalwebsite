// Vercel serverless function: emails the practice when a new request arrives.
// Env vars: RESEND_API_KEY, NOTIFY_TO (admin email), NOTIFY_FROM (e.g. "Manan <alerts@yourdomain.com>")
const hits = new Map();

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0] || 'x';
  const n = (hits.get(ip) || 0) + 1; hits.set(ip, n); setTimeout(() => hits.delete(ip), 60000);
  if (n > 5) return res.status(429).json({ error: 'Too many requests' });
  const { RESEND_API_KEY, NOTIFY_TO, NOTIFY_FROM } = process.env;
  if (!RESEND_API_KEY || !NOTIFY_TO) return res.status(200).json({ skipped: 'email not configured' });
  const { subject = 'New activity on Manan', text = '' } = req.body || {};
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: NOTIFY_FROM || 'Manan <onboarding@resend.dev>', to: [NOTIFY_TO], subject: String(subject).slice(0, 150), text: String(text).slice(0, 5000) + '\n\nOpen the dashboard to respond.' })
  });
  res.status(r.ok ? 200 : 502).json({ sent: r.ok });
};
