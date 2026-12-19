import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STATUS_LABEL, type StatusOrcamento } from '@orcamentoks/shared';
import { avisar, type Aviso } from '@/lib/avisos';
import { cor, fonte, raio } from '@/lib/tema';

// ---------- Texto ----------
type Variante = 'titulo' | 'subtitulo' | 'corpo' | 'pequeno' | 'rotulo';
export function T({ v = 'corpo', style, ...p }: TextProps & { v?: Variante }) {
  return <Text {...p} style={[estilos[v], style]} />;
}

// ---------- Botão ----------
type VarianteBotao = 'primario' | 'secundario' | 'fantasma' | 'perigo';
interface BotaoProps extends Omit<PressableProps, 'style' | 'children' | 'onPress'> {
  onPress?: () => unknown;
  titulo: string;
  variante?: VarianteBotao;
  icone?: keyof typeof Feather.glyphMap;
  carregando?: boolean;
  pequeno?: boolean;
  style?: StyleProp<ViewStyle>;
}
export function Botao({ titulo, variante = 'primario', icone, carregando, pequeno, disabled, style, onPress, ...p }: BotaoProps) {
  const corTexto = variante === 'primario' || variante === 'perigo' ? cor.branco : variante === 'fantasma' ? cor.carbono : cor.texto;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={titulo}
      accessibilityState={{ disabled: !!(disabled || carregando), busy: !!carregando }}
      disabled={disabled || carregando}
      onPress={onPress ? () => void onPress() : undefined}
      style={({ pressed }) => [
        estilos.botao,
        pequeno && estilos.botaoPequeno,
        estilos[`botao_${variante}`],
        pressed && { opacity: 0.8 },
        (disabled || carregando) && { opacity: 0.55 },
        style,
      ]}
      {...p}
    >
      {carregando ? (
        <ActivityIndicator color={corTexto} size="small" />
      ) : (
        icone && <Feather name={icone} size={pequeno ? 15 : 17} color={corTexto} />
      )}
      <Text style={[estilos.botaoTexto, pequeno && { fontSize: 14 }, { color: corTexto }]}>{titulo}</Text>
    </Pressable>
  );
}

export function BotaoIcone({ icone, rotulo, onPress, corIcone = cor.suave }: { icone: keyof typeof Feather.glyphMap; rotulo: string; onPress: () => void; corIcone?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} hitSlop={8} onPress={onPress} style={({ pressed }) => [estilos.botaoIcone, pressed && { backgroundColor: 'rgba(0,0,0,.06)' }]}>
      <Feather name={icone} size={19} color={corIcone} />
    </Pressable>
  );
}

// ---------- Campos ----------
interface CampoProps extends TextInputProps {
  rotulo: string;
  erro?: string;
  dica?: string;
  direita?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}
export function Campo({ rotulo, erro, dica, direita, containerStyle, style, ...p }: CampoProps) {
  const [foco, setFoco] = useState(false);
  return (
    <View style={[{ gap: 5, minWidth: 0 }, containerStyle]}>
      <Text style={estilos.rotulo}>{rotulo}</Text>
      <View style={{ flexDirection: 'row', gap: 6, minWidth: 0 }}>
        <TextInput
          accessibilityLabel={rotulo}
          placeholderTextColor="#8A929C"
          style={[estilos.input, p.multiline && estilos.inputMulti, foco && estilos.inputFoco, !!erro && estilos.inputErro, p.editable === false && { backgroundColor: cor.fundo }, style]}
          onFocus={(e) => {
            setFoco(true);
            p.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFoco(false);
            p.onBlur?.(e);
          }}
          {...p}
        />
        {direita}
      </View>
      {(erro || dica) && <Text style={[estilos.dica, !!erro && { color: cor.perigo }]}>{erro ?? dica}</Text>}
    </View>
  );
}

/** Escolha entre poucas opções (ex.: % ou R$). */
export function Segmentos<T extends string>({ valor, opcoes, aoMudar, rotulo }: { valor: T; opcoes: { valor: T; rotulo: string }[]; aoMudar: (v: T) => void; rotulo: string }) {
  return (
    <View style={estilos.segmentos} accessibilityRole="radiogroup" accessibilityLabel={rotulo}>
      {opcoes.map((o) => {
        const ativo = o.valor === valor;
        return (
          <Pressable key={o.valor} accessibilityRole="radio" accessibilityState={{ checked: ativo }} onPress={() => aoMudar(o.valor)} style={[estilos.segmento, ativo && { backgroundColor: cor.grafite }]}>
            <Text style={[estilos.segmentoTexto, ativo && { color: cor.branco }]}>{o.rotulo}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Caixa({ marcado, aoMudar, rotulo }: { marcado: boolean; aoMudar: (v: boolean) => void; rotulo: string }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: marcado }} onPress={() => aoMudar(!marcado)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
      <View style={[estilos.caixa, marcado && { backgroundColor: cor.carbono, borderColor: cor.carbono }]}>{marcado && <Feather name="check" size={14} color={cor.branco} />}</View>
      <Text style={estilos.corpo}>{rotulo}</Text>
    </Pressable>
  );
}

// ---------- Estrutura ----------
export function Secao({ titulo, acao, children, style }: { titulo?: string; acao?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[estilos.secao, style]}>
      {(titulo || acao) && (
        <View style={estilos.secaoTopo}>
          {titulo && <Text style={estilos.subtitulo}>{titulo}</Text>}
          {acao}
        </View>
      )}
      {children}
    </View>
  );
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <View style={{ padding: 40, alignItems: 'center', gap: 10 }} accessibilityRole="progressbar">
      <ActivityIndicator color={cor.carbono} />
      <Text style={estilos.pequeno}>{texto}</Text>
    </View>
  );
}

export function Vazio({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <View style={estilos.vazio}>
      <Text style={[estilos.corpo, { fontFamily: fonte.semi }]}>{titulo}</Text>
      {texto && <Text style={[estilos.pequeno, { marginTop: 4 }]}>{texto}</Text>}
      {acao && <View style={{ marginTop: 14 }}>{acao}</View>}
    </View>
  );
}

const coresStatus: Record<StatusOrcamento, { fundo: string; texto: string; borda: string }> = {
  RASCUNHO: { fundo: cor.fundo, texto: cor.suave, borda: cor.linha },
  ENVIADO: { fundo: cor.carbonoClaro, texto: cor.carbono, borda: 'rgba(35,64,160,.25)' },
  APROVADO: { fundo: 'rgba(245,200,66,.3)', texto: '#6B5200', borda: cor.marca },
  RECUSADO: { fundo: 'rgba(184,64,42,.1)', texto: cor.perigo, borda: 'rgba(184,64,42,.3)' },
  CONCLUIDO: { fundo: 'rgba(47,122,79,.1)', texto: cor.ok, borda: 'rgba(47,122,79,.3)' },
};
export function SeloStatus({ status }: { status: StatusOrcamento }) {
  const c = coresStatus[status];
  return (
    <View style={[estilos.selo, { backgroundColor: c.fundo, borderColor: c.borda }]}>
      <Text style={[estilos.seloTexto, { color: c.texto }]}>{STATUS_LABEL[status]}</Text>
    </View>
  );
}

export function Busca({ valor, aoMudar, placeholder }: { valor: string; aoMudar: (v: string) => void; placeholder: string }) {
  return (
    <View style={estilos.busca}>
      <Feather name="search" size={17} color={cor.suave} />
      <TextInput
        value={valor}
        onChangeText={aoMudar}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        placeholderTextColor="#8A929C"
        style={estilos.buscaInput}
        returnKeyType="search"
        autoCorrect={false}
      />
      {!!valor && <BotaoIcone icone="x" rotulo="Limpar busca" onPress={() => aoMudar('')} />}
    </View>
  );
}

/** Linha tocável das listas (orçamentos, clientes, estoque). */
export function Linha({ onPress, children, rotulo }: { onPress: () => void; children: ReactNode; rotulo: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} onPress={onPress} style={({ pressed }) => [estilos.linha, pressed && { backgroundColor: cor.carbonoClaro }]}>
      {children}
      <Feather name="chevron-right" size={18} color={cor.linha} />
    </Pressable>
  );
}

// ---------- Avisos ----------
export function Avisos() {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const opacidade = useRef(new Animated.Value(0)).current;
  const { bottom } = useSafeAreaInsets();
  useEffect(
    () =>
      avisar.ouvir((a) => {
        setAviso(a);
        opacidade.setValue(0);
        Animated.sequence([
          Animated.timing(opacidade, { toValue: 1, duration: 150, useNativeDriver: true }),
          Animated.delay(a.tipo === 'erro' ? 4000 : 2500),
          Animated.timing(opacidade, { toValue: 0, duration: 200, useNativeDriver: true }),
        ]).start(({ finished }) => finished && setAviso((atual) => (atual?.id === a.id ? null : atual)));
      }),
    [opacidade],
  );
  if (!aviso) return null;
  return (
    <Animated.View pointerEvents="none" style={[estilos.aviso, { bottom: bottom + 70, opacity: opacidade }, aviso.tipo === 'erro' && { backgroundColor: cor.perigo }]} accessibilityLiveRegion="polite">
      <Feather name={aviso.tipo === 'erro' ? 'alert-circle' : 'check-circle'} size={18} color={cor.branco} />
      <Text style={estilos.avisoTexto}>{aviso.texto}</Text>
    </Animated.View>
  );
}

export const estilos = StyleSheet.create({
  titulo: { fontFamily: fonte.semi, fontSize: 26, color: cor.texto, letterSpacing: -0.3 },
  subtitulo: { fontFamily: fonte.semi, fontSize: 17, color: cor.texto },
  corpo: { fontFamily: fonte.regular, fontSize: 15, color: cor.texto, lineHeight: 21 },
  pequeno: { fontFamily: fonte.regular, fontSize: 13, color: cor.suave, lineHeight: 18 },
  rotulo: { fontFamily: fonte.media, fontSize: 13, color: cor.suave },
  botao: { minHeight: 46, paddingHorizontal: 16, borderRadius: raio.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  botaoPequeno: { minHeight: 36, paddingHorizontal: 12 },
  botao_primario: { backgroundColor: cor.carbono },
  botao_secundario: { backgroundColor: cor.branco, borderWidth: 1, borderColor: cor.linha },
  botao_fantasma: { backgroundColor: 'transparent' },
  botao_perigo: { backgroundColor: cor.perigo },
  botaoTexto: { fontFamily: fonte.media, fontSize: 15 },
  botaoIcone: { width: 38, height: 38, borderRadius: raio.sm, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minWidth: 0, minHeight: 46, borderWidth: 1, borderColor: cor.linha, borderRadius: raio.sm, backgroundColor: cor.branco, paddingHorizontal: 12, fontFamily: fonte.regular, fontSize: 16, color: cor.texto },
  inputMulti: { minHeight: 84, paddingTop: 11, textAlignVertical: 'top' },
  inputFoco: { borderColor: cor.carbono },
  inputErro: { borderColor: cor.perigo },
  dica: { fontFamily: fonte.regular, fontSize: 13, color: cor.suave },
  segmentos: { flexDirection: 'row', borderWidth: 1, borderColor: cor.linha, borderRadius: raio.sm, padding: 2, backgroundColor: cor.branco, alignSelf: 'flex-start' },
  segmento: { minWidth: 46, height: 40, borderRadius: 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  segmentoTexto: { fontFamily: fonte.media, fontSize: 15, color: cor.suave },
  caixa: { width: 22, height: 22, borderRadius: 4, borderWidth: 1.5, borderColor: cor.suave, alignItems: 'center', justifyContent: 'center' },
  secao: { backgroundColor: cor.branco, borderRadius: raio.md, borderWidth: 1, borderColor: cor.linha, padding: 16, gap: 14 },
  secaoTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  vazio: { borderWidth: 1, borderStyle: 'dashed', borderColor: cor.linha, borderRadius: raio.md, padding: 22, backgroundColor: 'rgba(255,255,255,.5)' },
  selo: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 7, paddingVertical: 2, alignSelf: 'flex-start' },
  seloTexto: { fontFamily: fonte.media, fontSize: 12.5 },
  busca: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: cor.branco, borderWidth: 1, borderColor: cor.linha, borderRadius: raio.sm, paddingLeft: 12, minHeight: 46 },
  buscaInput: { flex: 1, fontFamily: fonte.regular, fontSize: 16, color: cor.texto, paddingVertical: 10 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: cor.branco },
  aviso: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cor.grafite, borderRadius: raio.md, paddingHorizontal: 16, paddingVertical: 13, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  avisoTexto: { flex: 1, color: cor.branco, fontFamily: fonte.media, fontSize: 14.5 },
});
