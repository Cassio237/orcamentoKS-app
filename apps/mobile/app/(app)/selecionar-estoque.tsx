import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import type { ItemEstoque } from '@orcamentoks/shared';
import { selecao } from '@/lib/selecao';
import { useDebounce } from '@/hooks';
import { Busca, Vazio } from '@/components/ui';
import { ListaPaginada } from '@/components/ListaPaginada';
import { LinhaEstoque } from '@/components/LinhaEstoque';

export default function SelecionarEstoque() {
  const [busca, setBusca] = useState('');
  const buscaD = useDebounce(busca);
  return (
    <ListaPaginada<ItemEstoque>
      chave="estoque"
      caminho="/estoque"
      busca={buscaD}
      rodapeExtra={40}
      cabecalho={<View style={{ padding: 16 }}><Busca valor={busca} aoMudar={setBusca} placeholder="Nome ou código" /></View>}
      vazio={<Vazio titulo={busca ? 'Nenhum item encontrado' : 'Nenhum item no estoque ainda'} />}
      renderItem={(i) => <LinhaEstoque item={i} onPress={() => { selecao.escolherEstoque(i); router.back(); }} />}
    />
  );
}
