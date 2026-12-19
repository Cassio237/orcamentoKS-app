import type { ReactElement, ReactNode } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { Pagina } from '@orcamentoks/shared';
import { api, qs } from '@/lib/api';
import { cor } from '@/lib/tema';
import { Carregando } from './ui';

/** Lista com busca, "puxar para atualizar" e carregamento de mais itens ao rolar. */
export function ListaPaginada<T extends { id: string }>({
  chave,
  caminho,
  busca,
  cabecalho,
  vazio,
  renderItem,
  rodapeExtra = 100,
}: {
  chave: string;
  caminho: string;
  busca: string;
  cabecalho?: ReactElement;
  vazio: ReactNode;
  renderItem: (item: T) => ReactElement;
  rodapeExtra?: number;
}) {
  const q = useInfiniteQuery({
    queryKey: [chave, 'lista', busca],
    queryFn: ({ pageParam }) => api.get<Pagina<T>>(`${caminho}${qs({ busca, pagina: pageParam, porPagina: 30 })}`),
    initialPageParam: 1,
    getNextPageParam: (u) => (u.pagina * u.porPagina < u.total ? u.pagina + 1 : undefined),
  });
  const itens = q.data?.pages.flatMap((p) => p.dados) ?? [];
  return (
    <FlatList
      data={itens}
      keyExtractor={(i) => i.id}
      contentContainerStyle={{ paddingBottom: rodapeExtra }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()} tintColor={cor.carbono} />}
      onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
      onEndReachedThreshold={0.4}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: cor.linha, marginLeft: 16 }} />}
      ListHeaderComponent={cabecalho}
      ListEmptyComponent={q.isLoading ? <Carregando /> : <View style={{ paddingHorizontal: 16 }}>{vazio}</View>}
      ListFooterComponent={q.isFetchingNextPage ? <Carregando texto="Carregando mais…" /> : undefined}
      renderItem={({ item }) => renderItem(item)}
    />
  );
}
