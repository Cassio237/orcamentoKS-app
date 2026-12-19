CREATE TYPE "public"."desconto_tipo" AS ENUM('PERCENTUAL', 'VALOR');--> statement-breakpoint
CREATE TYPE "public"."papel" AS ENUM('ADMIN', 'MEMBRO');--> statement-breakpoint
CREATE TYPE "public"."status_orcamento" AS ENUM('RASCUNHO', 'ENVIADO', 'APROVADO', 'RECUSADO', 'CONCLUIDO');--> statement-breakpoint
CREATE TYPE "public"."tipo_movimentacao" AS ENUM('AJUSTE', 'RESERVA', 'LIBERACAO', 'BAIXA');--> statement-breakpoint
CREATE TYPE "public"."tipo_token" AS ENUM('REDEFINIR_SENHA', 'CONFIRMAR_EMAIL');--> statement-breakpoint
CREATE TABLE "clientes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"cpf_cnpj" text NOT NULL,
	"razao_social" text NOT NULL,
	"endereco" text DEFAULT '' NOT NULL,
	"telefone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "empresas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"cpf_cnpj" text DEFAULT '' NOT NULL,
	"endereco" text DEFAULT '' NOT NULL,
	"telefone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"responsavel" text DEFAULT '' NOT NULL,
	"logo_chave" text,
	"validade_padrao_dias" integer DEFAULT 15 NOT NULL,
	"observacoes_padrao" text DEFAULT '' NOT NULL,
	"proximo_numero" integer DEFAULT 1000 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "itens_estoque" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"codigo" text DEFAULT '' NOT NULL,
	"unidade" text DEFAULT 'UN' NOT NULL,
	"preco_unitario" numeric(12, 2) DEFAULT 0 NOT NULL,
	"quantidade_estoque" numeric(12, 3) DEFAULT 0 NOT NULL,
	"quantidade_reservada" numeric(12, 3) DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "movimentacoes_estoque" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"item_estoque_id" uuid NOT NULL,
	"orcamento_id" uuid,
	"tipo" "tipo_movimentacao" NOT NULL,
	"quantidade" numeric(12, 3) NOT NULL,
	"motivo" text DEFAULT '' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "orcamento_itens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"orcamento_id" uuid NOT NULL,
	"ordem" integer NOT NULL,
	"tipo" text DEFAULT '' NOT NULL,
	"descricao" text NOT NULL,
	"valor_unitario" numeric(12, 2) NOT NULL,
	"quantidade" numeric(12, 3) NOT NULL,
	"valor_total" numeric(12, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "orcamento_pecas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"ordem" integer NOT NULL,
	"nome" text NOT NULL,
	"item_estoque_id" uuid,
	"valor_unitario" numeric(12, 2) NOT NULL,
	"quantidade" numeric(12, 3) NOT NULL,
	"valor_total" numeric(12, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "orcamentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"data" date NOT NULL,
	"validade" date,
	"status" "status_orcamento" DEFAULT 'RASCUNHO' NOT NULL,
	"cliente_id" uuid,
	"cliente_cpf_cnpj" text NOT NULL,
	"cliente_razao_social" text NOT NULL,
	"cliente_endereco" text DEFAULT '' NOT NULL,
	"cliente_telefone" text DEFAULT '' NOT NULL,
	"cliente_email" text DEFAULT '' NOT NULL,
	"desconto_valor" numeric(12, 2) DEFAULT 0 NOT NULL,
	"desconto_tipo" "desconto_tipo" DEFAULT 'PERCENTUAL' NOT NULL,
	"subtotal" numeric(12, 2) DEFAULT 0 NOT NULL,
	"desconto" numeric(12, 2) DEFAULT 0 NOT NULL,
	"total" numeric(12, 2) DEFAULT 0 NOT NULL,
	"forma_pagamento" text DEFAULT '' NOT NULL,
	"observacoes" text DEFAULT '' NOT NULL,
	"criado_por_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"familia" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"dispositivo" text DEFAULT '' NOT NULL,
	"ip" text DEFAULT '' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"substituida_em" timestamp with time zone,
	"revogada_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "tokens_uso_unico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"tipo" "tipo_token" NOT NULL,
	"token_hash" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"usado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"senha_hash" text NOT NULL,
	"papel" "papel" DEFAULT 'MEMBRO' NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"email_verificado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "itens_estoque" ADD CONSTRAINT "itens_estoque_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimentacoes_estoque" ADD CONSTRAINT "movimentacoes_estoque_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimentacoes_estoque" ADD CONSTRAINT "movimentacoes_estoque_item_estoque_id_itens_estoque_id_fk" FOREIGN KEY ("item_estoque_id") REFERENCES "public"."itens_estoque"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimentacoes_estoque" ADD CONSTRAINT "movimentacoes_estoque_orcamento_id_orcamentos_id_fk" FOREIGN KEY ("orcamento_id") REFERENCES "public"."orcamentos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orcamento_itens" ADD CONSTRAINT "orcamento_itens_orcamento_id_orcamentos_id_fk" FOREIGN KEY ("orcamento_id") REFERENCES "public"."orcamentos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orcamento_pecas" ADD CONSTRAINT "orcamento_pecas_item_id_orcamento_itens_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."orcamento_itens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orcamento_pecas" ADD CONSTRAINT "orcamento_pecas_item_estoque_id_itens_estoque_id_fk" FOREIGN KEY ("item_estoque_id") REFERENCES "public"."itens_estoque"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_criado_por_id_usuarios_id_fk" FOREIGN KEY ("criado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessoes" ADD CONSTRAINT "sessoes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tokens_uso_unico" ADD CONSTRAINT "tokens_uso_unico_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "clientes_empresa_doc_uq" ON "clientes" USING btree ("empresa_id","cpf_cnpj");--> statement-breakpoint
CREATE INDEX "clientes_empresa_nome_idx" ON "clientes" USING btree ("empresa_id","razao_social");--> statement-breakpoint
CREATE INDEX "estoque_empresa_nome_idx" ON "itens_estoque" USING btree ("empresa_id","nome");--> statement-breakpoint
CREATE INDEX "mov_item_data_idx" ON "movimentacoes_estoque" USING btree ("item_estoque_id","criado_em");--> statement-breakpoint
CREATE INDEX "orcamento_itens_orc_idx" ON "orcamento_itens" USING btree ("orcamento_id");--> statement-breakpoint
CREATE INDEX "orcamento_pecas_item_idx" ON "orcamento_pecas" USING btree ("item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "orcamentos_empresa_numero_uq" ON "orcamentos" USING btree ("empresa_id","numero");--> statement-breakpoint
CREATE INDEX "orcamentos_empresa_status_idx" ON "orcamentos" USING btree ("empresa_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "sessoes_token_uq" ON "sessoes" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "sessoes_familia_idx" ON "sessoes" USING btree ("familia");--> statement-breakpoint
CREATE INDEX "sessoes_usuario_idx" ON "sessoes" USING btree ("usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tokens_hash_uq" ON "tokens_uso_unico" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "tokens_usuario_idx" ON "tokens_uso_unico" USING btree ("usuario_id","tipo");--> statement-breakpoint
CREATE UNIQUE INDEX "usuarios_email_uq" ON "usuarios" USING btree ("email");--> statement-breakpoint
CREATE INDEX "usuarios_empresa_idx" ON "usuarios" USING btree ("empresa_id");