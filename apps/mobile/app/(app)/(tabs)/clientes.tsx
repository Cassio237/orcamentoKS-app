import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { formatarCpfCnpj, type Cliente } from '@orcamentoks/shared';
import { useDebounce } from '@/hooks';
import { cor, fonte } from '@/lib/tema';
import { Botao, Busca, Linha, Vazio } from '@/components/ui';
import { ListaPaginada } from '@/components/ListaPaginada';
import { BotaoNovo } from '@/components/BotaoNovo';

export default function Clientes() {
  const [busca, setBusca] = useState('');
  const buscaD = useDebounce(busca);
  const novo = () => router.push('/cliente/editar');
  return (
    <View style={{ flex: 1 }}>
      <ListaPaginada<Cliente>
        chave="clientes"
        caminho="/clientes"
        busca={buscaD}
        cabecalho={<View style={{ padding: 16 }}><Busca valor={busca} aoMudar={setBusca} placeholder="Nome ou CPF/CNPJ" /></View>}
        vazio={
          busca ? (
            <Vazio titulo="Nenhum cliente encontrado" />
          ) : (
            <Vazio titulo="Nenhum cliente cadastrado ainda" texto="Cadastre aqui ou marque “Salvar no cadastro” ao criar um orçamento." acao={<Botao titulo="Cadastrar cliente" onPress={novo} />} />
          )
        }
        renderItem={(c) => (
          <Linha rotulo={c.razaoSocial} onPress={() => router.push({ pathname: '/cliente/editar', params: { id: c.id } })}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: fonte.media, fontSize: 16, color: cor.texto }} numberOfLines={1}>{c.razaoSocial}</Text>
              <Text style={{ fontFamily: fonte.regular, fontSize: 13, color: cor.suave, ...fonte.numeros }}>
                {[formatarCpfCnpj(c.cpfCnpj), c.telefone].filter(Boolean).join('   ')}
              </Text>
            </View>
          </Linha>
        )}
      />
      <BotaoNovo rotulo="Novo cliente" onPress={novo} />
    </View>
  );
}
