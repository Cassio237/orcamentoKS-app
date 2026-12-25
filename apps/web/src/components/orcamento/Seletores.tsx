import { useState } from 'react';
import { formatarCodigos, formatarCpfCnpj, formatarMoeda, type Cliente, type ItemEstoque, type Servico } from '@orcamentoks/shared';
import { useClientes, useEstoque, useServicos } from '@/lib/consultas';
import { useDebounce } from '@/hooks/useDebounce';
import { cn, formatarQtd } from '@/lib/utils';
import { Dialogo } from '@/components/ui/dialogo';
import { Miniatura } from '@/components/ui/miniatura';
import { Busca, Carregando, Tabela } from '@/components/ui/diversos';

export function SeletorCliente({ aberto, aoMudar, aoEscolher }: { aberto: boolean; aoMudar: (a: boolean) => void; aoEscolher: (c: Cliente) => void }) {
  const [busca, setBusca] = useState('');
  const buscaD = useDebounce(busca);
  const q = useClientes({ busca: buscaD, porPagina: 30 });
  return (
    <Dialogo aberto={aberto} aoMudar={aoMudar} titulo="Carregar cliente" descricao="Escolha um cliente cadastrado para preencher os dados.">
      <Busca valor={busca} aoMudar={setBusca} placeholder="Buscar por nome ou CPF/CNPJ" className="mb-3" />
      {q.isLoading ? (
        <Carregando />
      ) : !q.data?.dados.length ? (
        <p className="py-8 text-suave">{busca ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado ainda. Preencha os dados no orçamento e marque "Salvar no cadastro".'}</p>
      ) : (
        <ul className="divide-y divide-linha overflow-hidden rounded-md border border-linha">
          {q.data.dados.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  aoEscolher(c);
                  aoMudar(false);
                }}
                className="flex w-full flex-col items-start px-4 py-3 text-left hover:bg-carbono-claro/50 focus-visible:bg-carbono-claro/50"
              >
                <span className="font-medium">{c.razaoSocial}</span>
                <span className="num text-pequeno text-suave">{formatarCpfCnpj(c.cpfCnpj)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialogo>
  );
}

export function SeletorEstoque({ aberto, aoMudar, aoEscolher }: { aberto: boolean; aoMudar: (a: boolean) => void; aoEscolher: (i: ItemEstoque) => void }) {
  const [busca, setBusca] = useState('');
  const buscaD = useDebounce(busca);
  const q = useEstoque({ busca: buscaD, porPagina: 50 });
  return (
    <Dialogo aberto={aberto} aoMudar={aoMudar} titulo="Selecionar peça do estoque" largura="lg">
      <Busca valor={busca} aoMudar={setBusca} placeholder="Buscar por nome ou código" className="mb-3" />
      {q.isLoading ? (
        <Carregando />
      ) : !q.data?.dados.length ? (
        <p className="py-8 text-suave">{busca ? 'Nenhum item encontrado.' : 'Nenhum item cadastrado no estoque ainda.'}</p>
      ) : (
        <Tabela>
          <thead>
            <tr>
              <th>Nome</th>
              <th className="text-right">Preço</th>
              <th className="text-right">Em estoque</th>
              <th className="text-right">Reservado</th>
              <th className="text-right">Disponível</th>
            </tr>
          </thead>
          <tbody>
            {q.data.dados.map((i) => (
              <tr
                key={i.id}
                tabIndex={0}
                className="cursor-pointer hover:bg-carbono-claro/50 focus-visible:bg-carbono-claro/50"
                onClick={() => {
                  aoEscolher(i);
                  aoMudar(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    aoEscolher(i);
                    aoMudar(false);
                  }
                }}
              >
                <td>
                  <div className="flex items-center gap-3">
                    <Miniatura foto={i.foto} />
                    <div>
                      <span className="font-medium">{i.nome}</span>
                      <span className="block text-pequeno text-suave">{formatarCodigos(i)}</span>
                    </div>
                  </div>
                </td>
                <td className="num text-right">{formatarMoeda(i.precoUnitario)}</td>
                <td className="num text-right">{formatarQtd(i.quantidadeEstoque)}</td>
                <td className="num text-right">{formatarQtd(i.quantidadeReservada)}</td>
                <td className={cn('num text-right font-medium', i.quantidadeDisponivel <= 0 && 'text-perigo')}>
                  {formatarQtd(i.quantidadeDisponivel)} {i.unidade}
                </td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
    </Dialogo>
  );
}

export function SeletorServico({ aberto, aoMudar, aoEscolher }: { aberto: boolean; aoMudar: (a: boolean) => void; aoEscolher: (s: Servico) => void }) {
  const [busca, setBusca] = useState('');
  const buscaD = useDebounce(busca);
  const q = useServicos({ busca: buscaD, porPagina: 50 });
  return (
    <Dialogo aberto={aberto} aoMudar={aoMudar} titulo="Escolher serviço" descricao="O nome e o preço são copiados para o orçamento e podem ser alterados nele.">
      <Busca valor={busca} aoMudar={setBusca} placeholder="Buscar por nome ou código" className="mb-3" />
      {q.isLoading ? (
        <Carregando />
      ) : !q.data?.dados.length ? (
        <p className="py-8 text-suave">{busca ? 'Nenhum serviço encontrado.' : 'Nenhum serviço cadastrado ainda. Cadastre em Serviços, no menu.'}</p>
      ) : (
        <ul className="divide-y divide-linha overflow-hidden rounded-md border border-linha">
          {q.data.dados.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => {
                  aoEscolher(s);
                  aoMudar(false);
                }}
                className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-carbono-claro/50 focus-visible:bg-carbono-claro/50"
              >
                <span>
                  <span className="font-medium">{s.nome}</span>
                  <span className="block text-pequeno text-suave">{formatarCodigos(s)}</span>
                </span>
                <span className="num shrink-0">{formatarMoeda(s.precoBase)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialogo>
  );
}
