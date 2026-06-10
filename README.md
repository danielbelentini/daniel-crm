# Sistema de Leads + WhatsApp (uazapi + Serper + Supabase)

App em **Next.js 14 (App Router) + TypeScript + Tailwind**, com:

1. **Login/cadastro** via Supabase Auth (e-mail + senha).
2. **Instancias uazapi** — adicionar, conectar via QR code e deletar.
3. **Busca de leads no Google** via [Serper.dev](https://serper.dev) (Places/Maps).
4. **Cadastro automatico** no Supabase + verificacao via uazapi se o numero
   tem WhatsApp, se tem telefone, se tem site — e classificacao inteligente do
   campo site (Instagram, Facebook, pagina criada pelo Google, etc).
5. **Status "pronto para envio"** quando o numero e WhatsApp valido, com botao
   para disparar a 1a mensagem (wa.me).

---

## 1. Instalar

```bash
npm install
```

## 2. Variaveis de ambiente

Copie `.env.local.example` para `.env.local` e preencha:

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
UAZAPI_URL=https://seu-servidor.uazapi.com
UAZAPI_ADMIN_TOKEN=...
SERPER_API_KEY=...
```

- **Supabase**: Project Settings → API. A `service_role` key fica so no servidor.
- **uazapi**: URL do seu servidor + token de administrador (header `admintoken`).
- **Serper**: painel do serper.dev → API Key.

## 3. Banco de dados (Supabase)

No painel do Supabase → **SQL Editor**, cole e rode o conteudo de
[`supabase/schema.sql`](supabase/schema.sql). Ele cria as tabelas
`instances`, `searches`, `leads`, os tipos (enums), triggers de `updated_at`
e as policies de RLS (cada usuario so ve os proprios dados).

> Auth: nao precisa criar tabela de usuarios — usamos o `auth.users` nativo do
> Supabase. Em **Authentication → Providers**, deixe **Email** habilitado. Para
> testar rapido, desative "Confirm email" em Authentication → settings.

## 4. Rodar

```bash
npm run dev
```

Acesse http://localhost:3000 → cadastre-se → conecte uma instancia → busque leads.

---

## Fluxo de qualificacao de leads

Ao buscar, cada resultado do Serper vira um lead com:

| Campo            | Como e definido |
|------------------|-----------------|
| `phone`          | telefone normalizado p/ formato WhatsApp (`55DDDNUMERO`) |
| `has_phone`      | true se havia telefone |
| `website_kind`   | `site_proprio` / `instagram` / `facebook` / `linktree` / `whatsapp_link` / `pagina_google` / `nenhum` |
| `has_real_site`  | true so quando e dominio proprio (nao Instagram/pagina Google) |
| `is_whatsapp`    | resultado do `checkNumber` da uazapi |
| `status`         | `sem_telefone` / `nao_whatsapp` / `pronto_com_site` / `pronto_sem_site` / `mensagem_enviada` |

Os dois status "pronto" significam que o **WhatsApp ja foi confirmado** na busca:
- `pronto_com_site` — WhatsApp valido **e** tem site proprio (`website_kind = site_proprio`)
- `pronto_sem_site` — WhatsApp valido **sem** site proprio (Instagram, link WhatsApp,
  pagina criada pelo Google, Linktree, Facebook ou nenhum site)

> Ja tinha o banco criado antes? Rode [`supabase/migration_status.sql`](supabase/migration_status.sql)
> uma vez para converter o antigo `pronto_envio` nos dois novos status.

A logica de classificacao do site esta em [`src/lib/website.ts`](src/lib/website.ts)
(funcoes `classifyWebsite` e `normalizeBrPhone`).

---

## Ajustando os endpoints da uazapi

Os caminhos da API uazapi estao **centralizados** em
[`src/lib/uazapi.ts`](src/lib/uazapi.ts) no objeto `UAZAPI_ROUTES`:

```ts
const UAZAPI_ROUTES = {
  init: "/instance/init",        // criar instancia (admintoken)
  connect: "/instance/connect",  // conectar / QR (token)
  status: "/instance/status",    // status (token)
  delete: "/instance",           // deletar (token)
  checkNumber: "/chat/check",    // verificar numeros (token)
};
```

Se a sua versao/instalacao do servidor uazapi usar caminhos ou nomes de campos
diferentes, ajuste **apenas esse arquivo**. O cliente ja tenta lidar com
variacoes comuns de formato de resposta (ex: `instance` aninhado, `exists` vs
`isInWhatsapp`).

## Estrutura

```
supabase/schema.sql          SQL para rodar no Supabase
src/middleware.ts            protege /dashboard e renova sessao
src/lib/
  supabase/{client,server,admin}.ts
  uazapi.ts                  cliente uazapi (endpoints centralizados)
  serper.ts                  cliente Serper Places
  website.ts                 classificacao de site + normalizacao de telefone
src/app/
  login/                     login + cadastro
  dashboard/
    instancias/              Menu 1 (CRUD + conectar QR)
    leads/                   busca + listagem + status
  api/
    instances/...            CRUD + connect + status
    leads/...                search + list + patch/delete
```
