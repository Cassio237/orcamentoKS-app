import { Alert, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { SessaoAtiva } from '@orcamentoks/shared';
import { api, mensagemErro } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { avisar } from '@/lib/avisos';
import { cor, fonte } from '@/lib/tema';
import { Botao, Carregando, Secao, T } from '@/components/ui';
import { Tela } from '@/components/Tela';

/** Nome amigável a partir do navegador ou do nome enviado pelo app. */
function nomeDispositivo(ua: string) {
  if (!ua) return 'Dispositivo desconhecido';
  if (!/Mozilla|AppleWebKit/.test(ua)) return ua;
  const nav = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  const so = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return so ? `${nav} no ${so}` : nav;
}

export default function Dispositivos() {
  const { sair } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['sessoes'], queryFn: () => api.get<SessaoAtiva[]>('/auth/sessoes') });

  const desconectar = async (s: SessaoAtiva) => {
    try {
      await api.delete(`/auth/sessoes/${s.id}`);
      if (s.atual) return void (await sair());
      qc.invalidateQueries({ queryKey: ['sessoes'] });
      avisar.ok('Dispositivo desconectado');
    } catch (e) {
      avisar.erro(mensagemErro(e));
    }
  };

  const sairDeTodos = () =>
    Alert.alert('Sair de todos os dispositivos?', 'Você e qualquer outra pessoa usando sua conta precisarão entrar de novo, inclusive neste aparelho e no site.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair de todos', style: 'destructive', onPress: async () => { await api.post('/auth/sair-de-todos').catch(() => {}); await sair(); } },
    ]);

  return (
    <Tela atualizando={q.isRefetching} aoAtualizar={q.refetch}>
      <T v="pequeno">Onde sua conta está aberta, no site e no app. Desconecte o que você não reconhecer.</T>
      {q.isLoading ? (
        <Carregando />
      ) : (
        <Secao style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
          {q.data?.map((s) => (
            <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderBottomWidth: 1, borderBottomColor: cor.linha }}>
              <View style={{ flex: 1, gap: 2 }}>
                <T style={{ fontFamily: fonte.media }}>{nomeDispositivo(s.dispositivo)}</T>
                {s.atual && <T v="pequeno" style={{ color: cor.ok }}>este aparelho</T>}
                <T v="pequeno">Último acesso {new Date(s.ultimoUsoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</T>
              </View>
              <Botao titulo={s.atual ? 'Sair' : 'Desconectar'} variante="secundario" pequeno onPress={() => desconectar(s)} />
            </View>
          ))}
        </Secao>
      )}
      <Botao titulo="Sair de todos os dispositivos" variante="secundario" onPress={sairDeTodos} />
    </Tela>
  );
}
