import { describe, expect, it } from 'vitest'
import {
  basesComAlerta,
  comSeriais,
  montarAplicados,
  decisaoDe,
  guiaMaisRecente,
  lerVeiculo,
  montarColaboradores,
  montarConsumos,
  montarContagens,
  montarDespachos,
  montarDivergencias,
  montarEquipes,
  montarEstoques,
  montarGrupos,
  montarReservas,
  montarRetiradas,
  montarSolicitacoes,
  type CodigoPorId,
  type ColaboradorLinha,
  type EquipeLinha,
  type GrupoLinha,
  type PedidoLinha,
  type RemessaLinha,
  type SaidaLinha,
} from './dados'
import { BASES } from './modelo'

// Ids dos almoxarifados como vêm do banco: "id-<código>".
const codigoDe: CodigoPorId = new Map(['211', '3256', ...BASES.map((b) => b.codigo)].map((c) => [`id-${c}`, c]))
const locais = (...codigos: string[]) => codigos.map((c) => ({ almox_id: `id-${c}` }))
const nomes = new Map([
  ['u1', 'Gestora'],
  ['u2', 'Operador 211'],
])
const material = (codigo: string, descricao = `Material ${codigo}`, unidade = 'PC') => ({ codigo_sap: codigo, descricao, unidade })

const GRUPOS: GrupoLinha[] = [
  { id: 'g-elton', nome: 'Elton', tipo_equipe: 'multifuncional', ativo: true, grupo_locais: locais('211', 'SEF', 'SMS', 'SJE') },
  { id: 'g-pedro', nome: 'Pedro', tipo_equipe: 'multifuncional', ativo: true, grupo_locais: locais('211', 'ITN', 'TRM') },
  { id: 'g-kesia', nome: 'Kesia', tipo_equipe: 'moto', ativo: true, grupo_locais: locais('211', ...BASES.map((b) => b.codigo)) },
  { id: 'g-velho', nome: 'Inativo', tipo_equipe: 'multifuncional', ativo: false, grupo_locais: locais('RSP') },
]

describe('grupos do mapa', () => {
  it('um grupo por supervisor, com as bases na ordem do mapa; o 211 e o grupo da moto ficam de fora', () => {
    const g = montarGrupos(GRUPOS, codigoDe)
    expect(g.slice(0, 2)).toEqual([
      { id: 'g-pedro', rotulo: 'Pedro', bases: ['ITN', 'TRM'] },
      { id: 'g-elton', rotulo: 'Elton', bases: ['SMS', 'SJE', 'SEF'] },
    ])
  })
  it('base sem grupo ativo vai para "Sem grupo", para o mapa mostrar todas', () => {
    const g = montarGrupos(GRUPOS, codigoDe)
    expect(g.at(-1)).toEqual({ id: 'sem-grupo', rotulo: 'Sem grupo', bases: ['RSP', 'AIM', 'CPN', 'MNT', 'ITB', 'CRC'] })
    expect(g.flatMap((x) => x.bases).toSorted()).toEqual(BASES.map((b) => b.codigo).toSorted())
  })
  it('banco sem grupos: todas as bases em "Sem grupo"', () => {
    expect(montarGrupos([], codigoDe)).toEqual([{ id: 'sem-grupo', rotulo: 'Sem grupo', bases: BASES.map((b) => b.codigo) }])
  })
})

describe('estoque e consumo', () => {
  it('saldo por local; saldo zero e o 3256 ficam de fora', () => {
    const e = montarEstoques([
      { almox_codigo: '211', material_id: 'm1', codigo_sap: '100', descricao: 'Fita', unidade: 'RL', saldo: 12 },
      { almox_codigo: '211', material_id: 'm2', codigo_sap: '200', descricao: 'Cabo', unidade: 'M', saldo: 0 },
      { almox_codigo: 'RSP', material_id: 'm1', codigo_sap: '100', descricao: 'Fita', unidade: 'RL', saldo: 3 },
      { almox_codigo: '3256', material_id: 'm1', codigo_sap: '100', descricao: 'Fita', unidade: 'RL', saldo: 50 },
    ])
    expect(e['211']).toEqual([{ materialId: 'm1', material: 'Fita', codigo: '100', unidade: 'RL', saldo: 12, minimo: 0 }])
    expect(e.RSP?.[0].saldo).toBe(3)
    expect(Object.keys(e).toSorted()).toEqual(['211', 'RSP'])
  })
  it('consumo soma por local e material', () => {
    const c = montarConsumos([
      { almox_codigo: 'RSP', codigo_sap: '100', quantidade: 4 },
      { almox_codigo: 'RSP', codigo_sap: '100', quantidade: 6 },
      { almox_codigo: '211', codigo_sap: '200', quantidade: 1 },
    ])
    expect(c).toEqual({ RSP: { '100': 10 }, '211': { '200': 1 } })
  })
})

const pedido = (extra: Partial<PedidoLinha> = {}): PedidoLinha => ({
  id: 'p1',
  numero: 12,
  codigo: 'SOL-2026-00012',
  status: 'solicitado',
  solicitante_id: 'id-RSP',
  criado_em: '2026-10-18T10:00:00',
  solicitado_em: '2026-10-18T10:30:00',
  observacao: null,
  pedido_itens: [
    { material_id: 'm1', qtd_solicitada: 10, qtd_aprovada: null, motivo_corte: null, materiais: material('100', 'Fita') },
    { material_id: 'm2', qtd_solicitada: 5, qtd_aprovada: null, motivo_corte: null, materiais: material('200', 'Cabo') },
  ],
  remessas: null,
  ...extra,
})

describe('solicitações das bases', () => {
  const disponivel = new Map([['100', 4]])
  const estoques = { RSP: [{ material: 'Fita', codigo: '100', unidade: 'PC', saldo: 2, minimo: 0 }] }
  const consumos = { RSP: { '100': 30 } }

  it('na fila, sugere aprovar até o disponível do 211; sem disponível, sem saldo', () => {
    const [s] = montarSolicitacoes([pedido()], codigoDe, disponivel, estoques, consumos)
    expect(s).toMatchObject({ id: 'p1', numero: 'SOL-2026-00012', base: 'RSP', situacao: 'aguardando', aberta: '18/10/2026 10:30' })
    expect(s.itens.map((i) => [i.codigo, i.solicitado, i.disponivel, i.aprovado, i.decisao, i.saldoBase, i.consumo90])).toEqual([
      ['200', 5, 0, 0, 'Sem saldo', 0, 0],
      ['100', 10, 4, 4, 'Reduzido', 2, 30],
    ])
  })
  it('aprovada vale o aprovado; despachada traz o número do despacho', () => {
    const aprovada = pedido({ status: 'aprovado', pedido_itens: [{ material_id: 'm1', qtd_solicitada: 10, qtd_aprovada: 10, motivo_corte: null, materiais: material('100', 'Fita') }] })
    const enviada = pedido({ id: 'p2', numero: 13, codigo: 'SOL-2026-00013', status: 'em_transito', remessas: { numero: 7, codigo: 'DSP-2026-00007' } })
    const [e, a] = montarSolicitacoes([aprovada, enviada], codigoDe, disponivel, estoques, consumos)
    expect(a.situacao).toBe('aprovada')
    expect(a.itens[0]).toMatchObject({ aprovado: 10, decisao: 'Aprovado' })
    expect(e).toMatchObject({ situacao: 'enviada', despacho: 'DSP-2026-00007' })
  })
  it('documento de antes da numeração nova cai no número antigo', () => {
    const [s] = montarSolicitacoes([pedido({ codigo: null, remessas: { numero: 7, codigo: null } })], codigoDe, disponivel, estoques, consumos)
    expect(s.numero).toBe('PED-000012')
    expect(s.despacho).toBe('REM-000007')
  })
  it('mostra para quais outras bases o material está separado', () => {
    const separados = [
      { codigo_sap: '100', pedido_id: 'p9', pedido_codigo: 'SOL-2026-00009', base_codigo: 'AIM', qtd: 6 },
      { codigo_sap: '100', pedido_id: 'p1', pedido_codigo: 'SOL-2026-00012', base_codigo: 'RSP', qtd: 4 },
    ]
    const [s] = montarSolicitacoes([pedido()], codigoDe, disponivel, estoques, consumos, separados)
    expect(s.itens.find((i) => i.codigo === '100')?.separadoPara).toEqual([{ base: 'AIM', solicitacao: 'SOL-2026-00009', qtd: 6 }])
    expect(s.itens.find((i) => i.codigo === '200')?.separadoPara).toEqual([])
  })
  it('rascunho, cancelado e pedido que não é de base ficam de fora', () => {
    const lista = montarSolicitacoes([pedido({ status: 'rascunho' }), pedido({ status: 'cancelado' }), pedido({ solicitante_id: 'id-211' })], codigoDe, disponivel, estoques, consumos)
    expect(lista).toEqual([])
  })
  it('decisão pela quantidade escolhida', () => {
    expect(decisaoDe({ solicitado: 10, disponivel: 10 }, 10)).toBe('Aprovado')
    expect(decisaoDe({ solicitado: 10, disponivel: 10 }, 3)).toBe('Reduzido')
    expect(decisaoDe({ solicitado: 10, disponivel: 0 }, 0)).toBe('Sem saldo')
    expect(decisaoDe({ solicitado: 10, disponivel: 8 }, 0)).toBe('Cancelado')
  })
})

const guia = (anexado_em: string, caminho = `saida/x/${anexado_em}.pdf`) => ({ caminho, formato: 'pdf', anexado_em, anexado_por: 'u1' })

describe('despachos do 211', () => {
  const remessa = (extra: Partial<RemessaLinha> = {}): RemessaLinha => ({
    id: 'r1',
    numero: 31,
    codigo: 'DSP-2026-00031',
    status: 'em_transito',
    destino_id: 'id-SMS',
    enviado_em: '2026-10-18T08:00:00',
    enviado_por: 'u2',
    data_recebimento: null,
    conferido_por_nome: null,
    recebido_registrado_em: null,
    veiculo: 'QXP4E21',
    observacao: null,
    pedidos: { numero: 12, codigo: 'SOL-2026-00012' },
    remessa_itens: [{ material_id: 'm1', qtd_enviada: 4, qtd_recebida: null, materiais: material('100', 'Fita') }],
    guias_assinadas: [],
    ...extra,
  })
  it('em trânsito: caminhão no mapa, com DSP-, solicitação, veículo e quem enviou', () => {
    const [d] = montarDespachos([remessa()], codigoDe, nomes)
    expect(d).toMatchObject({ numero: 'DSP-2026-00031', base: 'SMS', solicitacao: 'SOL-2026-00012', situacao: 'Em trânsito', ativo: true, alerta: false, conferido: 0, enviadoPor: 'Operador 211', veiculo: 'QXP4E21' })
    expect(d.itens[0]).toMatchObject({ materialId: 'm1', codigo: '100', qtd: 4, recebido: undefined })
  })
  it('recebido com divergência: alerta e quem conferiu', () => {
    const [d] = montarDespachos(
      [remessa({ status: 'com_divergencia', data_recebimento: '2026-10-18', conferido_por_nome: 'Fulano', recebido_registrado_em: '2026-10-18T15:00:00', remessa_itens: [{ material_id: 'm1', qtd_enviada: 4, qtd_recebida: 3, materiais: material('100') }] })],
      codigoDe,
      nomes,
    )
    expect(d).toMatchObject({ alerta: true, ativo: true, conferido: 100, recebidoPor: 'Fulano', recebidoEm: '18/10/2026 15:00' })
    expect(d.itens[0].recebido).toBe(3)
  })
  it('despacho que não vai para base fica de fora; sem pedido, sem solicitação; guia anexada vem junto', () => {
    expect(montarDespachos([remessa({ destino_id: 'id-3256' })], codigoDe, nomes)).toEqual([])
    const [d] = montarDespachos([remessa({ pedidos: null, status: 'encerrada', guias_assinadas: [guia('2026-10-18T10:00:00', 'remessa/r1/a.jpg')] })], codigoDe, nomes)
    expect(d).toMatchObject({ solicitacao: '', ativo: false, situacao: 'Recebido' })
    expect(d.guiaAssinada).toMatchObject({ caminho: 'remessa/r1/a.jpg' })
  })
  it('veículo antigo, de antes da coluna própria, sai da observação', () => {
    expect(montarDespachos([remessa({ veiculo: null, observacao: 'Veículo: abc1d23 · cedo' })], codigoDe, nomes)[0].veiculo).toBe('ABC1D23')
    expect(lerVeiculo('sem placa')).toBe('')
    expect(lerVeiculo(null)).toBe('')
  })
})

describe('retiradas', () => {
  const saida = (extra: Partial<SaidaLinha> = {}): SaidaLinha => ({
    id: 's1',
    numero: 5,
    codigo: 'DSP-2026-00040',
    almox_id: 'id-211',
    registrado_em: '2026-10-18T09:15:00',
    registrado_por: 'u2',
    equipe_id: 'e1',
    retirado_por_nome: 'Pessoa A',
    retirado_por_matricula: '52210',
    observacao: null,
    saida_itens: [{ material_id: 'm1', quantidade: 2, materiais: material('100', 'Fita') }],
    guias_assinadas: [],
    cancelado_em: null,
    cancelado_por: null,
    motivo_cancelamento: null,
    ...extra,
  })
  it('número DSP-, local, equipe, matrícula e quem atendeu', () => {
    const [r] = montarRetiradas([saida()], codigoDe, nomes)
    expect(r).toMatchObject({ numero: 'DSP-2026-00040', local: '211', equipe: 'e1', retiradoPor: '52210', retiradoPorNome: 'Pessoa A', atendidoPor: 'Operador 211', data: '18/10/2026 09:15' })
    expect(r.guiaAssinada).toBeUndefined()
  })
  it('retirada antiga: matrícula junto do nome e número SAI-', () => {
    const [r] = montarRetiradas([saida({ codigo: null, retirado_por_matricula: null, retirado_por_nome: 'Pessoa B · mat. 49301' })], codigoDe, nomes)
    expect(r).toMatchObject({ numero: 'SAI-000005', retiradoPor: '49301', retiradoPorNome: 'Pessoa B' })
  })
  it('a guia que vale é a última anexada', () => {
    const [r] = montarRetiradas([saida({ guias_assinadas: [guia('2026-10-18T10:00:00'), guia('2026-10-18T11:00:00')] })], codigoDe, nomes)
    expect(r.guiaAssinada).toMatchObject({ formato: 'pdf', anexadoPor: 'Gestora', anexadoEm: '18/10/2026 11:00', caminho: 'saida/x/2026-10-18T11:00:00.pdf' })
  })
  it('saída sem equipe não é retirada', () => {
    expect(montarRetiradas([saida({ equipe_id: null })], codigoDe, nomes)).toEqual([])
  })
  it('sem guia, nada de anexo', () => {
    expect(guiaMaisRecente([], nomes)).toBeUndefined()
  })
})

describe('equipes e colaboradores', () => {
  const equipes: EquipeLinha[] = [
    { id: 'e1', nome: 'MOTO 01', frota: 'RTA2B09', grupo_id: 'g-kesia', origem_id: 'id-211', equipe_locais: locais('211', 'ITN', 'SMS') },
    { id: 'e2', nome: 'GV ELTON 1', frota: null, grupo_id: 'g-elton', origem_id: null, equipe_locais: locais('211', 'SMS') },
  ]
  const colaboradores: ColaboradorLinha[] = [
    { id: 'c1', nome: 'Pessoa A', matricula: '52210', matricula_cemig: null, equipe_id: 'e1', ativo: true },
    { id: 'c2', nome: 'Pessoa B', matricula: '49301', matricula_cemig: null, equipe_id: 'e2', ativo: true },
    { id: 'c3', nome: 'Sem matrícula', matricula: null, matricula_cemig: null, equipe_id: 'e2', ativo: true },
    { id: 'c4', nome: 'Inativa', matricula: '11111', matricula_cemig: null, equipe_id: null, ativo: false },
    { id: 'c5', nome: 'Sem equipe', matricula: '22222', matricula_cemig: null, equipe_id: null, ativo: true },
  ]
  it('equipe: código, tipo pelo grupo, supervisor, integrantes, bases liberadas, placa e origem', () => {
    const [g, m] = montarEquipes(equipes, GRUPOS, colaboradores, codigoDe)
    expect(m).toEqual({ id: 'e1', codigo: 'MOTO 01', tipo: 'Moto', supervisor: 'Kesia', integrantes: ['52210'], bases: ['ITN', 'SMS'], placa: 'RTA2B09', origem: '211' })
    expect(g).toMatchObject({ codigo: 'GV ELTON 1', tipo: 'Moto/Multifuncional', supervisor: 'Elton', integrantes: ['49301'], placa: '', origem: null })
  })
  it('colaborador ativo com matrícula; supervisão pelo grupo da equipe', () => {
    expect(montarColaboradores(colaboradores, equipes, GRUPOS)).toEqual([
      { matricula: '52210', nome: 'Pessoa A', supervisor: 'Kesia' },
      { matricula: '49301', nome: 'Pessoa B', supervisor: 'Elton' },
      { matricula: '22222', nome: 'Sem equipe', supervisor: '—' },
    ])
  })
})

describe('divergências', () => {
  it('falta e sobra com a quantidade em aberto e o número do despacho, as mais antigas primeiro', () => {
    const lista = montarDivergencias([
      { remessa_item_id: 'i1', remessa_numero: 31, remessa_codigo: 'DSP-2026-00031', destino_codigo: 'SMS', descricao: 'Fita', unidade: 'RL', motivo_divergencia: 'falta', diferenca: 2, qtd_em_aberto: 2, dias_em_aberto: 1 },
      { remessa_item_id: 'i2', remessa_numero: 32, remessa_codigo: null, destino_codigo: 'RSP', descricao: 'Cabo', unidade: 'M', motivo_divergencia: 'sobra', diferenca: -5, qtd_em_aberto: 5, dias_em_aberto: 4 },
      { remessa_item_id: null, remessa_numero: null, remessa_codigo: null, destino_codigo: null, descricao: null, unidade: null, motivo_divergencia: null, diferenca: null, qtd_em_aberto: null, dias_em_aberto: null },
    ])
    expect(lista).toEqual([
      { id: 'i2', despacho: 'REM-000032', base: 'RSP', material: 'Cabo', motivo: 'Sobra', qtd: '+5 M', dias: 4 },
      { id: 'i1', despacho: 'DSP-2026-00031', base: 'SMS', material: 'Fita', motivo: 'Falta', qtd: '−2 RL', dias: 1 },
    ])
    expect(basesComAlerta(lista)).toEqual(['RSP', 'SMS'])
  })
})

describe('reservas CEMIG', () => {
  const hoje = new Date('2026-10-19T12:00:00')
  it('saldo a retirar por item; dias desde a data da reserva; antiga com saldo fica em alerta', () => {
    const [antiga, nova] = montarReservas(
      [
        { numero: 'R2', data_reserva: '2026-10-10', importada_em: '2026-10-18T10:00:00Z', atualizada_em: '2026-10-18T10:00:00Z', reserva_itens: [{ qtd_autorizada: 5, qtd_retirada: 5, materiais: material('200', 'Cabo') }] },
        { numero: 'R1', data_reserva: '2026-09-01', importada_em: '2026-10-18T10:00:00Z', atualizada_em: '2026-10-18T10:00:00Z', reserva_itens: [{ qtd_autorizada: 100, qtd_retirada: 40, materiais: material('100', 'Fita') }] },
      ],
      hoje,
    )
    expect(antiga).toMatchObject({ numero: 'R1', dias: 48, alerta: true, aberta: '01/09/2026' })
    expect(antiga.itens[0]).toEqual({ material: 'Fita', codigo: '100', unidade: 'PC', autorizado: 100, retirado: 40 })
    expect(nova).toMatchObject({ numero: 'R2', dias: 9, alerta: false })
  })
  it('reserva toda retirada não alerta, mesmo antiga', () => {
    const [r] = montarReservas([{ numero: 'R3', data_reserva: '2026-01-01', importada_em: '2026-10-18T10:00:00Z', atualizada_em: '2026-10-18T10:00:00Z', reserva_itens: [{ qtd_autorizada: 1, qtd_retirada: 1, materiais: material('1') }] }], hoje)
    expect(r.alerta).toBe(false)
  })
})

describe('contagens de inventário', () => {
  it('só as em andamento, por local, com o que já foi contado', () => {
    const lista = montarContagens(
      [
        { id: 'c1', codigo: 'INV-2026-00001', almox_id: 'id-MNT', status: 'enviada', aberta_em: '2026-10-18T08:00:00', observacao: null, motivo_devolucao: null, contagem_itens: [{ material_id: 'm1', qtd_contada: 7, materiais: material('100', 'Fita') }] },
        { id: 'c2', codigo: 'INV-2026-00002', almox_id: 'id-RSP', status: 'aprovada', aberta_em: '2026-10-18T08:00:00', observacao: null, motivo_devolucao: null, contagem_itens: [] },
      ],
      codigoDe,
    )
    expect(lista).toEqual([
      { id: 'c1', codigo: 'INV-2026-00001', local: 'MNT', situacao: 'enviada', aberta: '18/10/2026 08:00', observacao: undefined, motivoDevolucao: undefined, itens: [{ materialId: 'm1', material: 'Fita', codigo: '100', unidade: 'PC', qtd: 7 }] },
    ])
  })
})

describe('seriais e aplicado', () => {
  it('põe os seriais no item certo de cada documento', () => {
    const docs = [
      { id: 'r1', itens: [{ materialId: 'm1', qtd: 2 }, { materialId: 'm2', qtd: 1 }] },
      { id: 'r2', itens: [{ materialId: 'm1', qtd: 1 }] },
    ]
    const r = comSeriais(docs, [
      { serial: 'B2', material_id: 'm1', saida_id: 'r1', remessa_id: null },
      { serial: 'A1', material_id: 'm1', saida_id: 'r1', remessa_id: null },
      { serial: 'Z9', material_id: 'm1', saida_id: null, remessa_id: 'r2' },
    ], 'saida_id')
    expect(r[0].itens[0]).toEqual({ materialId: 'm1', qtd: 2, seriais: ['A1', 'B2'] })
    expect(r[0].itens[1]).toEqual({ materialId: 'm2', qtd: 1 })
    expect(r[1]).toBe(docs[1])
  })
  it('aplicado vem com a data no formato da tela', () => {
    expect(montarAplicados([{ equipe_id: 'e1', quantidade: 3, data_servico: '2026-10-20', origem: 'gdis', materiais: { codigo_sap: '7801', descricao: 'Parafuso', unidade: 'PC' } }])).toEqual([
      { equipe: 'e1', codigo: '7801', material: 'Parafuso', unidade: 'PC', qtd: 3, data: '20/10/2026', origem: 'gdis' },
    ])
  })
})
