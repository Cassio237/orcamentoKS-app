import { describe, expect, it } from 'vitest';
import { calcularOrcamento, totalItem, totalLinha } from './calculos';
import { validarCpf, validarCnpj, formatarCpfCnpj } from './documento';

describe('cálculos', () => {
  it('evita erro de ponto flutuante', () => {
    expect(totalLinha({ valorUnitario: 0.1, quantidade: 3 })).toBe(0.3);
  });
  it('soma serviço + peças', () => {
    expect(
      totalItem({ valorUnitario: 100, quantidade: 2, pecas: [{ valorUnitario: 12.5, quantidade: 4 }] }),
    ).toBe(250);
  });
  it('aplica desconto percentual e em valor, sem ficar negativo', () => {
    const itens = [{ valorUnitario: 200, quantidade: 1, pecas: [] }];
    expect(calcularOrcamento(itens, 10, 'PERCENTUAL')).toEqual({ subtotal: 200, desconto: 20, total: 180 });
    expect(calcularOrcamento(itens, 50, 'VALOR').total).toBe(150);
    expect(calcularOrcamento(itens, 500, 'VALOR').total).toBe(0);
    expect(calcularOrcamento(itens, 150, 'PERCENTUAL').total).toBe(0);
  });
});

describe('documentos', () => {
  it('valida CPF e CNPJ', () => {
    expect(validarCpf('529.982.247-25')).toBe(true);
    expect(validarCpf('111.111.111-11')).toBe(false);
    expect(validarCnpj('11.222.333/0001-81')).toBe(true);
    expect(validarCnpj('11.222.333/0001-80')).toBe(false);
  });
  it('formata', () => {
    expect(formatarCpfCnpj('52998224725')).toBe('529.982.247-25');
    expect(formatarCpfCnpj('11222333000181')).toBe('11.222.333/0001-81');
  });
});
