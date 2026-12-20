import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { useAuth } from './lib/auth';
import { Layout } from './components/Layout';
import { Carregando } from './components/ui/diversos';
import { Login } from './pages/Login';
import { Cadastro } from './pages/Cadastro';
import { EsqueciSenha, RedefinirSenha } from './pages/RecuperarSenha';
import { ConfirmarEmail } from './pages/ConfirmarEmail';
const Orcamentos = lazy(() => import('./pages/Orcamentos').then((m) => ({ default: m.Orcamentos })));
const OrcamentoEditor = lazy(() => import('./pages/OrcamentoEditor').then((m) => ({ default: m.OrcamentoEditor })));
const OrcamentoDocumento = lazy(() => import('./pages/OrcamentoDocumento').then((m) => ({ default: m.OrcamentoDocumento })));
const Clientes = lazy(() => import('./pages/Clientes').then((m) => ({ default: m.Clientes })));
const Estoque = lazy(() => import('./pages/Estoque').then((m) => ({ default: m.Estoque })));
const Servicos = lazy(() => import('./pages/Servicos').then((m) => ({ default: m.Servicos })));
const Configuracoes = lazy(() => import('./pages/Configuracoes').then((m) => ({ default: m.Configuracoes })));

function Protegida({ children }: { children: ReactNode }) {
  const { usuario, carregando } = useAuth();
  const local = useLocation();
  if (carregando) return <div className="px-8"><Carregando /></div>;
  if (!usuario) return <Navigate to="/entrar" replace state={{ de: local.pathname }} />;
  return children;
}

function Publica({ children }: { children: ReactNode }) {
  const { usuario, carregando } = useAuth();
  if (carregando) return null;
  if (usuario) return <Navigate to="/orcamentos" replace />;
  return children;
}

export function App() {
  return (
    <Routes>
      <Route path="/entrar" element={<Publica><Login /></Publica>} />
      <Route path="/cadastro" element={<Publica><Cadastro /></Publica>} />
      <Route path="/esqueci-senha" element={<Publica><EsqueciSenha /></Publica>} />
      <Route path="/redefinir-senha" element={<RedefinirSenha />} />
      <Route path="/confirmar-email" element={<ConfirmarEmail />} />
      <Route element={<Protegida><Suspense fallback={<div className="px-8"><Carregando /></div>}><Layout /></Suspense></Protegida>}>
        <Route index element={<Navigate to="/orcamentos" replace />} />
        <Route path="/orcamentos" element={<Orcamentos />} />
        <Route path="/orcamentos/novo" element={<OrcamentoEditor />} />
        <Route path="/orcamentos/:id" element={<OrcamentoDocumento />} />
        <Route path="/orcamentos/:id/editar" element={<OrcamentoEditor />} />
        <Route path="/clientes" element={<Clientes />} />
        <Route path="/estoque" element={<Estoque />} />
        <Route path="/servicos" element={<Servicos />} />
        <Route path="/configuracoes" element={<Configuracoes />} />
        <Route path="*" element={<Navigate to="/orcamentos" replace />} />
      </Route>
    </Routes>
  );
}
