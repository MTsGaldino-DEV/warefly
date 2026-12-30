/** Geometria padrão do mapa geral (unidades do mapa). */
import type { CodigoBase, Grupo } from './modelo'

type Ponto = { x: number; y: number }

export const LARGURA_BASE = 100
/** Bloco da base com o código e o nome embaixo. */
export const ALTURA_BASE = 150
export const LARGURA_211 = 600
const PASSO_BASE = 105
/** Grupos separados por um respiro maior que o das bases. */
const RESPIRO_GRUPO = 65
const Y_GRUPO = 338
const Y_BASE = 404
/** Tela estreita: grupos por fileira e distância entre as fileiras. */
const GRUPOS_POR_FILEIRA = 2
const PASSO_FILEIRA = 240

const larguraDe = (bases: number) => bases * PASSO_BASE - (PASSO_BASE - LARGURA_BASE)

/**
 * Onde fica cada base, o centro de cada grupo e o centro do desenho.
 * Tela larga: todas as bases numa linha. Tela estreita: grupos em fileiras de dois, em colunas
 * iguais, para o mapa caber na largura do celular com o nome das bases ainda legível.
 */
export function posicoesDoMapa(grupos: Grupo[], estreita: boolean) {
  const bases: Partial<Record<CodigoBase, Ponto>> = {}
  const centros: Record<string, Ponto> = {}
  const porFileira = estreita ? GRUPOS_POR_FILEIRA : Math.max(grupos.length, 1)
  const coluna = larguraDe(Math.max(1, ...grupos.map((g) => g.bases.length)))
  let fim = 0
  for (let i = 0; i < grupos.length; i += porFileira) {
    const fileira = grupos.slice(i, i + porFileira)
    const y = (i / porFileira) * PASSO_FILEIRA
    // Última fileira incompleta: fica no meio.
    let cursor = estreita && i > 0 ? ((porFileira - fileira.length) * (coluna + RESPIRO_GRUPO)) / 2 : 0
    for (const g of fileira) {
      const largura = larguraDe(g.bases.length)
      const espaco = estreita ? coluna : largura
      const inicio = cursor + (espaco - largura) / 2
      g.bases.forEach((b, n) => (bases[b] = { x: inicio + n * PASSO_BASE, y: Y_BASE + y }))
      centros[g.id] = { x: cursor + espaco / 2, y: Y_GRUPO + y }
      fim = Math.max(fim, cursor + espaco)
      cursor += espaco + RESPIRO_GRUPO
    }
  }
  const centro = fim / 2
  // Na tela estreita não há lugar ao lado do 211: o 3256 sobe.
  const reserva = estreita ? { x: centro - LARGURA_211 / 2, y: -210 } : { x: 40, y: 50 }
  return { bases, grupos: centros, centro, reserva }
}
