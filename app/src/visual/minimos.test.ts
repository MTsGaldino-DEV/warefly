import { describe, expect, it } from 'vitest'
import { montarDespachos, montarEquipes, montarEstoques, montarKit, type CodigoPorId, type RemessaLinha } from './dados'
import { minimosDaEquipe, nivelDoItem } from './modelo'

const codigoDe: CodigoPorId = new Map([
  ['id-211', '211'],
  ['id-RSP', 'RSP'],
])
const material = (codigo: string, descricao = `Material ${codigo}`) => ({ codigo_sap: codigo, descricao, unidade: 'PC' })

describe('estoque mínimo do local', () => {
  it('o mínimo entra na linha do saldo; material com mínimo e sem saldo aparece zerado (abaixo), na ordem do nome', () => {
    const e = montarEstoques(
      [{ almox_codigo: 'RSP', material_id: 'm1', codigo_sap: '1', descricao: 'Fita', unidade: 'RL', saldo: 3 }],
      [
        { almox_id: 'id-RSP', material_id: 'm1', qtd: 10, materiais: material('1', 'Fita') },
        { almox_id: 'id-RSP', material_id: 'm2', qtd: 5, materiais: material('2', 'Conector') },
      ],
      codigoDe,
    )
    expect(e.RSP?.map((l) => [l.codigo, l.saldo, l.minimo, nivelDoItem(l)])).toEqual([
      ['2', 0, 5, 'abaixo'],
      ['1', 3, 10, 'abaixo'],
    ])
  })
})

describe('kit mínimo do carro', () => {
  it('kit por tipo e ajuste da equipe por cima (zero tira do kit)', () => {
    const kit = montarKit([
      { tipo: 'moto', qtd: 6, materiais: material('1') },
      { tipo: 'moto', qtd: 2, materiais: material('2') },
      { tipo: 'multifuncional', qtd: 9, materiais: material('3') },
    ])
    expect(kit.Moto.map((m) => [m.codigo, m.minimo])).toEqual([
      ['1', 6],
      ['2', 2],
    ])
    const [equipe] = montarEquipes(
      [{ id: 'e1', nome: 'MOTO 01', frota: 'ABC1D23', grupo_id: 'g', origem_id: 'id-211', codigo_zeus: 990101, equipe_locais: [] }],
      [{ id: 'g', nome: 'Kesia', tipo_equipe: 'moto', ativo: true, grupo_locais: [] }],
      [],
      codigoDe,
      [
        { equipe_id: 'e1', qtd: 0, materiais: material('2') },
        { equipe_id: 'e1', qtd: 4, materiais: material('1') },
      ],
    )
    expect(equipe.zeus).toBe(990101)
    expect(minimosDaEquipe(equipe, kit).map((m) => [m.codigo, m.minimo])).toEqual([['1', 4]])
  })
})

describe('retirada no balcão do 211', () => {
  const remessa = (guia: boolean): RemessaLinha => ({
    id: 'r1',
    numero: 1,
    codigo: 'DSP-2026-00009',
    status: 'encerrada',
    destino_id: 'id-RSP',
    enviado_em: '2026-10-19T08:00:00',
    enviado_por: 'u2',
    data_recebimento: '2026-10-19',
    conferido_por_nome: 'Vinícius',
    recebido_registrado_em: '2026-10-19T08:00:00',
    veiculo: null,
    observacao: null,
    pedidos: null,
    remessa_itens: [],
    guias_assinadas: guia ? [{ caminho: 'remessa/r1/g.pdf', formato: 'pdf', anexado_em: '2026-10-19T08:05:00', anexado_por: 'u2' }] : [],
    portador_id: 'u4',
  })
  it('fica no painel até a guia entrar, sem virar caminhão no mapa', () => {
    const [d] = montarDespachos([remessa(false)], codigoDe, new Map())
    expect(d).toMatchObject({ portador: 'Vinícius', situacao: 'Balcão · falta guia', ativo: true, recebidoPor: 'Vinícius' })
    const [feito] = montarDespachos([remessa(true)], codigoDe, new Map())
    expect(feito).toMatchObject({ situacao: 'Retirado no balcão', ativo: false })
  })
})
