# OrçamentoKS

Sistema de orçamentos para empresas de serviço: monte o orçamento com serviços e peças, puxe clientes e peças do estoque, imprima ou salve em PDF e acompanhe cada orçamento até a conclusão. Funciona para várias empresas ao mesmo tempo (cada uma vê só os próprios dados).

## O que tem

- **Orçamentos**: numeração automática por empresa, serviços com peças, desconto em % ou R$, validade, forma de pagamento, observações, duplicar, baixar ou imprimir o PDF (gerado pela API em `apps/api/src/lib/pdf.ts`, igual no site e no app).
- **Status**: Rascunho → Enviado → Aprovado → Concluído (ou Recusado).
  - **Aprovar** reserva as peças vinculadas ao estoque (e bloqueia se faltar).
  - **Concluir** dá baixa no estoque.
  - Sair de Aprovado devolve a reserva. Aprovados e concluídos não podem ser editados nem excluídos.
- **Clientes**: cadastro com validação de CPF/CNPJ; o orçamento guarda uma cópia dos dados do cliente, então excluir um cliente não estraga orçamentos antigos.
- **Estoque**: preço, unidade, quantidade em estoque, reservada e disponível; ajustes de entrada/saída e histórico de movimentações.
- **Importar planilha** (peças e serviços): `.csv` ou `.xlsx` com as colunas código, descrição e preço. O código vai para o código externo; se ele já existir, atualiza a descrição e o preço. Em peças, a coluna opcional quantidade define o saldo em estoque (a diferença fica no histórico).
- **Empresa e equipe**: dados e logo que aparecem no orçamento impresso, validade e observações padrão, usuários administradores e membros.
- **Conta**: a mesma conta funciona no site e no app; recuperação de senha e confirmação por e-mail; lista de dispositivos conectados, com opção de desconectar um ou todos.

## Tecnologias

| Parte | Escolha | Por quê |
|---|---|---|
| Front | React 19 + Vite + TypeScript + Tailwind CSS 4 | Rápido para desenvolver e para carregar |
| Dados no front | TanStack Query, React Hook Form + Zod | Cache, formulários e validação sem código repetido |
| API | Node 22 + Fastify 5 + TypeScript | Leve e rápido; mesma linguagem do front e do futuro app |
| Banco | PostgreSQL 16 + Drizzle ORM | Dados relacionais com transações (reserva de estoque); Drizzle é 100% TypeScript, sem binários |
| Compartilhado | `packages/shared` | Os **mesmos** schemas de validação e cálculos rodam no front e na API |
| Arquivos e e-mail | Disco ou qualquer S3 (AWS, Supabase, R2); qualquer SMTP | Sem amarrar a um provedor |
| Infra | Docker (uma imagem serve API + site), GitHub Actions | Hospeda em qualquer lugar que rode Docker |

Segurança:
- senhas com bcrypt;
- token de acesso curto (15 min) e sessão renovável com rotação: o site guarda a sessão num cookie httpOnly e o app no armazenamento seguro do aparelho; um token roubado e reutilizado derruba a sessão;
- limite de tentativas de login (compartilhável via Redis), cabeçalhos de segurança;
- isolamento por empresa em todas as consultas e totais recalculados no servidor;
- tipo real dos arquivos enviados conferido (SVG recusado) e segredos fora dos logs.

**Independente de hospedagem:** banco, arquivos, e-mail e site são configurados só por variáveis de ambiente. Veja [docs/HOSPEDAGEM.md](docs/HOSPEDAGEM.md).

## Estrutura

```
apps/
  api/        API Fastify (rotas em src/routes, banco em src/db, migrações em drizzle/)
  web/        Site React (páginas em src/pages, componentes em src/components)
  mobile/     App Android e iOS (React Native + Expo) — veja apps/mobile/README.md
packages/
  shared/     Schemas Zod, cálculos, CPF/CNPJ, tipos — usados pelos dois apps
Dockerfile, docker-compose.yml, render.yaml
```

## Rodar no seu computador

Precisa de **Node 22+**, **pnpm** (`corepack enable`) e **Docker** (só para o banco).

```bash
cp .env.example .env
pnpm install
pnpm db:up          # sobe o PostgreSQL no Docker
pnpm db:migrate     # cria as tabelas
pnpm db:seed        # opcional: empresa de demonstração
pnpm dev            # API em :3333 e site em http://localhost:5173
```

Login da demonstração: `demo@orcamentoks.com` / `demo12345`.

Em desenvolvimento, os e-mails (recuperar senha, confirmar e-mail) aparecem no terminal da API, com o link pronto para abrir.

Sem Docker? Instale o PostgreSQL normalmente e ajuste `DATABASE_URL` no `.env`.

### Comandos úteis

| Comando | O que faz |
|---|---|
| `pnpm dev` | API + site com recarregamento automático |
| `pnpm test` | Testes (cálculos e fluxo completo da API; precisa do banco) |
| `pnpm typecheck` | Checa os tipos de todo o projeto |
| `pnpm build` | Gera o build de produção |
| `pnpm db:generate` | Gera uma migração depois de mudar `apps/api/src/db/schema.ts` |
| `pnpm db:studio` | Abre o Drizzle Studio para ver o banco |

Os testes da API usam o banco `orcamentoks_test`, criado automaticamente pelo `pnpm db:up`.

## Hospedar

Resumo: a imagem Docker roda em qualquer lugar e aplica as migrações sozinha. O banco é só uma `DATABASE_URL`. O site pode ir junto com a API ou para outro host (Locaweb, S3...), apontando para a API pelo `config.js`, sem gerar o build de novo.

**Passo a passo com Supabase, Locaweb, AWS e outros: [docs/HOSPEDAGEM.md](docs/HOSPEDAGEM.md).**

## API

Versão atual: **`/api/v1`**. Quando a API mudar de forma incompatível, nasce a `/api/v2`, e os apps antigos instalados nos celulares continuam funcionando na v1.

Rotas autenticadas pedem `Authorization: Bearer <token de acesso>`.

| Rota | Descrição |
|---|---|
| `POST /auth/cadastro`, `POST /auth/login` | Criam a sessão. O site recebe um cookie; o app envia `X-Cliente: app` e recebe `tokenRenovacao` no corpo |
| `POST /auth/renovar` | Troca a sessão por um novo token de acesso (rotação) |
| `POST /auth/sair`, `POST /auth/sair-de-todos`, `GET/DELETE /auth/sessoes` | Sessões e dispositivos |
| `POST /auth/esqueci-senha`, `POST /auth/redefinir-senha` | Recuperação de senha por e-mail |
| `POST /auth/confirmar-email`, `POST /auth/reenviar-confirmacao` | Confirmação de e-mail |
| `GET /auth/me`, `POST /auth/me/senha` | Conta atual |
| `GET/PUT /empresa`, `PUT /empresa/cores`, `PUT/DELETE /empresa/logo` | Dados, cores do documento e logo da empresa |
| `/usuarios` | Equipe (só admin) |
| `/clientes`, `/estoque`, `/orcamentos` | Cadastros e orçamentos |
| `POST /estoque/importar`, `POST /servicos/importar` | Planilha CSV/XLSX (multipart, campo `arquivo`); `?simular=1` só confere |
| `GET /arquivos/...` | Entrega das logos |

## App mobile

Em `apps/mobile`: React Native + Expo, Android e iOS com um código só, usando a mesma API e o mesmo pacote `shared`. Para rodar no celular: `pnpm dev` (API) e, em outro terminal, `pnpm mobile`. Detalhes, builds e publicação nas lojas: [apps/mobile/README.md](apps/mobile/README.md).
