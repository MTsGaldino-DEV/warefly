/**
 * Montagem dos dados do Início a partir das linhas do banco. Funções puras:
 * a consulta fica em DadosArmazem.tsx, as regras em modelo.ts.
 */
import {
  BASES,
  DIAS_ALERTA_RESERVA,
  type Aplicado,
  dataHora,
  documento,
  ehCodigoBase,
  ehCodigoLocal,
  lerRetirou,
  type AnexoGuia,
  type CodigoBase,
  type CodigoLocal,
  type Colaborador,
  type Consumos,
  type Contagem,
  type Decisao,
  type Despacho,
  type Divergencia,
  type Equipe,
  type Estoques,
  type Evento,
  type Grupo,
  type ItemEvento,
  type ItemSolicitacao,
  type KitPorTipo,
  type MinimoCarro,
  type Reserva,
  type Retirada,
  type Separado,
  type Solicitacao,
  type SituacaoSolicitacao,
} from './modelo'

type MaterialLinha = { codigo_sap: string; descricao: string; unidade: string } | null
type GuiaLinha = { caminho: string; formato: string; anexado_em: string; anexado_por: string }

export type GrupoLinha = { id: string; nome: string; tipo_equipe: 'moto' | 'multifuncional'; ativo: boolean; supervisor_id?: string | null; operador_base_id?: string | null; grupo_locais: { almox_id: string }[] }
export type SaldoLinha = { almox_codigo: string | null; material_id: string | null; codigo_sap: string | null; descricao: string | null; unidade: string | null; saldo: number | null }
export type ConsumoLinha = { almox_codigo: string; codigo_sap: string; quantidade: number }
export type SeparadoLinha = { codigo_sap: string; pedido_id: string; pedido_codigo: string | null; base_codigo: string; qtd: number }
export type PedidoLinha = {
  id: string
  numero: number
  codigo: string | null
  status: string
  solicitante_id: string
  criado_em: string
  solicitado_em: string | null
  observacao: string | null
  devolvido_em?: string | null
  devolvido_por?: string | null
  motivo_devolucao?: string | null
  pedido_itens: { material_id: string; qtd_solicitada: number; qtd_aprovada: number | null; motivo_corte: string | null; materiais: MaterialLinha }[]
  remessas: { numero: number; codigo: string | null } | { numero: number; codigo: string | null }[] | null
}
export type RemessaLinha = {
  id: string
  numero: number
  codigo: string | null
  status: string
  destino_id: string
  enviado_em: string
  enviado_por: string
  data_recebimento: string | null
  conferido_por_nome: string | null
  recebido_registrado_em: string | null
  veiculo: string | null
  observacao: string | null
  pedidos: { numero: number; codigo: string | null } | null
  remessa_itens: { material_id: string; qtd_enviada: number; qtd_recebida: number | null; materiais: MaterialLinha }[]
  guias_assinadas: GuiaLinha[]
  remessa_fotos?: { caminho: string; enviada_em: string; enviada_por: string }[]
  portador_id?: string | null
}
export type SaidaLinha = {
  id: string
  numero: number
  codigo: string | null
  almox_id: string
  registrado_em: string
  registrado_por: string
  equipe_id: string | null
  retirado_por_nome: string | null
  retirado_por_matricula: string | null
  observacao: string | null
  saida_itens: { material_id: string; quantidade: number; materiais: MaterialLinha }[]
  guias_assinadas: GuiaLinha[]
  cancelado_em: string | null
  cancelado_por: string | null
  motivo_cancelamento: string | null
}
/** Mínimo de um material num local (minimos_local). */
export type MinimoLocalLinha = { almox_id: string; material_id: string; qtd: number; materiais: MaterialLinha }
/** Kit do carro por tipo (kit_minimo) e ajuste por equipe (equipe_minimos). */
export type KitLinha = { tipo: string; qtd: number; materiais: MaterialLinha }
export type MinimoEquipeLinha = { equipe_id: string; qtd: number; materiais: MaterialLinha }

const paraMinimo = (qtd: number, m: MaterialLinha): MinimoCarro => ({ material: m?.descricao ?? '', codigo: m?.codigo_sap ?? '', unidade: m?.unidade ?? '', minimo: Number(qtd) })

/** Kit mínimo do carro por tipo de equipe. */
export function montarKit(linhas: KitLinha[]): KitPorTipo {
  const kit: KitPorTipo = { Moto: [], 'Moto/Multifuncional': [] }
  for (const l of linhas) kit[l.tipo === 'moto' ? 'Moto' : 'Moto/Multifuncional'].push(paraMinimo(l.qtd, l.materiais))
  for (const lista of Object.values(kit)) lista.sort((a, b) => a.material.localeCompare(b.material, 'pt-BR'))
  return kit
}

export type EquipeLinha = { id: string; nome: string; frota: string | null; grupo_id: string | null; origem_id: string | null; codigo_zeus?: number | null; equipe_locais: { almox_id: string }[] }
export type ColaboradorLinha = { id: string | null; nome: string | null; matricula: string | null; matricula_cemig: string | null; equipe_id: string | null; ativo: boolean | null }
export type DivergenciaLinha = {
  remessa_item_id: string | null
  remessa_numero: number | null
  remessa_codigo: string | null
  destino_codigo: string | null
  descricao: string | null
  unidade: string | null
  motivo_divergencia: string | null
  diferenca: number | null
  qtd_em_aberto: number | null
  dias_em_aberto: number | null
}
export type ReservaLinha = {
  id?: string
  numero: string
  data_reserva: string | null
  importada_em: string
  atualizada_em: string
  reserva_itens: { qtd_autorizada: number; qtd_retirada: number; materiais: MaterialLinha }[]
  arquivada_em?: string | null
  arquivada_por?: string | null
  motivo_arquivamento?: string | null
}
/** Colunas do log que a tela lê (a coluna de busca fica de fora). */
export const COLUNAS_EVENTO = 'id, ocorrido_em, ator_nome, acao, entidade, codigo, almox_id, destino_id, resumo, detalhes'
export type EventoLinha = {
  id: number
  ocorrido_em: string
  ator_nome: string
  acao: string
  entidade: string
  codigo: string | null
  almox_id: string | null
  destino_id: string | null
  resumo: string
  detalhes: unknown
}
export type ContagemLinha = {
  id: string
  codigo: string | null
  almox_id: string
  status: string
  aberta_em: string
  observacao: string | null
  motivo_devolucao: string | null
  contagem_itens: { material_id: string; qtd_contada: number; materiais: MaterialLinha }[]
}

/** Código do local pelo id do almoxarifado. */
export type CodigoPorId = Map<string, string>

/** Grupos dos supervisores com as bases deles, na ordem do mapa. Base fora de grupo vai para "Sem grupo". */
export function montarGrupos(linhas: GrupoLinha[], codigoDe: CodigoPorId): Grupo[] {
  const ordem = (c: CodigoBase) => BASES.findIndex((b) => b.codigo === c)
  const usadas = new Set<CodigoBase>()
  const grupos: Grupo[] = []
  for (const g of linhas) {
    // O grupo da moto retira em todas as bases, mas não é dono delas.
    if (!g.ativo || g.tipo_equipe !== 'multifuncional') continue
    const bases = g.grupo_locais
      .map((l) => codigoDe.get(l.almox_id) ?? '')
      .filter((c): c is CodigoBase => ehCodigoBase(c) && !usadas.has(c))
      .sort((a, b) => ordem(a) - ordem(b))
    if (!bases.length) continue
    bases.forEach((b) => usadas.add(b))
    grupos.push({ id: g.id, rotulo: g.nome, bases })
  }
  grupos.sort((a, b) => ordem(a.bases[0]) - ordem(b.bases[0]))
  const soltas = BASES.map((b) => b.codigo).filter((c) => !usadas.has(c))
  if (soltas.length) grupos.push({ id: 'sem-grupo', rotulo: 'Sem grupo', bases: soltas })
  return grupos
}

/** Saldo por local com o mínimo cadastrado. Material com saldo zero só aparece se tiver mínimo (fica abaixo). */
export function montarEstoques(linhas: SaldoLinha[], minimos: MinimoLocalLinha[] = [], codigoDe: CodigoPorId = new Map()): Estoques {
  const estoques: Estoques = {}
  for (const l of linhas) {
    const local = l.almox_codigo ?? ''
    const saldo = Number(l.saldo ?? 0)
    if (!ehCodigoLocal(local) || !saldo || !l.codigo_sap) continue
    ;(estoques[local] ??= []).push({ materialId: l.material_id ?? undefined, material: l.descricao ?? l.codigo_sap, codigo: l.codigo_sap, unidade: l.unidade ?? '', saldo, minimo: 0 })
  }
  for (const m of minimos) {
    const local = codigoDe.get(m.almox_id) ?? ''
    if (!ehCodigoLocal(local) || !m.materiais) continue
    const lista = (estoques[local] ??= [])
    const linha = lista.find((l) => l.codigo === m.materiais?.codigo_sap)
    if (linha) linha.minimo = Number(m.qtd)
    else lista.push({ materialId: m.material_id, material: m.materiais.descricao, codigo: m.materiais.codigo_sap, unidade: m.materiais.unidade, saldo: 0, minimo: Number(m.qtd) })
  }
  for (const lista of Object.values(estoques)) lista?.sort((a, b) => a.material.localeCompare(b.material, 'pt-BR'))
  return estoques
}

export function montarConsumos(linhas: ConsumoLinha[]): Consumos {
  const consumos: Consumos = {}
  for (const l of linhas) {
    if (!ehCodigoLocal(l.almox_codigo)) continue
    const local = (consumos[l.almox_codigo] ??= {})
    local[l.codigo_sap] = (local[l.codigo_sap] ?? 0) + Number(l.quantidade)
  }
  return consumos
}

const SITUACAO_PEDIDO: Record<string, SituacaoSolicitacao | undefined> = {
  solicitado: 'aguardando',
  aprovado: 'aprovada',
  em_transito: 'enviada',
  encerrado: 'enviada',
  com_divergencia: 'divergencia',
}

export function decisaoDe(i: Pick<ItemSolicitacao, 'solicitado' | 'disponivel'>, qtd: number): Decisao {
  if (qtd >= i.solicitado) return 'Aprovado'
  if (qtd > 0) return 'Reduzido'
  return i.disponivel === 0 ? 'Sem saldo' : 'Cancelado'
}

/** Número que aparece na tela: o código novo (SOL-, DSP-) ou o número antigo. */
export const numeroDoc = (codigo: string | null | undefined, prefixo: string, numero: number) => codigo ?? documento(prefixo, numero)

/**
 * Solicitações das bases ao 211. Na fila, a sugestão é aprovar até o disponível;
 * depois de aprovada, vale o que foi aprovado. O separado lista o que está
 * reservado para as outras solicitações aprovadas.
 */
export function montarSolicitacoes(
  linhas: PedidoLinha[],
  codigoDe: CodigoPorId,
  disponivel: Map<string, number>,
  estoques: Estoques,
  consumos: Consumos,
  separados: SeparadoLinha[] = [],
  nomes: Map<string, string> = new Map(),
): Solicitacao[] {
  const lista: Solicitacao[] = []
  for (const p of linhas) {
    const base = codigoDe.get(p.solicitante_id) ?? ''
    const situacao = SITUACAO_PEDIDO[p.status]
    if (!ehCodigoBase(base) || !situacao) continue
    const remessa = Array.isArray(p.remessas) ? p.remessas[0] : p.remessas
    const saldos = new Map((estoques[base] ?? []).map((l) => [l.codigo, l.saldo]))
    const itens = p.pedido_itens.map((i): ItemSolicitacao => {
      const codigo = i.materiais?.codigo_sap ?? ''
      const solicitado = Number(i.qtd_solicitada)
      const disp = Math.max(0, disponivel.get(codigo) ?? 0)
      const aprovado = i.qtd_aprovada === null ? Math.min(solicitado, disp) : Number(i.qtd_aprovada)
      const separadoPara = separados
        .filter((x) => x.codigo_sap === codigo && x.pedido_id !== p.id && ehCodigoBase(x.base_codigo))
        .map((x): Separado => ({ base: x.base_codigo as CodigoBase, solicitacao: x.pedido_codigo ?? '', qtd: Number(x.qtd) }))
      return {
        materialId: i.material_id,
        material: i.materiais?.descricao ?? codigo,
        codigo,
        unidade: i.materiais?.unidade ?? '',
        solicitado,
        disponivel: disp,
        consumo90: consumos[base]?.[codigo] ?? 0,
        saldoBase: saldos.get(codigo) ?? 0,
        decisao: decisaoDe({ solicitado, disponivel: disp }, aprovado),
        aprovado,
        separadoPara,
      }
    })
    itens.sort((a, b) => a.material.localeCompare(b.material, 'pt-BR'))
    lista.push({
      id: p.id,
      numero: numeroDoc(p.codigo, 'PED', p.numero),
      base,
      situacao,
      aberta: dataHora(p.solicitado_em ?? p.criado_em),
      despacho: remessa ? numeroDoc(remessa.codigo, 'REM', remessa.numero) : undefined,
      observacao: p.observacao ?? undefined,
      itens,
      ...(p.status === 'solicitado' && p.devolvido_em && p.motivo_devolucao
        ? { devolucao: { motivo: p.motivo_devolucao, em: dataHora(p.devolvido_em), por: nomes.get(p.devolvido_por ?? '') ?? '—' } }
        : {}),
    })
  }
  return lista.sort((a, b) => b.numero.localeCompare(a.numero))
}

/** A guia que vale é a última anexada. */
export function guiaMaisRecente(guias: GuiaLinha[], nomes: Map<string, string>): AnexoGuia | undefined {
  const g = [...guias].sort((a, b) => b.anexado_em.localeCompare(a.anexado_em))[0]
  if (!g) return undefined
  return { arquivo: g.caminho.split('/').pop() ?? g.caminho, formato: g.formato === 'pdf' ? 'pdf' : 'foto', anexadoEm: dataHora(g.anexado_em), anexadoPor: nomes.get(g.anexado_por) ?? '—', caminho: g.caminho }
}

/** Veículo antigo, de antes da coluna própria: ia na observação como "Veículo: ABC1D23". */
export const lerVeiculo = (observacao: string | null | undefined) => /Veículo:\s*([A-Z0-9-]+)/i.exec(observacao ?? '')?.[1]?.toUpperCase() ?? ''

const SITUACAO_REMESSA: Record<string, string> = { em_transito: 'Em trânsito', com_divergencia: 'Com divergência', encerrada: 'Recebido' }

/** Despachos do 211 para as bases (remessas com origem no 211). */
export function montarDespachos(linhas: RemessaLinha[], codigoDe: CodigoPorId, nomes: Map<string, string>): Despacho[] {
  const lista: Despacho[] = []
  for (const r of linhas) {
    const base = codigoDe.get(r.destino_id) ?? ''
    if (!ehCodigoBase(base)) continue
    const recebido = !!r.data_recebimento
    const guia = guiaMaisRecente(r.guias_assinadas, nomes)
    // Retirada no balcão: já está na base; fica no painel só até a guia assinada entrar.
    const balcao = !!r.portador_id
    lista.push({
      id: r.id,
      numero: numeroDoc(r.codigo, 'REM', r.numero),
      base,
      solicitacao: r.pedidos ? numeroDoc(r.pedidos.codigo, 'PED', r.pedidos.numero) : '',
      situacao: balcao ? (guia ? 'Retirado no balcão' : 'Balcão · falta guia') : (SITUACAO_REMESSA[r.status] ?? r.status),
      conferido: recebido ? 100 : 0,
      saida: dataHora(r.enviado_em),
      enviadoPor: nomes.get(r.enviado_por) ?? '—',
      veiculo: r.veiculo ?? lerVeiculo(r.observacao),
      recebidoPor: r.conferido_por_nome ?? undefined,
      recebidoEm: recebido ? dataHora(r.recebido_registrado_em) : undefined,
      itens: r.remessa_itens.map((i) => ({
        materialId: i.material_id,
        material: i.materiais?.descricao ?? '',
        codigo: i.materiais?.codigo_sap ?? '',
        unidade: i.materiais?.unidade ?? '',
        qtd: Number(i.qtd_enviada),
        recebido: i.qtd_recebida === null ? undefined : Number(i.qtd_recebida),
      })),
      alerta: r.status === 'com_divergencia',
      ativo: r.status === 'em_transito' || r.status === 'com_divergencia' || (balcao && !guia),
      guiaAssinada: guia,
      ...(balcao ? { portador: r.conferido_por_nome ?? '—' } : {}),
      fotos: [...(r.remessa_fotos ?? [])]
        .sort((a, b) => a.enviada_em.localeCompare(b.enviada_em))
        .map((f) => ({ caminho: f.caminho, enviadaEm: dataHora(f.enviada_em), enviadaPor: nomes.get(f.enviada_por) ?? '—' })),
    })
  }
  return lista.sort((a, b) => b.numero.localeCompare(a.numero))
}

/** Retiradas de equipe (saídas com equipe), no 211 ou numa base. */
export function montarRetiradas(linhas: SaidaLinha[], codigoDe: CodigoPorId, nomes: Map<string, string>): Retirada[] {
  const lista: Retirada[] = []
  for (const s of linhas) {
    const local = codigoDe.get(s.almox_id) ?? ''
    if (!s.equipe_id || !ehCodigoLocal(local)) continue
    // Retirada antiga guardava a matrícula junto do nome.
    const antigo = lerRetirou(s.retirado_por_nome)
    lista.push({
      id: s.id,
      numero: numeroDoc(s.codigo, 'SAI', s.numero),
      equipe: s.equipe_id,
      local,
      retiradoPor: s.retirado_por_matricula ?? antigo.matricula,
      retiradoPorNome: (s.retirado_por_matricula ? s.retirado_por_nome : antigo.nome) || undefined,
      atendidoPor: nomes.get(s.registrado_por) ?? '—',
      data: dataHora(s.registrado_em),
      itens: s.saida_itens.map((i) => ({ materialId: i.material_id, material: i.materiais?.descricao ?? '', codigo: i.materiais?.codigo_sap ?? '', unidade: i.materiais?.unidade ?? '', qtd: Number(i.quantidade) })),
      observacao: s.observacao ?? undefined,
      guiaAssinada: guiaMaisRecente(s.guias_assinadas, nomes),
      canceladoEm: s.cancelado_em ? dataHora(s.cancelado_em) : undefined,
      canceladoPorNome: s.cancelado_por ? nomes.get(s.cancelado_por) : undefined,
      motivoCancelamento: s.motivo_cancelamento ?? undefined,
    })
  }
  return lista.sort((a, b) => b.numero.localeCompare(a.numero))
}

/** Colaboradores com matrícula; a supervisão é o grupo da equipe atual. */
export function montarColaboradores(linhas: ColaboradorLinha[], equipes: EquipeLinha[], grupos: GrupoLinha[]): Colaborador[] {
  const grupoDaEquipe = new Map(equipes.map((e) => [e.id, grupos.find((g) => g.id === e.grupo_id)?.nome ?? '—']))
  return linhas
    .filter((c) => c.matricula && c.ativo !== false)
    .map((c) => ({
      matricula: c.matricula as string,
      matriculaCemig: c.matricula_cemig || undefined,
      nome: c.nome ?? '',
      supervisor: (c.equipe_id && grupoDaEquipe.get(c.equipe_id)) || '—',
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** Equipes ativas no formato da tela. Código = descrição da equipe; placa = frota. */
export function montarEquipes(linhas: EquipeLinha[], grupos: GrupoLinha[], colaboradores: ColaboradorLinha[], codigoDe: CodigoPorId, minimos: MinimoEquipeLinha[] = []): Equipe[] {
  return linhas
    .map((e): Equipe => {
      const g = grupos.find((x) => x.id === e.grupo_id)
      const origem = e.origem_id ? (codigoDe.get(e.origem_id) ?? '') : ''
      return {
        id: e.id,
        ...(e.codigo_zeus ? { zeus: e.codigo_zeus } : {}),
        codigo: e.nome,
        tipo: g?.tipo_equipe === 'moto' ? 'Moto' : 'Moto/Multifuncional',
        supervisor: g?.nome ?? '—',
        integrantes: colaboradores.filter((c) => c.equipe_id === e.id && c.matricula).map((c) => c.matricula as string),
        bases: e.equipe_locais.map((l) => codigoDe.get(l.almox_id) ?? '').filter(ehCodigoBase),
        placa: e.frota ?? '',
        origem: ehCodigoLocal(origem) ? origem : null,
        ...(minimos.some((m) => m.equipe_id === e.id) ? { ajustesMinimo: minimos.filter((m) => m.equipe_id === e.id).map((m) => paraMinimo(m.qtd, m.materiais)) } : {}),
      }
    })
    .sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR'))
}

const MOTIVO_DIVERGENCIA: Record<string, string> = { falta: 'Falta', sobra: 'Sobra', avaria: 'Avaria', trocado: 'Trocado' }

export function montarDivergencias(linhas: DivergenciaLinha[]): Divergencia[] {
  const lista: Divergencia[] = []
  for (const d of linhas) {
    const base = d.destino_codigo ?? ''
    if (!d.remessa_item_id || !ehCodigoLocal(base)) continue
    const dif = Number(d.diferenca ?? 0)
    const aberto = Number(d.qtd_em_aberto ?? 0)
    lista.push({
      id: d.remessa_item_id,
      despacho: numeroDoc(d.remessa_codigo, 'REM', d.remessa_numero ?? 0),
      base,
      material: d.descricao ?? '',
      motivo: MOTIVO_DIVERGENCIA[d.motivo_divergencia ?? ''] ?? (dif > 0 ? 'Falta' : 'Sobra'),
      qtd: `${dif > 0 ? '−' : '+'}${aberto.toLocaleString('pt-BR')} ${d.unidade ?? ''}`.trim(),
      dias: d.dias_em_aberto ?? 0,
    })
  }
  return lista.sort((a, b) => b.dias - a.dias)
}

/** Bases com divergência aberta, para o alerta no mapa. */
export const basesComAlerta = (divergencias: Divergencia[]): CodigoLocal[] => [...new Set(divergencias.map((d) => d.base))]

const DIA = 86_400_000

/** Reservas CEMIG: dias contados da data da reserva (ou da importação). Com saldo e antiga, alerta. */
/** Eventos do log com os itens lidos dos detalhes. Local e destino viram código. */
export function montarEventos(linhas: EventoLinha[], codigoDe: CodigoPorId): Evento[] {
  const num = (v: unknown) => (v === null || v === undefined || v === '' ? undefined : Number(v))
  return linhas.map((e) => {
    const detalhes = (e.detalhes && typeof e.detalhes === 'object' ? e.detalhes : {}) as Record<string, unknown>
    const brutos = Array.isArray(detalhes.itens) ? (detalhes.itens as Record<string, unknown>[]) : []
    const itens: ItemEvento[] = brutos.map((i) => ({
      codigo: String(i.codigo ?? ''),
      descricao: String(i.descricao ?? ''),
      unidade: String(i.unidade ?? ''),
      qtd: num(i.qtd),
      solicitado: num(i.solicitado),
      aprovado: num(i.aprovado),
      motivo: i.motivo ? String(i.motivo) : undefined,
      enviado: num(i.enviado),
      recebido: num(i.recebido),
      sistema: num(i.sistema),
      contado: num(i.contado),
      diferenca: num(i.diferenca),
    }))
    return {
      id: e.id,
      quando: dataHora(e.ocorrido_em),
      ocorridoEm: e.ocorrido_em,
      ator: e.ator_nome,
      acao: e.acao,
      entidade: e.entidade,
      codigo: e.codigo ?? '',
      local: e.almox_id ? codigoDe.get(e.almox_id) : undefined,
      destino: e.destino_id ? codigoDe.get(e.destino_id) : undefined,
      resumo: e.resumo,
      detalhes,
      itens,
    }
  })
}

export function montarReservas(linhas: ReservaLinha[], hoje: Date = new Date(), nomes: Map<string, string> = new Map()): Reserva[] {
  return linhas
    .map((r): Reserva => {
      const desde = r.data_reserva ? new Date(`${r.data_reserva}T12:00:00`) : new Date(r.importada_em)
      const dias = Math.max(0, Math.floor((hoje.getTime() - desde.getTime()) / DIA))
      const itens = r.reserva_itens
        .map((i) => ({ material: i.materiais?.descricao ?? '', codigo: i.materiais?.codigo_sap ?? '', unidade: i.materiais?.unidade ?? '', autorizado: Number(i.qtd_autorizada), retirado: Number(i.qtd_retirada) }))
        .sort((a, b) => a.material.localeCompare(b.material, 'pt-BR'))
      const comSaldo = itens.some((i) => i.autorizado > i.retirado)
      const arquivada = r.arquivada_em ? { em: dataHora(r.arquivada_em), por: nomes.get(r.arquivada_por ?? '') ?? '—', motivo: r.motivo_arquivamento ?? '' } : undefined
      return { ...(r.id ? { id: r.id } : {}), numero: r.numero, aberta: desde.toLocaleDateString('pt-BR'), dias, alerta: !arquivada && comSaldo && dias > DIAS_ALERTA_RESERVA, itens, ...(arquivada ? { arquivada } : {}) }
    })
    .sort((a, b) => b.dias - a.dias)
}

/** Contagens em andamento (abertas ou enviadas), por local. */
export function montarContagens(linhas: ContagemLinha[], codigoDe: CodigoPorId): Contagem[] {
  const lista: Contagem[] = []
  for (const c of linhas) {
    const local = codigoDe.get(c.almox_id) ?? ''
    if (!ehCodigoLocal(local) || (c.status !== 'aberta' && c.status !== 'enviada')) continue
    lista.push({
      id: c.id,
      codigo: c.codigo ?? '',
      local,
      situacao: c.status,
      aberta: dataHora(c.aberta_em),
      observacao: c.observacao ?? undefined,
      motivoDevolucao: c.motivo_devolucao ?? undefined,
      itens: c.contagem_itens
        .map((i) => ({ materialId: i.material_id, material: i.materiais?.descricao ?? '', codigo: i.materiais?.codigo_sap ?? '', unidade: i.materiais?.unidade ?? '', qtd: Number(i.qtd_contada) }))
        .sort((a, b) => a.material.localeCompare(b.material, 'pt-BR')),
    })
  }
  return lista
}

export type SerialLinha = { serial: string; material_id: string; saida_id: string | null; remessa_id: string | null }

/** Põe os seriais gravados em cada item do documento (retirada pela saida_id, despacho pela remessa_id). */
export function comSeriais<T extends { id: string; itens: { materialId?: string; seriais?: string[] }[] }>(docs: T[], seriais: SerialLinha[], campo: 'saida_id' | 'remessa_id'): T[] {
  const porDoc = new Map<string, Map<string, string[]>>()
  for (const s of seriais) {
    const doc = s[campo]
    if (!doc) continue
    const porMaterial = porDoc.get(doc) ?? porDoc.set(doc, new Map()).get(doc)!
    porMaterial.set(s.material_id, [...(porMaterial.get(s.material_id) ?? []), s.serial])
  }
  return docs.map((d) => {
    const porMaterial = porDoc.get(d.id)
    if (!porMaterial) return d
    return { ...d, itens: d.itens.map((i) => (i.materialId && porMaterial.has(i.materialId) ? { ...i, seriais: [...porMaterial.get(i.materialId)!].sort() } : i)) }
  })
}

export type AplicadoLinha = { equipe_id: string; quantidade: number; data_servico: string; origem: string; materiais: MaterialLinha }

/** Aplicado das equipes (consumos_equipe). */
export function montarAplicados(linhas: AplicadoLinha[]): Aplicado[] {
  return linhas.map((l) => ({
    equipe: l.equipe_id,
    codigo: l.materiais?.codigo_sap ?? '',
    material: l.materiais?.descricao ?? '',
    unidade: l.materiais?.unidade ?? '',
    qtd: Number(l.quantidade),
    data: l.data_servico.split('-').reverse().join('/'),
    origem: l.origem === 'gdis' ? 'gdis' : 'manual',
  }))
}
