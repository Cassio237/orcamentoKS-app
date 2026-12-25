import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useDebounce } from '@/hooks/useDebounce';
import type {
  Cliente,
  ClienteInput,
  Empresa,
  FaltasOrcamento,
  ItemEstoque,
  ItemEstoqueInput,
  Orcamento,
  OrcamentoResumo,
  Pagina,
  RelatorioTecnico,
  Resumo,
  Servico,
  ServicoInput,
  StatusOrcamento,
  Usuario,
} from '@orcamentoks/shared';
import { api, mensagemErro, qs } from './api';

interface ListaParams {
  busca?: string;
  pagina?: number;
  porPagina?: number;
}

const erroToast = (e: unknown) => toast.error(mensagemErro(e));

// ---------- Orçamentos ----------
export const useOrcamentos = (p: ListaParams & { status?: StatusOrcamento }) =>
  useQuery({
    queryKey: ['orcamentos', p],
    queryFn: () => api.get<Pagina<OrcamentoResumo>>(`/orcamentos${qs({ ...p })}`),
    placeholderData: keepPreviousData,
  });

export const useResumo = () => useQuery({ queryKey: ['orcamentos', 'resumo'], queryFn: () => api.get<Resumo>('/orcamentos/resumo') });

export const useOrcamento = (id?: string) =>
  useQuery({ queryKey: ['orcamentos', id], queryFn: () => api.get<Orcamento>(`/orcamentos/${id}`), enabled: !!id });

/** Peças acima do disponível. Sempre busca de novo: o estoque muda por fora deste orçamento. */
export const useFaltas = (id?: string) =>
  useQuery({ queryKey: ['orcamentos', id, 'faltas'], queryFn: () => api.get<FaltasOrcamento>(`/orcamentos/${id}/faltas`), enabled: !!id, staleTime: 0 });

export const useNovoOrcamentoPadrao = (ativo: boolean) =>
  useQuery({
    queryKey: ['orcamentos', 'novo'],
    queryFn: () => api.get<{ numero: number; data: string; validade: string; observacoes: string }>('/orcamentos/novo'),
    enabled: ativo,
    staleTime: 0,
  });

export function useInvalidarTudo() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['orcamentos'] });
    qc.invalidateQueries({ queryKey: ['estoque'] });
    qc.invalidateQueries({ queryKey: ['clientes'] });
  };
}

export function useMudarStatus() {
  const invalidar = useInvalidarTudo();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: StatusOrcamento }) => api.patch<Orcamento>(`/orcamentos/${id}/status`, { status }),
    onSuccess: invalidar,
    onError: erroToast,
  });
}

export function useDuplicar() {
  const invalidar = useInvalidarTudo();
  return useMutation({
    mutationFn: (id: string) => api.post<Orcamento>(`/orcamentos/${id}/duplicar`),
    onSuccess: invalidar,
    onError: erroToast,
  });
}

export function useExcluirOrcamento() {
  const invalidar = useInvalidarTudo();
  return useMutation({ mutationFn: (id: string) => api.delete(`/orcamentos/${id}`), onSuccess: invalidar, onError: erroToast });
}

// ---------- Clientes ----------
export const useClientes = (p: ListaParams) =>
  useQuery({
    queryKey: ['clientes', p],
    queryFn: () => api.get<Pagina<Cliente>>(`/clientes${qs({ ...p })}`),
    placeholderData: keepPreviousData,
  });

export function useSalvarCliente() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dados }: { id?: string; dados: ClienteInput }) =>
      id ? api.put<Cliente>(`/clientes/${id}`, dados) : api.post<Cliente>('/clientes', dados),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['clientes'] }),
  });
}

export function useExcluirCliente() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/clientes/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['clientes'] }),
    onError: erroToast,
  });
}

// ---------- Estoque ----------
export const useEstoque = (p: ListaParams) =>
  useQuery({
    queryKey: ['estoque', p],
    queryFn: () => api.get<Pagina<ItemEstoque>>(`/estoque${qs({ ...p })}`),
    placeholderData: keepPreviousData,
  });

/** Produto de uma peça do orçamento, com a mesma regra da API: primeiro pelo código digitado, depois pelo vínculo. */
export function useProdutoDaPeca(codigo: string, itemEstoqueId: string | null) {
  const c = useDebounce(codigo.trim());
  const porCodigo = useQuery({ queryKey: ['estoque', { codigo: c }], queryFn: () => api.get<Pagina<ItemEstoque>>(`/estoque${qs({ codigo: c })}`), enabled: !!c });
  const porId = useQuery({ queryKey: ['estoque', itemEstoqueId], queryFn: () => api.get<ItemEstoque>(`/estoque/${itemEstoqueId}`), enabled: !!itemEstoqueId });
  return (c ? porCodigo.data?.dados[0] : undefined) ?? (itemEstoqueId ? porId.data : undefined);
}

export interface Movimentacao {
  id: string;
  tipo: 'AJUSTE' | 'RESERVA' | 'LIBERACAO' | 'BAIXA';
  quantidade: number;
  motivo: string;
  criadoEm: string;
  orcamento: { id: string; numero: number } | null;
}
export const useMovimentacoes = (id?: string) =>
  useQuery({ queryKey: ['estoque', id, 'movs'], queryFn: () => api.get<Movimentacao[]>(`/estoque/${id}/movimentacoes`), enabled: !!id });

export function useSalvarItemEstoque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dados }: { id?: string; dados: ItemEstoqueInput }) =>
      id ? api.put<ItemEstoque>(`/estoque/${id}`, dados) : api.post<ItemEstoque>('/estoque', dados),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['estoque'] }),
  });
}

export function useAjustarEstoque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, delta, motivo }: { id: string; delta: number; motivo: string }) =>
      api.post<ItemEstoque>(`/estoque/${id}/ajuste`, { delta, motivo }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['estoque'] }),
  });
}

export function useExcluirItemEstoque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/estoque/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['estoque'] }),
    onError: erroToast,
  });
}

/** Envia a foto do item, ou remove a atual se `foto` for null. */
export function useFotoItemEstoque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, foto }: { id: string; foto: Blob | null }) => {
      if (foto) await api.enviarArquivo<ItemEstoque>(`/estoque/${id}/foto`, foto, 'foto.jpg');
      else await api.delete(`/estoque/${id}/foto`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['estoque'] }),
  });
}

// ---------- Serviços ----------
export const useServicos = (p: ListaParams) =>
  useQuery({
    queryKey: ['servicos', p],
    queryFn: () => api.get<Pagina<Servico>>(`/servicos${qs({ ...p })}`),
    placeholderData: keepPreviousData,
  });

export function useSalvarServico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dados }: { id?: string; dados: ServicoInput }) =>
      id ? api.put<Servico>(`/servicos/${id}`, dados) : api.post<Servico>('/servicos', dados),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['servicos'] }),
  });
}

export function useExcluirServico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/servicos/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['servicos'] });
      qc.invalidateQueries({ queryKey: ['orcamentos'] }); // itens perdem o vínculo com o serviço
    },
    onError: erroToast,
  });
}

// ---------- Relatório técnico ----------
const chaveRelatorio = (orcamentoId: string) => ['orcamentos', orcamentoId, 'relatorio'];

export const useRelatorio = (orcamentoId: string) =>
  useQuery({ queryKey: chaveRelatorio(orcamentoId), queryFn: () => api.get<RelatorioTecnico>(`/orcamentos/${orcamentoId}/relatorio`) });

/** Alterações do relatório. Toda rota devolve o relatório atualizado, que vai direto para o cache. */
export function useAlterarRelatorio(orcamentoId: string) {
  const qc = useQueryClient();
  const base = `/orcamentos/${orcamentoId}/relatorio`;
  const opcoes = { onSuccess: (r: RelatorioTecnico) => void qc.setQueryData(chaveRelatorio(orcamentoId), r), onError: erroToast };
  return {
    texto: useMutation({ mutationFn: (descricao: string) => api.put<RelatorioTecnico>(base, { descricao }), ...opcoes }),
    enviarFoto: useMutation({ mutationFn: (foto: Blob) => api.enviarArquivo<RelatorioTecnico>(`${base}/fotos`, foto, 'foto.jpg', 'POST'), ...opcoes }),
    legenda: useMutation({
      mutationFn: ({ id, legenda }: { id: string; legenda: string }) => api.patch<RelatorioTecnico>(`${base}/fotos/${id}`, { legenda }),
      ...opcoes,
    }),
    ordem: useMutation({ mutationFn: (ids: string[]) => api.put<RelatorioTecnico>(`${base}/fotos/ordem`, { ids }), ...opcoes }),
    excluirFoto: useMutation({
      mutationFn: (id: string) => api.delete(`${base}/fotos/${id}`).then(() => api.get<RelatorioTecnico>(base)),
      ...opcoes,
    }),
  };
}

/** Imagem que exige login, baixada com o token. O conteúdo de um endereço nunca muda. */
export const useArquivo = (caminho: string) =>
  useQuery({ queryKey: ['arquivo', caminho], queryFn: () => api.baixar(caminho), staleTime: Infinity });

// ---------- Empresa e usuários ----------
export const useEmpresa = () => useQuery({ queryKey: ['empresa'], queryFn: () => api.get<Empresa>('/empresa') });
export const useUsuarios = (ativo: boolean) =>
  useQuery({ queryKey: ['usuarios'], queryFn: () => api.get<Usuario[]>('/usuarios'), enabled: ativo });
