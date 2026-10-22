/**
 * Tipos e regras do Início (modo foco visual). Não guarda dados: tudo vem do banco
 * pela camada de dados (DadosArmazem.tsx, montagem em dados.ts) e entra aqui por parâmetro.
 *
 * Hierarquia: 3256 (almoxarifado geral) → 211 Geral (GV, um estoque central só) → grupos de sub-bases.
 * Comercial e moto retiram direto do estoque central do 211: não têm estoque próprio.
 */

export type Tom = 'ok' | 'alerta' | 'info' | 'transito' | 'neutro'

/**
 * O que a tela mostra só quando o banco tem suporte. Recurso sem RPC fica escondido.
 * Cada chave liga junto com a parte do banco que a sustenta.
 */
export const RECURSOS = {
  /** Reservas CEMIG e importação da planilha SAP. */
  reservas: true,
  /** Leitor de caixa e serial de medidor. */
  seriais: false,
  /** Kit mínimo do carro por tipo de equipe. */
  kitMinimo: true,
  /** Cadastro e edição de equipe pela tela nova (origem e placa), para a gestão do almoxarifado. */
  cadastroEquipe: true,
  /** Despacho para base sem solicitação, saindo do 211. */
  despachoAvulso: true,
} as const

/** Bases (códigos e nomes reais das 11 bases, iguais ao cadastro de almoxarifados). */
export const BASES = [
  { codigo: 'ITN', nome: 'Itanhomi' },
  { codigo: 'TRM', nome: 'Tarumirim' },
  { codigo: 'RSP', nome: 'Resplendor' },
  { codigo: 'AIM', nome: 'Aimorés' },
  { codigo: 'CPN', nome: 'Conselheiro Pena' },
  { codigo: 'MNT', nome: 'Mantena' },
  { codigo: 'ITB', nome: 'Itabirinha' },
  { codigo: 'CRC', nome: 'Coroaci' },
  { codigo: 'SMS', nome: 'Santa Maria do Suaçuí' },
  { codigo: 'SJE', nome: 'São João Evangelista' },
  { codigo: 'SEF', nome: 'Santa Efigênia' },
] as const

export type CodigoBase = (typeof BASES)[number]['codigo']
export const ehCodigoBase = (c: string): c is CodigoBase => BASES.some((b) => b.codigo === c)

/** Nome do grupo (o supervisor) como aparece no mapa. */
export type Supervisor = string

/** Grupo de sub-bases, um por supervisor. Vem de grupos + grupo_locais. */
export type Grupo = { id: string; rotulo: Supervisor; bases: CodigoBase[] }

export const basesDoSupervisor = (s: Supervisor, grupos: Grupo[]): CodigoBase[] => grupos.find((g) => g.rotulo === s)?.bases ?? []

// ---------------------------------------------------------------------------
// Colaboradores e equipes.

export type Colaborador = { matricula: string; matriculaCemig?: string; nome: string; supervisor: Supervisor }

export const colaborador = (matricula: string, lista: Colaborador[]) => {
  const d = matricula.replace(/\D/g, '')
  return lista.find((c) => c.matricula === d || c.matriculaCemig === d)
}

export const TIPOS_EQUIPE = ['Moto', 'Moto/Multifuncional'] as const
export type TipoEquipe = (typeof TIPOS_EQUIPE)[number]

/**
 * Equipe que retira material. Retira no 211 Geral sempre; nas bases, só nas liberadas. Não consulta estoque.
 * Base de origem = onde a equipe inicia a jornada (uma base ou o 211 Geral); é por ela que a equipe aparece no mapa da base.
 * Null enquanto o banco não guarda a origem.
 */
export type Equipe = {
  id: string
  /** Código Zeus da equipe (número do sistema da CEMIG). */
  zeus?: number
  codigo: string
  tipo: TipoEquipe
  supervisor: Supervisor
  integrantes: string[]
  bases: CodigoBase[]
  placa: string
  origem: CodigoLocal | null
  /** Ajuste desta equipe sobre o kit mínimo do tipo (ver minimosDaEquipe). Sem ajuste, vale o kit do tipo. */
  ajustesMinimo?: MinimoCarro[]
}

/** Bases liberadas ao cadastrar: moto pode todas (por enquanto); as outras, as do grupo do supervisor. */
export const basesPadrao = (tipo: TipoEquipe, supervisor: Supervisor, grupos: Grupo[]): CodigoBase[] => (tipo === 'Moto' ? BASES.map((b) => b.codigo) : basesDoSupervisor(supervisor, grupos))

/** Equipes que iniciam a jornada neste local: são as caixinhas do mapa da base. */
export const equipesDaOrigem = (local: CodigoLocal, equipes: Equipe[]) => equipes.filter((e) => e.origem === local)

export const equipeDe = (matricula: string, equipes: Equipe[]) => equipes.find((e) => e.integrantes.includes(matricula.replace(/\D/g, '')))

/** Retirar no 211 Geral todas podem; numa base, só se ela estiver liberada para a equipe. */
export const podeRetirar = (e: Equipe, local: CodigoLocal) => local === '211' || e.bases.includes(local)

const PLACA = /^[A-Z]{3}-?\d[A-Z0-9]\d{2}$/
export const normalizarPlaca = (p: string) => p.trim().toUpperCase().replace(/\s/g, '')

/** Tudo obrigatório no cadastro, para não ficar errado. Devolve o que falta (vazio = pode salvar). */
export function validarEquipe(
  e: Omit<Equipe, 'id' | 'origem'> & { id?: string; origem: CodigoLocal | '' | null },
  equipes: Equipe[],
  colaboradores: Colaborador[],
  supervisores: Supervisor[],
): string[] {
  const erros: string[] = []
  const codigo = e.codigo.trim().toUpperCase()
  if (!codigo) erros.push('Informe o nome ou código da equipe (ex.: MOTO 03).')
  else if (equipes.some((x) => x.id !== e.id && x.codigo.toUpperCase() === codigo)) erros.push(`Já existe uma equipe ${codigo}. Use outro código.`)
  if (!TIPOS_EQUIPE.includes(e.tipo)) erros.push('Escolha o tipo da equipe.')
  if (!supervisores.includes(e.supervisor)) erros.push('Escolha o supervisor.')
  if (!e.integrantes.length) erros.push('Adicione ao menos um integrante pela matrícula.')
  for (const m of e.integrantes) {
    if (!colaborador(m, colaboradores)) erros.push(`Matrícula ${m} não está na lista de colaboradores.`)
    const outra = equipes.find((x) => x.id !== e.id && x.integrantes.includes(m))
    if (outra) erros.push(`Matrícula ${m} já está na equipe ${outra.codigo}. Tire de lá antes.`)
  }
  if (!e.bases.length) erros.push('Libere ao menos uma base para retirada.')
  if (!e.origem) erros.push('Escolha a base de origem: onde a equipe inicia a jornada (ou o 211 Geral).')
  else if (e.origem !== '211' && e.bases.length && !e.bases.includes(e.origem)) erros.push(`A base de origem ${e.origem} precisa estar entre as bases liberadas. Marque ${e.origem} ou escolha outra base de origem.`)
  if (!PLACA.test(normalizarPlaca(e.placa))) erros.push('Placa inválida. Use o formato ABC1D23 ou ABC-1234.')
  return erros
}

/** Quem retira direto do estoque central do 211, sem estoque próprio. */
export const RETIRAM_DO_211 = ['Comercial', 'Moto'] as const

/** Qualquer local com estoque próprio no mapa: o estoque central do 211 e as bases. */
export type CodigoLocal = '211' | CodigoBase
export const ehCodigoLocal = (c: string): c is CodigoLocal => c === '211' || ehCodigoBase(c)

export function nomeLocal(c: CodigoLocal): string {
  if (c === '211') return '211 Geral'
  return BASES.find((b) => b.codigo === c)?.nome ?? c
}

/** Número de documento como o banco mostra: PED-000123, REM-000123, SAI-000123. */
export const documento = (prefixo: string, numero: number) => `${prefixo}-${String(numero).padStart(6, '0')}`

/** "2026-10-13T14:05:00Z" → "13/10/2026 14:05" no fuso do navegador. */
export function dataHora(iso: string | null | undefined): string {
  if (!iso) return ''
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '')
}

// ---------------------------------------------------------------------------
// Séries por dia: os gráficos do Início olham os últimos DIAS_SERIE dias.

export const DIAS_SERIE = 14

/** Dia no fuso local como "AAAA-MM-DD". */
const chaveDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** "13/10/2026 14:05" (como dataHora mostra) → "2026-10-13". */
export function diaDe(texto: string): string {
  const [d, m, a] = texto.slice(0, 10).split('/')
  return `${a}-${m}-${d}`
}

/** O dia de `dias` dias atrás, como "AAAA-MM-DD". */
export function diasAtras(dias: number, hoje = new Date()): string {
  return chaveDia(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - dias))
}

/** Soma por dia dos últimos `dias` dias, do mais antigo até hoje. Evento fora da janela não conta. */
export function porDia(eventos: { dia: string; qtd: number }[], dias = DIAS_SERIE, hoje = new Date()): number[] {
  const soma = new Map(Array.from({ length: dias }, (_, i) => [diasAtras(dias - 1 - i, hoje), 0]))
  for (const e of eventos) if (soma.has(e.dia)) soma.set(e.dia, (soma.get(e.dia) ?? 0) + e.qtd)
  return [...soma.values()]
}

/** A segunda metade da série soma mais que a primeira? */
const subiu = (serie: number[]) => {
  const meio = Math.floor(serie.length / 2)
  const soma = (xs: number[]) => xs.reduce((t, v) => t + v, 0)
  return soma(serie.slice(meio)) > soma(serie.slice(0, meio))
}

/** Indicadores do topo: solicitações na fila, despachos em trânsito, divergências abertas. As barras são os últimos dias. */
export type Indicador = { id: string; valor: number; legenda: string; subindo: boolean; tom: Tom; barras: number[] }
export type SeriesIndicadores = { solicitacoes: number[]; despachos: number[]; divergencias: number[] }
export function indicadores(fila: number, emTransito: number, divergencias: number, series: SeriesIndicadores): Indicador[] {
  return [
    { id: 'fila', valor: fila, legenda: 'Solicitações na fila', subindo: subiu(series.solicitacoes), tom: 'ok', barras: series.solicitacoes },
    { id: 'transito', valor: emTransito, legenda: 'Despachos em trânsito', subindo: subiu(series.despachos), tom: 'ok', barras: series.despachos },
    { id: 'divergencias', valor: divergencias, legenda: 'Divergências abertas', subindo: subiu(series.divergencias), tom: divergencias ? 'alerta' : 'ok', barras: series.divergencias },
  ]
}

/** Solicitações abertas, despachos que saíram e divergências abertas, por dia. */
export function seriesIndicadores(solicitacoes: Solicitacao[], despachos: Despacho[], divergencias: Divergencia[], hoje = new Date()): SeriesIndicadores {
  return {
    solicitacoes: porDia(solicitacoes.filter((s) => s.aberta).map((s) => ({ dia: diaDe(s.aberta), qtd: 1 })), DIAS_SERIE, hoje),
    despachos: porDia(despachos.filter((d) => d.saida && !d.portador).map((d) => ({ dia: diaDe(d.saida), qtd: 1 })), DIAS_SERIE, hoje),
    divergencias: porDia(divergencias.map((d) => ({ dia: diasAtras(d.dias, hoje), qtd: 1 })), DIAS_SERIE, hoje),
  }
}

/** Entregas às bases por dia: itens que saíram do 211 e itens recebidos nas bases. */
export function entregasPorDia(despachos: Despacho[], hoje = new Date()): { enviado: number[]; recebido: number[] } {
  const total = (d: Despacho, recebido: boolean) => d.itens.reduce((t, i) => t + (recebido ? (i.recebido ?? i.qtd) : i.qtd), 0)
  return {
    enviado: porDia(despachos.filter((d) => d.saida).map((d) => ({ dia: diaDe(d.saida), qtd: total(d, false) })), DIAS_SERIE, hoje),
    recebido: porDia(despachos.filter((d) => d.recebidoEm).map((d) => ({ dia: diaDe(d.recebidoEm ?? ''), qtd: total(d, true) })), DIAS_SERIE, hoje),
  }
}

/** Retiradas de equipe por dia: no balcão do 211 e nas bases. */
export function retiradasPorDia(retiradas: { local: string; data: string }[], hoje = new Date()): { no211: number[]; nasBases: number[] } {
  const de = (no211: boolean) => porDia(retiradas.filter((r) => (r.local === '211') === no211).map((r) => ({ dia: diaDe(r.data), qtd: 1 })), DIAS_SERIE, hoje)
  return { no211: de(true), nasBases: de(false) }
}

/** O que mais saiu num conjunto de documentos com itens, nos últimos `dias` dias (mais pedido primeiro). */
export type TopMaterial = { codigo: string; material: string; unidade: string; qtd: number }
export function topMateriais(
  documentos: { data: string; itens: { codigo: string; material: string; unidade: string; qtd: number }[] }[],
  dias = DIAS_SERIE,
  hoje = new Date(),
): TopMaterial[] {
  const inicio = diasAtras(dias - 1, hoje)
  const soma = new Map<string, TopMaterial>()
  for (const d of documentos) {
    if (diaDe(d.data) < inicio) continue
    for (const i of d.itens) {
      const atual = soma.get(i.codigo) ?? { codigo: i.codigo, material: i.material, unidade: i.unidade, qtd: 0 }
      atual.qtd += i.qtd
      soma.set(i.codigo, atual)
    }
  }
  return [...soma.values()].sort((a, b) => b.qtd - a.qtd)
}

// ---------------------------------------------------------------------------
// Solicitações das bases

export type Decisao = 'Aprovado' | 'Reduzido' | 'Sem saldo' | 'Cancelado'
export type ItemSolicitacao = {
  materialId: string
  material: string
  codigo: string
  unidade: string
  solicitado: number
  /** Disponível no 211 (físico − separado). */
  disponivel: number
  /** Consumo da base nos últimos 90 dias. */
  consumo90: number
  /** Saldo atual na base que pediu. */
  saldoBase: number
  /** Sugestão (aguardando) ou decisão tomada (aprovada/enviada). */
  decisao: Decisao
  aprovado: number
  /** O que deste material está separado para outras solicitações aprovadas e ainda não despachadas. */
  separadoPara: Separado[]
}
/** Material aprovado e ainda não despachado: fica separado para a base. */
export type Separado = { base: CodigoBase; solicitacao: string; qtd: number }
export type SituacaoSolicitacao = 'aguardando' | 'aprovada' | 'divergencia' | 'enviada'
export type Solicitacao = {
  id: string
  numero: string
  base: CodigoBase
  situacao: SituacaoSolicitacao
  aberta: string
  /** Número do despacho gerado a partir dela, quando já saiu. */
  despacho?: string
  observacao?: string
  itens: ItemSolicitacao[]
  /** O 211 devolveu para a gestão porque faltou material para despachar o aprovado. */
  devolucao?: { motivo: string; em: string; por: string }
}

/** Motivo padrão cadastrado pela gestão (motivos_reducao): "reducao" no corte da aprovação, "cancelamento" no cancelamento da solicitação. */
export type UsoMotivo = 'reducao' | 'cancelamento'
export type MotivoReducao = { descricao: string; exigeTexto: boolean; uso: UsoMotivo }

/** Na fila: ainda falta analisar ou despachar. As outras vão para o histórico. */
export const naFila = (s: Solicitacao) => s.situacao === 'aguardando' || s.situacao === 'aprovada'

/**
 * A fila de cada cargo: a gestão (aprova) e as bases veem aguardando e aprovadas;
 * o operador do 211 só as aprovadas pela gestão, prontas para separar e despachar.
 */
export function filaDoCargo(solicitacoes: Solicitacao[], p: { aprova: boolean; opera211: boolean; bases: readonly string[] }): Solicitacao[] {
  const soDespacha = p.opera211 && !p.aprova
  return solicitacoes.filter((s) => (soDespacha && !p.bases.includes(s.base) ? s.situacao === 'aprovada' : naFila(s)))
}

/** Com o estoque de hoje, dá para atender a solicitação por completo, em parte ou nada? (itens cancelados não contam) */
export type Capacidade = 'completo' | 'parcial' | 'nenhum'
export function capacidade(s: Pick<Solicitacao, 'itens'>): Capacidade {
  const itens = s.itens.filter((i) => i.decisao !== 'Cancelado')
  if (!itens.length) return 'nenhum'
  if (itens.every((i) => i.disponivel >= i.solicitado)) return 'completo'
  if (itens.some((i) => i.disponivel > 0)) return 'parcial'
  return 'nenhum'
}

/** Atendimento da solicitação: quanto do pedido foi (ou será) aprovado. */
export function atendimento(itens: Pick<ItemSolicitacao, 'solicitado' | 'aprovado'>[]): number {
  if (!itens.length) return 0
  const atendido = itens.reduce((t, i) => t + Math.min(1, i.aprovado / i.solicitado), 0)
  return Math.round((atendido / itens.length) * 100)
}

// ---------------------------------------------------------------------------
// Despachos: a caminhonete encosta no 211 Geral e leva material para uma base.

export type ItemDespacho = { materialId?: string; material: string; codigo: string; unidade: string; qtd: number; recebido?: number; seriais?: string[] }
export type Despacho = {
  id: string
  numero: string
  base: CodigoBase
  /** Número da solicitação atendida; vazio quando o despacho não veio de uma. */
  solicitacao: string
  situacao: string
  conferido: number
  saida: string
  /** Quem despachou. */
  enviadoPor: string
  veiculo: string
  /** Quem recebeu na base; vazio enquanto não chega. */
  recebidoPor?: string
  recebidoEm?: string
  itens: ItemDespacho[]
  alerta?: boolean
  /** Ainda a caminho ou com divergência: é um caminhão no mapa. */
  ativo: boolean
  guiaAssinada?: AnexoGuia
  /** Fotos do material que saiu, tiradas por quem despachou (bucket "despachos"). */
  fotos?: FotoDespacho[]
  /** Retirada no balcão do 211 (spec 4.1): quem levou. Entra direto na base, sem trânsito. */
  portador?: string
}
export type FotoDespacho = { caminho: string; enviadaEm: string; enviadaPor: string }

// ---------------------------------------------------------------------------
// Reservas CEMIG: autorização para retirar material no 3256 (uma "carteira").
// Não é estoque físico: o 3256 pode nem ter o material; é o saldo que a Engelmig pode retirar.

export type ItemReserva = { material: string; codigo: string; unidade: string; autorizado: number; retirado: number }
export type Reserva = {
  id?: string
  numero: string
  aberta: string
  dias: number
  alerta?: boolean
  itens: ItemReserva[]
  /** Saiu do GDIS: fica fora da carteira ativa, no histórico. */
  arquivada?: { em: string; por: string; motivo: string }
}

export const saldoReserva = (i: ItemReserva) => i.autorizado - i.retirado

/** Saldo a retirar da reserva no 3256. Reserva com saldo aberta há mais disso fica em alerta. */
export const DIAS_ALERTA_RESERVA = 30

// ---------------------------------------------------------------------------
// Contagem de inventário: a gestão abre, a base conta e envia, a gestão aprova.

export type SituacaoContagem = 'aberta' | 'enviada'
export type ItemContagem = { materialId: string; material: string; codigo: string; unidade: string; qtd: number }
export type Contagem = { id: string; codigo: string; local: CodigoLocal; situacao: SituacaoContagem; aberta: string; observacao?: string; motivoDevolucao?: string; itens: ItemContagem[] }

/** Divergência aberta num item de despacho (v_divergencias_abertas). */
export type Divergencia = { id: string; despacho: string; base: CodigoLocal; material: string; motivo: string; qtd: string; dias: number }

// ---------------------------------------------------------------------------
// Estoque e nível em relação ao mínimo

export type LinhaEstoque = { materialId?: string; material: string; codigo: string; unidade: string; saldo: number; minimo: number }
export type NivelItem = 'ok' | 'proximo' | 'abaixo'
/** Nível do local; "sem" = local sem estoque lançado (antes do inventário do dia D). */
export type Nivel = NivelItem | 'sem'

/** Saldo até 20% acima do mínimo conta como "próximo do mínimo". A confirmar com a operação. */
export const MARGEM_PROXIMO = 1.2

/** Sem mínimo cadastrado o material não pinta o local. */
export function nivelDoItem(l: LinhaEstoque): NivelItem {
  if (l.minimo <= 0) return 'ok'
  if (l.saldo < l.minimo) return 'abaixo'
  if (l.saldo <= l.minimo * MARGEM_PROXIMO) return 'proximo'
  return 'ok'
}

/** Nível do local: o pior entre os materiais. */
export function nivelDoLocal(linhas: LinhaEstoque[]): Nivel {
  if (!linhas.length) return 'sem'
  const niveis = linhas.map(nivelDoItem)
  if (niveis.includes('abaixo')) return 'abaixo'
  if (niveis.includes('proximo')) return 'proximo'
  return 'ok'
}

/** Estoque por local (v_saldo). */
export type Estoques = Partial<Record<CodigoLocal, LinhaEstoque[]>>

/** Quanto de cada material está a caminho de um local (despachos ainda não recebidos). */
export function aCaminho(codigo: CodigoLocal, material: string, despachos: Despacho[]): number {
  return despachos
    .filter((d) => d.ativo && d.base === codigo && !d.recebidoPor)
    .flatMap((d) => d.itens)
    .filter((i) => i.codigo === material)
    .reduce((t, i) => t + i.qtd, 0)
}

// ---------------------------------------------------------------------------
// Cobertura de estoque: quantos dias o estoque de cada base aguenta pelo consumo dos últimos 90 dias.

/** Abaixo disso a base está crítica (vermelho); abaixo de COBERTURA_BOA, em atenção (amarelo). */
export const COBERTURA_CRITICA = 7
export const COBERTURA_BOA = 15

/** Consumo de 90 dias por local e código do material. */
export type Consumos = Partial<Record<CodigoLocal, Record<string, number>>>

/** Saldo da base ÷ (consumo 90 dias ÷ 90), pelo material mais crítico. Base sem consumo fica de fora. */
export function coberturaDasBases(estoques: Estoques, consumos: Consumos): { base: CodigoBase; dias: number }[] {
  const lista: { base: CodigoBase; dias: number }[] = []
  for (const b of BASES) {
    const consumo = consumos[b.codigo] ?? {}
    const saldos = new Map((estoques[b.codigo] ?? []).map((l) => [l.codigo, l.saldo]))
    const dias = Object.entries(consumo)
      .filter(([, q]) => q > 0)
      .map(([codigo, q]) => Math.max(0, saldos.get(codigo) ?? 0) / (q / 90))
    if (dias.length) lista.push({ base: b.codigo, dias: Math.floor(Math.min(...dias)) })
  }
  return lista
}

// ---------------------------------------------------------------------------
// Retirada no local: alguém da equipe chega no balcão do 211 (ou numa base liberada) e retira material.

export type ItemRetirada = { materialId?: string; material: string; codigo: string; unidade: string; qtd: number; seriais?: string[] }
export type Retirada = {
  id: string
  numero: string
  /** Equipe que retirou (id). */
  equipe: string
  /** Onde retirou: no 211 Geral ou numa base liberada. */
  local: CodigoLocal
  /** Matrícula de quem retirou; nome e supervisão vêm da lista de colaboradores. */
  retiradoPor: string
  /** Nome gravado na retirada, para quando a matrícula não está na lista. */
  retiradoPorNome?: string
  /** Nome de quem atendeu (usuário logado no almoxarifado). */
  atendidoPor: string
  data: string
  itens: ItemRetirada[]
  observacao?: string
  /** Foto ou PDF do termo assinado. Sem ele a retirada continua pendente na Saída de material. */
  guiaAssinada?: AnexoGuia
  /** Estornada pelo supervisor/gestão/admin (lançamento errado): o saldo voltou, mas a linha fica no histórico. */
  canceladoEm?: string
  canceladoPorNome?: string
  motivoCancelamento?: string
}

/** Termo ou guia assinada que volta para o sistema (bucket "guias"). */
export type AnexoGuia = { arquivo: string; formato: 'foto' | 'pdf'; anexadoEm: string; anexadoPor: string; caminho?: string; url?: string }

/**
 * Quem retirou, como fica gravado: "Nome · mat. 52210".
 * Enquanto a retirada não tem coluna própria para a matrícula, ela vai junto do nome e volta por aqui.
 */
export const textoRetirou = (nome: string, matricula: string) => `${nome} · mat. ${matricula}`
export function lerRetirou(texto: string | null | undefined): { nome: string; matricula: string } {
  const t = (texto ?? '').trim()
  const m = /^(.*?)\s*·\s*mat\.\s*(\d+)$/.exec(t)
  return m ? { nome: m[1], matricula: m[2] } : { nome: t, matricula: '' }
}

/** Documento que leva guia assinada: o despacho (remessa) ou a retirada (saída). */
export type DocGuia = { tipo: 'remessa' | 'saida'; id: string; numero: string; guia?: AnexoGuia }
export const docDaRetirada = (r: Retirada): DocGuia => ({ tipo: 'saida', id: r.id, numero: r.numero, guia: r.guiaAssinada })
export const docDoDespacho = (d: Despacho): DocGuia => ({ tipo: 'remessa', id: d.id, numero: d.numero, guia: d.guiaAssinada })

/** Pendente = ainda falta anexar o termo assinado. */
export const retiradaPendente = (r: Retirada) => !r.guiaAssinada

/** Todas as retiradas de uma matrícula, da mais recente para a mais antiga. */
export function retiradasDaMatricula(retiradas: Retirada[], matricula: string) {
  const m = matricula.replace(/\D/g, '')
  return retiradas.filter((r) => r.retiradoPor === m).sort((a, b) => dataOrdenavel(b.data).localeCompare(dataOrdenavel(a.data)))
}

/** "13/10/2026 14:05" → "2026-10-13 14:05", para ordenar como texto. */
export const dataOrdenavel = (d: string) => `${d.slice(6, 10)}-${d.slice(3, 5)}-${d.slice(0, 2)} ${d.slice(11)}`

/** Tamanho máximo do anexo (foto de celular cabe com folga). O bucket recusa acima disso. */
export const ANEXO_MAX_MB = 10

/** Tipos que o bucket "guias" aceita, com a extensão do arquivo gravado. */
export const TIPOS_ANEXO: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }

/** Foto (JPG, PNG, WebP) ou PDF; qualquer outro tipo volta com a mensagem do que fazer. */
export function validarAnexo(arquivo: { name: string; type: string; size: number }): { formato: AnexoGuia['formato']; extensao: string; tipo: string } | { erro: string } {
  const tipo = arquivo.type || tipoPelaExtensao(arquivo.name)
  const extensao = TIPOS_ANEXO[tipo]
  if (!extensao) return { erro: `${arquivo.name} não é foto nem PDF. Anexe a foto da guia assinada (JPG ou PNG) ou o PDF escaneado.` }
  if (arquivo.size > ANEXO_MAX_MB * 1024 * 1024) return { erro: `${arquivo.name} passa de ${ANEXO_MAX_MB} MB. Tire a foto com resolução menor ou comprima o PDF e anexe de novo.` }
  return { formato: extensao === 'pdf' ? 'pdf' : 'foto', extensao, tipo }
}

/** Foto do material despachado: só imagem (JPG, PNG ou WebP), até o mesmo limite da guia. */
export function validarFoto(arquivo: { name: string; type: string; size: number }): { extensao: string; tipo: string } | { erro: string } {
  const v = validarAnexo(arquivo)
  if ('erro' in v) return v.erro.includes('não é foto') ? { erro: `${arquivo.name} não é foto. Use JPG, PNG ou WebP.` } : v
  if (v.formato !== 'foto') return { erro: `${arquivo.name} é PDF. A foto do material precisa ser imagem (JPG, PNG ou WebP).` }
  return { extensao: v.extensao, tipo: v.tipo }
}

/** Alguns navegadores mandam o arquivo sem tipo: vale a extensão. */
function tipoPelaExtensao(nome: string): string {
  const ext = /\.([a-z0-9]+)$/i.exec(nome)?.[1]?.toLowerCase()
  if (ext === 'jpeg') return 'image/jpeg'
  return Object.entries(TIPOS_ANEXO).find(([, e]) => e === ext)?.[0] ?? ''
}

/**
 * Caixas de medidor com os seriais dentro. Não há número fixo por caixa (umas vêm com 16, outras com menos):
 * a quantidade é a da própria caixa, contada pelos seriais. Vazio enquanto RECURSOS.seriais estiver desligado.
 */
export type Caixas = Record<string, { codigo: string; seriais: string[] }>

/** Caixa de onde saiu um serial (ou nada, se for avulso). */
export const caixaDoSerial = (serial: string, caixas: Caixas = {}) => Object.keys(caixas).find((cx) => caixas[cx].seriais.includes(serial))

/** O que um código bipado representa: uma caixa inteira, um serial avulso ou nada conhecido. */
export function lerCodigo(bruto: string, caixas: Caixas = {}): { tipo: 'caixa'; caixa: string; codigo: string; seriais: string[] } | { tipo: 'serial'; codigo: string; serial: string } | { tipo: 'desconhecido' } {
  const codigo = bruto.trim().toUpperCase()
  const caixa = caixas[codigo]
  if (caixa) return { tipo: 'caixa', caixa: codigo, codigo: caixa.codigo, seriais: caixa.seriais }
  for (const c of Object.values(caixas)) if (c.seriais.includes(codigo)) return { tipo: 'serial', codigo: c.codigo, serial: codigo }
  return { tipo: 'desconhecido' }
}

/** O que a equipe aplicou nos serviços: vem da automação do GDIS ou é lançado à mão. Desconta do carro. */
export type Aplicado = { equipe: string; codigo: string; material: string; unidade: string; qtd: number; data: string; origem: 'manual' | 'gdis' }

/**
 * Material no carro da equipe: o que ela retirou menos o que aplicou nos serviços, por material, com os seriais.
 * Material todo aplicado sai da lista.
 */
export function estoqueDoCarro(equipe: string, retiradas: Retirada[], aplicados: Aplicado[] = []): ItemRetirada[] {
  const porCodigo = new Map<string, ItemRetirada>()
  for (const r of retiradas) {
    if (r.equipe !== equipe) continue
    for (const i of r.itens) {
      const atual = porCodigo.get(i.codigo)
      if (!atual) porCodigo.set(i.codigo, { ...i, seriais: i.seriais ? [...i.seriais] : undefined })
      else {
        atual.qtd += i.qtd
        if (i.seriais) atual.seriais = [...(atual.seriais ?? []), ...i.seriais]
      }
    }
  }
  for (const a of aplicados) {
    const atual = a.equipe === equipe ? porCodigo.get(a.codigo) : undefined
    if (atual) atual.qtd -= a.qtd
  }
  return [...porCodigo.values()].filter((i) => i.qtd > 0).sort((a, b) => a.material.localeCompare(b.material, 'pt-BR'))
}

/** Retirado e aplicado da equipe por material, para mostrar a conta do carro. */
export function contaDoCarro(equipe: string, retiradas: Retirada[], aplicados: Aplicado[] = []): Map<string, { retirado: number; aplicado: number }> {
  const conta = new Map<string, { retirado: number; aplicado: number }>()
  const de = (c: string) => conta.get(c) ?? conta.set(c, { retirado: 0, aplicado: 0 }).get(c)!
  for (const r of retiradas) if (r.equipe === equipe) for (const i of r.itens) de(i.codigo).retirado += i.qtd
  for (const a of aplicados) if (a.equipe === equipe) de(a.codigo).aplicado += a.qtd
  return conta
}

// ---------------------------------------------------------------------------
// Mínimo do carro: a mesma regra das bases. Amarelo com algum material até 20% acima do mínimo,
// vermelho com algum abaixo. O nível do carro é o pior entre os materiais com mínimo.

/** Mínimo de um material no carro da equipe. */
export type MinimoCarro = { material: string; codigo: string; unidade: string; minimo: number }

/** Kit mínimo por tipo de equipe: toda equipe do tipo herda. Vazio enquanto RECURSOS.kitMinimo estiver desligado. */
export type KitPorTipo = Record<TipoEquipe, MinimoCarro[]>
export const KIT_VAZIO: KitPorTipo = { Moto: [], 'Moto/Multifuncional': [] }

/**
 * Mínimos que valem para a equipe: o kit do tipo com os ajustes dela por cima.
 * Ajuste muda o mínimo de um material do kit, inclui material fora do kit ou, com mínimo 0, tira o material do kit.
 */
export function minimosDaEquipe(e: Equipe, kit: KitPorTipo = KIT_VAZIO): MinimoCarro[] {
  const porCodigo = new Map((kit[e.tipo] ?? []).map((m) => [m.codigo, m]))
  for (const a of e.ajustesMinimo ?? []) porCodigo.set(a.codigo, a)
  return [...porCodigo.values()].filter((m) => m.minimo > 0)
}

/**
 * Carro comparado ao mínimo: todo material com mínimo aparece (saldo 0 se a equipe não tem),
 * mais o que está no carro fora do kit (mínimo 0, não conta para a cor).
 */
export function estoqueDaEquipe(e: Equipe, retiradas: Retirada[], kit: KitPorTipo = KIT_VAZIO, aplicados: Aplicado[] = []): LinhaEstoque[] {
  const linhas = new Map<string, LinhaEstoque>()
  for (const m of minimosDaEquipe(e, kit)) linhas.set(m.codigo, { material: m.material, codigo: m.codigo, unidade: m.unidade, saldo: 0, minimo: m.minimo })
  for (const i of estoqueDoCarro(e.id, retiradas, aplicados)) {
    const l = linhas.get(i.codigo)
    if (l) l.saldo = i.qtd
    else linhas.set(i.codigo, { material: i.material, codigo: i.codigo, unidade: i.unidade, saldo: i.qtd, minimo: 0 })
  }
  return [...linhas.values()].sort((a, b) => a.material.localeCompare(b.material, 'pt-BR'))
}

/** Nível do carro: o pior material com mínimo. Sem kit nem ajuste, "sem" (cinza). */
export function nivelDaEquipe(e: Equipe, retiradas: Retirada[], kit: KitPorTipo = KIT_VAZIO, aplicados: Aplicado[] = []): Nivel {
  return nivelDoLocal(estoqueDaEquipe(e, retiradas, kit, aplicados).filter((l) => l.minimo > 0))
}

/** Pior nível entre os carros com origem no local, para o aviso no mapa geral. Null quando todos estão normais ou sem mínimo. */
export function nivelDasEquipes(local: CodigoLocal, equipes: Equipe[], retiradas: Retirada[], kit: KitPorTipo = KIT_VAZIO, aplicados: Aplicado[] = []): NivelItem | null {
  const niveis = equipesDaOrigem(local, equipes).map((e) => nivelDaEquipe(e, retiradas, kit, aplicados))
  if (niveis.includes('abaixo')) return 'abaixo'
  if (niveis.includes('proximo')) return 'proximo'
  return null
}

/** Material de um local com saldo, para montar despacho (sempre do 211) ou retirada (211 ou base). */
export type MaterialDoLocal = LinhaEstoque & { serializado: boolean }
export function materiaisDoLocal(linhas: LinhaEstoque[], serializados: Set<string> = new Set()): MaterialDoLocal[] {
  return linhas.filter((l) => l.saldo > 0).map((l) => ({ ...l, serializado: serializados.has(l.codigo) }))
}

/**
 * Resumo por caixa a partir dos seriais: "CX-0418 inteira (16) + 4 de CX-0419 (16)".
 * A conta é pela caixa bipada, não por um número fixo de unidades por caixa.
 */
export function emCaixas(seriais?: string[], caixas: Caixas = {}): string | null {
  if (!seriais?.length) return null
  const porCaixa = new Map<string, number>()
  let avulsos = 0
  for (const x of seriais) {
    const cx = caixaDoSerial(x, caixas)
    if (cx) porCaixa.set(cx, (porCaixa.get(cx) ?? 0) + 1)
    else avulsos++
  }
  const partes = [...porCaixa].map(([cx, n]) => {
    const total = caixas[cx].seriais.length
    return n === total ? `${cx} inteira (${total})` : `${n} de ${cx} (${total})`
  })
  if (avulsos) partes.push(`${avulsos} avulso${avulsos === 1 ? '' : 's'}`)
  return partes.join(' + ')
}

// ---------------------------------------------------------------------------
// Separação no 211: o que foi aprovado e ainda espera o despacho.

export type SeparacaoMaterial = { codigo: string; material: string; unidade: string; total: number; bases: { base: CodigoBase; numero: string; qtd: number }[] }

/** Soma, por material, o que está aprovado e separado para as bases (solicitações aprovadas sem despacho). */
export function consolidarSeparacao(solicitacoes: Solicitacao[]): SeparacaoMaterial[] {
  const porCodigo = new Map<string, SeparacaoMaterial>()
  for (const s of solicitacoes) {
    if (s.situacao !== 'aprovada') continue
    for (const i of s.itens) {
      if (i.aprovado <= 0) continue
      const m = porCodigo.get(i.codigo) ?? { codigo: i.codigo, material: i.material, unidade: i.unidade, total: 0, bases: [] }
      m.total += i.aprovado
      m.bases.push({ base: s.base, numero: s.numero, qtd: i.aprovado })
      porCodigo.set(i.codigo, m)
    }
  }
  return [...porCodigo.values()].sort((a, b) => a.material.localeCompare(b.material, 'pt-BR'))
}

// ---------------------------------------------------------------------------
// Estoque lado a lado: cada material com o saldo em cada local.

export type LinhaMatriz = { codigo: string; material: string; unidade: string; saldos: Partial<Record<CodigoLocal, number>>; total: number }

export function matrizEstoque(estoques: Estoques, locais: CodigoLocal[]): LinhaMatriz[] {
  const linhas = new Map<string, LinhaMatriz>()
  for (const local of locais) {
    for (const l of estoques[local] ?? []) {
      const m = linhas.get(l.codigo) ?? { codigo: l.codigo, material: l.material, unidade: l.unidade, saldos: {}, total: 0 }
      m.saldos[local] = l.saldo
      m.total += l.saldo
      linhas.set(l.codigo, m)
    }
  }
  return [...linhas.values()].sort((a, b) => a.material.localeCompare(b.material, 'pt-BR'))
}

// ---------------------------------------------------------------------------
// Log de eventos (public.eventos): o histórico de cada documento e a aba Logs.

export type ItemEvento = {
  codigo: string
  descricao: string
  unidade: string
  qtd?: number
  solicitado?: number
  aprovado?: number
  motivo?: string
  enviado?: number
  recebido?: number
  sistema?: number
  contado?: number
  diferenca?: number
}
export type Evento = {
  id: number
  quando: string
  /** Data e hora ISO, para ordenar e exportar. */
  ocorridoEm: string
  ator: string
  acao: string
  entidade: string
  codigo: string
  local?: string
  destino?: string
  resumo: string
  detalhes: Record<string, unknown>
  itens: ItemEvento[]
}

/** Rótulo curto de cada tipo de evento. */
export const ROTULO_ACAO: Record<string, string> = {
  'solicitacao.criada': 'Solicitação criada',
  'solicitacao.aprovada': 'Aprovada e separada',
  'solicitacao.cancelada': 'Solicitação cancelada',
  'solicitacao.devolvida': 'Devolvida à gestão',
  'despacho.criado': 'Despacho gerado',
  'entrada.registrada': 'Entrada registrada',
  'despacho.recebido': 'Recebido na base',
  'despacho.encerrado': 'Despacho encerrado',
  'despacho.foto': 'Foto do material',
  'despacho.balcao': 'Retirada no balcão',
  'minimo.kit': 'Kit mínimo',
  'minimo.equipe': 'Kit da equipe',
  'minimo.local': 'Estoque mínimo',
  'guia.anexada': 'Guia assinada',
  'divergencia.justificada': 'Divergência justificada',
  'divergencia.tratada': 'Divergência tratada',
  'retirada.registrada': 'Retirada',
  'saida.registrada': 'Saída',
  'inventario.aberto': 'Contagem aberta',
  'inventario.enviado': 'Contagem enviada',
  'inventario.devolvido': 'Contagem devolvida',
  'inventario.aprovado': 'Inventário aprovado',
  'inventario.cancelado': 'Contagem cancelada',
  'inventario.lancado': 'Inventário lançado',
  'reserva.importada': 'Reserva importada',
  'reserva.arquivada': 'Reserva arquivada',
  'reserva.reativada': 'Reserva reativada',
  'usuario.criado': 'Usuário criado',
  'usuario.alterado': 'Usuário alterado',
  'usuario.atribuicao': 'Atribuição',
  'equipe.criada': 'Equipe cadastrada',
  'equipe.alterada': 'Equipe alterada',
  'material.cadastrado': 'Material cadastrado',
}
export const rotuloAcao = (acao: string) => ROTULO_ACAO[acao] ?? acao

/** Tom do selo de cada evento: alerta para cancelamento e divergência aberta, ok para o que conclui. */
export function tomDoEvento(acao: string): 'ok' | 'alerta' | 'transito' | 'neutro' {
  if (acao === 'divergencia.tratada') return 'ok'
  if (/cancelad|divergencia|devolvid|arquivada/.test(acao)) return 'alerta'
  if (/aprovad|recebido|anexada|encerrado|lancado|foto|reativada|balcao/.test(acao)) return 'ok'
  if (acao === 'despacho.criado' || acao === 'entrada.registrada') return 'transito'
  return 'neutro'
}

/** Planilha do log: uma linha por item (CSV com ponto e vírgula, como o Excel em português abre). */
export function eventosEmCsv(eventos: Evento[]): string {
  const campo = (v: unknown) => {
    const t = v === undefined || v === null ? '' : typeof v === 'number' ? v.toLocaleString('pt-BR') : String(v)
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  const cab = ['Data e hora', 'Quem', 'Evento', 'Documento', 'Local', 'Destino', 'Equipe', 'Matrícula', 'Retirado por', 'Código', 'Material', 'Quantidade', 'Unidade', 'Resumo']
  const linhas = [cab.join(';')]
  for (const e of eventos) {
    const d = e.detalhes
    const comum = [e.quando, e.ator, rotuloAcao(e.acao), e.codigo, e.local, e.destino, d.equipe, d.matricula, d.retirado_por]
    for (const i of e.itens.length ? e.itens : [null]) {
      const qtd = i ? (i.qtd ?? i.contado ?? i.enviado ?? i.aprovado ?? i.solicitado) : undefined
      linhas.push([...comum, i?.codigo, i?.descricao, qtd, i?.unidade, e.resumo].map(campo).join(';'))
    }
  }
  return linhas.join('\r\n')
}
