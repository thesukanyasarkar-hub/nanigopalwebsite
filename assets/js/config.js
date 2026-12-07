// Site configuration.
// Leave supabaseUrl empty to run in DEMO MODE (data saved in this browser only).
// Fill both Supabase values to switch the whole site to the live database.
// Indian ISPs block *.supabase.co, so the live site talks to Supabase through its own address (/sb, see vercel.json).
var MANAN_DIRECT = 'https://lrqgxhyprjjudjesjsfz.supabase.co';
var MANAN_LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) || location.protocol === 'file:';
window.MANAN_CONFIG = {
  supabaseUrl: MANAN_LOCAL ? MANAN_DIRECT : location.origin + '/sb',
  proxied: !MANAN_LOCAL,
  supabaseAnonKey: 'sb_publishable_ccfUgB2DK8dkBaniP9l24g_bodpv8x_',  // publishable key: safe in website code
  apiBase: '/api',          // Vercel serverless functions (email alerts, push)
  vapidPublicKey: ''        // for background push notifications (see README)
};
