import { describe, expect, it } from 'vitest'
import {
  aCaminho,
  atendimento,
  BASES,
  basesPadrao,
  capacidade,
  coberturaDasBases,
  colaborador,
  contaDoCarro,
  filaDoCargo,
  retiradasPorDia,
  dataHora,
  diaDe,
  entregasPorDia,
  porDia,
  documento,
  emCaixas,
  equipeDe,
  equipesDaOrigem,
  estoqueDaEquipe,
  estoqueDoCarro,
  KIT_VAZIO,
  lerCodigo,
  lerRetirou,
  materiaisDoLocal,
  minimosDaEquipe,
  naFila,
  nivelDaEquipe,
  nivelDasEquipes,
  nivelDoItem,
  nivelDoLocal,
  podeRetirar,
  RECURSOS,
  retiradaPendente,
  retiradasDaMatricula,
  saldoReserva,
  textoRetirou,
  validarAnexo,
  validarEquipe,
  type Caixas,
  type Colaborador,
  type Despacho,
  type Equipe,
  type Grupo,
  type LinhaEstoque,
  type MinimoCarro,
  type Retirada,
  type Solicitacao,
} from './modelo'

// Dados de teste: só existem aqui. A tela começa vazia e passa a ler do banco.
const serie = (prefixo: string, inicio: number, n: number) => Array.from({ length: n }, (_, i) => `${prefixo}${String(inicio + i).padStart(6, '0')}`)
const CAIXAS: Caixas = {
  'CX-0418': { codigo: '10052311', seriais: serie('MF26', 418001, 16) },
  'CX-0419': { codigo: '10052311', seriais: serie('MF26', 419001, 16) },
  'CX-0420': { codigo: '10052311', seriais: serie('MF26', 420001, 12) },
  'CX-0422': { codigo: '10052311', seriais: serie('MF26', 422001, 9) },
}
const PESSOAS: Colaborador[] = [
  { matricula: '52210', nome: 'Pessoa A', supervisor: 'Pedro' },
  { matricula: '49301', nome: 'Pessoa B', supervisor: 'Victor' },
  { matricula: '49422', nome: 'Pessoa C', supervisor: 'Victor' },
  { matricula: '53004', nome: 'Pessoa D', supervisor: 'Pedro' },
  { matricula: '55377', nome: 'Pessoa E', supervisor: 'Pedro' },
]
const GRUPOS: Grupo[] = [
  { id: 'g1', rotulo: 'Pedro', bases: ['ITN', 'TRM'] },
  { id: 'g2', rotulo: 'Vinícius', bases: ['RSP', 'AIM', 'CPN'] },
  { id: 'g3', rotulo: 'Victor', bases: ['MNT', 'ITB', 'CRC'] },
  { id: 'g4', rotulo: 'Elton', bases: ['SMS', 'SJE', 'SEF'] },
]
const SUPERVISORES = GRUPOS.map((g) => g.rotulo)
const EQ: Equipe[] = [
  { id: 'e1', codigo: 'MOTO 01', tipo: 'Moto', supervisor: 'Pedro', integrantes: ['52210'], bases: basesPadrao('Moto', 'Pedro', GRUPOS), placa: 'RTA2B09', origem: '211' },
  { id: 'e3', codigo: 'MULT 01', tipo: 'Moto/Multifuncional', supervisor: 'Victor', integrantes: ['49301', '49422'], bases: basesPadrao('Moto/Multifuncional', 'Victor', GRUPOS), placa: 'PUV7C33', origem: 'MNT' },
  { id: 'e6', codigo: 'MULT 04', tipo: 'Moto/Multifuncional', supervisor: 'Pedro', integrantes: ['53004'], bases: basesPadrao('Moto/Multifuncional', 'Pedro', GRUPOS), placa: 'SCD3A17', origem: 'ITN' },
]
const ret = (id: string, numero: string, equipe: string, retiradoPor: string, data: string, itens: Retirada['itens'], comTermo = false): Retirada => ({
  id, numero, equipe, local: '211', retiradoPor, atendidoPor: 'Atendente', data, itens,
  guiaAssinada: comTermo ? { arquivo: 'termo.pdf', formato: 'pdf', anexadoEm: data, anexadoPor: 'Atendente' } : undefined,
})
const RET: Retirada[] = [
  ret('r1', 'DSP-2026-00010', 'e1', '52210', '13/10/2026 14:05', [{ material: 'Fita', codigo: '10030117', unidade: 'rl', qtd: 2 }]),
  ret('r2', 'DSP-2026-00009', 'e3', '49301', '13/10/2026 09:40', [
    { material: 'Lacre', codigo: '10018832', unidade: 'un', qtd: 24 },
    { material: 'Medidor', codigo: '10052311', unidade: 'un', qtd: 12, seriais: CAIXAS['CX-0420'].seriais },
  ]),
  ret('r4', 'DSP-2026-00007', 'e1', '52210', '11/10/2026 10:22', [{ material: 'Fita', codigo: '10030117', unidade: 'rl', qtd: 1 }], true),
]
const SOL: Solicitacao = {
  id: 's1', numero: 'SOL-0001', base: 'RSP', situacao: 'aguardando', aberta: '13/10/2026 07:52',
  itens: [
    { materialId: 'm1', material: 'Cabo', codigo: '10061204', unidade: 'm', solicitado: 120, disponivel: 84, consumo90: 310, saldoBase: 22, decisao: 'Reduzido', aprovado: 84, separadoPara: [] },
    { materialId: 'm2', material: 'Conector', codigo: '10044870', unidade: 'pç', solicitado: 40, disponivel: 200, consumo90: 90, saldoBase: 5, decisao: 'Aprovado', aprovado: 40, separadoPara: [] },
    { materialId: 'm3', material: 'Haste', codigo: '10027745', unidade: 'pç', solicitado: 5, disponivel: 0, consumo90: 8, saldoBase: 1, decisao: 'Sem saldo', aprovado: 0, separadoPara: [] },
  ],
}

describe('recursos ligados ao banco', () => {
  it('tudo tem banco, menos o leitor de seriais de medidor', () => {
    expect(RECURSOS).toEqual({ reservas: true, seriais: false, kitMinimo: true, cadastroEquipe: true, despachoAvulso: true })
  })
  it('kit mínimo vazio e sem caixas de medidor: nada é inventado', () => {
    expect(KIT_VAZIO).toEqual({ Moto: [], 'Moto/Multifuncional': [] })
    expect(lerCodigo('CX-0420').tipo).toBe('desconhecido')
  })
})


const linha = (saldo: number, minimo: number): LinhaEstoque => ({ material: 'Fita', codigo: '1', unidade: 'rl', saldo, minimo })

describe('nível do estoque em relação ao mínimo', () => {
  it('abaixo do mínimo é vermelho', () => {
    expect(nivelDoItem(linha(19, 20))).toBe('abaixo')
  })
  it('no mínimo e até 20% acima é amarelo', () => {
    expect(nivelDoItem(linha(20, 20))).toBe('proximo')
    expect(nivelDoItem(linha(24, 20))).toBe('proximo')
  })
  it('mais de 20% acima é normal', () => {
    expect(nivelDoItem(linha(25, 20))).toBe('ok')
  })
  it('o local fica com o pior nível entre os materiais', () => {
    expect(nivelDoLocal([linha(100, 20), linha(22, 20)])).toBe('proximo')
    expect(nivelDoLocal([linha(100, 20), linha(22, 20), linha(5, 20)])).toBe('abaixo')
    expect(nivelDoLocal([linha(100, 20)])).toBe('ok')
  })
  it('local sem material lançado não tem nível', () => {
    expect(nivelDoLocal([])).toBe('sem')
  })
  it('sem mínimo cadastrado o material não pinta o local, nem com saldo zero', () => {
    expect(nivelDoItem(linha(0, 0))).toBe('ok')
    expect(nivelDoLocal([linha(5, 0), linha(0, 0)])).toBe('ok')
  })
})

const min = (codigo: string, material: string, minimo: number, unidade = 'un'): MinimoCarro => ({ codigo, material, unidade, minimo })
const KIT: Record<Equipe['tipo'], MinimoCarro[]> = {
  Moto: [min('10030117', 'Fita', 2, 'rl')],
  'Moto/Multifuncional': [min('10018832', 'Lacre', 20), min('10052311', 'Medidor', 5), min('10061204', 'Cabo', 30, 'm')],
}
const comAjuste = (id: string, ajustes: MinimoCarro[]) => ({ ...EQ.find((e) => e.id === id)!, ajustesMinimo: ajustes })

describe('mínimo do carro da equipe', () => {
  it('a equipe herda o kit do tipo', () => {
    expect(minimosDaEquipe(EQ[0], KIT)).toEqual(KIT.Moto)
    expect(minimosDaEquipe(EQ[1], KIT).map((m) => m.codigo)).toEqual(['10018832', '10052311', '10061204'])
  })
  it('ajuste da equipe muda o mínimo, inclui material e, com zero, tira do kit', () => {
    const e = comAjuste('e3', [min('10018832', 'Lacre', 40), min('10061204', 'Cabo', 0, 'm'), min('10044870', 'Conector', 4)])
    expect(minimosDaEquipe(e, KIT).map((m) => [m.codigo, m.minimo])).toEqual([
      ['10018832', 40],
      ['10052311', 5],
      ['10044870', 4],
    ])
  })
  it('material do kit que a equipe não tem entra com saldo zero', () => {
    const cabo = estoqueDaEquipe(EQ[1], RET, KIT).find((l) => l.codigo === '10061204')
    expect(cabo).toMatchObject({ saldo: 0, minimo: 30 })
  })
  it('material no carro fora do kit aparece com mínimo zero e não conta para a cor', () => {
    const fita = estoqueDaEquipe(EQ[0], RET, { ...KIT, Moto: [] }).find((l) => l.codigo === '10030117')
    expect(fita).toMatchObject({ saldo: 3, minimo: 0 })
    expect(nivelDaEquipe(EQ[0], RET, { ...KIT, Moto: [] })).toBe('sem')
  })
  it('mesma regra das bases: até 20% acima é amarelo, abaixo é vermelho, pelo pior material', () => {
    // MOTO 01 tem 3 fitas no carro.
    expect(nivelDaEquipe(EQ[0], RET, { ...KIT, Moto: [min('10030117', 'Fita', 3, 'rl')] })).toBe('proximo')
    expect(nivelDaEquipe(EQ[0], RET, { ...KIT, Moto: [min('10030117', 'Fita', 2, 'rl')] })).toBe('ok')
    expect(nivelDaEquipe(EQ[0], RET, { ...KIT, Moto: [min('10030117', 'Fita', 4, 'rl')] })).toBe('abaixo')
    // MULT 01: lacre 24/20 (amarelo), medidor 12/5 (normal), cabo 0/30 (vermelho).
    expect(nivelDaEquipe(EQ[1], RET, KIT)).toBe('abaixo')
    expect(nivelDaEquipe(comAjuste('e3', [min('10061204', 'Cabo', 0, 'm')]), RET, KIT)).toBe('proximo')
  })
  it('sem kit nem ajuste a equipe fica sem cor', () => {
    expect(nivelDaEquipe(EQ[2], RET)).toBe('sem')
  })
  it('aviso no mapa geral pega o pior carro com origem no local', () => {
    expect(nivelDasEquipes('MNT', EQ, RET, KIT)).toBe('abaixo')
    expect(nivelDasEquipes('211', EQ, RET, { ...KIT, Moto: [min('10030117', 'Fita', 3, 'rl')] })).toBe('proximo')
    expect(nivelDasEquipes('211', EQ, RET, KIT)).toBeNull()
    expect(nivelDasEquipes('SMS', EQ, RET, KIT)).toBeNull()
  })
})

describe('documentos e datas', () => {
  it('número do documento como o banco mostra', () => {
    expect(documento('PED', 123)).toBe('PED-000123')
    expect(documento('REM', 7)).toBe('REM-000007')
  })
  it('data e hora no formato da tela; vazio sem data', () => {
    expect(dataHora('2026-10-13T14:05:00')).toBe('13/10/2026 14:05')
    expect(dataHora(null)).toBe('')
  })
  it('solicitação aguardando ou aprovada fica na fila; despachada vai para o histórico', () => {
    expect(naFila(SOL)).toBe(true)
    expect(naFila({ ...SOL, situacao: 'aprovada' })).toBe(true)
    expect(naFila({ ...SOL, situacao: 'enviada' })).toBe(false)
    expect(naFila({ ...SOL, situacao: 'divergencia' })).toBe(false)
  })
})

describe('despacho a caminho', () => {
  const desp = (base: Despacho['base'], qtd: number, extra: Partial<Despacho> = {}): Despacho => ({
    id: base + qtd, numero: 'REM-000001', base, solicitacao: '', situacao: 'Em trânsito', conferido: 0, saida: '', enviadoPor: '', veiculo: '', ativo: true,
    itens: [{ material: 'Fita', codigo: '10030117', unidade: 'rl', qtd }], ...extra,
  })
  it('soma só o que ainda não chegou na base', () => {
    const lista = [desp('RSP', 5), desp('RSP', 3), desp('RSP', 9, { recebidoPor: 'Fulano' }), desp('AIM', 4), desp('RSP', 2, { ativo: false })]
    expect(aCaminho('RSP', '10030117', lista)).toBe(8)
    expect(aCaminho('SMS', '10030117', lista)).toBe(0)
  })
})

describe('cobertura de estoque das bases', () => {
  it('dias que o saldo aguenta pelo consumo de 90 dias, pelo material mais crítico', () => {
    const estoques = { RSP: [{ material: 'Fita', codigo: 'a', unidade: 'rl', saldo: 30, minimo: 0 }, { material: 'Lacre', codigo: 'b', unidade: 'un', saldo: 10, minimo: 0 }] }
    // a: 30 / (90/90) = 30 dias; b: 10 / (180/90) = 5 dias → 5.
    expect(coberturaDasBases(estoques, { RSP: { a: 90, b: 180 } })).toEqual([{ base: 'RSP', dias: 5 }])
  })
  it('base sem consumo fica de fora; material consumido sem saldo dá zero dia', () => {
    expect(coberturaDasBases({}, { AIM: { a: 0 } })).toEqual([])
    expect(coberturaDasBases({}, { AIM: { a: 9 } })).toEqual([{ base: 'AIM', dias: 0 }])
  })
})

describe('material do local para montar a saída', () => {
  it('só entra material com saldo positivo', () => {
    const linhas: LinhaEstoque[] = [linha(5, 0), { ...linha(0, 0), codigo: '2' }]
    expect(materiaisDoLocal(linhas).map((m) => m.codigo)).toEqual(['1'])
    expect(materiaisDoLocal(linhas)[0].serializado).toBe(false)
  })
})

describe('atendimento da solicitação', () => {
  it('é a média do quanto cada item foi atendido', () => {
    expect(atendimento([{ solicitado: 10, aprovado: 10 }, { solicitado: 10, aprovado: 5 }])).toBe(75)
    expect(atendimento([{ solicitado: 10, aprovado: 0 }])).toBe(0)
    expect(atendimento([])).toBe(0)
  })
})

describe('reserva CEMIG', () => {
  it('saldo a retirar é o autorizado menos o retirado', () => {
    expect(saldoReserva({ material: 'x', codigo: '1', unidade: 'm', autorizado: 2000, retirado: 1650 })).toBe(350)
  })
})

describe('capacidade de atender a solicitação com o estoque de hoje', () => {
  const item = (solicitado: number, disponivel: number, decisao: 'Aprovado' | 'Cancelado' = 'Aprovado') => ({ materialId: 'x', material: 'm', codigo: String(solicitado + disponivel), unidade: 'un', solicitado, disponivel, consumo90: 0, saldoBase: 0, decisao, aprovado: 0, separadoPara: [] })
  it('completo quando todo item tem disponível', () => {
    expect(capacidade({ itens: [item(10, 10), item(5, 20)] })).toBe('completo')
  })
  it('parcial quando algum item falta ou vem reduzido', () => {
    expect(capacidade({ itens: [item(10, 4), item(5, 20)] })).toBe('parcial')
    expect(capacidade({ itens: [item(10, 0), item(5, 20)] })).toBe('parcial')
  })
  it('sem estoque quando nenhum item tem disponível; cancelado não conta', () => {
    expect(capacidade({ itens: [item(10, 0)] })).toBe('nenhum')
    expect(capacidade({ itens: [item(10, 10, 'Cancelado'), item(5, 0)] })).toBe('nenhum')
  })
})

describe('leitor de código e caixas de medidor', () => {
  it('caixa traz todos os seriais dela', () => {
    const l = lerCodigo(' cx-0420 ', CAIXAS)
    expect(l.tipo).toBe('caixa')
    if (l.tipo === 'caixa') expect(l.seriais).toHaveLength(12)
  })
  it('serial avulso é reconhecido e código desconhecido não', () => {
    expect(lerCodigo('MF26420003', CAIXAS)).toMatchObject({ tipo: 'serial', serial: 'MF26420003' })
    expect(lerCodigo('XYZ', CAIXAS).tipo).toBe('desconhecido')
    expect(lerCodigo('CX-0420').tipo).toBe('desconhecido')
  })
  it('cada caixa tem a sua quantidade: não existe número fixo por caixa', () => {
    expect(lerCodigo('CX-0418', CAIXAS)).toMatchObject({ seriais: expect.arrayContaining(['MF26418016']) })
    const l = lerCodigo('CX-0422', CAIXAS)
    if (l.tipo === 'caixa') expect(l.seriais).toHaveLength(9)
  })
  it('resume pela caixa: inteira, parte de uma caixa e avulsos', () => {
    const cx18 = CAIXAS['CX-0418'].seriais
    const cx19 = CAIXAS['CX-0419'].seriais.slice(0, 4)
    expect(emCaixas([...cx18, ...cx19], CAIXAS)).toBe('CX-0418 inteira (16) + 4 de CX-0419 (16)')
    expect(emCaixas(['MF99000001'], CAIXAS)).toBe('1 avulso')
    expect(emCaixas([])).toBeNull()
    expect(emCaixas(undefined)).toBeNull()
  })
})

describe('equipes e acesso às bases', () => {
  const nova = { codigo: 'MOTO 09', tipo: 'Moto' as const, supervisor: 'Pedro', integrantes: ['55377'], bases: basesPadrao('Moto', 'Pedro', GRUPOS), placa: 'abc1d23', origem: 'ITN' as const }
  it('moto começa com todas as bases; as outras com as do supervisor', () => {
    expect(basesPadrao('Moto', 'Elton', GRUPOS)).toHaveLength(BASES.length)
    expect(basesPadrao('Moto/Multifuncional', 'Victor', GRUPOS)).toEqual(['MNT', 'ITB', 'CRC'])
    expect(basesPadrao('Moto/Multifuncional', 'Ninguém', GRUPOS)).toEqual([])
  })
  it('todas retiram no 211 Geral; na base só se estiver liberada', () => {
    const mult = EQ.find((e) => e.codigo === 'MULT 01')!
    expect(podeRetirar(mult, '211')).toBe(true)
    expect(podeRetirar(mult, 'CRC')).toBe(true)
    expect(podeRetirar(mult, 'SMS')).toBe(false)
  })
  it('matrícula traz nome, supervisão e equipe', () => {
    expect(colaborador('52210', PESSOAS)).toMatchObject({ nome: 'Pessoa A', supervisor: 'Pedro' })
    expect(equipeDe('Mat. 52210', EQ)?.codigo).toBe('MOTO 01')
    expect(colaborador('99999', PESSOAS)).toBeUndefined()
    expect(colaborador('52210', [])).toBeUndefined()
  })
  it('cadastro completo passa; placa em minúscula é aceita', () => {
    expect(validarEquipe(nova, EQ, PESSOAS, SUPERVISORES)).toEqual([])
  })
  it('cadastro incompleto diz tudo o que falta', () => {
    const erros = validarEquipe({ ...nova, codigo: '', integrantes: [], bases: [], placa: '12', origem: '' }, EQ, PESSOAS, SUPERVISORES)
    expect(erros).toHaveLength(5)
    expect(erros).toContain('Escolha a base de origem: onde a equipe inicia a jornada (ou o 211 Geral).')
  })
  it('não aceita código repetido nem integrante que já está em outra equipe', () => {
    const erros = validarEquipe({ ...nova, codigo: 'moto 01', integrantes: ['52210'] }, EQ, PESSOAS, SUPERVISORES)
    expect(erros.some((e) => e.includes('Já existe'))).toBe(true)
    expect(erros.some((e) => e.includes('MOTO 01. Tire'))).toBe(true)
  })
  it('base de origem numa base precisa estar entre as liberadas; 211 Geral sempre vale', () => {
    const fora = validarEquipe({ ...nova, tipo: 'Moto/Multifuncional', bases: ['RSP'], origem: 'ITN' }, EQ, PESSOAS, SUPERVISORES)
    expect(fora).toContain('A base de origem ITN precisa estar entre as bases liberadas. Marque ITN ou escolha outra base de origem.')
    expect(validarEquipe({ ...nova, bases: ['RSP'], origem: '211' }, EQ, PESSOAS, SUPERVISORES)).toEqual([])
  })
  it('supervisor fora da lista dos grupos é recusado', () => {
    expect(validarEquipe({ ...nova, supervisor: 'Fulano' }, EQ, PESSOAS, SUPERVISORES)).toContain('Escolha o supervisor.')
  })
  it('equipe sem base de origem não aparece no mapa de nenhuma base', () => {
    const sem = { ...EQ[2], id: 'e9', origem: null }
    expect(equipesDaOrigem('ITN', [sem])).toEqual([])
  })
  it('mapa da base mostra só as equipes com origem nela', () => {
    expect(equipesDaOrigem('ITN', EQ).map((e) => e.codigo)).toEqual(['MULT 04'])
    expect(equipesDaOrigem('211', EQ).map((e) => e.codigo)).toEqual(['MOTO 01'])
    expect(equipesDaOrigem('SMS', EQ)).toEqual([])
  })
  it('equipe com origem em ITN retira em TRM, mas o veículo só aparece no mapa de ITN', () => {
    const mult04 = EQ.find((e) => e.codigo === 'MULT 04')!
    expect(mult04.origem).toBe('ITN')
    expect(podeRetirar(mult04, 'TRM')).toBe(true)
    expect(equipesDaOrigem('ITN', EQ)).toContain(mult04)
    expect(equipesDaOrigem('TRM', EQ)).not.toContain(mult04)
  })
  it('estoque do carro soma as retiradas da equipe por material, com os seriais', () => {
    const extra = { ...RET[1], id: 'x', itens: [{ material: 'Lacre', codigo: '10018832', unidade: 'un', qtd: 6 }] }
    const carro = estoqueDoCarro('e3', [...RET, extra])
    expect(carro.find((i) => i.codigo === '10018832')?.qtd).toBe(24 + 6)
    const medidor = carro.find((i) => i.codigo === '10052311')
    expect(medidor?.qtd).toBe(12)
    expect(medidor?.seriais).toHaveLength(12)
    expect(estoqueDoCarro('e6', RET)).toEqual([])
  })
  it('carro desconta o aplicado nos serviços; material todo aplicado sai da lista', () => {
    const aplicados = [
      { equipe: 'e3', codigo: '10018832', material: 'Lacre', unidade: 'un', qtd: 20, data: '14/10/2026', origem: 'gdis' as const },
      { equipe: 'e3', codigo: '10052311', material: 'Medidor', unidade: 'un', qtd: 12, data: '14/10/2026', origem: 'manual' as const },
      { equipe: 'e1', codigo: '10018832', material: 'Lacre', unidade: 'un', qtd: 99, data: '14/10/2026', origem: 'gdis' as const },
    ]
    const carro = estoqueDoCarro('e3', RET, aplicados)
    expect(carro.find((i) => i.codigo === '10018832')?.qtd).toBe(4)
    expect(carro.find((i) => i.codigo === '10052311')).toBeUndefined()
    expect(contaDoCarro('e3', RET, aplicados).get('10018832')).toEqual({ retirado: 24, aplicado: 20 })
    expect(estoqueDaEquipe(EQ[1], RET, KIT_VAZIO, aplicados).find((l) => l.codigo === '10018832')?.saldo).toBe(4)
  })
  it('matrícula fora da lista de colaboradores é recusada', () => {
    expect(validarEquipe({ ...nova, integrantes: ['99999'] }, EQ, PESSOAS, SUPERVISORES)).toContain('Matrícula 99999 não está na lista de colaboradores.')
  })
})

describe('termo assinado da retirada', () => {
  it('retirada sem termo anexado fica pendente; com termo, sai da lista', () => {
    const pendentes = RET.filter(retiradaPendente).map((r) => r.numero)
    expect(pendentes).toEqual(['DSP-2026-00010', 'DSP-2026-00009'])
  })

  it('aceita foto ou PDF e recusa outros arquivos dizendo o que fazer', () => {
    expect(validarAnexo({ name: 'termo.pdf', type: 'application/pdf', size: 200_000 })).toMatchObject({ formato: 'pdf', extensao: 'pdf' })
    expect(validarAnexo({ name: 'IMG_1.jpg', type: 'image/jpeg', size: 3_000_000 })).toMatchObject({ formato: 'foto', extensao: 'jpg' })
    expect(validarAnexo({ name: 'foto.PNG', type: '', size: 1000 })).toMatchObject({ formato: 'foto', tipo: 'image/png' })
    expect('erro' in validarAnexo({ name: 'foto.heic', type: 'image/heic', size: 1000 })).toBe(true)
    const doc = validarAnexo({ name: 'termo.docx', type: 'application/vnd.openxmlformats', size: 1000 })
    expect('erro' in doc && doc.erro).toMatch(/não é foto nem PDF/)
    const grande = validarAnexo({ name: 'scan.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 })
    expect('erro' in grande && grande.erro).toMatch(/passa de 10 MB/)
  })
})

describe('quem retirou', () => {
  it('nome e matrícula vão juntos no registro e voltam separados', () => {
    expect(textoRetirou('Pessoa A', '52210')).toBe('Pessoa A · mat. 52210')
    expect(lerRetirou('Pessoa A · mat. 52210')).toEqual({ nome: 'Pessoa A', matricula: '52210' })
    expect(lerRetirou('Só o nome')).toEqual({ nome: 'Só o nome', matricula: '' })
    expect(lerRetirou(null)).toEqual({ nome: '', matricula: '' })
  })
})

describe('retiradas por matrícula', () => {
  it('traz todas as retiradas da matrícula, da mais recente para a mais antiga', () => {
    const extra = { ...RET[0], id: 'x', numero: 'DSP-2026-00001', data: '01/10/2026 08:00' }
    const lista = retiradasDaMatricula([extra, ...RET], '52210').map((r) => r.numero)
    expect(lista).toEqual(['DSP-2026-00010', 'DSP-2026-00007', 'DSP-2026-00001'])
  })

  it('ignora pontuação na matrícula digitada', () => {
    expect(retiradasDaMatricula(RET, '52.210')).toHaveLength(2)
    expect(retiradasDaMatricula(RET, '99999')).toHaveLength(0)
  })
})

describe('séries por dia', () => {
  const hoje = new Date(2026, 9, 20, 10, 0)

  it('lê o dia do texto de dataHora', () => {
    expect(diaDe('13/10/2026 14:05')).toBe('2026-10-13')
  })

  it('soma por dia na janela, do mais antigo até hoje, e ignora o que está fora', () => {
    const serie = porDia(
      [
        { dia: '2026-10-20', qtd: 2 },
        { dia: '2026-10-20', qtd: 1 },
        { dia: '2026-10-07', qtd: 5 },
        { dia: '2026-10-06', qtd: 9 },
      ],
      14,
      hoje,
    )
    expect(serie).toHaveLength(14)
    expect(serie[0]).toBe(5)
    expect(serie[13]).toBe(3)
    expect(serie.reduce((t, v) => t + v, 0)).toBe(8)
  })

  it('entregas: saiu pela data de saída, recebido pela data de recebimento e pela quantidade recebida', () => {
    const d = {
      id: '1', numero: 'DSP-1', base: 'ITN', solicitacao: '', situacao: '', conferido: 100, enviadoPor: '', veiculo: '', ativo: false,
      saida: '18/10/2026 08:00', recebidoPor: 'Ana', recebidoEm: '19/10/2026 09:00',
      itens: [{ material: 'Cabo', codigo: '1', unidade: 'M', qtd: 10, recebido: 8 }],
    } as const
    const { enviado, recebido } = entregasPorDia([{ ...d, itens: [...d.itens] }], hoje)
    expect(enviado[11]).toBe(10)
    expect(recebido[12]).toBe(8)
  })
})

describe('fila de cada cargo', () => {
  const lista: Solicitacao[] = [
    { ...SOL, id: 'a', situacao: 'aguardando' },
    { ...SOL, id: 'b', situacao: 'aprovada' },
    { ...SOL, id: 'c', situacao: 'enviada' },
    { ...SOL, id: 'd', base: 'MNT', situacao: 'aguardando' },
  ]
  it('a gestão vê aguardando e aprovadas', () => {
    expect(filaDoCargo(lista, { aprova: true, opera211: true, bases: [] }).map((s) => s.id)).toEqual(['a', 'b', 'd'])
  })
  it('o operador do 211 só vê as aprovadas pela gestão', () => {
    expect(filaDoCargo(lista, { aprova: false, opera211: true, bases: [] }).map((s) => s.id)).toEqual(['b'])
  })
  it('a base acompanha as dela, aguardando e aprovadas', () => {
    expect(filaDoCargo(lista, { aprova: false, opera211: false, bases: ['RSP'] }).map((s) => s.id)).toEqual(['a', 'b', 'd'])
  })
})

describe('retiradas no balcão por dia', () => {
  it('separa o 211 Geral das bases, na janela de dias', () => {
    const hoje = new Date(2026, 9, 13, 18)
    const r = retiradasPorDia([{ local: '211', data: '13/10/2026 09:00' }, { local: '211', data: '13/10/2026 10:00' }, { local: 'MNT', data: '12/10/2026 08:00' }, { local: '211', data: '01/09/2026 08:00' }], hoje)
    expect(r.no211.at(-1)).toBe(2)
    expect(r.nasBases.at(-2)).toBe(1)
    expect(r.no211.reduce((t, v) => t + v, 0)).toBe(2)
  })
})
