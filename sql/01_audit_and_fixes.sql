-- Фаза 1: аудит RLS и добавление helper_subjects в profiles
-- Выполните этот скрипт в Supabase Dashboard -> SQL Editor (проект schoolhelp)

-- 1. Проверка RLS на всех публичных таблицах (убедитесь, что везде true)
select relname as table_name, relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by relname;

-- 2. Гарантируем, что app_settings закрыта RLS (доступ только через SECURITY DEFINER RPC)
alter table public.app_settings enable row level security;

-- 3. Добавляем колонку helper_subjects в profiles
alter table public.profiles
  add column if not exists helper_subjects text[] not null default '{}';

-- 4. Безопасная RPC для обновления предметов помощника текущим пользователем
create or replace function public.update_my_subjects(p_subjects text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  update public.profiles
  set helper_subjects = coalesce(p_subjects, '{}')
  where id = auth.uid();
end;
$$;

revoke all on function public.update_my_subjects(text[]) from public;
grant execute on function public.update_my_subjects(text[]) to authenticated;
