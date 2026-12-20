import { formatarCpfCnpj, type Orcamento } from '@orcamentoks/shared';
import { urlArquivo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatarData } from '@/lib/utils';

/** A folha A4, na tela e na impressão. */
export const estiloFolha =
  'mx-auto max-w-[860px] rounded-lg bg-white p-6 shadow-[0_1px_2px_rgba(34,38,44,.08),0_12px_32px_-16px_rgba(34,38,44,.25)] sm:p-10 print:max-w-none print:p-0 print:shadow-none';

/** Emitente, número e cliente: igual no orçamento e no relatório técnico. */
export function TopoFolha({ orcamento: o, titulo, mostrarValidade = true }: { orcamento: Orcamento; titulo: string; mostrarValidade?: boolean }) {
  const { empresa } = useAuth();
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
          <p className="text-sm text-suave">{titulo}</p>
          <p className="num text-3xl leading-none font-semibold text-carbono [font-stretch:90%]">nº {o.numero}</p>
          <p className="num mt-2 text-sm">Emitido em {formatarData(o.data)}</p>
          {mostrarValidade && o.validade && <p className="num text-sm">Válido até {formatarData(o.validade)}</p>}
        </div>
      </header>

      <section className="border-b border-linha py-5 text-sm">
        <h2 className="mb-1 font-semibold">Cliente</h2>
        <p className="text-[15px]">{o.cliente.razaoSocial}</p>
        <p className="num flex flex-wrap gap-x-4 text-suave">
          <span>{formatarCpfCnpj(o.cliente.cpfCnpj)}</span>
          {o.cliente.telefone && <span>{o.cliente.telefone}</span>}
          {o.cliente.email && <span>{o.cliente.email}</span>}
          {o.codigoCliente && <span>Código: {o.codigoCliente}</span>}
        </p>
        {o.cliente.endereco && <p className="text-suave">{o.cliente.endereco}</p>}
      </section>
    </>
  );
}
