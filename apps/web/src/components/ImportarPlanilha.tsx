import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { PLANILHA_MAX_BYTES, type ResultadoImportacao } from '@orcamentoks/shared';
import { api, mensagemErro } from '@/lib/api';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';

const tipos = {
  peca: { rota: '/estoque/importar', consulta: 'estoque', titulo: 'Importar peças', um: 'peça', varios: 'peças', modelo: 'código;descrição;preço;quantidade\r\nFAB-6205;Rolamento 6205;32,50;10' },
  servico: { rota: '/servicos/importar', consulta: 'servicos', titulo: 'Importar serviços', um: 'serviço', varios: 'serviços', modelo: 'código;descrição;preço\r\nS-10;Troca de rolamento;150,00' },
} as const;

/** Botão e janela para cadastrar várias peças ou serviços. A API confere o arquivo antes, e a pessoa confirma. */
export function ImportarPlanilha({ tipo }: { tipo: keyof typeof tipos }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Botao variante="secundario" onClick={() => setAberto(true)}>
        <Upload className="size-4" aria-hidden /> Importar planilha
      </Botao>
      {aberto && <Janela tipo={tipo} aoFechar={() => setAberto(false)} />}
    </>
  );
}

function Janela({ tipo, aoFechar }: { tipo: keyof typeof tipos; aoFechar: () => void }) {
  const t = tipos[tipo];
  const qc = useQueryClient();
  const seletor = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<ResultadoImportacao | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState<'conferindo' | 'importando' | null>(null);
  const contar = (n: number) => `${n} ${n === 1 ? t.um : t.varios}`;

  const conferir = async (a: File) => {
    setArquivo(a);
    setPrevia(null);
    setErro('');
    if (a.size > PLANILHA_MAX_BYTES) return setErro('O arquivo passa de 2 MB. Divida em planilhas menores.');
    setOcupado('conferindo');
    try {
      setPrevia(await api.enviarArquivo<ResultadoImportacao>(`${t.rota}?simular=1`, a, a.name, 'POST'));
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setOcupado(null);
    }
  };

  const importar = async () => {
    if (!arquivo) return;
    setErro('');
    setOcupado('importando');
    try {
      const r = await api.enviarArquivo<ResultadoImportacao>(t.rota, arquivo, arquivo.name, 'POST');
      await qc.invalidateQueries({ queryKey: [t.consulta] });
      toast.success(`Importação concluída: novos: ${r.criados}, atualizados: ${r.atualizados}`);
      aoFechar();
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setOcupado(null);
    }
  };

  const baixarModelo = () => {
    // O BOM faz o Excel abrir os acentos certos
    const url = URL.createObjectURL(new Blob([`\uFEFF${t.modelo}\r\n`], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `modelo-${t.consulta}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const aGravar = previa ? previa.criados + previa.atualizados : 0;
  return (
    <Dialogo aberto aoMudar={(a) => !a && !ocupado && aoFechar()} titulo={t.titulo} descricao={`Arquivo .csv ou .xlsx com as colunas código, descrição e preço${tipo === 'peca' ? '. A coluna quantidade é opcional' : ''}.`}>
      <div className="flex flex-col gap-4">
        <ul className="list-disc space-y-1 pl-5 text-sm text-suave">
          <li>O código vai para o <strong>código externo</strong>. O interno é gerado pelo sistema.</li>
          <li>Se o código externo já existir, a descrição e o preço são atualizados.</li>
          {tipo === 'peca' && <li>A quantidade é o saldo em estoque e substitui o atual, com registro no histórico. Sem a coluna, ou com a célula vazia, peças novas entram com zero e as já cadastradas não mudam.</li>}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <Botao variante="secundario" carregando={ocupado === 'conferindo'} disabled={!!ocupado} onClick={() => seletor.current?.click()}>
            <FileSpreadsheet className="size-4" aria-hidden /> {arquivo ? 'Trocar arquivo' : 'Escolher arquivo'}
          </Botao>
          <Botao variante="fantasma" onClick={baixarModelo}>Baixar modelo</Botao>
          {arquivo && <span className="min-w-0 truncate text-sm">{arquivo.name}</span>}
          <input
            ref={seletor}
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-label="Planilha"
            hidden
            onChange={(ev) => {
              const a = ev.target.files?.[0];
              ev.target.value = '';
              if (a) void conferir(a);
            }}
          />
        </div>
        {erro && <p role="alert" className="text-sm text-perigo">{erro}</p>}
        {previa && (
          <div aria-live="polite" className="rounded-md border border-linha p-4 text-sm">
            <p className="mb-1 font-semibold">Conferência do arquivo</p>
            <ul>
              <li>{previa.criados} para cadastrar</li>
              <li>{previa.atualizados} para atualizar</li>
              {previa.quantidadesAlteradas > 0 && <li className="font-medium">{previa.quantidadesAlteradas} {previa.quantidadesAlteradas === 1 ? 'peça já cadastrada terá' : 'peças já cadastradas terão'} a quantidade em estoque alterada</li>}
              {previa.iguais > 0 && <li>{previa.iguais} sem mudança</li>}
              {previa.totalErros > 0 && <li className="font-medium text-perigo">{previa.totalErros} com problema, que não {previa.totalErros === 1 ? 'será importada' : 'serão importadas'}</li>}
            </ul>
            {tipo === 'peca' && !previa.temQuantidade && <p className="mt-2 text-suave">Não encontrei a coluna quantidade, que é opcional. O estoque não será alterado.</p>}
            {previa.erros.length > 0 && (
              <ul className="mt-2 max-h-40 overflow-y-auto border-t border-linha pt-2 text-suave">
                {previa.erros.map((e) => <li key={e.linha}>Linha {e.linha}: {e.mensagem}</li>)}
                {previa.totalErros > previa.erros.length && <li>E mais {previa.totalErros - previa.erros.length}.</li>}
              </ul>
            )}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Botao variante="secundario" disabled={ocupado === 'importando'} onClick={aoFechar}>Cancelar</Botao>
          <Botao carregando={ocupado === 'importando'} disabled={!aGravar || !!ocupado} onClick={() => void importar()}>
            {aGravar ? `Importar ${contar(aGravar)}` : 'Importar'}
          </Botao>
        </div>
      </div>
    </Dialogo>
  );
}
