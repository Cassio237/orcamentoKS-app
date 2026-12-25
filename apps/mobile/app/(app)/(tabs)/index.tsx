import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { STATUS_LABEL, STATUS_ORCAMENTO, formatarCpfCnpj, formatarMoeda, type OrcamentoResumo, type Pagina, type StatusOrcamento } from '@orcamentoks/shared';
import { api, qs } from '@/lib/api';
import { useResumo } from '@/lib/consultas';
import { useDebounce } from '@/hooks';
import { formatarData } from '@/lib/utils';
import { cor, fonte, criarEstilos } from '@/lib/tema';
import { Busca, Carregando, Linha, SeloStatus, Vazio, Botao } from '@/components/ui';
import { BotaoNovo } from '@/components/BotaoNovo';

export default function Orcamentos() {
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState<StatusOrcamento | undefined>();
  const buscaD = useDebounce(busca);
  const resumo = useResumo();

  // Lista paginada: carrega mais ao chegar no fim
  const lista = useInfiniteQuery({
    queryKey: ['orcamentos', 'lista', buscaD, status],
    queryFn: ({ pageParam }) => api.get<Pagina<OrcamentoResumo>>(`/orcamentos${qs({ busca: buscaD, status, pagina: pageParam, porPagina: 25 })}`),
    initialPageParam: 1,
    getNextPageParam: (u) => (u.pagina * u.porPagina < u.total ? u.pagina + 1 : undefined),
  });
  const itens = lista.data?.pages.flatMap((p) => p.dados) ?? [];
  const totalGeral = resumo.data ? Object.values(resumo.data.porStatus).reduce((a, s) => a + s.quantidade, 0) : undefined;
  const novo = () => router.push('/orcamento/editar');

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={itens}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ paddingBottom: 100 }}
        refreshControl={<RefreshControl refreshing={lista.isRefetching && !lista.isFetchingNextPage} onRefresh={() => { lista.refetch(); resumo.refetch(); }} tintColor={cor.carbono} />}
        onEndReached={() => lista.hasNextPage && !lista.isFetchingNextPage && lista.fetchNextPage()}
        onEndReachedThreshold={0.4}
        ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: cor.linha, marginLeft: 16 }} />}
        ListHeaderComponent={
          <View style={{ padding: 16, gap: 12 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} accessibilityRole="tablist">
              {[undefined, ...STATUS_ORCAMENTO].map((s) => {
                const ativo = s === status;
                const qtd = s ? resumo.data?.porStatus[s].quantidade : totalGeral;
                return (
                  <Pressable key={s ?? 'todos'} accessibilityRole="tab" accessibilityState={{ selected: ativo }} onPress={() => setStatus(s)} style={[e.filtro, ativo && e.filtroAtivo]}>
                    <Text style={[e.filtroTexto, ativo && { color: cor.branco }]}>{s ? STATUS_LABEL[s] : 'Todos'}</Text>
                    {qtd !== undefined && <Text style={[e.filtroQtd, ativo && { color: 'rgba(255,255,255,.7)' }]}>{qtd}</Text>}
                  </Pressable>
                );
              })}
            </ScrollView>
            {status && resumo.data && (
              <Text style={e.somaStatus}>
                {STATUS_LABEL[status]}: <Text style={{ fontFamily: fonte.semi, color: cor.texto }}>{formatarMoeda(resumo.data.porStatus[status].total)}</Text>
              </Text>
            )}
            <Busca valor={busca} aoMudar={setBusca} placeholder="Cliente, CPF/CNPJ ou número" />
          </View>
        }
        ListEmptyComponent={
          lista.isLoading ? (
            <Carregando />
          ) : (
            <View style={{ paddingHorizontal: 16 }}>
              {totalGeral === 0 && !busca ? (
                <Vazio
                  titulo="Nenhum orçamento criado ainda"
                  texto="Preencha os dados da sua empresa em Mais para que apareçam no PDF. Depois é só criar o primeiro."
                  acao={<Botao titulo="Criar primeiro orçamento" onPress={novo} />}
                />
              ) : (
                <Vazio titulo="Nenhum orçamento encontrado" texto="Tente outro termo de busca ou outro status." />
              )}
            </View>
          )
        }
        ListFooterComponent={lista.isFetchingNextPage ? <Carregando texto="Carregando mais…" /> : undefined}
        renderItem={({ item: o }) => (
          <Linha rotulo={`Orçamento ${o.numero}, ${o.clienteRazaoSocial}, ${formatarMoeda(o.total)}, ${STATUS_LABEL[o.status]}`} onPress={() => router.push(`/orcamento/${o.id}`)}>
            <View style={{ flex: 1, gap: 3 }}>
              <View style={e.linhaTopo}>
                <Text style={e.numero}>nº {o.numero}</Text>
                <Text style={e.data}>{formatarData(o.data)}</Text>
              </View>
              <Text style={e.cliente} numberOfLines={1}>{o.clienteRazaoSocial}</Text>
              <Text style={e.doc}>{formatarCpfCnpj(o.clienteCpfCnpj)}</Text>
              <View style={[e.linhaTopo, { marginTop: 4 }]}>
                <SeloStatus status={o.status} />
                <Text style={e.total}>{formatarMoeda(o.total)}</Text>
              </View>
            </View>
          </Linha>
        )}
      />
      <BotaoNovo rotulo="Novo orçamento" onPress={novo} />
    </View>
  );
}

const e = criarEstilos(() =>
  StyleSheet.create({
  filtro: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, height: 36, borderRadius: 18, backgroundColor: cor.superficie, borderWidth: 1, borderColor: cor.linha },
  filtroAtivo: { backgroundColor: cor.grafite, borderColor: cor.grafite },
  filtroTexto: { fontFamily: fonte.media, fontSize: 14, color: cor.texto },
  filtroQtd: { fontFamily: fonte.regular, fontSize: 13, color: cor.suave, ...fonte.numeros },
  somaStatus: { fontFamily: fonte.regular, fontSize: 14, color: cor.suave },
  linhaTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  numero: { fontFamily: fonte.semi, fontSize: 14, color: cor.carbono, ...fonte.numeros },
  data: { fontFamily: fonte.regular, fontSize: 13, color: cor.suave, ...fonte.numeros },
  cliente: { fontFamily: fonte.media, fontSize: 16, color: cor.texto },
  doc: { fontFamily: fonte.regular, fontSize: 13, color: cor.suave, ...fonte.numeros },
  total: { fontFamily: fonte.semi, fontSize: 16, color: cor.texto, ...fonte.numeros },
  }),
);
