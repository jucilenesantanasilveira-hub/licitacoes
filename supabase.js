import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://zaqoelhzsmchgsmsatrg.supabase.co'
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_KEY || 'sb_publishable_lRB_cGpLhKgHeMqY3ECleg_8Ly6ICJa'

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
