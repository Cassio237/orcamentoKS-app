import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { Copy, Download, Palette, Pencil, Printer, Trash2, TriangleAlert } from 'lucide-react';
import {
  CORES_PADRAO,
  STATUS_BLOQUEADOS,
  STATUS_LABEL,
  TRANSICOES,
  formatarCodigos,
  formatarMoeda,
  orientacaoFalta,
  textoFalta,
  totalLinha,
  type CoresDocumento,
  type Empresa,
  type FaltaEstoque,
  type Orcamento,
  type StatusOrcamento,
} from '@orcamentoks/shared';
import { api, mensagemErro } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDuplicar, useExcluirOrcamento, useFaltas, useMudarStatus, useOrcamento } from '@/lib/consultas';
import { baixarPdf, imprimirPdf } from '@/lib/pdf';
import { cn, formatarQtd } from '@/lib/utils';
import { Botao } from '@/components/ui/botao';
import { PainelCores } from '@/components/orcamento/CoresDocumento';
import { TopoFolha, estiloFolha } from '@/components/orcamento/Folha';
import { Relatorio } from '@/components/orcamento/Relatorio';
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

const abas = [
  { id: 'orcamento', rotulo: 'Orçamento' },
  { id: 'relatorio', rotulo: 'Relatório técnico' },
] as const;

export function OrcamentoDocumento() {
  const { id } = useParams();
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = useOrcamento(id);
  const mudarStatus = useMudarStatus();
  const duplicar = useDuplicar();
  const excluir = useExcluirOrcamento();
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const faltas = useFaltas(id);
  const [confirmarFalta, setConfirmarFalta] = useState<StatusOrcamento | null>(null);

  const aba = params.get('aba') === 'relatorio' ? 'relatorio' : 'orcamento';
  // Depois de aberto, o relatório continua montado: trocar de aba não perde o texto ainda não salvo
  const [relatorioAberto, setRelatorioAberto] = useState(aba === 'relatorio');
  if (aba === 'relatorio' && !relatorioAberto) setRelatorioAberto(true);

  // Cores em edição: a folha mostra na hora, e ficam para a empresa toda ao salvar
  const { empresa, usuario, atualizarEmpresa } = useAuth();
  const qc = useQueryClient();
  const [coresNovas, setCoresNovas] = useState<CoresDocumento | null>(null);
  const [salvandoCores, setSalvandoCores] = useState(false);
  const coresSalvas: CoresDocumento = { corDestaque: empresa?.corDestaque ?? CORES_PADRAO.corDestaque, corAdicionais: empresa?.corAdicionais ?? CORES_PADRAO.corAdicionais };
  const cores = coresNovas ?? coresSalvas;
  const coresAlteradas = cores.corDestaque !== coresSalvas.corDestaque || cores.corAdicionais !== coresSalvas.corAdicionais;
  const salvarCores = async () => {
    setSalvandoCores(true);
    try {
      const salva = await api.put<Empresa>('/empresa/cores', cores);
      atualizarEmpresa(salva);
      qc.setQueryData(['empresa'], salva);
      setCoresNovas(null);
      toast.success('Cores salvas');
    } finally {
      setSalvandoCores(false);
    }
  };

  const [gerando, setGerando] = useState<'baixar' | 'imprimir' | null>(null);
  const salvarRelatorio = useRef<() => Promise<unknown>>(null);
  const gerarPdf = async (acao: 'baixar' | 'imprimir', orcamento: Orcamento) => {
    setGerando(acao);
    try {
      // O PDF sai com o que está na tela: salva as cores e o relatório antes
      if (coresAlteradas) await salvarCores();
      if (aba === 'relatorio') await salvarRelatorio.current?.();
      if (acao === 'baixar') await baixarPdf(aba, orcamento);
      else if (!(await imprimirPdf(aba, orcamento))) toast.info('Este navegador não imprime PDF direto. O arquivo foi baixado: abra-o para imprimir.');
    } catch (e) {
      toast.error(`Não foi possível gerar o PDF: ${mensagemErro(e)}`);
    } finally {
      setGerando(null);
    }
  };

  // "Salvar e imprimir" chega aqui com ?imprimir=1
  const imprimirAoAbrir = useRef(params.get('imprimir') === '1');
  useEffect(() => {
    if (!q.data || !imprimirAoAbrir.current) return;
    imprimirAoAbrir.current = false;
    setParams({}, { replace: true });
    void gerarPdf('imprimir', q.data);
  });

  if (q.isLoading) return <Carregando />;
  if (!q.data) return <Vazio titulo="Orçamento não encontrado" acao={<Link to="/orcamentos" className="text-carbono underline">Voltar para a lista</Link>} />;
  const o = q.data;
  const bloqueado = STATUS_BLOQUEADOS.includes(o.status);
  const pecasEmFalta = faltas.data?.itens ?? [];

  const executarStatus = (s: StatusOrcamento) =>
    mudarStatus.mutate(
      { id: o.id, status: s },
      { onSuccess: () => toast.success(`Status alterado para ${STATUS_LABEL[s]}`), onSettled: () => setConfirmarFalta(null) },
    );
  /** Aprovar e concluir mexem no estoque: se faltar peça, pergunta antes. Quando a empresa não permite, a API recusa e explica. */
  const mudar = async (s: StatusOrcamento) => {
    if (s === 'APROVADO' || s === 'CONCLUIDO') {
      const { data } = await faltas.refetch();
      if (data?.itens.length && (s === 'CONCLUIDO' || data.permitirSemEstoque)) return setConfirmarFalta(s);
    }
    executarStatus(s);
  };

  return (
    <>
      <div className="no-print mb-6">
        <p className="text-sm text-suave">
          <Link to="/orcamentos" className="hover:text-texto">Orçamentos</Link> / nº {o.numero}
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-4">
          <h1 className="flex items-center gap-3 text-titulo leading-tight font-semibold tracking-[-0.01em] [font-stretch:92%]">
            Orçamento nº {o.numero} <SeloStatus status={o.status} />
          </h1>
          <div className="flex flex-wrap gap-2">
            <Botao variante="secundario" carregando={gerando === 'baixar'} disabled={!!gerando} onClick={() => void gerarPdf('baixar', o)}>
              <Download className="size-4" aria-hidden /> Baixar PDF
            </Botao>
            <Botao variante="secundario" carregando={gerando === 'imprimir'} disabled={!!gerando} onClick={() => void gerarPdf('imprimir', o)}>
              <Printer className="size-4" aria-hidden /> Imprimir
            </Botao>
            {usuario?.papel === 'ADMIN' && (
              <Botao variante="secundario" aria-expanded={!!coresNovas} disabled={!!gerando || salvandoCores} onClick={() => setCoresNovas(coresNovas ? null : coresSalvas)}>
                <Palette className="size-4" aria-hidden /> Cores
              </Botao>
            )}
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
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-linha bg-superficie px-4 py-3">
            <span className="mr-1 text-sm text-suave">Próximo passo:</span>
            {TRANSICOES[o.status].map((s) => (
              <Botao
                key={s}
                tamanho="sm"
                variante={s === 'APROVADO' || s === 'CONCLUIDO' ? 'primario' : 'secundario'}
                title={acaoStatus[s].dica}
                carregando={mudarStatus.isPending && mudarStatus.variables?.status === s}
                disabled={mudarStatus.isPending}
                onClick={() => void mudar(s)}
              >
                {acaoStatus[s].rotulo}
              </Botao>
            ))}
            {o.status === 'APROVADO' && <span className="text-pequeno text-suave">As peças do estoque estão reservadas para este orçamento.</span>}
          </div>
        )}

        {faltas.data && pecasEmFalta.length > 0 && (
          <div role="alert" className="mt-3 flex gap-3 rounded-lg border border-marca bg-marca/15 px-4 py-3">
            <TriangleAlert className="mt-0.5 size-5 shrink-0 text-marca-texto" aria-hidden />
            <div className="text-sm">
              <p className="font-semibold">Peças acima do estoque</p>
              <ListaFaltas itens={pecasEmFalta} />
              <p className="mt-1 text-suave">{orientacaoFalta(o.status, faltas.data.permitirSemEstoque)}</p>
            </div>
          </div>
        )}
      </div>

      <div className="no-print mx-auto mb-4 flex max-w-[860px] gap-1 border-b border-linha" role="tablist" aria-label="Documentos">
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            id={`aba-${a.id}`}
            aria-selected={aba === a.id}
            aria-controls={`painel-${a.id}`}
            onClick={() => setParams(a.id === 'relatorio' ? { aba: 'relatorio' } : {}, { replace: true })}
            className={cn('-mb-px border-b-2 px-4 py-2 text-corpo font-medium', aba === a.id ? 'border-carbono text-carbono' : 'border-transparent text-suave hover:text-texto')}
          >
            {a.rotulo}
          </button>
        ))}
      </div>
      {coresNovas && (
        <PainelCores
          cores={coresNovas}
          alterado={coresAlteradas}
          salvando={salvandoCores || !!gerando}
          aoMudar={setCoresNovas}
          aoSalvar={() => void salvarCores().catch((e) => toast.error(mensagemErro(e)))}
          aoCancelar={() => setCoresNovas(null)}
        />
      )}
      <div role="tabpanel" id="painel-orcamento" aria-labelledby="aba-orcamento" hidden={aba !== 'orcamento'}>
        <Documento orcamento={o} cores={cores} />
      </div>
      <div role="tabpanel" id="painel-relatorio" aria-labelledby="aba-relatorio" hidden={aba !== 'relatorio'}>
        {relatorioAberto && <Relatorio key={o.id} orcamento={o} salvarRef={salvarRelatorio} />}
      </div>

      <Confirmar
        aberto={!!confirmarFalta}
        aoMudar={(a) => !a && setConfirmarFalta(null)}
        titulo={confirmarFalta === 'CONCLUIDO' ? 'Concluir sem estoque suficiente?' : 'Aprovar sem estoque suficiente?'}
        descricao="Este orçamento usa mais peças do que há disponível. O estoque ficará negativo até a reposição."
        acao={confirmarFalta === 'CONCLUIDO' ? 'Concluir assim mesmo' : 'Aprovar assim mesmo'}
        variante="primario"
        carregando={mudarStatus.isPending}
        aoConfirmar={() => confirmarFalta && executarStatus(confirmarFalta)}
      >
        <div className="mb-5"><ListaFaltas itens={pecasEmFalta} /></div>
      </Confirmar>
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

function ListaFaltas({ itens }: { itens: FaltaEstoque[] }) {
  return (
    <ul className="list-disc pl-5">
      {itens.map((f) => <li key={f.itemEstoqueId}>{textoFalta(f)}</li>)}
    </ul>
  );
}

/** Primeira linha de cada serviço ou peça: o que é e os códigos. A descrição vem embaixo. */
function RotuloLinha({ rotulo, codigos }: { rotulo: 'Serviço' | 'Peça'; codigos: string }) {
  return (
    <p>
      <span className="font-semibold">{rotulo}</span>
      {codigos && <span className="ml-2 text-pequeno text-suave">{codigos}</span>}
    </p>
  );
}

/** A folha do orçamento na tela. O PDF e a impressão vêm da API (apps/api/src/lib/pdf.ts): ao mudar o visual aqui, mude lá também. */
function Documento({ orcamento: o, cores }: { orcamento: Orcamento; cores: CoresDocumento }) {
  const { empresa } = useAuth();
  return (
    <article className={estiloFolha}>
      <TopoFolha orcamento={o} cores={cores} />

      <section className="py-5">
        <h2 className="mb-3 text-sm font-semibold">Serviços e peças</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-grafite text-left text-pequeno text-suave">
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
                  <RotuloLinha rotulo="Serviço" codigos={formatarCodigos(item)} />
                  <p className="whitespace-pre-line">{item.descricao}</p>
                </td>
                <td className="num py-2.5 text-right">{item.valorUnitario > 0 ? formatarQtd(item.quantidade) : ''}</td>
                <td className="num py-2.5 text-right">{item.valorUnitario > 0 ? formatarMoeda(item.valorUnitario) : ''}</td>
                <td className="num py-2.5 text-right font-medium">{item.valorUnitario > 0 ? formatarMoeda(totalLinha(item)) : ''}</td>
              </tr>
              {item.pecas.map((p) => (
                <tr key={p.id} className="align-top text-suave">
                  <td className="py-1 pr-2 pl-4">
                    <RotuloLinha rotulo="Peça" codigos={formatarCodigos(p)} />
                    <p>{p.nome}</p>
                  </td>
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
            <dd className="text-xl font-semibold" style={{ color: cores.corDestaque }}>{formatarMoeda(o.total)}</dd>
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

      <footer className="mt-14 grid gap-10 text-center text-pequeno text-suave sm:grid-cols-2 print:grid-cols-2">
        <div className="border-t border-grafite pt-2">{empresa?.responsavel || empresa?.nome}</div>
        <div className="border-t border-grafite pt-2">De acordo: {o.cliente.razaoSocial}</div>
      </footer>
    </article>
  );
}
