/** Menu principal por cargo. Vale para a visão panorâmica e para a SAP. */
import type { Poderes } from './DadosArmazem'
import { RECURSOS } from './modelo'

export type AbaMenu = 'solicitacoes' | 'separacao' | 'despachos' | 'estoque' | 'reservas' | 'equipes' | 'divergencias'

const MENU: { tipo: AbaMenu; rotulo: string }[] = [
  { tipo: 'solicitacoes', rotulo: 'Solicitações' },
  { tipo: 'separacao', rotulo: 'Separação' },
  { tipo: 'despachos', rotulo: 'Despachos' },
  { tipo: 'estoque', rotulo: 'Estoque' },
  ...(RECURSOS.reservas ? [{ tipo: 'reservas' as const, rotulo: 'Reservas' }] : []),
  { tipo: 'equipes', rotulo: 'Equipes' },
  { tipo: 'divergencias', rotulo: 'Divergências' },
]

/**
 * Equipe só consulta o estoque. Reservas: operador do 211, gestão, admin. Separação: quem opera o 211.
 * Divergências: o operador de base não vê.
 */
export function menuDoCargo(p: Poderes) {
  return MENU.filter((m) => {
    if (p.ehEquipe) return m.tipo === 'estoque'
    if (m.tipo === 'reservas') return p.veReservas
    if (m.tipo === 'separacao') return p.opera211
    if (m.tipo === 'divergencias') return p.veDivergencias
    return true
  })
}

/** Texto do número de pendências no item Solicitações, nas duas visões. */
export const tituloPendentes = (n: number) => `${n} ${n === 1 ? 'solicitação pendente' : 'solicitações pendentes'}`
