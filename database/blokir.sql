-- Blokir antar pengguna. Jalankan sekali di Supabase > SQL Editor.
create table if not exists public.blocks (
  blocker uuid not null default auth.uid() references auth.users on delete cascade,
  blocked uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table public.blocks enable row level security;
grant select, insert, delete on public.blocks to authenticated;
drop policy if exists blok_milikku on public.blocks;
create policy blok_milikku on public.blocks for all to authenticated
  using (blocker = auth.uid()) with check (blocker = auth.uid());

create or replace function public.terblokir(lain uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from blocks
   where (blocker = auth.uid() and blocked = lain) or (blocker = lain and blocked = auth.uid())) $$;

drop policy if exists blok_pesan on public.messages;
create policy blok_pesan on public.messages as restrictive for insert to authenticated
  with check (receiver is null or not public.terblokir(receiver));
drop policy if exists blok_teman on public.friends;
create policy blok_teman on public.friends as restrictive for insert to authenticated
  with check (not public.terblokir(addressee));
