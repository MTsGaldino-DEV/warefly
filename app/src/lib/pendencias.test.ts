import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: {} }))
vi.mock('../auth/SessaoContext', () => ({ useSessao: () => ({ almoxarifados: [] }) }))

const { calcularPendencias, contagemPorRota } = await import('./pendencias')

const almoxarifados = [
  { id: '211', tipo: 'regional' as const, ativo: true },
  { id: 'a', tipo: 'base' as const, ativo: true },
  { id: 'b', tipo: 'base' as const, ativo: true },
  { id: 'inativa', tipo: 'base' as const, ativo: false },
  { id: '3256', tipo: 'externo' as const, ativo: true },
]

describe('pendências do cadastro', () => {
  const lista = calcularPendencias({
    almoxarifados,
    pessoas: {
      perfis: [
        { id: 'adm', papel: 'admin', ativo: true },
        { id: 'sup', papel: 'colaborador' as never, ativo: true },
        { id: 'solto', papel: 'colaborador' as never, ativo: true },
        { id: 'fora', papel: 'colaborador' as never, ativo: false },
      ],
      atribuicoes: [{ usuario_id: 'sup', almox_id: 'a', funcao: 'supervisor' }],
      grupos: [],
      membros: [],
    },
    comMinimo: ['211', 'a'],
  })

  it('conta usuário ativo sem cargo, base sem supervisor e local sem mínimo', () => {
    expect(lista.map((p) => [p.id, p.quantidade])).toEqual([
      ['sem-cargo', 1],
      ['sem-supervisor', 1],
      ['sem-minimo', 1],
    ])
    expect(contagemPorRota(lista)['/admin/usuarios']).toBe(1)
  })

  it('sem acesso às pessoas, só confere os mínimos; nada pendente não vira cartão', () => {
    expect(calcularPendencias({ almoxarifados, pessoas: null, comMinimo: [] }).map((p) => p.id)).toEqual(['sem-minimo'])
    expect(calcularPendencias({ almoxarifados, pessoas: null, comMinimo: ['211', 'a', 'b'] })).toEqual([])
  })
})
