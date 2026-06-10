-- ============================================================================
-- MIGRACAO: tabela de mensagens (modelos) para envio via uazapi
-- Tipos suportados: 'text' (texto puro) e 'image_buttons' (imagem + botoes)
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,                       -- nome do modelo (interno)
  type        text not null default 'text'
              check (type in ('text', 'image_buttons')),
  body        text,                                -- texto / legenda da imagem
  footer      text,                                -- rodape (opcional)
  image_url   text,                                -- url da imagem (type=image_buttons)
  buttons     jsonb not null default '[]'::jsonb,  -- [{type,text,url,phone}]
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists messages_user_idx on public.messages(user_id);

-- updated_at automatico (reusa a funcao set_updated_at criada no schema.sql)
drop trigger if exists trg_messages_updated on public.messages;
create trigger trg_messages_updated before update on public.messages
  for each row execute function public.set_updated_at();

-- RLS
alter table public.messages enable row level security;
drop policy if exists "own messages" on public.messages;
create policy "own messages" on public.messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
