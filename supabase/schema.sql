-- Hub Canoa Grande: esquema do Supabase. Rode inteiro no SQL Editor (idempotente na maior parte).

-- ===== Tabelas =====
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'membro' check (role in ('governanca','startup','membro')),
  created_at timestamptz not null default now()
);

create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,            -- SHA-256 (hex) do token; o token em si nunca é guardado
  role text not null default 'startup' check (role in ('startup','membro')),
  usado boolean not null default false,
  usado_por uuid references auth.users(id),
  expira timestamptz not null,
  criado_por uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique references auth.users(id) on delete cascade,
  titulo text not null default 'Minha startup' check (char_length(titulo) <= 120),
  descricao text not null default '' check (char_length(descricao) <= 2000),
  foto_url text check (foto_url is null or foto_url ~ '^https://'),
  aprovado boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ===== Funções auxiliares =====
create or replace function public.is_governance() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'governanca');
$$;

-- Todo novo usuário nasce como "membro".
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Startup não pode mudar aprovado/owner; só a governança.
create or replace function public.projects_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if not public.is_governance() then
    new.aprovado := old.aprovado;
    new.owner := old.owner;
  end if;
  return new;
end $$;
drop trigger if exists projects_guard on public.projects;
create trigger projects_guard before update on public.projects
  for each row execute function public.projects_guard();

-- Governança cria convite: recebe o HASH (o navegador gera o token e o hash).
create or replace function public.create_invite(p_token_hash text, p_role text default 'startup', p_dias int default 7)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_governance() then raise exception 'sem permissão'; end if;
  if p_role not in ('startup','membro') then raise exception 'papel inválido'; end if;
  insert into public.invites (token_hash, role, expira, criado_por)
  values (p_token_hash, p_role, now() + make_interval(days => greatest(1, least(p_dias, 30))), auth.uid());
end $$;

-- Resgate: valida o token (uso único, não expirado), define o papel e cria o projeto da startup.
create or replace function public.redeem_invite(p_token text) returns text
language plpgsql security definer set search_path = public as $$
declare inv public.invites; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'entre na sua conta primeiro'; end if;
  select * into inv from public.invites
   where token_hash = encode(sha256(convert_to(trim(p_token), 'utf8')), 'hex')
   for update;
  if not found or inv.usado or inv.expira < now() then
    raise exception 'convite inválido, usado ou expirado';
  end if;
  update public.invites set usado = true, usado_por = uid where id = inv.id;
  -- nunca rebaixa a governança
  update public.profiles set role = inv.role where id = uid and role <> 'governanca';
  if inv.role = 'startup' then
    insert into public.projects (owner) values (uid) on conflict (owner) do nothing;
  end if;
  return inv.role;
end $$;

revoke all on function public.create_invite(text,text,int) from public, anon;
revoke all on function public.redeem_invite(text) from public, anon;
revoke all on function public.is_governance() from public, anon;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.projects_guard() from public, anon, authenticated;
grant execute on function public.create_invite(text,text,int) to authenticated;
grant execute on function public.redeem_invite(text) to authenticated;
grant execute on function public.is_governance() to authenticated;

-- ===== RLS =====
alter table public.profiles enable row level security;
alter table public.invites  enable row level security;
alter table public.projects enable row level security;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_governance());
drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.is_governance()) with check (public.is_governance());
-- (ninguém altera o próprio papel; convites passam pela função redeem_invite)

drop policy if exists invites_admin on public.invites;
create policy invites_admin on public.invites for select to authenticated using (public.is_governance());
-- (insert/update de convites só pelas funções acima)

drop policy if exists projects_public_read on public.projects;
create policy projects_public_read on public.projects for select to anon, authenticated using (aprovado = true);
drop policy if exists projects_owner_read on public.projects;
create policy projects_owner_read on public.projects for select to authenticated using (owner = auth.uid());
drop policy if exists projects_owner_update on public.projects;
create policy projects_owner_update on public.projects for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists projects_admin_all on public.projects;
create policy projects_admin_all on public.projects for all to authenticated
  using (public.is_governance()) with check (public.is_governance());

-- ===== Storage (fotos) =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('projetos', 'projetos', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

-- Arquivos ficam em <id do usuário>/<arquivo>. Leitura pública via URL do bucket público.
drop policy if exists fotos_write on storage.objects;
create policy fotos_write on storage.objects for insert to authenticated
  with check (bucket_id = 'projetos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_governance()));
drop policy if exists fotos_update on storage.objects;
create policy fotos_update on storage.objects for update to authenticated
  using (bucket_id = 'projetos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_governance()));
drop policy if exists fotos_delete on storage.objects;
create policy fotos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'projetos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_governance()));
