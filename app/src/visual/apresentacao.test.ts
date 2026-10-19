import { describe, expect, it } from 'vitest'
import { montarDespachos, montarEventos, montarReservas, type CodigoPorId, type RemessaLinha } from './dados'
import { consolidarSeparacao, eventosEmCsv, matrizEstoque, rotuloAcao, tomDoEvento, validarFoto, type ItemSolicitacao, type Solicitacao } from './modelo'

const codigoDe: CodigoPorId = new Map([
  ['id-211', '211'],
  ['id-RSP', 'RSP'],
  ['id-MNT', 'MNT'],
])
const nomes = new Map([['u2', 'Operador 211']])

const item = (codigo: string, aprovado: number, extra: Partial<ItemSolicitacao> = {}): ItemSolicitacao => ({
  materialId: `m${codigo}`,
  material: `Material ${codigo}`,
  codigo,
  unidade: 'PC',
  solicitado: aprovado,
  disponivel: 100,
  consumo90: 0,
  saldoBase: 0,
  decisao: 'Aprovado',
  aprovado,
  separadoPara: [],
  ...extra,
})
const sol = (numero: string, base: Solicitacao['base'], situacao: Solicitacao['situacao'], itens: ItemSolicitacao[]): Solicitacao => ({ id: numero, numero, base, situacao, aberta: '19/10/2026', itens })

describe('separação no 211', () => {
  it('soma por material o que está aprovado para cada base, sem as que ainda aguardam ou já saíram', () => {
    const lista = consolidarSeparacao([
      sol('SOL-1', 'RSP', 'aprovada', [item('100', 30), item('200', 0)]),
      sol('SOL-2', 'MNT', 'aprovada', [item('100', 10)]),
      sol('SOL-3', 'MNT', 'aguardando', [item('100', 99)]),
      sol('SOL-4', 'RSP', 'enviada', [item('100', 99)]),
    ])
    expect(lista).toEqual([
      {
        codigo: '100',
        material: 'Material 100',
        unidade: 'PC',
        total: 40,
        bases: [
          { base: 'RSP', numero: 'SOL-1', qtd: 30 },
          { base: 'MNT', numero: 'SOL-2', qtd: 10 },
        ],
      },
    ])
  })
})

describe('estoque por local, lado a lado', () => {
  it('cada material com o saldo de cada local; local sem o material fica sem valor', () => {
    const linha = (codigo: string, saldo: number) => ({ material: `Material ${codigo}`, codigo, unidade: 'PC', saldo, minimo: 0 })
    const m = matrizEstoque({ '211': [linha('100', 50), linha('200', 5)], RSP: [linha('100', 3)] }, ['211', 'RSP'])
    expect(m).toEqual([
      { codigo: '100', material: 'Material 100', unidade: 'PC', saldos: { '211': 50, RSP: 3 }, total: 53 },
      { codigo: '200', material: 'Material 200', unidade: 'PC', saldos: { '211': 5 }, total: 5 },
    ])
  })
})

describe('foto do material despachado', () => {
  it('aceita imagem e recusa PDF e arquivo grande', () => {
    expect(validarFoto({ name: 'a.jpg', type: 'image/jpeg', size: 1000 })).toEqual({ extensao: 'jpg', tipo: 'image/jpeg' })
    expect(validarFoto({ name: 'a.pdf', type: 'application/pdf', size: 1000 })).toHaveProperty('erro', expect.stringContaining('é PDF'))
    expect(validarFoto({ name: 'a.txt', type: 'text/plain', size: 1000 })).toHaveProperty('erro', expect.stringContaining('não é foto'))
    expect(validarFoto({ name: 'a.png', type: 'image/png', size: 11 * 1024 * 1024 })).toHaveProperty('erro', expect.stringContaining('10 MB'))
  })

  it('o despacho traz as fotos na ordem em que foram tiradas, com quem tirou', () => {
    const r: RemessaLinha = {
      id: 'r1',
      numero: 1,
      codigo: 'DSP-2026-00001',
      status: 'em_transito',
      destino_id: 'id-RSP',
      enviado_em: '2026-10-19T08:00:00',
      enviado_por: 'u2',
      data_recebimento: null,
      conferido_por_nome: null,
      recebido_registrado_em: null,
      veiculo: null,
      observacao: null,
      pedidos: null,
      remessa_itens: [],
      guias_assinadas: [],
      remessa_fotos: [
        { caminho: 'r1/b.jpg', enviada_em: '2026-10-19T08:05:00', enviada_por: 'u2' },
        { caminho: 'r1/a.jpg', enviada_em: '2026-10-19T08:01:00', enviada_por: 'u9' },
      ],
    }
    const [d] = montarDespachos([r], codigoDe, nomes)
    expect(d.fotos?.map((f) => [f.caminho, f.enviadaPor])).toEqual([
      ['r1/a.jpg', '—'],
      ['r1/b.jpg', 'Operador 211'],
    ])
  })
})

describe('reserva arquivada', () => {
  it('guarda quando, quem e o motivo, e deixa de alertar', () => {
    const [r] = montarReservas(
      [
        {
          id: 'res1',
          numero: '4500123',
          data_reserva: '2026-01-01',
          importada_em: '2026-01-01T10:00:00Z',
          atualizada_em: '2026-01-01T10:00:00Z',
          reserva_itens: [{ qtd_autorizada: 10, qtd_retirada: 0, materiais: { codigo_sap: '1', descricao: 'X', unidade: 'PC' } }],
          arquivada_em: '2026-10-19T10:00:00Z',
          arquivada_por: 'u2',
          motivo_arquivamento: 'Reserva retirada do GDIS',
        },
      ],
      new Date('2026-10-19T12:00:00'),
      nomes,
    )
    expect(r.id).toBe('res1')
    expect(r.arquivada).toMatchObject({ por: 'Operador 211', motivo: 'Reserva retirada do GDIS' })
    expect(r.alerta).toBe(false)
  })
})

describe('log de eventos', () => {
  const linha = {
    id: 7,
    ocorrido_em: '2026-10-19T13:00:00Z',
    ator_nome: 'Gil',
    acao: 'retirada.registrada',
    entidade: 'retirada',
    codigo: 'DSP-2026-00007',
    almox_id: 'id-211',
    destino_id: null,
    resumo: 'Retirada DSP-2026-00007 em 211: Ana (mat. 52210), equipe MNT-01, 2 materiais',
    detalhes: {
      equipe: 'MNT-01',
      matricula: '52210',
      retirado_por: 'Ana',
      itens: [
        { codigo: '100', descricao: 'CONECTOR; PERFURANTE', unidade: 'PC', qtd: 4 },
        { codigo: '200', descricao: 'FITA', unidade: 'RL', qtd: 1.5 },
      ],
    },
  }

  it('lê os itens dos detalhes e o código do local', () => {
    const [e] = montarEventos([linha], codigoDe)
    expect(e.local).toBe('211')
    expect(e.destino).toBeUndefined()
    expect(e.itens).toEqual([
      expect.objectContaining({ codigo: '100', qtd: 4, aprovado: undefined }),
      expect.objectContaining({ codigo: '200', qtd: 1.5 }),
    ])
  })

  it('evento sem itens ou com detalhes estranhos não quebra', () => {
    const [e] = montarEventos([{ ...linha, detalhes: null }], codigoDe)
    expect(e.itens).toEqual([])
    expect(e.detalhes).toEqual({})
  })

  it('planilha: uma linha por item, com equipe e matrícula, e texto com ponto e vírgula entre aspas', () => {
    const csv = eventosEmCsv(montarEventos([linha], codigoDe)).split('\r\n')
    expect(csv).toHaveLength(3)
    expect(csv[0].split(';')).toContain('Matrícula')
    expect(csv[1]).toContain(';Retirada;DSP-2026-00007;211;;MNT-01;52210;Ana;100;"CONECTOR; PERFURANTE";4;PC;')
    expect(csv[2]).toContain(';200;FITA;1,5;RL;')
  })

  it('rótulo e tom de cada tipo de evento', () => {
    expect(rotuloAcao('solicitacao.aprovada')).toBe('Aprovada e separada')
    expect(rotuloAcao('algo.novo')).toBe('algo.novo')
    expect(tomDoEvento('solicitacao.cancelada')).toBe('alerta')
    expect(tomDoEvento('divergencia.tratada')).toBe('ok')
    expect(tomDoEvento('despacho.criado')).toBe('transito')
    expect(tomDoEvento('inventario.aberto')).toBe('neutro')
  })
})
