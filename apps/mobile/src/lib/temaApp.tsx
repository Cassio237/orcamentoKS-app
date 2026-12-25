import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as SystemUI from 'expo-system-ui';
import { aplicarEsquema, cor, type Esquema } from './tema';

export type PreferenciaTema = 'sistema' | Esquema;

const CHAVE = 'orcamentoks.tema';
const ler = async (): Promise<PreferenciaTema> => {
  const v = Platform.OS === 'web' ? globalThis.localStorage?.getItem(CHAVE) : await SecureStore.getItemAsync(CHAVE).catch(() => null);
  return v === 'claro' || v === 'escuro' ? v : 'sistema';
};
const gravar = (p: PreferenciaTema) =>
  Platform.OS === 'web' ? void globalThis.localStorage?.setItem(CHAVE, p) : SecureStore.setItemAsync(CHAVE, p).catch(() => {});

interface TemaCtx {
  preferencia: PreferenciaTema;
  esquema: Esquema;
  definir: (p: PreferenciaTema) => void;
}
const Ctx = createContext<TemaCtx | null>(null);

/** Escolha do tema. Enquanto lê a preferência salva, não mostra nada (a tela de abertura continua visível). */
export function TemaProvider({ children }: { children: ReactNode }) {
  const sistema = useColorScheme();
  const [preferencia, setPreferencia] = useState<PreferenciaTema | null>(null);
  useEffect(() => void ler().then(setPreferencia), []);

  const esquema: Esquema = preferencia === 'claro' || preferencia === 'escuro' ? preferencia : sistema === 'dark' ? 'escuro' : 'claro';
  // Troca as cores antes de desenhar as telas com o tema novo
  aplicarEsquema(esquema);
  useEffect(() => void SystemUI.setBackgroundColorAsync(cor.fundo).catch(() => {}), [esquema]);

  const definir = useCallback((p: PreferenciaTema) => {
    setPreferencia(p);
    void gravar(p);
  }, []);
  const valor = useMemo(() => ({ preferencia: preferencia ?? 'sistema', esquema, definir }), [preferencia, esquema, definir]);
  if (!preferencia) return null;
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useTema() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useTema fora do TemaProvider');
  return c;
}
