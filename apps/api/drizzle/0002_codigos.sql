DROP INDEX "estoque_empresa_codigo_uq";--> statement-breakpoint
DROP INDEX "servico_empresa_codigo_uq";--> statement-breakpoint
ALTER TABLE "itens_estoque" ALTER COLUMN "codigo" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "servico_estoque" ALTER COLUMN "codigo" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "proximo_codigo_peca" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "proximo_codigo_servico" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "orcamento_itens" ADD COLUMN "codigo" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "orcamento_itens" ADD COLUMN "codigo_externo" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "orcamento_pecas" ADD COLUMN "codigo" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "orcamento_pecas" ADD COLUMN "codigo_externo" text DEFAULT '' NOT NULL;--> statement-breakpoint
-- Cadastros sem código ganham um (PC-0001, SV-0001), continuando depois do maior já usado
WITH maiores AS (
  SELECT "empresa_id", max(substring("codigo" from 4)::integer) AS maior FROM "itens_estoque" WHERE "codigo" ~ '^PC-[0-9]{1,8}$' GROUP BY "empresa_id"
), novos AS (
  SELECT t."id", coalesce(m.maior, 0) + row_number() OVER (PARTITION BY t."empresa_id" ORDER BY t."criado_em", t."id") AS numero
  FROM "itens_estoque" t LEFT JOIN maiores m ON m."empresa_id" = t."empresa_id" WHERE t."codigo" = ''
)
UPDATE "itens_estoque" t SET "codigo" = 'PC-' || lpad(n.numero::text, greatest(4, length(n.numero::text)), '0') FROM novos n WHERE n."id" = t."id";--> statement-breakpoint
UPDATE "empresas" e SET "proximo_codigo_peca" = m.maior + 1 FROM (
  SELECT "empresa_id", max(substring("codigo" from 4)::integer) AS maior FROM "itens_estoque" WHERE "codigo" ~ '^PC-[0-9]{1,8}$' GROUP BY "empresa_id"
) m WHERE m."empresa_id" = e."id";--> statement-breakpoint
WITH maiores AS (
  SELECT "empresa_id", max(substring("codigo" from 4)::integer) AS maior FROM "servico_estoque" WHERE "codigo" ~ '^SV-[0-9]{1,8}$' GROUP BY "empresa_id"
), novos AS (
  SELECT t."id", coalesce(m.maior, 0) + row_number() OVER (PARTITION BY t."empresa_id" ORDER BY t."criado_em", t."id") AS numero
  FROM "servico_estoque" t LEFT JOIN maiores m ON m."empresa_id" = t."empresa_id" WHERE t."codigo" = ''
)
UPDATE "servico_estoque" t SET "codigo" = 'SV-' || lpad(n.numero::text, greatest(4, length(n.numero::text)), '0') FROM novos n WHERE n."id" = t."id";--> statement-breakpoint
UPDATE "empresas" e SET "proximo_codigo_servico" = m.maior + 1 FROM (
  SELECT "empresa_id", max(substring("codigo" from 4)::integer) AS maior FROM "servico_estoque" WHERE "codigo" ~ '^SV-[0-9]{1,8}$' GROUP BY "empresa_id"
) m WHERE m."empresa_id" = e."id";--> statement-breakpoint
-- Orçamentos já feitos recebem os códigos do cadastro a que estão vinculados
UPDATE "orcamento_itens" i SET "codigo" = s."codigo", "codigo_externo" = s."codigo_externo" FROM "servico_estoque" s WHERE s."id" = i."servico_id";--> statement-breakpoint
UPDATE "orcamento_pecas" p SET "codigo" = e."codigo", "codigo_externo" = e."codigo_externo" FROM "itens_estoque" e WHERE e."id" = p."item_estoque_id";--> statement-breakpoint
CREATE UNIQUE INDEX "estoque_empresa_codigo_uq" ON "itens_estoque" USING btree ("empresa_id","codigo");--> statement-breakpoint
CREATE UNIQUE INDEX "servico_empresa_codigo_uq" ON "servico_estoque" USING btree ("empresa_id","codigo");--> statement-breakpoint
ALTER TABLE "itens_estoque" ADD CONSTRAINT "estoque_codigo_preenchido" CHECK ("itens_estoque"."codigo" <> '');--> statement-breakpoint
ALTER TABLE "servico_estoque" ADD CONSTRAINT "servico_codigo_preenchido" CHECK ("servico_estoque"."codigo" <> '');