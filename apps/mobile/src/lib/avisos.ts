/** Avisos rápidos no rodapé da tela (sucesso/erro), sem depender de biblioteca. */
export type Aviso = { id: number; tipo: 'ok' | 'erro'; texto: string };
type Ouvinte = (a: Aviso) => void;

const ouvintes = new Set<Ouvinte>();
let seq = 0;
const emitir = (tipo: Aviso['tipo'], texto: string) => ouvintes.forEach((o) => o({ id: ++seq, tipo, texto }));

export const avisar = {
  ok: (texto: string) => emitir('ok', texto),
  erro: (texto: string) => emitir('erro', texto),
  ouvir: (o: Ouvinte) => {
    ouvintes.add(o);
    return () => void ouvintes.delete(o);
  },
};
