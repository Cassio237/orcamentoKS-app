/**
 * Cria uma empresa de demonstração com usuário, clientes e estoque.
 * Uso: pnpm db:seed   (login: demo@orcamentoks.com / demo12345)
 */
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db, pool } from './index';
import { clientes, empresas, itensEstoque, usuarios } from './schema';

const EMAIL = 'demo@orcamentoks.com';

async function main() {
  const [existe] = await db.select().from(usuarios).where(eq(usuarios.email, EMAIL));
  if (existe) return console.log('Dados de demonstração já existem.');

  await db.transaction(async (tx) => {
    const [empresa] = await tx
      .insert(empresas)
      .values({
        nome: 'KS Manutenção Industrial',
        cpfCnpj: '11222333000181',
        endereco: 'Av. João Naves de Ávila, 2121 - Uberlândia/MG',
        telefone: '(34) 99999-0000',
        email: 'contato@ksmanutencao.com.br',
        responsavel: 'Usuário Demo',
        observacoesPadrao: 'Garantia de 90 dias para serviços e peças.',
      })
      .returning();
    const empresaId = empresa!.id;
    await tx.insert(usuarios).values({
      empresaId,
      nome: 'Usuário Demo',
      email: EMAIL,
      papel: 'ADMIN',
      emailVerificadoEm: new Date(),
      senhaHash: await bcrypt.hash('demo12345', 10),
    });
    await tx.insert(clientes).values([
      { empresaId, cpfCnpj: '52998224725', razaoSocial: 'João da Silva', endereco: 'Rua das Flores, 100', telefone: '(34) 98888-1111' },
      { empresaId, cpfCnpj: '45723174000110', razaoSocial: 'Padaria Pão Quente LTDA', endereco: 'Av. Rondon Pacheco, 500', telefone: '(34) 3333-2222' },
    ]);
    await tx.insert(itensEstoque).values([
      { empresaId, nome: 'Rolamento 6204', codigo: 'ROL-6204', precoUnitario: 32.9, quantidadeEstoque: 40 },
      { empresaId, nome: 'Correia A-42', codigo: 'COR-A42', precoUnitario: 48.5, quantidadeEstoque: 12 },
      { empresaId, nome: 'Parafuso M6 x 20', codigo: 'PAR-M6', precoUnitario: 0.75, quantidadeEstoque: 500 },
      { empresaId, nome: 'Óleo lubrificante 1L', codigo: 'OLE-1L', unidade: 'L', precoUnitario: 39.9, quantidadeEstoque: 20 },
    ]);
  });
  console.log(`✅ Empresa demo criada. Login: ${EMAIL} / demo12345`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
