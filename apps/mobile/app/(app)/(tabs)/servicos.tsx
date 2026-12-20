import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import type { Servico } from '@orcamentoks/shared';
import { useDebounce } from '@/hooks';
import { Botao, Busca, Vazio } from '@/components/ui';
import { ListaPaginada } from '@/components/ListaPaginada';
import { LinhaServico } from '@/components/LinhaServico';
import { BotaoNovo } from '@/components/BotaoNovo';

export default function Servicos() {
  const [busca, setBusca] = useState('');
  const buscaD = useDebounce(busca);
  const novo = () => router.push('/servico/editar');
  return (
    <View style={{ flex: 1 }}>
      <ListaPaginada<Servico>
        chave="servicos"
        caminho="/servicos"
        busca={buscaD}
        cabecalho={<View style={{ padding: 16 }}><Busca valor={busca} aoMudar={setBusca} placeholder="Nome ou código" /></View>}
        vazio={
          busca ? (
            <Vazio titulo="Nenhum serviço encontrado" />
          ) : (
            <Vazio titulo="Nenhum serviço cadastrado ainda" texto="Cadastre os serviços que você faz para escolhê-los direto no orçamento." acao={<Botao titulo="Cadastrar serviço" onPress={novo} />} />
          )
        }
        renderItem={(s) => <LinhaServico servico={s} onPress={() => router.push({ pathname: '/servico/editar', params: { id: s.id } })} />}
      />
      <BotaoNovo rotulo="Novo serviço" onPress={novo} />
    </View>
  );
}
