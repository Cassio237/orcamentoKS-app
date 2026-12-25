/** Mesmas cores do site: o app e o site são o mesmo produto. */
const paletas = {
  claro: {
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
    marcaTexto: '#6B5200',
    perigo: '#B8402A',
    ok: '#2F7A4F',
    branco: '#FFFFFF',
    /** Cartões, campos, listas */
    superficie: '#FFFFFF',
    /** Cabeçalho das telas e fundo da tela de entrada */
    barra: '#22262C',
    /** Texto sobre botão azul ou vermelho */
    sobreCor: '#FFFFFF',
    placeholder: '#8A929C',
    vazio: 'rgba(255,255,255,.5)',
  },
  escuro: {
    grafite: '#3B434D',
    grafite2: '#4A535E',
    fundo: '#14171B',
    linha: '#333A43',
    texto: '#E4E8ED',
    suave: '#9BA4B0',
    carbono: '#86A0F5',
    carbonoEscuro: '#A9BBF8',
    carbonoClaro: '#1F2947',
    marca: '#F5C842',
    marcaTexto: '#F5D76E',
    perigo: '#E5806B',
    ok: '#5CBF87',
    branco: '#FFFFFF',
    superficie: '#1D2126',
    barra: '#0D0F12',
    sobreCor: '#111418',
    placeholder: '#6F7883',
    vazio: 'rgba(255,255,255,.03)',
  },
};

export type Esquema = keyof typeof paletas;
export type Cores = Record<keyof typeof paletas.claro, string>;

/**
 * Cores do tema atual. O objeto é trocado por inteiro ao mudar de tema, e as telas são montadas de novo
 * (veja TemaProvider), então pode ser lido direto em qualquer componente.
 */
export const cor: Cores = { ...paletas.claro };

let esquema: Esquema = 'claro';
let versao = 0;
export const esquemaAtual = () => esquema;

export function aplicarEsquema(e: Esquema) {
  if (e === esquema) return;
  esquema = e;
  Object.assign(cor, paletas[e]);
  versao++;
}

/** StyleSheet que é refeito quando o tema muda. Use no lugar de StyleSheet.create no nível do arquivo. */
export function criarEstilos<T extends object>(fazer: () => T): T {
  let atual: T | undefined;
  let feitoNa = -1;
  return new Proxy({} as T, {
    get(_, chave) {
      if (!atual || feitoNa !== versao) {
        atual = fazer();
        feitoNa = versao;
      }
      return atual[chave as keyof T];
    },
  });
}

export const fonte = {
  regular: 'Archivo_400Regular',
  media: 'Archivo_500Medium',
  semi: 'Archivo_600SemiBold',
  /** Números alinhados em colunas (valores em dinheiro) */
  numeros: { fontVariant: ['tabular-nums' as const] },
};

export const espaco = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const raio = { sm: 6, md: 8 } as const;
