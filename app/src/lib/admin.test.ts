import { describe, expect, it } from 'vitest'
import { AUTOMACOES, GRUPOS_ADMIN, gruposVisiveis, ROTA_ADMIN } from './admin'

describe('administração', () => {
  const rotulos = (p: { ehAdmin: boolean; ehGestora: boolean }) => gruposVisiveis(p).map((g) => [g.nome, ...g.itens.map((i) => i.rotulo)])

  it('o menu fica em /admin ou /cadastros, sem endereço repetido', () => {
    const rotas = GRUPOS_ADMIN.flatMap((g) => g.itens.map((i) => i.para))
    expect(new Set(rotas).size).toBe(rotas.length)
    for (const rota of rotas) expect(rota === ROTA_ADMIN || rota.startsWith(`${ROTA_ADMIN}/`) || rota.startsWith('/cadastros/')).toBe(true)
  })

  it('admin vê tudo, agrupado por assunto', () => {
    expect(rotulos({ ehAdmin: true, ehGestora: false })).toEqual([
      ['', 'Visão geral'],
      ['Pessoas', 'Usuários', 'Equipes', 'Grupos'],
      ['Estoque', 'Materiais', 'Mínimos', 'Unidades', 'Almoxarifados'],
      ['Rotina', 'Inventário', 'Automações'],
      ['Controle', 'Histórico', 'Motivos'],
    ])
  })

  it('gestora vê o que já acessava, mais a Visão geral; os demais, nada', () => {
    expect(rotulos({ ehAdmin: false, ehGestora: true })).toEqual([
      ['', 'Visão geral'],
      ['Estoque', 'Mínimos'],
      ['Rotina', 'Inventário'],
      ['Controle', 'Histórico', 'Motivos'],
    ])
    expect(gruposVisiveis({ ehAdmin: false, ehGestora: false })).toEqual([])
  })

  it('automações têm id único e rota dentro de Automações', () => {
    const ids = AUTOMACOES.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const a of AUTOMACOES) if (a.para) expect(a.para.startsWith('/admin/automacoes/')).toBe(true)
  })

  it('requisição de material abre a tela que já existe', () => {
    expect(AUTOMACOES.find((a) => a.id === 'requisicao-material')?.para).toBe('/admin/automacoes/requisicao-material')
  })
})
