import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { Stack, useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { RELATORIO_MAX_FOTOS, type Empresa, type Orcamento, type RelatorioFoto, type RelatorioTecnico } from '@orcamentoks/shared';
import { mensagemErro } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { avisar } from '@/lib/avisos';
import { useAlterarRelatorio, useImagem, useOrcamento, useRelatorio } from '@/lib/consultas';
import { escolherFotos, type OrigemFoto } from '@/lib/fotos';
import { compartilharRelatorio } from '@/lib/pdf';
import { cor, raio } from '@/lib/tema';
import { Botao, BotaoIcone, Campo, Carregando, Secao, T, Vazio } from '@/components/ui';
import { BotoesFoto } from '@/components/BotoesFoto';
import { Tela } from '@/components/Tela';

export default function TelaRelatorio() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { empresa } = useAuth();
  const orcamento = useOrcamento(id);
  const relatorio = useRelatorio(id);
  if (orcamento.isLoading || relatorio.isLoading) return <Carregando />;
  if (!orcamento.data || !relatorio.data || !empresa) {
    return (
      <View style={{ padding: 16 }}>
        <Vazio titulo="Não foi possível abrir o relatório" acao={<Botao titulo="Tentar de novo" onPress={() => { orcamento.refetch(); relatorio.refetch(); }} />} />
      </View>
    );
  }
  return <Editor orcamento={orcamento.data} relatorio={relatorio.data} empresa={empresa} />;
}

function Editor({ orcamento, relatorio, empresa }: { orcamento: Orcamento; relatorio: RelatorioTecnico; empresa: Empresa }) {
  const alterar = useAlterarRelatorio(orcamento.id);
  const navigation = useNavigation();
  const [descricao, setDescricao] = useState(relatorio.descricao);
  const [enviando, setEnviando] = useState<{ atual: number; total: number } | null>(null);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const { fotos } = relatorio;
  const alterado = descricao.trim() !== relatorio.descricao;
  const vagas = RELATORIO_MAX_FOTOS - fotos.length;

  usePreventRemove(alterado, ({ data }) => {
    Alert.alert('Descartar alterações?', 'O texto do relatório ainda não foi salvo.', [
      { text: 'Continuar editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const adicionar = async (origem: OrigemFoto) => {
    let enviadas = 0;
    try {
      const lista = await escolherFotos(origem, vagas);
      for (const [i, preparar] of lista.entries()) {
        setEnviando({ atual: i + 1, total: lista.length });
        const foto = await preparar();
        // Erro de envio já aparece pelo hook; segue para a próxima foto
        await alterar.enviarFoto.mutateAsync(foto).then(() => enviadas++, () => {});
      }
      if (enviadas) avisar.ok(enviadas === 1 ? 'Foto adicionada' : `${enviadas} fotos adicionadas`);
    } catch (e) {
      avisar.erro(mensagemErro(e));
    } finally {
      setEnviando(null);
    }
  };

  const mover = (i: number, para: number) => {
    const ids = fotos.map((f) => f.id);
    [ids[i], ids[para]] = [ids[para]!, ids[i]!];
    alterar.ordem.mutate(ids);
  };

  const confirmarExclusao = (f: RelatorioFoto) =>
    Alert.alert('Excluir esta foto?', 'Esta ação não pode ser desfeita.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => alterar.excluirFoto.mutate(f.id) },
    ]);

  const pdf = async () => {
    setGerandoPdf(true);
    try {
      // O PDF sai com o que está na tela: salva o texto antes
      const atual = alterado ? await alterar.texto.mutateAsync(descricao) : relatorio;
      await compartilharRelatorio(orcamento, empresa, atual);
    } catch (e) {
      avisar.erro(`Não foi possível gerar o PDF: ${mensagemErro(e)}`);
    } finally {
      setGerandoPdf(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: `Relatório do nº ${orcamento.numero}` }} />
      <Tela
        rodape={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Botao
              titulo="Salvar texto"
              style={{ flex: 1 }}
              disabled={!alterado}
              carregando={alterar.texto.isPending}
              onPress={() => alterar.texto.mutate(descricao, { onSuccess: () => avisar.ok('Relatório salvo') })}
            />
            <Botao titulo="Enviar PDF" icone="share-2" variante="secundario" carregando={gerandoPdf} disabled={!!enviando} onPress={pdf} />
          </View>
        }
      >
        <Secao titulo="Descrição">
          <Campo rotulo="Detalhe o problema e o serviço feito" value={descricao} onChangeText={setDescricao} multiline maxLength={20_000} scrollEnabled={false} style={{ minHeight: 180 }} />
        </Secao>

        <Secao titulo="Fotos" acao={<T v="pequeno">{fotos.length} de {RELATORIO_MAX_FOTOS}</T>}>
          <BotoesFoto aoEscolher={adicionar} desativado={!!enviando || vagas <= 0} />
          {enviando && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityLiveRegion="polite">
              <ActivityIndicator color={cor.carbono} size="small" />
              <T v="pequeno">Enviando {enviando.atual} de {enviando.total}…</T>
            </View>
          )}
          {!fotos.length && !enviando && <T v="pequeno">Nenhuma foto ainda. Elas são salvas assim que você escolhe.</T>}
          {fotos.map((f, i) => (
            <View key={f.id} style={{ borderWidth: 1, borderColor: cor.linha, borderRadius: raio.sm, overflow: 'hidden' }}>
              <Foto foto={f} />
              <View style={{ padding: 10, gap: 6 }}>
                <Legenda foto={f} aoSalvar={(legenda) => alterar.legenda.mutate({ id: f.id, legenda })} />
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 4 }}>
                  {i > 0 && <BotaoIcone icone="arrow-up" rotulo={`Mover foto ${i + 1} para cima`} onPress={() => !alterar.ordem.isPending && mover(i, i - 1)} />}
                  {i < fotos.length - 1 && <BotaoIcone icone="arrow-down" rotulo={`Mover foto ${i + 1} para baixo`} onPress={() => !alterar.ordem.isPending && mover(i, i + 1)} />}
                  <BotaoIcone icone="trash-2" rotulo={`Excluir foto ${i + 1}`} corIcone={cor.perigo} onPress={() => confirmarExclusao(f)} />
                </View>
              </View>
            </View>
          ))}
        </Secao>
      </Tela>
    </>
  );
}

/** Salva ao parar de digitar ou sair do campo (no Android, fechar o teclado não tira o foco). */
function Legenda({ foto, aoSalvar }: { foto: RelatorioFoto; aoSalvar: (legenda: string) => void }) {
  const [valor, setValor] = useState(foto.legenda);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const salvar = (v: string) => {
    clearTimeout(espera.current);
    if (v.trim() !== foto.legenda) aoSalvar(v.trim());
  };
  const mudar = (v: string) => {
    setValor(v);
    clearTimeout(espera.current);
    // De propósito, continua valendo se a tela fechar antes: o texto digitado não se perde
    espera.current = setTimeout(() => salvar(v), 800);
  };
  return <Campo rotulo="Legenda" value={valor} onChangeText={mudar} maxLength={300} returnKeyType="done" onBlur={() => salvar(valor)} />;
}

function Foto({ foto }: { foto: RelatorioFoto }) {
  const q = useImagem(foto.arquivo);
  const estilo = { height: 230, backgroundColor: cor.fundo } as const;
  if (q.data) return <Image source={{ uri: q.data }} style={estilo} contentFit="contain" cachePolicy="memory" accessibilityLabel={foto.legenda || 'Foto do relatório'} />;
  return (
    <View style={[estilo, { alignItems: 'center', justifyContent: 'center', gap: 6 }]}>
      {q.isError ? (
        <>
          <Feather name="image" size={24} color={cor.suave} />
          <Botao titulo="Carregar de novo" variante="fantasma" pequeno onPress={() => q.refetch()} />
        </>
      ) : (
        <ActivityIndicator color={cor.carbono} />
      )}
    </View>
  );
}
