import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Image } from 'expo-image';
import Constants from 'expo-constants';
import { Feather } from '@expo/vector-icons';
import { api, API_URL, mensagemErro, urlArquivo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { avisar } from '@/lib/avisos';
import { cor, fonte, criarEstilos } from '@/lib/tema';
import { Secao, Segmentos, T } from '@/components/ui';
import { useTema, type PreferenciaTema } from '@/lib/temaApp';
import { Tela } from '@/components/Tela';

function Item({ icone, titulo, para, onPress, perigo }: { icone: keyof typeof Feather.glyphMap; titulo: string; para?: Href; onPress?: () => void; perigo?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress ?? (() => para && router.push(para))} style={({ pressed }) => [e.item, pressed && { backgroundColor: cor.carbonoClaro }]}>
      <Feather name={icone} size={19} color={perigo ? cor.perigo : cor.suave} />
      <Text style={[e.itemTexto, perigo && { color: cor.perigo }]}>{titulo}</Text>
      {!perigo && <Feather name="chevron-right" size={18} color={cor.linha} />}
    </Pressable>
  );
}

export default function Mais() {
  const { usuario, empresa, sair } = useAuth();
  const tema = useTema();
  const [reenviado, setReenviado] = useState(false);
  if (!usuario || !empresa) return null;

  const confirmarSaida = () =>
    Alert.alert('Sair da conta?', 'Você precisará entrar de novo neste aparelho.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => void sair() },
    ]);

  return (
    <Tela>
      <View style={e.cabecalho}>
        {empresa.logo ? (
          <Image source={{ uri: urlArquivo(empresa.logo) }} style={e.logo} contentFit="contain" accessibilityLabel="Logo da empresa" />
        ) : (
          <View style={[e.logo, e.semLogo]}><Feather name="briefcase" size={22} color={cor.suave} /></View>
        )}
        <View style={{ flex: 1 }}>
          <T style={{ fontFamily: fonte.semi, fontSize: 17 }} numberOfLines={2}>{empresa.nome}</T>
          <T v="pequeno">{usuario.nome}, {usuario.papel === 'ADMIN' ? 'administrador' : 'membro'}</T>
        </View>
      </View>

      {!usuario.emailVerificado && (
        <View style={e.aviso}>
          <T>Confirme seu e-mail <Text style={{ fontFamily: fonte.semi }}>{usuario.email}</Text> para conseguir recuperar a senha se precisar.</T>
          {reenviado ? (
            <T v="pequeno">Link enviado. Confira sua caixa de entrada.</T>
          ) : (
            <Pressable
              onPress={() =>
                api
                  .post('/auth/reenviar-confirmacao')
                  .then(() => setReenviado(true))
                  .catch((err) => avisar.erro(mensagemErro(err)))
              }
            >
              <Text style={{ color: cor.carbono, fontFamily: fonte.semi, fontSize: 14 }}>Reenviar link de confirmação</Text>
            </Pressable>
          )}
        </View>
      )}

      <Secao style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
        <Item icone="briefcase" titulo="Empresa, logo e regras de estoque" para="/empresa" />
        <Item icone="smartphone" titulo="Dispositivos conectados" para="/dispositivos" />
        <Item icone="lock" titulo="Alterar senha" para="/senha" />
      </Secao>
      <Secao titulo="Aparência">
        <Segmentos<PreferenciaTema>
          rotulo="Tema"
          valor={tema.preferencia}
          aoMudar={tema.definir}
          opcoes={[
            { valor: 'sistema', rotulo: 'Do aparelho' },
            { valor: 'claro', rotulo: 'Claro' },
            { valor: 'escuro', rotulo: 'Escuro' },
          ]}
        />
      </Secao>
      {usuario.papel === 'ADMIN' && <T v="pequeno">A equipe (adicionar e remover pessoas) é gerenciada pelo site.</T>}

      <Secao style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
        <Item icone="log-out" titulo="Sair" onPress={confirmarSaida} perigo />
      </Secao>

      <T v="pequeno" style={{ textAlign: 'center', marginTop: 8 }}>
        OrçamentoKS {Constants.expoConfig?.version}
        {__DEV__ ? `\n${API_URL}` : ''}
      </T>
    </Tela>
  );
}

const e = criarEstilos(() =>
  StyleSheet.create({
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: cor.superficie, borderRadius: 8, borderWidth: 1, borderColor: cor.linha, padding: 14 },
  logo: { width: 56, height: 56, borderRadius: 6 },
  semLogo: { borderWidth: 1, borderStyle: 'dashed', borderColor: cor.linha, alignItems: 'center', justifyContent: 'center' },
  aviso: { backgroundColor: 'rgba(245,200,66,.15)', borderWidth: 1, borderColor: cor.marca, borderRadius: 8, padding: 14, gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, minHeight: 54, borderBottomWidth: 1, borderBottomColor: cor.linha },
  itemTexto: { flex: 1, fontFamily: fonte.media, fontSize: 16, color: cor.texto },
  }),
);
