import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Empresa, Sessao, Usuario } from '@orcamentoks/shared';
import { api, aplicarSessao, definirAoMudarSessao, renovarSessao } from './api';

interface AuthCtx {
  usuario: Usuario | null;
  empresa: Empresa | null;
  carregando: boolean;
  entrar: (s: Sessao) => void;
  sair: () => Promise<void>;
  atualizarEmpresa: (e: Empresa) => void;
  atualizarUsuario: (u: Partial<Usuario>) => void;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [dados, setDados] = useState<{ usuario: Usuario; empresa: Empresa } | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    definirAoMudarSessao((s) => {
      setDados(s ? { usuario: s.usuario, empresa: s.empresa } : null);
      if (!s) qc.clear();
    });
    // Ao abrir o site, tenta recuperar a sessão pelo cookie
    renovarSessao().finally(() => setCarregando(false));
  }, [qc]);

  const entrar = useCallback((s: Sessao) => aplicarSessao(s), []);

  const sair = useCallback(async () => {
    await api.post('/auth/sair').catch(() => {});
    aplicarSessao(null);
  }, []);

  const valor = useMemo<AuthCtx>(
    () => ({
      usuario: dados?.usuario ?? null,
      empresa: dados?.empresa ?? null,
      carregando,
      entrar,
      sair,
      atualizarEmpresa: (empresa) => setDados((d) => (d ? { ...d, empresa } : d)),
      atualizarUsuario: (u) => setDados((d) => (d ? { ...d, usuario: { ...d.usuario, ...u } } : d)),
    }),
    [dados, carregando, entrar, sair],
  );
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth fora do AuthProvider');
  return c;
}
