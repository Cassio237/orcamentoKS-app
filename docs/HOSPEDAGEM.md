# Guia de hospedagem

O OrçamentoKS é dividido em quatro peças independentes. Cada uma pode ficar onde você quiser, e trocar de lugar é só mudar variáveis de ambiente (veja `.env.example`):

| Peça | O que é | Opções |
|---|---|---|
| **Banco** | PostgreSQL 14+ | Supabase, AWS RDS, Neon, Postgres no seu servidor |
| **API** | Imagem Docker (Node) | AWS ECS, VPS, Railway, Fly.io, Render... |
| **Site** | Arquivos estáticos (`apps/web/dist`) | Junto com a API, Locaweb, S3 + CloudFront, Netlify, qualquer host Apache/Nginx |
| **Arquivos** (logos) | Disco ou storage S3 | Volume no servidor, AWS S3, Supabase Storage, Cloudflare R2 |

O app mobile (futuro) só precisa saber o endereço da API.

---

## 1. Banco de dados

A API cria e atualiza as tabelas sozinha ao iniciar (`MIGRAR_AO_INICIAR=true`). Com várias instâncias subindo juntas, uma trava no banco garante que só uma migre por vez. Também dá para rodar a migração separado, antes do deploy: `node dist/migrar.js` dentro da imagem, ou `pnpm db:migrate` no seu computador. Para criar a empresa de demonstração num banco novo: `node dist/seed.js`.

### Supabase

1. No painel do projeto, clique em **Connect** e copie a string do **Session pooler** (porta **5432**).
2. Configure:
   ```
   DATABASE_URL=postgresql://postgres.SEU_PROJETO:SENHA@aws-0-REGIAO.pooler.supabase.com:5432/postgres
   DATABASE_SSL=true
   DATABASE_POOL_MAX=5
   ```
3. Recomendado: baixe o certificado SSL do projeto (em *Database settings*) e informe em `DATABASE_SSL_CA` (o caminho do arquivo ou o conteúdo). Assim a conexão, além de criptografada, confere que está falando com o servidor certo.

**Por que modo sessão (5432) e não transação (6543)?** A API é um servidor que fica sempre ligado e mantém seu próprio pool de conexões. O modo transação foi pensado para funções serverless e não suporta a trava usada nas migrações. Se um dia quiser usar a 6543 na aplicação, mantenha a 5432 em `DATABASE_URL_MIGRACAO`. (A API não usa *prepared statements* nomeados, então funciona nos dois modos.)

**Atenção:** use a senha do banco só no servidor (variável de ambiente). Ela nunca vai para o site nem para o app.

### AWS RDS, Neon e outros

Mesma ideia: `DATABASE_URL` com a string do provedor, `DATABASE_SSL=true` e, se possível, o certificado da CA em `DATABASE_SSL_CA`. Para RDS, coloque a API na mesma VPC e deixe o banco sem acesso público.

---

## 2. API

Qualquer lugar que rode Docker:

```bash
docker build -t orcamentoks .
docker run -p 3333:3333 --env-file .env.producao orcamentoks
```

Variáveis mínimas em produção:

```
NODE_ENV=production
DATABASE_URL=...
DATABASE_SSL=true
JWT_SECRET=<valor aleatório longo>
APP_URL=https://app.meusite.com.br
EMAIL_DRIVER=smtp
SMTP_HOST=... (e usuário, senha, remetente)
ARMAZENAMENTO=s3   (ou local + volume persistente)
```

- **HTTPS é obrigatório em produção.** O cookie de sessão só é enviado por conexão segura. Quase todo host já entrega HTTPS (AWS ALB, Railway, Render...). Em VPS, coloque Caddy ou Nginx na frente.
- **Saúde:** `GET /api/health` responde `{"ok":true}` quando a API e o banco estão no ar. Use no load balancer.
- **Mais de uma instância:** defina `REDIS_URL` para que o limite de tentativas de login valha para todas.

---

## 3. Site

### Opção A: junto com a API (mais simples)

A imagem Docker já traz o site. Nada a fazer: abra o endereço da API.

### Opção B: em outro host (ex.: Locaweb)

1. Gere o build: `pnpm --filter @orcamentoks/web build`.
2. Envie o **conteúdo** de `apps/web/dist/` para a pasta pública do host (na Locaweb, `public_html` via FTP ou gerenciador de arquivos). O `.htaccess` já vai junto e faz as rotas funcionarem em hosts Apache.
3. No host, edite o arquivo `config.js` e coloque o endereço da API:
   ```js
   window.__ORCAMENTOKS__ = { apiUrl: 'https://api.meusite.com.br/api/v1' };
   ```
   Não precisa gerar o build de novo para mudar isso.
4. Na API, configure:
   ```
   WEB_DIST=
   APP_URL=https://app.meusite.com.br
   CORS_ORIGIN=https://app.meusite.com.br
   COOKIE_DOMINIO=.meusite.com.br
   ```

**Importante: site e API devem ficar no mesmo domínio principal**, como `app.meusite.com.br` e `api.meusite.com.br`. Os navegadores (principalmente o Safari) bloqueiam cookies entre domínios diferentes, então `meusite.com.br` + `minhaapi.railway.app` faria o login cair a cada recarregamento. Isso não limita onde cada um fica hospedado: os subdomínios são só apontamentos de DNS para qualquer servidor.

Se não houver como evitar domínios diferentes, configure `COOKIE_SAMESITE=none` (exige HTTPS) e saiba que o Safari ainda pode bloquear.

---

## 4. Arquivos (logos)

| Configuração | Quando usar |
|---|---|
| `ARMAZENAMENTO=local` | Um único servidor com volume persistente (VPS, Docker Compose) |
| `ARMAZENAMENTO=s3` | Containers sem disco fixo (AWS ECS, Railway...) ou várias instâncias |

O bucket pode (e deve) ser **privado**: a API lê o arquivo e entrega ao navegador.

**Supabase Storage:** crie um bucket privado, ative o protocolo S3 em *Storage > S3 Configuration* e gere uma chave de acesso.
```
ARMAZENAMENTO=s3
S3_BUCKET=nome-do-bucket
S3_REGIAO=<região mostrada na página>
S3_ENDPOINT=https://SEU_PROJETO.storage.supabase.co/storage/v1/s3
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_FORCE_PATH_STYLE=true
```
Essas chaves dão acesso total ao storage: use só no servidor.

**AWS S3:** `S3_BUCKET`, `S3_REGIAO` e as chaves (ou, no ECS, uma *task role* com permissão no bucket e as chaves em branco). Deixe `S3_ENDPOINT` vazio.

---

## 5. E-mail

Qualquer serviço SMTP: Amazon SES, Locaweb (SMTP Locaweb), Resend, Brevo...

```
EMAIL_DRIVER=smtp
EMAIL_REMETENTE=OrçamentoKS <nao-responda@meusite.com.br>
SMTP_HOST=smtp.provedor.com
SMTP_PORT=587
SMTP_SEGURO=false     # true se a porta for 465
SMTP_USUARIO=...
SMTP_SENHA=...
```

Para os e-mails não caírem no spam, configure SPF e DKIM do seu domínio no provedor de e-mail.

---

## Exemplos de combinação

**Teste em produção com Supabase (o que você vai fazer agora)**
Banco e storage no Supabase, API num host Docker qualquer servindo também o site. Variáveis: as das seções 1, 2 e 4 (Supabase).

**Site na Locaweb, API e banco na AWS**
Site em `app.` (Locaweb, opção B), API no ECS em `api.`, banco RDS privado, logos no S3, e-mail pelo SES.

**Tudo na AWS**
API no ECS Express Mode, banco RDS, site no S3 + CloudFront (opção B, com `config.js` apontando para a API), logos no S3, e-mail pelo SES.

## Checklist antes de abrir para clientes

- [ ] HTTPS no site e na API
- [ ] `JWT_SECRET` aleatório e longo, guardado só no servidor
- [ ] `DATABASE_SSL=true` (de preferência com `DATABASE_SSL_CA`)
- [ ] Backups automáticos do banco ligados no provedor
- [ ] E-mail por SMTP real, com SPF/DKIM configurados
- [ ] `PERMITIR_CADASTRO` como você quer (aberto ou só por convite)
- [ ] Logos em S3 ou em volume persistente (nunca no disco temporário do container)
