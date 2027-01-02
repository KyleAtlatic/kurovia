-- Voice room Kurovia. Jalankan sekali di Supabase > SQL Editor.
create table if not exists public.voice_rooms (
  id bigint generated always as identity primary key,
  nama text not null check (char_length(nama) between 1 and 30),
  pembuat uuid not null unique default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.voice_kicks (
  room_id bigint references public.voice_rooms on delete cascade,
  user_id uuid references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.voice_rooms enable row level security;
alter table public.voice_kicks enable row level security;

create or replace function public.vr_boleh() returns boolean language sql stable security definer set search_path = public as
$$ select auth.uid() is not null and not exists (select 1 from bans where user_id = auth.uid()) $$;
create or replace function public.vr_staf() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from roles where user_id = auth.uid()) $$;
create or replace function public.vr_kelola(r bigint) returns boolean language sql stable security definer set search_path = public as
$$ select public.vr_staf() or exists (select 1 from voice_rooms where id = r and pembuat = auth.uid()) $$;
create or replace function public.vr_topik(t text) returns boolean language sql stable security definer set search_path = public as
$$ select public.vr_boleh() and case
     when t = 'vr-lobi' then true
     when t ~ '^vr:[0-9]+$' then not exists (select 1 from voice_kicks k
       where k.room_id = substr(t, 4)::bigint and k.user_id = auth.uid() and k.created_at > now() - interval '1 hour')
     else false end $$;

drop policy if exists vr_lihat on public.voice_rooms;
drop policy if exists vr_buat on public.voice_rooms;
drop policy if exists vr_hapus on public.voice_rooms;
create policy vr_lihat on public.voice_rooms for select to authenticated using (true);
create policy vr_buat on public.voice_rooms for insert to authenticated with check (pembuat = auth.uid() and public.vr_boleh());
create policy vr_hapus on public.voice_rooms for delete to authenticated using (pembuat = auth.uid() or public.vr_staf());

drop policy if exists vrk_lihat on public.voice_kicks;
drop policy if exists vrk_atur on public.voice_kicks;
create policy vrk_lihat on public.voice_kicks for select to authenticated using (true);
create policy vrk_atur on public.voice_kicks for all to authenticated using (public.vr_kelola(room_id)) with check (public.vr_kelola(room_id));

drop policy if exists vr_terima on realtime.messages;
drop policy if exists vr_kirim on realtime.messages;
create policy vr_terima on realtime.messages for select to authenticated using (public.vr_topik(realtime.topic()));
create policy vr_kirim on realtime.messages for insert to authenticated with check (public.vr_topik(realtime.topic()));
