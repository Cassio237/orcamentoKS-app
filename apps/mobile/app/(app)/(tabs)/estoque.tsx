import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import type { ItemEstoque } from '@orcamentoks/shared';
import { useDebounce } from '@/hooks';
import { Botao, Busca, Vazio } from '@/components/ui';
import { ListaPaginada } from '@/components/ListaPaginada';
import { LinhaEstoque } from '@/components/LinhaEstoque';
import { BotaoNovo } from '@/components/BotaoNovo';

export default function Estoque() {
  const [busca, setBusca] = useState('');
  const buscaD = useDebounce(busca);
  const novo = () => router.push('/estoque/editar');
  return (
    <View style={{ flex: 1 }}>
      <ListaPaginada<ItemEstoque>
        chave="estoque"
        caminho="/estoque"
        busca={buscaD}
        cabecalho={<View style={{ padding: 16 }}><Busca valor={busca} aoMudar={setBusca} placeholder="Nome ou código" /></View>}
        vazio={
          busca ? (
            <Vazio titulo="Nenhum item encontrado" />
          ) : (
            <Vazio titulo="Nenhum item no estoque ainda" texto="Cadastre as peças que você usa para escolhê-las direto no orçamento." acao={<Botao titulo="Cadastrar item" onPress={novo} />} />
          )
        }
        renderItem={(i) => <LinhaEstoque item={i} onPress={() => router.push(`/estoque/${i.id}`)} />}
      />
      <BotaoNovo rotulo="Novo item de estoque" onPress={novo} />
    </View>
  );
}
