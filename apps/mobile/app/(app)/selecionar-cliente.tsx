import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { formatarCpfCnpj, type Cliente } from '@orcamentoks/shared';
import { selecao } from '@/lib/selecao';
import { useDebounce } from '@/hooks';
import { cor, fonte } from '@/lib/tema';
import { Busca, Linha, Vazio } from '@/components/ui';
import { ListaPaginada } from '@/components/ListaPaginada';

export default function SelecionarCliente() {
  const [busca, setBusca] = useState('');
  const buscaD = useDebounce(busca);
  return (
    <ListaPaginada<Cliente>
      chave="clientes"
      caminho="/clientes"
      busca={buscaD}
      rodapeExtra={40}
      cabecalho={<View style={{ padding: 16 }}><Busca valor={busca} aoMudar={setBusca} placeholder="Nome ou CPF/CNPJ" /></View>}
      vazio={<Vazio titulo={busca ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado ainda'} texto={busca ? undefined : 'Preencha os dados no orçamento e marque "Salvar no cadastro".'} />}
      renderItem={(c) => (
        <Linha rotulo={c.razaoSocial} onPress={() => { selecao.escolherCliente(c); router.back(); }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonte.media, fontSize: 16, color: cor.texto }}>{c.razaoSocial}</Text>
            <Text style={{ fontFamily: fonte.regular, fontSize: 13, color: cor.suave, ...fonte.numeros }}>{formatarCpfCnpj(c.cpfCnpj)}</Text>
          </View>
        </Linha>
      )}
    />
  );
}
