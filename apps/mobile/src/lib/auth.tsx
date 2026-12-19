import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Empresa, Sessao, Usuario } from '@orcamentoks/shared';
import { api, aplicarSessao, definirAoMudarSessao, renovarSessao } from './api';

interface AuthCtx {
  usuario: Usuario | null;
  empresa: Empresa | null;
  /** Ainda verificando se há sessão guardada no aparelho */
  carregando: boolean;
  /** Não deu para falar com a API ao abrir o app (sem internet) */
  semConexao: boolean;
  tentarDeNovo: () => void;
  entrar: (s: Sessao) => Promise<void>;
  sair: () => Promise<void>;
  atualizarEmpresa: (e: Empresa) => void;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [dados, setDados] = useState<{ usuario: Usuario; empresa: Empresa } | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [semConexao, setSemConexao] = useState(false);

  const iniciar = useCallback(() => {
    setCarregando(true);
    setSemConexao(false);
    renovarSessao()
      .catch(() => setSemConexao(true))
      .finally(() => setCarregando(false));
  }, []);

  useEffect(() => {
    definirAoMudarSessao((s) => {
      setDados(s ? { usuario: s.usuario, empresa: s.empresa } : null);
      if (!s) qc.clear();
    });
    iniciar();
  }, [qc, iniciar]);

  const entrar = useCallback((s: Sessao) => aplicarSessao(s), []);
  const sair = useCallback(async () => {
    await api.post('/auth/sair').catch(() => {});
    await aplicarSessao(null);
  }, []);

  const valor = useMemo<AuthCtx>(
    () => ({
      usuario: dados?.usuario ?? null,
      empresa: dados?.empresa ?? null,
      carregando,
      semConexao,
      tentarDeNovo: iniciar,
      entrar,
      sair,
      atualizarEmpresa: (empresa) => setDados((d) => (d ? { ...d, empresa } : d)),
    }),
    [dados, carregando, semConexao, iniciar, entrar, sair],
  );
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth fora do AuthProvider');
  return c;
}
