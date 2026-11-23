// Edge Function "ler-produto": o painel envia o link da loja e recebe { titulo, foto, preco }.
// Só noivos logados podem usar (evita que a função vire um "proxy" aberto para qualquer site).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { lerProduto } from './extrair.mjs';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erro: 'use POST' }, 405);

  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
  const { data: u } = await sb.auth.getUser(token);
  if (!u?.user) return json({ erro: 'entre na sua conta' }, 401);

  let url = '';
  try { url = String((await req.json()).url || ''); } catch { /* corpo inválido */ }
  if (!url || url.length > 2000) return json({ erro: 'link inválido' }, 400);

  return json(await lerProduto(url));
});
