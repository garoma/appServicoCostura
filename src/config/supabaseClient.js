
import { createClient } from '@supabase/supabase-js';
import { API_CONFIG } from './apiConfig';

const { SUPABASE_URL, SUPABASE_ANON_KEY } = API_CONFIG;

export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

console.log('Supabase configurado:', !!supabase);
console.log('URL:', SUPABASE_URL);
console.log('Chave configurada:', !!SUPABASE_ANON_KEY);
