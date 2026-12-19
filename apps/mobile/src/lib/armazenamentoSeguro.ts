import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Guarda o token de renovação no cofre do aparelho (Keychain no iPhone, Keystore no Android).
 * Na web (só usada para testes), cai no localStorage.
 */
const CHAVE = 'orcamentoks.sessao';

export const cofre = {
  async ler() {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(CHAVE) ?? null;
    return SecureStore.getItemAsync(CHAVE);
  },
  async gravar(valor: string) {
    if (Platform.OS === 'web') return void globalThis.localStorage?.setItem(CHAVE, valor);
    await SecureStore.setItemAsync(CHAVE, valor, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
  },
  async apagar() {
    if (Platform.OS === 'web') return void globalThis.localStorage?.removeItem(CHAVE);
    await SecureStore.deleteItemAsync(CHAVE);
  },
};
