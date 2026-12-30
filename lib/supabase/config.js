// Public values only. The publishable key is safe in the browser because RLS protects the data.
export const supabaseConfig = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kfmvsjugtuyhbidhbijm.supabase.co',
  publishableKey:
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_JvZ7rkpu6sGvzii3vKM1Lw_iAy756Dm',
};
