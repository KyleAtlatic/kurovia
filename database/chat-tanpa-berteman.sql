-- Chat pribadi ke siapa saja. Jalankan sekali di Supabase > SQL Editor.
drop policy if exists dm_siapa_saja on public.messages;
create policy dm_siapa_saja on public.messages for insert to authenticated
with check (
  sender = auth.uid()
  and receiver is not null
  and receiver <> auth.uid()
  and not exists (select 1 from public.bans where user_id = auth.uid())
);
