/** Busca, filtro por coluna, ordenação e exportação da tabela da visão SAP. */
import { dataOrdenavel } from '../modelo'

export type Valor = string | number
export type Coluna = { id: string; titulo: string; num?: boolean; data?: boolean; mono?: boolean }
/** `busca` é texto que a pesquisa acha mas a tabela não mostra. */
export type LinhaBase = { id: string; celulas: Record<string, Valor>; busca?: string }
export type Ordem = { coluna: string; sentido: 1 | -1 } | null

export const textoDe = (v: Valor) => (typeof v === 'number' ? v.toLocaleString('pt-BR') : v)

const semAcento = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function filtrar<L extends LinhaBase>(linhas: L[], busca: string): L[] {
  const termo = semAcento(busca.trim())
  if (!termo) return linhas
  return linhas.filter((l) => semAcento([...Object.values(l.celulas).map(textoDe), l.busca ?? ''].join('\n')).includes(termo))
}

/** Valores marcados em cada coluna; coluna sem nada marcado não filtra. */
export type Filtros = Record<string, string[]>

const exibido = <L extends LinhaBase>(l: L, coluna: string) => textoDe(l.celulas[coluna] ?? '')

export function filtrarColunas<L extends LinhaBase>(linhas: L[], filtros: Filtros): L[] {
  const ativos = Object.entries(filtros).filter(([, marcados]) => marcados.length)
  if (!ativos.length) return linhas
  return linhas.filter((l) => ativos.every(([coluna, marcados]) => marcados.includes(exibido(l, coluna))))
}

/** Os valores que a coluna tem nessas linhas, sem repetir e na ordem da própria coluna. */
export function valoresDaColuna<L extends LinhaBase>(linhas: L[], coluna: Coluna): string[] {
  return [...new Set(ordenar(linhas, [coluna], { coluna: coluna.id, sentido: 1 }).map((l) => exibido(l, coluna.id)))]
}

/** Célula sem valor para ordenar: vai para o fim nos dois sentidos. */
const vazia = (v: Valor | undefined, c: Coluna) => (c.num ? typeof v !== 'number' : v === undefined || v === '' || v === '—')

export function ordenar<L extends LinhaBase>(linhas: L[], colunas: Coluna[], ordem: Ordem): L[] {
  const coluna = colunas.find((c) => c.id === ordem?.coluna)
  if (!ordem || !coluna) return linhas
  return [...linhas].sort((a, b) => {
    const x = a.celulas[coluna.id]
    const y = b.celulas[coluna.id]
    if (vazia(x, coluna) || vazia(y, coluna)) return Number(vazia(x, coluna)) - Number(vazia(y, coluna))
    const d = coluna.num
      ? (x as number) - (y as number)
      : coluna.data
        ? dataOrdenavel(String(x)).localeCompare(dataOrdenavel(String(y)))
        : String(x).localeCompare(String(y), 'pt-BR', { numeric: true })
    return d * ordem.sentido
  })
}

/** Clique no cabeçalho: crescente, decrescente, sem ordem. */
export function proximaOrdem(atual: Ordem, coluna: string): Ordem {
  if (atual?.coluna !== coluna) return { coluna, sentido: 1 }
  return atual.sentido === 1 ? { coluna, sentido: -1 } : null
}

/** Separador ';' para o Excel em pt-BR. Texto que começa como fórmula ganha apóstrofo e não é executado. */
export function paraCsv(colunas: Coluna[], linhas: LinhaBase[]): string {
  const celula = (v: Valor) => {
    const texto = typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : textoDe(v)
    return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
  }
  return [colunas.map((c) => celula(c.titulo)), ...linhas.map((l) => colunas.map((c) => celula(l.celulas[c.id] ?? '')))]
    .map((l) => l.join(';'))
    .join('\r\n')
}
