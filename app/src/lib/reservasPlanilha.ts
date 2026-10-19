import { lerNumero } from './formato'

/**
 * Planilha de reservas exportada do SAP: o cabeçalho é achado sozinho pelos
 * nomes de coluna mais comuns do relatório de reservas. Obrigatórias: reserva,
 * material e quantidade autorizada. Retirada, descrição, unidade, data e
 * centro são usadas quando existem.
 */

export type CampoReserva = 'reserva' | 'codigo_sap' | 'descricao' | 'unidade' | 'qtd_autorizada' | 'qtd_retirada' | 'data' | 'centro'
export type MapaReserva = Record<CampoReserva, number | null>

/** Linha no formato da rpc_importar_reservas. */
export type LinhaReserva = {
  linha: number
  reserva: string
  codigo_sap: string
  descricao: string | null
  unidade: string | null
  qtd_autorizada: number | null
  qtd_retirada: number | null
  data: string | null
  centro: string | null
}

const OBRIGATORIAS: CampoReserva[] = ['reserva', 'codigo_sap', 'qtd_autorizada']

const NOMES: Record<CampoReserva, string> = {
  reserva: 'Reserva',
  codigo_sap: 'Material',
  descricao: 'Texto breve',
  unidade: 'Unidade',
  qtd_autorizada: 'Qtd. necessária',
  qtd_retirada: 'Qtd. retirada',
  data: 'Data da necessidade',
  centro: 'Centro',
}

const SINONIMOS: Record<CampoReserva, string[]> = {
  reserva: ['reserva', 'n reserva', 'no reserva', 'num reserva', 'numero reserva', 'numero da reserva', 'nº reserva', 'reserva n'],
  codigo_sap: ['material', 'codigo', 'codigo sap', 'cod material', 'codigo do material', 'codigo material', 'cod sap'],
  descricao: ['texto breve material', 'texto breve', 'descricao', 'descricao do material', 'denominacao', 'texto material'],
  unidade: ['umr', 'um', 'unidade', 'unid', 'un', 'umb', 'unidade de medida', 'ume'],
  qtd_autorizada: ['qtd necessaria', 'quantidade necessaria', 'qtd necess', 'qtd autorizada', 'quantidade autorizada', 'qtd reservada', 'quantidade reservada', 'qtd reserva', 'quantidade', 'qtde'],
  qtd_retirada: ['qtd retirada', 'quantidade retirada', 'qtd saida', 'retirado', 'qtd fornecida', 'qtd entregue'],
  data: ['data necessidade', 'data da necessidade', 'dt necessidade', 'data necess', 'data reserva', 'data'],
  centro: ['centro', 'cen'],
}

/** Minúsculas, sem acento, pontuação vira espaço. */
export function normalizarCabecalho(valor: unknown): string {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9º]+/g, ' ')
    .trim()
}

export function detectarMapaReserva(cabecalho: unknown[]): MapaReserva {
  const nomes = cabecalho.map(normalizarCabecalho)
  const usados = new Set<number>()
  const mapa = {} as MapaReserva
  for (const campo of Object.keys(SINONIMOS) as CampoReserva[]) {
    const i = nomes.findIndex((n, k) => !usados.has(k) && SINONIMOS[campo].includes(n))
    mapa[campo] = i === -1 ? null : i
    if (i !== -1) usados.add(i)
  }
  return mapa
}

/** Primeira linha que tem as três colunas obrigatórias. */
export function encontrarCabecalhoReserva(linhas: unknown[][]): number {
  return linhas.findIndex((l) => OBRIGATORIAS.every((c) => detectarMapaReserva(l)[c] !== null))
}

/** Data do SAP (dd.mm.aaaa), brasileira (dd/mm/aaaa), ISO ou número de série do Excel → aaaa-mm-dd. */
export function lerData(valor: unknown): string | null {
  if (valor === null || valor === undefined || valor === '') return null
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    const ms = Math.round((valor - 25569) * 86400 * 1000)
    return new Date(ms).toISOString().slice(0, 10)
  }
  const t = String(valor).trim()
  const br = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(t)
  if (br) return `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t)
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : null
}

function texto(linha: unknown[], i: number | null): string {
  if (i === null) return ''
  const v = linha[i]
  return v === null || v === undefined ? '' : String(v).trim()
}

function numero(linha: unknown[], i: number | null): number | null {
  const t = i === null ? '' : linha[i]
  if (t === null || t === undefined || t === '') return null
  const n = lerNumero(typeof t === 'number' ? t : String(t))
  return Number.isNaN(n) ? Number.NaN : n
}

/**
 * Lê as linhas da planilha. Devolve as linhas no formato da RPC ou o que
 * falta (cabeçalho não achado, número inválido). Linha toda vazia é pulada.
 */
export function lerReservas(linhas: unknown[][]): { linhas: LinhaReserva[]; erros: string[] } {
  const iCab = encontrarCabecalhoReserva(linhas)
  if (iCab === -1) {
    return { linhas: [], erros: [`Não achei o cabeçalho. A planilha precisa das colunas ${OBRIGATORIAS.map((c) => NOMES[c]).join(', ')}.`] }
  }
  const mapa = detectarMapaReserva(linhas[iCab])
  const lidas: LinhaReserva[] = []
  const erros: string[] = []
  linhas.slice(iCab + 1).forEach((l, k) => {
    const linha = iCab + k + 2
    const reserva = texto(l, mapa.reserva)
    const codigo = texto(l, mapa.codigo_sap)
    if (!reserva && !codigo) return
    const autorizada = numero(l, mapa.qtd_autorizada)
    const retirada = numero(l, mapa.qtd_retirada)
    if (Number.isNaN(autorizada)) erros.push(`Linha ${linha}: quantidade autorizada inválida.`)
    if (Number.isNaN(retirada)) erros.push(`Linha ${linha}: quantidade retirada inválida.`)
    lidas.push({
      linha,
      // Excel guarda número de reserva e código como número: sem ".0" no fim.
      reserva: reserva.replace(/\.0+$/, ''),
      codigo_sap: codigo.replace(/\.0+$/, ''),
      descricao: texto(l, mapa.descricao) || null,
      unidade: texto(l, mapa.unidade).toUpperCase() || null,
      qtd_autorizada: Number.isNaN(autorizada) ? null : autorizada,
      qtd_retirada: Number.isNaN(retirada) ? null : retirada,
      data: lerData(mapa.data === null ? null : l[mapa.data]),
      centro: texto(l, mapa.centro) || null,
    })
  })
  if (!lidas.length && !erros.length) erros.push('A planilha não tem nenhuma linha de reserva abaixo do cabeçalho.')
  return { linhas: erros.length ? [] : lidas, erros }
}
