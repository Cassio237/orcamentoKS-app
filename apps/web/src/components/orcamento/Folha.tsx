import { formatarCpfCnpj, type CoresDocumento, type Orcamento } from '@orcamentoks/shared';
import { urlArquivo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn, formatarData } from '@/lib/utils';

/** A folha A4 na tela (e no Ctrl+P). O PDF dos botões vem da API. */
export const estiloFolha =
  'papel mx-auto max-w-[860px] rounded-lg bg-white p-6 shadow-[0_1px_2px_rgba(34,38,44,.08),0_12px_32px_-16px_rgba(34,38,44,.25)] sm:p-10 print:max-w-none print:rounded-none print:box-decoration-clone print:p-[14mm] print:shadow-none';

/** Os dados do cliente ocupam a largura toda: quando falta um campo, o vizinho fica com o espaço. */
const larga = 'sm:col-span-2 print:col-span-2';
const inteira = 'sm:col-span-3 print:col-span-3';

function Campo({ rotulo, valor, className }: { rotulo: string; valor: string; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-pequeno text-suave">{rotulo}</dt>
      <dd className="wrap-anywhere">{valor}</dd>
    </div>
  );
}

/** Emitente, número e cliente. */
export function TopoFolha({ orcamento: o, cores }: { orcamento: Orcamento; cores: CoresDocumento }) {
  const { empresa } = useAuth();
  const c = o.cliente;
  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-grafite pb-5">
        <div className="flex items-start gap-4">
          {empresa?.logo && <img src={urlArquivo(empresa.logo)} alt="" className="max-h-16 max-w-28 object-contain" />}
          <div className="text-sm leading-snug">
            <p className="text-lg font-semibold">{empresa?.nome}</p>
            {empresa?.cpfCnpj && <p className="num">{formatarCpfCnpj(empresa.cpfCnpj)}</p>}
            {empresa?.endereco && <p>{empresa.endereco}</p>}
            <p className="flex flex-wrap gap-x-4">
              {empresa?.telefone && <span>{empresa.telefone}</span>}
              {empresa?.email && <span>{empresa.email}</span>}
            </p>
            {empresa?.responsavel && <p>Responsável: {empresa.responsavel}</p>}
          </div>
        </div>
        <div className="text-right">
          <p className="text-sm text-suave">Orçamento</p>
          <p className="num text-[19pt] leading-none font-semibold [font-stretch:90%]" style={{ color: cores.corDestaque }}>nº {o.numero}</p>
          <p className="num mt-2 text-sm">Emitido em {formatarData(o.data)}</p>
          {o.validade && <p className="num text-sm">Válido até {formatarData(o.validade)}</p>}
        </div>
      </header>

      <section className="border-b border-linha py-5 text-sm">
        <h2 className="mb-2 font-semibold">Cliente</h2>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[2fr_1fr_1fr] print:grid-cols-[2fr_1fr_1fr]">
          <Campo rotulo="Nome" valor={c.razaoSocial} />
          <Campo rotulo="CPF/CNPJ" valor={formatarCpfCnpj(c.cpfCnpj)} className={cn('num', !c.telefone && larga)} />
          {c.telefone && <Campo rotulo="Telefone" valor={c.telefone} className="num" />}
          {c.endereco && <Campo rotulo="Endereço" valor={c.endereco} className={c.email ? undefined : inteira} />}
          {c.email && <Campo rotulo="E-mail" valor={c.email} className={c.endereco ? larga : inteira} />}
        </dl>
      </section>

      {o.codigoCliente && (
        <section className="border-b border-linha py-5 text-sm">
          <h2 className="mb-1 font-semibold">Informações adicionais</h2>
          <p className="whitespace-pre-line" style={{ color: cores.corAdicionais }}>{o.codigoCliente}</p>
        </section>
      )}
    </>
  );
}
