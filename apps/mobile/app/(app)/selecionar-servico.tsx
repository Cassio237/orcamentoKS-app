import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import type { Servico } from '@orcamentoks/shared';
import { selecao } from '@/lib/selecao';
import { useDebounce } from '@/hooks';
import { Busca, Vazio } from '@/components/ui';
import { ListaPaginada } from '@/components/ListaPaginada';
import { LinhaServico } from '@/components/LinhaServico';

export default function SelecionarServico() {
  const [busca, setBusca] = useState('');
  const buscaD = useDebounce(busca);
  return (
    <ListaPaginada<Servico>
      chave="servicos"
      caminho="/servicos"
      busca={buscaD}
      rodapeExtra={40}
      cabecalho={<View style={{ padding: 16 }}><Busca valor={busca} aoMudar={setBusca} placeholder="Nome ou código" /></View>}
      vazio={<Vazio titulo={busca ? 'Nenhum serviço encontrado' : 'Nenhum serviço cadastrado ainda'} />}
      renderItem={(s) => <LinhaServico servico={s} onPress={() => { selecao.escolherServico(s); router.back(); }} />}
    />
  );
}
