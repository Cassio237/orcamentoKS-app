import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Copy, Pencil, Printer, Trash2 } from 'lucide-react';
import {
  STATUS_BLOQUEADOS,
  STATUS_LABEL,
  TRANSICOES,
  formatarCpfCnpj,
  formatarMoeda,
  totalLinha,
  type Orcamento,
  type StatusOrcamento,
} from '@orcamentoks/shared';
import { urlArquivo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDuplicar, useExcluirOrcamento, useMudarStatus, useOrcamento } from '@/lib/consultas';
import { formatarData, formatarQtd } from '@/lib/utils';
import { Botao } from '@/components/ui/botao';
import { Confirmar } from '@/components/ui/dialogo';
import { Carregando, SeloStatus, Vazio } from '@/components/ui/diversos';

/** Texto do botão para cada mudança de status, explicando o efeito no estoque quando houver. */
const acaoStatus: Record<StatusOrcamento, { rotulo: string; dica?: string }> = {
  RASCUNHO: { rotulo: 'Voltar para rascunho' },
  ENVIADO: { rotulo: 'Marcar como enviado' },
  APROVADO: { rotulo: 'Aprovar', dica: 'Reserva as peças do estoque' },
  RECUSADO: { rotulo: 'Marcar como recusado' },
  CONCLUIDO: { rotulo: 'Concluir serviço', dica: 'Dá baixa das peças no estoque' },
};

export function OrcamentoDocumento() {
  const { id } = useParams();
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = useOrcamento(id);
  const mudarStatus = useMudarStatus();
  const duplicar = useDuplicar();
  const excluir = useExcluirOrcamento();
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);

  // "Salvar e imprimir" chega aqui com ?imprimir=1
  useEffect(() => {
    if (q.data && params.get('imprimir') === '1') {
      setParams({}, { replace: true });
      setTimeout(() => window.print(), 300);
    }
  }, [q.data, params, setParams]);

  if (q.isLoading) return <Carregando />;
  if (!q.data) return <Vazio titulo="Orçamento não encontrado" acao={<Link to="/orcamentos" className="text-carbono underline">Voltar para a lista</Link>} />;
  const o = q.data;
  const bloqueado = STATUS_BLOQUEADOS.includes(o.status);

  return (
    <>
      <div className="no-print mb-6">
        <p className="text-sm text-suave">
          <Link to="/orcamentos" className="hover:text-texto">Orçamentos</Link> / nº {o.numero}
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-4">
          <h1 className="flex items-center gap-3 text-[28px] leading-tight font-semibold tracking-[-0.01em] [font-stretch:92%]">
            Orçamento nº {o.numero} <SeloStatus status={o.status} />
          </h1>
          <div className="flex flex-wrap gap-2">
            <Botao variante="secundario" onClick={() => window.print()}>
              <Printer className="size-4" aria-hidden /> Imprimir ou salvar PDF
            </Botao>
            {!bloqueado && (
              <Botao variante="secundario" onClick={() => navegar(`/orcamentos/${o.id}/editar`)}>
                <Pencil className="size-4" aria-hidden /> Editar
              </Botao>
            )}
            <Botao
              variante="secundario"
              carregando={duplicar.isPending}
              onClick={() =>
                duplicar.mutate(o.id, {
                  onSuccess: (novo) => {
                    toast.success(`Cópia criada: orçamento nº ${novo.numero}`);
                    navegar(`/orcamentos/${novo.id}/editar`);
                  },
                })
              }
            >
              <Copy className="size-4" aria-hidden /> Duplicar
            </Botao>
            {!bloqueado && (
              <Botao variante="fantasma" tamanho="icone" onClick={() => setConfirmarExclusao(true)} aria-label="Excluir orçamento" className="hover:text-perigo">
                <Trash2 className="size-4" />
              </Botao>
            )}
          </div>
        </div>

        {TRANSICOES[o.status].length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-linha bg-white px-4 py-3">
            <span className="mr-1 text-sm text-suave">Próximo passo:</span>
            {TRANSICOES[o.status].map((s) => (
              <Botao
                key={s}
                tamanho="sm"
                variante={s === 'APROVADO' || s === 'CONCLUIDO' ? 'primario' : 'secundario'}
                title={acaoStatus[s].dica}
                carregando={mudarStatus.isPending && mudarStatus.variables?.status === s}
                disabled={mudarStatus.isPending}
                onClick={() =>
                  mudarStatus.mutate({ id: o.id, status: s }, { onSuccess: () => toast.success(`Status alterado para ${STATUS_LABEL[s]}`) })
                }
              >
                {acaoStatus[s].rotulo}
              </Botao>
            ))}
            {o.status === 'APROVADO' && <span className="text-[13px] text-suave">As peças do estoque estão reservadas para este orçamento.</span>}
          </div>
        )}
      </div>

      <Documento orcamento={o} />

      <Confirmar
        aberto={confirmarExclusao}
        aoMudar={setConfirmarExclusao}
        titulo={`Excluir o orçamento nº ${o.numero}?`}
        descricao="Esta ação não pode ser desfeita."
        acao="Excluir orçamento"
        carregando={excluir.isPending}
        aoConfirmar={() =>
          excluir.mutate(o.id, {
            onSuccess: () => {
              toast.success('Orçamento excluído');
              navegar('/orcamentos');
            },
          })
        }
      />
    </>
  );
}

/** A folha do orçamento, do jeito que sai na impressão. */
function Documento({ orcamento: o }: { orcamento: Orcamento }) {
  const { empresa } = useAuth();
  return (
    <article className="mx-auto max-w-[860px] rounded-lg bg-white p-6 shadow-[0_1px_2px_rgba(34,38,44,.08),0_12px_32px_-16px_rgba(34,38,44,.25)] sm:p-10 print:max-w-none print:p-0 print:shadow-none">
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
          <p className="num text-3xl leading-none font-semibold text-carbono [font-stretch:90%]">nº {o.numero}</p>
          <p className="num mt-2 text-sm">Emitido em {formatarData(o.data)}</p>
          {o.validade && <p className="num text-sm">Válido até {formatarData(o.validade)}</p>}
        </div>
      </header>

      <section className="border-b border-linha py-5 text-sm">
        <h2 className="mb-1 font-semibold">Cliente</h2>
        <p className="text-[15px]">{o.cliente.razaoSocial}</p>
        <p className="num flex flex-wrap gap-x-4 text-suave">
          <span>{formatarCpfCnpj(o.cliente.cpfCnpj)}</span>
          {o.cliente.telefone && <span>{o.cliente.telefone}</span>}
          {o.cliente.email && <span>{o.cliente.email}</span>}
        </p>
        {o.cliente.endereco && <p className="text-suave">{o.cliente.endereco}</p>}
      </section>

      <section className="py-5">
        <h2 className="mb-3 text-sm font-semibold">Serviços e peças</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-grafite text-left text-[13px] text-suave">
              <th className="py-2 pr-2 font-medium">Descrição</th>
              <th className="w-20 py-2 text-right font-medium">Qtd.</th>
              <th className="w-28 py-2 text-right font-medium">Valor unit.</th>
              <th className="w-28 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          {o.itens.map((item) => (
            <tbody key={item.id} className="border-b border-linha break-inside-avoid">
              <tr className="align-top">
                <td className="py-2.5 pr-2">
                  {item.tipo && <span className="font-semibold">{item.tipo}: </span>}
                  <span className="whitespace-pre-line">{item.descricao}</span>
                </td>
                <td className="num py-2.5 text-right">{item.valorUnitario > 0 ? formatarQtd(item.quantidade) : ''}</td>
                <td className="num py-2.5 text-right">{item.valorUnitario > 0 ? formatarMoeda(item.valorUnitario) : ''}</td>
                <td className="num py-2.5 text-right font-medium">{item.valorUnitario > 0 ? formatarMoeda(totalLinha(item)) : ''}</td>
              </tr>
              {item.pecas.map((p) => (
                <tr key={p.id} className="text-suave">
                  <td className="py-1 pr-2 pl-4">{p.nome}</td>
                  <td className="num py-1 text-right">{formatarQtd(p.quantidade)}</td>
                  <td className="num py-1 text-right">{formatarMoeda(p.valorUnitario)}</td>
                  <td className="num py-1 text-right">{formatarMoeda(p.valorTotal)}</td>
                </tr>
              ))}
              <tr><td colSpan={4} className="pb-1.5" /></tr>
            </tbody>
          ))}
        </table>

        <dl className="num mt-4 ml-auto w-full max-w-72 space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-suave">Subtotal</dt><dd>{formatarMoeda(o.subtotal)}</dd></div>
          {o.desconto > 0 && (
            <div className="flex justify-between">
              <dt className="text-suave">Desconto{o.descontoTipo === 'PERCENTUAL' ? ` (${o.descontoValor}%)` : ''}</dt>
              <dd>− {formatarMoeda(o.desconto)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t-2 border-grafite pt-2">
            <dt className="font-semibold">Total</dt>
            <dd className="text-xl font-semibold text-carbono">{formatarMoeda(o.total)}</dd>
          </div>
        </dl>
      </section>

      {(o.formaPagamento || o.observacoes) && (
        <section className="grid gap-4 border-t border-linha pt-5 text-sm sm:grid-cols-2 print:grid-cols-2">
          {o.formaPagamento && (
            <div>
              <h2 className="mb-1 font-semibold">Forma de pagamento</h2>
              <p className="whitespace-pre-line">{o.formaPagamento}</p>
            </div>
          )}
          {o.observacoes && (
            <div>
              <h2 className="mb-1 font-semibold">Observações</h2>
              <p className="whitespace-pre-line">{o.observacoes}</p>
            </div>
          )}
        </section>
      )}

      <footer className="mt-14 grid gap-10 text-center text-[13px] text-suave sm:grid-cols-2 print:grid-cols-2">
        <div className="border-t border-grafite pt-2">{empresa?.responsavel || empresa?.nome}</div>
        <div className="border-t border-grafite pt-2">De acordo: {o.cliente.razaoSocial}</div>
      </footer>
    </article>
  );
}
