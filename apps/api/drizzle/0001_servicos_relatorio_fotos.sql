CREATE TABLE "relatorio_fotos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"relatorio_id" uuid NOT NULL,
	"chave" text NOT NULL,
	"legenda" text DEFAULT '' NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "relatorios_tecnicos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"orcamento_id" uuid NOT NULL,
	"descricao" text DEFAULT '' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "servico_estoque" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"codigo" text DEFAULT '' NOT NULL,
	"codigo_externo" text DEFAULT '' NOT NULL,
	"preco_base" numeric(12, 2) DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "itens_estoque" ADD COLUMN "codigo_externo" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "itens_estoque" ADD COLUMN "informacoes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "itens_estoque" ADD COLUMN "foto_chave" text;--> statement-breakpoint
ALTER TABLE "orcamento_itens" ADD COLUMN "servico_id" uuid;--> statement-breakpoint
ALTER TABLE "orcamentos" ADD COLUMN "codigo_cliente" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "relatorio_fotos" ADD CONSTRAINT "relatorio_fotos_relatorio_id_relatorios_tecnicos_id_fk" FOREIGN KEY ("relatorio_id") REFERENCES "public"."relatorios_tecnicos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relatorios_tecnicos" ADD CONSTRAINT "relatorios_tecnicos_orcamento_id_orcamentos_id_fk" FOREIGN KEY ("orcamento_id") REFERENCES "public"."orcamentos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servico_estoque" ADD CONSTRAINT "servico_estoque_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "relatorio_fotos_relatorio_idx" ON "relatorio_fotos" USING btree ("relatorio_id");--> statement-breakpoint
CREATE UNIQUE INDEX "relatorios_orcamento_uq" ON "relatorios_tecnicos" USING btree ("orcamento_id");--> statement-breakpoint
CREATE UNIQUE INDEX "servico_empresa_codigo_uq" ON "servico_estoque" USING btree ("empresa_id","codigo") WHERE "servico_estoque"."codigo" <> '';--> statement-breakpoint
CREATE INDEX "servico_empresa_nome_idx" ON "servico_estoque" USING btree ("empresa_id","nome");--> statement-breakpoint
ALTER TABLE "orcamento_itens" ADD CONSTRAINT "orcamento_itens_servico_id_servico_estoque_id_fk" FOREIGN KEY ("servico_id") REFERENCES "public"."servico_estoque"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "estoque_empresa_codigo_uq" ON "itens_estoque" USING btree ("empresa_id","codigo") WHERE "itens_estoque"."codigo" <> '';