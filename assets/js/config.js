// Site configuration.
// Leave supabaseUrl empty to run in DEMO MODE (data saved in this browser only).
// Fill both Supabase values to switch the whole site to the live database.
window.MANAN_CONFIG = {
  supabaseUrl: '',          // e.g. https://abcd1234.supabase.co
  supabaseAnonKey: '',      // the project's anon / publishable key
  apiBase: '/api',          // Vercel serverless functions (email alerts, push)
  vapidPublicKey: ''        // for background push notifications (see README)
};
