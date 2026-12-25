import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { CORES_PADRAO, PALETA_DOCUMENTO, corClaraDemais, coresSchema, type CoresDocumento, type Empresa } from '@orcamentoks/shared';
import { api, mensagemErro } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { avisar } from '@/lib/avisos';
import { cor, fonte, raio } from '@/lib/tema';
import { Botao, Campo, Secao, T } from '@/components/ui';
import { Tela } from '@/components/Tela';

const opcoes = [
  { campo: 'corDestaque', rotulo: 'Número e valor total', exemplo: 'nº 1010   R$ 1.250,00' },
  { campo: 'corAdicionais', rotulo: 'Informações adicionais', exemplo: 'Informações adicionais' },
] as const;

/** Cores do PDF do orçamento e do relatório técnico. Valem para a empresa toda. */
export default function TelaCores() {
  const { empresa, atualizarEmpresa } = useAuth();
  const qc = useQueryClient();
  const [cores, setCores] = useState<CoresDocumento>({
    corDestaque: empresa?.corDestaque ?? CORES_PADRAO.corDestaque,
    corAdicionais: empresa?.corAdicionais ?? CORES_PADRAO.corAdicionais,
  });
  const [salvando, setSalvando] = useState(false);
  const validas = coresSchema.safeParse(cores);
  const alterado = opcoes.some(({ campo }) => cores[campo] !== empresa?.[campo]);

  const salvar = async () => {
    if (!validas.success) return;
    setSalvando(true);
    try {
      const salva = await api.put<Empresa>('/empresa/cores', validas.data);
      atualizarEmpresa(salva);
      qc.setQueryData(['empresa'], salva);
      avisar.ok('Cores salvas');
      router.back();
    } catch (e) {
      avisar.erro(mensagemErro(e));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Tela rodape={<Botao titulo="Salvar cores" onPress={salvar} carregando={salvando} disabled={!alterado || !validas.success} />}>
      <T v="pequeno">Vale para o PDF de todos os orçamentos e relatórios da empresa.</T>
      {opcoes.map(({ campo, rotulo, exemplo }) => {
        const atual = cores[campo];
        const valida = coresSchema.shape[campo].safeParse(atual).success;
        const mudar = (v: string) => setCores((c) => ({ ...c, [campo]: v }));
        return (
          <Secao key={campo} titulo={rotulo}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }} accessibilityRole="radiogroup" accessibilityLabel={rotulo}>
              {PALETA_DOCUMENTO.map((p) => {
                const ativo = atual === p.cor;
                return (
                  <Pressable
                    key={p.cor}
                    accessibilityRole="radio"
                    accessibilityLabel={`${rotulo}: ${p.nome}`}
                    accessibilityState={{ checked: ativo }}
                    onPress={() => mudar(p.cor)}
                    style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: p.cor, borderWidth: 1, borderColor: cor.linha, alignItems: 'center', justifyContent: 'center' }}
                  >
                    {ativo && <Feather name="check" size={20} color="#ffffff" />}
                  </Pressable>
                );
              })}
            </View>
            <Campo
              rotulo="Outra cor (código)"
              value={atual}
              onChangeText={(v) => {
                const limpo = v.trim().toLowerCase();
                mudar(limpo && !limpo.startsWith('#') ? `#${limpo}` : limpo);
              }}
              maxLength={7}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="#2340a0"
              erro={valida ? undefined : 'Use # e 6 números ou letras de A a F, como #2340a0'}
            />
            {valida && (
              // O fundo é branco também no tema escuro: representa o papel
              <View style={{ backgroundColor: '#ffffff', borderRadius: raio.sm, borderWidth: 1, borderColor: cor.linha, padding: 12 }}>
                <Text style={{ fontFamily: fonte.semi, fontSize: 18, color: atual }}>{exemplo}</Text>
              </View>
            )}
            {corClaraDemais(atual) && <T v="pequeno" style={{ color: cor.perigo }}>Essa cor é clara demais e pode não aparecer no papel.</T>}
          </Secao>
        );
      })}
      <Botao titulo="Voltar às cores padrão" variante="fantasma" onPress={() => setCores(CORES_PADRAO)} />
    </Tela>
  );
}
