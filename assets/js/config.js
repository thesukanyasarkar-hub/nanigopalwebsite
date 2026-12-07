// Site configuration.
// Leave supabaseUrl empty to run in DEMO MODE (data saved in this browser only).
// Fill both Supabase values to switch the whole site to the live database.
window.MANAN_CONFIG = {
  supabaseUrl: 'https://lrqgxhyprjjudjesjsfz.supabase.co',
  supabaseAnonKey: 'sb_publishable_ccfUgB2DK8dkBaniP9l24g_bodpv8x_',  // publishable key: safe in website code
  apiBase: '/api',          // Vercel serverless functions (email alerts, push)
  vapidPublicKey: ''        // for background push notifications (see README)
};
