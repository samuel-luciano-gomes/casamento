-- Site de casamento: cada casal (usuário) tem um site, identificado por um endereço curto (slug).
-- O conteúdo do site fica em "dados" (jsonb), editado pelo painel dos noivos.

create table public.sites (
  id            uuid primary key default gen_random_uuid(),
  dono          uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  slug          text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'),
  publicado     boolean not null default false,
  dados         jsonb not null default '{}'::jsonb,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create or replace function public.tocar_atualizado_em() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  new.dono := old.dono;          -- ninguém transfere o site para outra conta
  return new;
end $$;

create trigger sites_atualizado before update on public.sites
  for each row execute function public.tocar_atualizado_em();

alter table public.sites enable row level security;

create policy "sites: leitura pública dos publicados e do dono" on public.sites
  for select to anon, authenticated using (publicado or dono = (select auth.uid()));
create policy "sites: dono cria" on public.sites
  for insert to authenticated with check (dono = (select auth.uid()));
create policy "sites: dono edita" on public.sites
  for update to authenticated using (dono = (select auth.uid())) with check (dono = (select auth.uid()));
create policy "sites: dono apaga" on public.sites
  for delete to authenticated using (dono = (select auth.uid()));

-- Endereço livre? (sem revelar o conteúdo de sites não publicados)
create or replace function public.slug_disponivel(p_slug text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'
     and not exists (select 1 from public.sites where slug = p_slug);
$$;
grant execute on function public.slug_disponivel(text) to anon, authenticated;

-- Seção aceita envios? (site publicado e seção ligada no painel)
create or replace function public.secao_aberta(p_site uuid, p_secao text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sites s
    where s.id = p_site and s.publicado
      and coalesce((s.dados -> 'secoes' -> p_secao ->> 'ativo')::boolean, false)
  );
$$;
grant execute on function public.secao_aberta(uuid, text) to anon, authenticated;

create or replace function public.e_dono(p_site uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sites s where s.id = p_site and s.dono = auth.uid());
$$;
grant execute on function public.e_dono(uuid) to anon, authenticated;   -- anon: a regra de leitura dos recados também a consulta (para visitante dá sempre falso)

-- Confirmações de presença: qualquer convidado envia; só os noivos leem.
create table public.confirmacoes (
  id            bigint generated always as identity primary key,
  site_id       uuid not null references public.sites (id) on delete cascade,
  nome          text not null check (char_length(btrim(nome)) between 2 and 120),
  vai           boolean not null,
  telefone      text check (char_length(telefone) <= 30),
  mensagem      text check (char_length(mensagem) <= 1000),
  criado_em     timestamptz not null default now()
);
create index confirmacoes_site on public.confirmacoes (site_id, criado_em desc);
alter table public.confirmacoes enable row level security;

create policy "confirmacoes: convidado envia" on public.confirmacoes
  for insert to anon, authenticated with check (public.secao_aberta(site_id, 'rsvp'));
create policy "confirmacoes: noivos leem" on public.confirmacoes
  for select to authenticated using (public.e_dono(site_id));
create policy "confirmacoes: noivos apagam" on public.confirmacoes
  for delete to authenticated using (public.e_dono(site_id));

-- Mural de recados: convidado envia; aparece no site depois que os noivos aprovam.
create table public.recados (
  id        bigint generated always as identity primary key,
  site_id   uuid not null references public.sites (id) on delete cascade,
  nome      text not null check (char_length(btrim(nome)) between 2 and 120),
  texto     text not null check (char_length(btrim(texto)) between 2 and 1000),
  aprovado  boolean not null default false,
  criado_em timestamptz not null default now()
);
create index recados_site on public.recados (site_id, criado_em desc);
alter table public.recados enable row level security;

create policy "recados: convidado envia" on public.recados
  for insert to anon, authenticated
  with check (not aprovado and public.secao_aberta(site_id, 'recados'));
create policy "recados: aprovados visíveis, noivos veem todos" on public.recados
  for select to anon, authenticated
  using ((aprovado and public.secao_aberta(site_id, 'recados')) or public.e_dono(site_id));
create policy "recados: noivos aprovam" on public.recados
  for update to authenticated using (public.e_dono(site_id)) with check (public.e_dono(site_id));
create policy "recados: noivos apagam" on public.recados
  for delete to authenticated using (public.e_dono(site_id));

grant select on public.sites, public.recados to anon;
grant insert on public.confirmacoes, public.recados to anon;
grant select, insert, update, delete on public.sites, public.confirmacoes, public.recados to authenticated;

-- Presentes reais: o convidado reserva um item da lista ("vou dar este") para ninguém comprar repetido.
-- A reserva só entra pela função reservar_presente, que confere a quantidade pedida pelos noivos.
create table public.reservas (
  id          bigint generated always as identity primary key,
  site_id     uuid not null references public.sites (id) on delete cascade,
  presente_id text not null check (char_length(presente_id) between 1 and 40),
  nome        text not null check (char_length(btrim(nome)) between 2 and 120),
  mensagem    text check (char_length(mensagem) <= 1000),
  criado_em   timestamptz not null default now()
);
create index reservas_site on public.reservas (site_id, presente_id);
alter table public.reservas enable row level security;

create policy "reservas: noivos leem" on public.reservas
  for select to authenticated using (public.e_dono(site_id));
create policy "reservas: noivos cancelam" on public.reservas
  for delete to authenticated using (public.e_dono(site_id));
grant select, delete on public.reservas to authenticated;

-- Reserva um presente real; devolve quantos ainda faltam. Recusa se o item não existe, não é produto ou já esgotou.
create or replace function public.reservar_presente(p_site uuid, p_presente text, p_nome text, p_mensagem text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_qtd integer; v_usadas integer;
begin
  perform 1 from public.sites where id = p_site for update;   -- uma reserva por vez neste site
  select greatest(1, coalesce(nullif(i ->> 'quantidade', '')::numeric::integer, 1)) into v_qtd
    from public.sites s, jsonb_array_elements(coalesce(s.dados -> 'secoes' -> 'presentes' -> 'itens', '[]'::jsonb)) i
   where s.id = p_site and s.publicado
     and coalesce((s.dados -> 'secoes' -> 'presentes' ->> 'ativo')::boolean, false)
     and i ->> 'id' = p_presente and i ->> 'tipo' = 'produto';
  if v_qtd is null then raise exception 'presente indisponível'; end if;
  if char_length(btrim(coalesce(p_nome, ''))) < 2 then raise exception 'informe seu nome'; end if;
  select count(*) into v_usadas from public.reservas where site_id = p_site and presente_id = p_presente;
  if v_usadas >= v_qtd then raise exception 'presente esgotado'; end if;
  insert into public.reservas (site_id, presente_id, nome, mensagem)
  values (p_site, p_presente, btrim(p_nome), nullif(btrim(coalesce(p_mensagem, '')), ''));
  return v_qtd - v_usadas - 1;
end $$;
grant execute on function public.reservar_presente(uuid, text, text, text) to anon, authenticated;

-- Quantas reservas cada presente já tem (sem revelar quem reservou).
create or replace function public.reservas_contagem(p_site uuid) returns table (presente_id text, qtd integer)
language sql stable security definer set search_path = '' as $$
  select r.presente_id, count(*)::integer
    from public.reservas r join public.sites s on s.id = r.site_id
   where r.site_id = p_site and (s.publicado or s.dono = auth.uid())
   group by r.presente_id;
$$;
grant execute on function public.reservas_contagem(uuid) to anon, authenticated;

-- Fotos (capa, galeria, presentes): leitura pública; cada conta só mexe na própria pasta (<uid>/arquivo).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "fotos: dono envia" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotos: dono troca" on storage.objects
  for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotos: dono apaga" on storage.objects
  for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- =====================================================================
-- Convidados por grupo ("Cristina e Família"): cada grupo tem um link próprio (token)
-- e cada pessoa do grupo confirma separadamente. lista = principal ou reserva (suplentes).
-- =====================================================================
create table public.grupos (
  id            uuid primary key default gen_random_uuid(),
  site_id       uuid not null references public.sites (id) on delete cascade,
  nome          text not null check (char_length(btrim(nome)) between 1 and 120),
  telefone      text check (char_length(telefone) <= 30),
  email         text check (char_length(email) <= 200),
  lista         text not null default 'principal' check (lista in ('principal', 'reserva')),
  token         text not null unique default replace(gen_random_uuid()::text, '-', ''),
  convidado_em  timestamptz,                 -- quando o convite foi enviado
  respondido_em timestamptz,
  mensagem      text check (char_length(mensagem) <= 1000),
  observacao    text check (char_length(observacao) <= 1000),
  criado_em     timestamptz not null default now(),
  unique (id, site_id)
);
create index grupos_site on public.grupos (site_id);

create table public.pessoas (
  id            uuid primary key default gen_random_uuid(),
  grupo_id      uuid not null,
  site_id       uuid not null,
  nome          text not null check (char_length(btrim(nome)) between 1 and 120),
  crianca       boolean not null default false,
  resposta      boolean,                    -- null = ainda não respondeu
  respondido_em timestamptz,
  mesa          text check (char_length(mesa) <= 40),
  ordem         smallint not null default 0,
  foreign key (grupo_id, site_id) references public.grupos (id, site_id) on delete cascade
);
create index pessoas_grupo on public.pessoas (grupo_id);
create index pessoas_site on public.pessoas (site_id);

alter table public.grupos enable row level security;
alter table public.pessoas enable row level security;
create policy "grupos: só os noivos" on public.grupos for all to authenticated
  using (public.e_dono(site_id)) with check (public.e_dono(site_id));
create policy "pessoas: só os noivos" on public.pessoas for all to authenticated
  using (public.e_dono(site_id)) with check (public.e_dono(site_id));
grant select, insert, update, delete on public.grupos, public.pessoas to authenticated;

-- Convidado abre o link do convite: vê só o próprio grupo.
create or replace function public.ler_convite(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'site_id', g.site_id, 'grupo', g.nome, 'respondido', g.respondido_em is not null, 'mensagem', g.mensagem,
    'pessoas', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'crianca', p.crianca, 'resposta', p.resposta) order by p.ordem, p.nome)
                         from public.pessoas p where p.grupo_id = g.id), '[]'::jsonb))
  from public.grupos g join public.sites s on s.id = g.site_id
  where g.token = p_token and s.publicado;
$$;
grant execute on function public.ler_convite(text) to anon, authenticated;

-- Convidado responde por pessoa: p_respostas = [{"id": "<pessoa>", "vai": true|false}, ...]
create or replace function public.responder_convite(p_token text, p_respostas jsonb, p_mensagem text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare g public.grupos; r jsonb; n integer := 0;
begin
  select gr.* into g from public.grupos gr where gr.token = p_token;
  if g.id is null or not public.secao_aberta(g.site_id, 'rsvp') then raise exception 'convite indisponível'; end if;
  if jsonb_typeof(p_respostas) <> 'array' or jsonb_array_length(p_respostas) > 50 then raise exception 'respostas inválidas'; end if;
  for r in select * from jsonb_array_elements(p_respostas) loop
    update public.pessoas set resposta = (r ->> 'vai')::boolean, respondido_em = now()
     where id = (r ->> 'id')::uuid and grupo_id = g.id;
    if found then n := n + 1; end if;
  end loop;
  update public.grupos set respondido_em = now(),
         mensagem = coalesce(nullif(btrim(coalesce(p_mensagem, '')), ''), mensagem)
   where id = g.id;
  return jsonb_build_object('atualizadas', n);
end $$;
grant execute on function public.responder_convite(text, jsonb, text) to anon, authenticated;

-- =====================================================================
-- Planejamento privado do casal (orçamento, calendário, mesas, lembretes): um documento por site.
-- =====================================================================
create table public.planejamento (
  site_id       uuid primary key references public.sites (id) on delete cascade,
  dados         jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table public.planejamento enable row level security;
create policy "planejamento: só os noivos" on public.planejamento for all to authenticated
  using (public.e_dono(site_id)) with check (public.e_dono(site_id));
grant select, insert, update, delete on public.planejamento to authenticated;

-- =====================================================================
-- Suporte: equipe (admins), chat dos casais logados e contatos de visitantes da página inicial.
-- =====================================================================
create table public.admins (user_id uuid primary key references auth.users (id) on delete cascade);
alter table public.admins enable row level security;     -- ninguém lê pela API; o cadastro é feito no SQL Editor

create or replace function public.e_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
grant execute on function public.e_admin() to anon, authenticated;

create table public.suporte_mensagens (
  id        bigint generated always as identity primary key,
  conversa  uuid not null references auth.users (id) on delete cascade,   -- a conta do casal
  autor     text not null check (autor in ('cliente', 'suporte')),
  email     text check (char_length(email) <= 200),
  texto     text not null check (char_length(btrim(texto)) between 1 and 4000),
  lida      boolean not null default false,
  criado_em timestamptz not null default now()
);
create index suporte_conversa on public.suporte_mensagens (conversa, criado_em);
alter table public.suporte_mensagens enable row level security;
create policy "suporte: ver a própria conversa ou ser da equipe" on public.suporte_mensagens for select to authenticated
  using (conversa = (select auth.uid()) or public.e_admin());
create policy "suporte: casal escreve na própria conversa" on public.suporte_mensagens for insert to authenticated
  with check ((autor = 'cliente' and conversa = (select auth.uid()) and not lida) or (autor = 'suporte' and public.e_admin()));
create policy "suporte: marcar como lida" on public.suporte_mensagens for update to authenticated
  using (conversa = (select auth.uid()) or public.e_admin()) with check (conversa = (select auth.uid()) or public.e_admin());
grant select, insert on public.suporte_mensagens to authenticated;
grant update (lida) on public.suporte_mensagens to authenticated;

create table public.contatos (
  id         bigint generated always as identity primary key,
  nome       text not null check (char_length(btrim(nome)) between 2 and 120),
  contato    text not null check (char_length(btrim(contato)) between 5 and 200),
  texto      text not null check (char_length(btrim(texto)) between 2 and 2000),
  origem     text check (char_length(origem) <= 40),
  respondido boolean not null default false,
  criado_em  timestamptz not null default now()
);
alter table public.contatos enable row level security;
create policy "contatos: visitante envia" on public.contatos for insert to anon, authenticated with check (not respondido);
create policy "contatos: equipe lê" on public.contatos for select to authenticated using (public.e_admin());
create policy "contatos: equipe marca respondido" on public.contatos for update to authenticated using (public.e_admin()) with check (public.e_admin());
grant insert on public.contatos to anon, authenticated;
grant select, update on public.contatos to authenticated;
