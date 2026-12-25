import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import type { Orcamento } from '@orcamentoks/shared';
import { mensagemErro } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { avisar } from '@/lib/avisos';
import { baixarPdf, compartilharPdf, imprimirPdf, type TipoPdf } from '@/lib/pdf';
import { cor } from '@/lib/tema';
import { Botao, BotaoIcone } from './ui';

const acoes = {
  baixar: async (tipo: TipoPdf, o: Orcamento) => {
    if (await baixarPdf(tipo, o)) avisar.ok('PDF salvo');
  },
  compartilhar: compartilharPdf,
  imprimir: imprimirPdf,
};

/** Baixar, compartilhar e imprimir o PDF gerado pela API. `antes` salva o que ainda está só na tela. */
export function BotoesPdf({ tipo, orcamento, desativado, antes }: { tipo: TipoPdf; orcamento: Orcamento; desativado?: boolean; antes?: () => Promise<unknown> }) {
  const [gerando, setGerando] = useState(false);
  const executar = async (acao: keyof typeof acoes) => {
    if (gerando || desativado) return;
    setGerando(true);
    try {
      await antes?.();
      await acoes[acao](tipo, orcamento);
    } catch (e) {
      avisar.erro(`Não foi possível gerar o PDF: ${mensagemErro(e)}`);
    } finally {
      setGerando(false);
    }
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Botao titulo="Baixar PDF" icone="download" variante="secundario" disabled={gerando || desativado} onPress={() => executar('baixar')} style={{ flex: 1, paddingHorizontal: 8 }} />
      <Botao titulo="Compartilhar" icone="share-2" disabled={gerando || desativado} onPress={() => executar('compartilhar')} style={{ flex: 1, paddingHorizontal: 8 }} />
      <View style={{ width: 40, alignItems: 'center' }}>
        {gerando ? <ActivityIndicator color={cor.carbono} accessibilityLabel="Gerando PDF" /> : <BotaoIcone icone="printer" rotulo="Imprimir" onPress={() => void executar('imprimir')} />}
      </View>
    </View>
  );
}

/** Abre a escolha das cores do PDF. Só administradores podem mudar. */
export function BotaoCores() {
  const { usuario } = useAuth();
  if (usuario?.papel !== 'ADMIN') return null;
  return <Botao titulo="Cores do PDF" icone="droplet" variante="secundario" onPress={() => router.push('/orcamento/cores')} />;
}
