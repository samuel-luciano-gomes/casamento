-- Equipe de suporte "pré-autorizada": quando alguém se cadastra com um e-mail desta lista,
-- a conta entra em public.admins automaticamente. Os e-mails ficam só no banco (inseridos pelo SQL Editor),
-- nunca no repositório.
create table public.admins_pendentes (email text primary key check (email = lower(email)));
alter table public.admins_pendentes enable row level security;   -- sem regras: ninguém lê pela API

create or replace function public.admin_automatico() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.admins_pendentes p where p.email = lower(new.email)) then
    insert into public.admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.admin_automatico() from public, anon, authenticated;

create trigger admin_automatico after insert on auth.users
  for each row execute function public.admin_automatico();

-- Para quem já tem conta: insert into public.admins select id from auth.users where email = '<email>';
