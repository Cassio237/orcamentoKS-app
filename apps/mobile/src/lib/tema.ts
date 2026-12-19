/** Mesmas cores do site: o app e o site são o mesmo produto. */
export const cor = {
  grafite: '#22262C',
  grafite2: '#343A42',
  fundo: '#ECEFF3',
  linha: '#D5DAE1',
  texto: '#22262C',
  suave: '#5D6673',
  carbono: '#2340A0',
  carbonoEscuro: '#1A3080',
  carbonoClaro: '#E7ECFA',
  marca: '#F5C842',
  perigo: '#B8402A',
  ok: '#2F7A4F',
  branco: '#FFFFFF',
} as const;

export const fonte = {
  regular: 'Archivo_400Regular',
  media: 'Archivo_500Medium',
  semi: 'Archivo_600SemiBold',
  /** Números alinhados em colunas (valores em dinheiro) */
  numeros: { fontVariant: ['tabular-nums' as const] },
};

export const espaco = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const raio = { sm: 6, md: 8 } as const;
