import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { STATUS_LABEL, STATUS_ORCAMENTO, formatarCpfCnpj, formatarMoeda, type StatusOrcamento } from '@orcamentoks/shared';
import { useOrcamentos, useResumo } from '@/lib/consultas';
import { useDebounce } from '@/hooks/useDebounce';
import { cn, formatarData } from '@/lib/utils';
import { Botao } from '@/components/ui/botao';
import { Busca, Cabecalho, Carregando, Paginacao, SeloStatus, Tabela, Vazio } from '@/components/ui/diversos';

export function Orcamentos() {
  const navegar = useNavigate();
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState<StatusOrcamento | undefined>();
  const [pagina, setPagina] = useState(1);
  const buscaD = useDebounce(busca);
  const resumo = useResumo();
  const lista = useOrcamentos({ busca: buscaD, status, pagina, porPagina: 20 });

  const filtrar = (s?: StatusOrcamento) => {
    setStatus(s);
    setPagina(1);
  };
  const totalGeral = resumo.data ? Object.values(resumo.data.porStatus).reduce((a, s) => a + s.quantidade, 0) : 0;
  const semNada = !lista.isLoading && totalGeral === 0 && !busca;

  return (
    <>
      <Cabecalho titulo="Orçamentos">
        <Botao onClick={() => navegar('/orcamentos/novo')}>
          <Plus className="size-4" aria-hidden /> Novo orçamento
        </Botao>
      </Cabecalho>

      {semNada ? (
        <Vazio
          titulo="Nenhum orçamento criado ainda"
          texto="Comece preenchendo os dados da sua empresa em Configurações para que eles apareçam no orçamento impresso. Depois é só criar o primeiro."
          acao={
            <div className="flex flex-wrap gap-2">
              <Botao onClick={() => navegar('/orcamentos/novo')}>Criar primeiro orçamento</Botao>
              <Botao variante="secundario" onClick={() => navegar('/configuracoes')}>
                Preencher dados da empresa
              </Botao>
            </div>
          }
        />
      ) : (
        <>
          {/* Filtro por status, com quantidade e valor de cada etapa */}
          <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg border border-linha bg-superficie p-1" role="tablist" aria-label="Filtrar por status">
            {[undefined, ...STATUS_ORCAMENTO].map((s) => {
              const ativo = status === s;
              const dados = s ? resumo.data?.porStatus[s] : { quantidade: totalGeral, total: 0 };
              return (
                <button
                  key={s ?? 'todos'}
                  role="tab"
                  aria-selected={ativo}
                  onClick={() => filtrar(s)}
                  className={cn(
                    'min-w-[120px] flex-1 rounded-md px-3 py-2 text-left transition-colors',
                    ativo ? 'bg-grafite text-white' : 'hover:bg-fundo',
                  )}
                >
                  <span className="flex items-baseline justify-between gap-2 text-sm font-medium">
                    {s ? STATUS_LABEL[s] : 'Todos'}
                    <span className={cn('num text-pequeno', ativo ? 'text-white/70' : 'text-suave')}>{dados?.quantidade ?? 0}</span>
                  </span>
                  {s && (
                    <span className={cn('num block text-pequeno', ativo ? 'text-white/70' : 'text-suave')}>
                      {formatarMoeda(dados?.total ?? 0)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <Busca
            valor={busca}
            aoMudar={(v) => {
              setBusca(v);
              setPagina(1);
            }}
            placeholder="Buscar por cliente, CPF/CNPJ ou número"
            className="mb-4 max-w-md"
          />

          {lista.isLoading ? (
            <Carregando />
          ) : !lista.data?.dados.length ? (
            <Vazio titulo="Nenhum orçamento encontrado" texto="Tente outro termo de busca ou outro status." />
          ) : (
            <>
              <Tabela>
                <thead>
                  <tr>
                    <th className="w-24">Nº</th>
                    <th>Cliente</th>
                    <th className="w-32">Data</th>
                    <th className="w-32">Status</th>
                    <th className="w-36 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {lista.data.dados.map((o) => (
                    <tr key={o.id} className="cursor-pointer hover:bg-carbono-claro/40" onClick={() => navegar(`/orcamentos/${o.id}`)}>
                      <td className="num font-medium">
                        <Link to={`/orcamentos/${o.id}`} onClick={(e) => e.stopPropagation()} className="hover:text-carbono">
                          {o.numero}
                        </Link>
                      </td>
                      <td>
                        <span className="block font-medium">{o.clienteRazaoSocial}</span>
                        <span className="num text-pequeno text-suave">{formatarCpfCnpj(o.clienteCpfCnpj)}</span>
                      </td>
                      <td className="num">{formatarData(o.data)}</td>
                      <td>
                        <SeloStatus status={o.status} />
                      </td>
                      <td className="num text-right font-medium">{formatarMoeda(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </Tabela>
              <Paginacao pagina={pagina} total={lista.data.total} porPagina={20} aoMudar={setPagina} />
            </>
          )}
        </>
      )}
    </>
  );
}
