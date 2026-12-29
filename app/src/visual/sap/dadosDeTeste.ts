/** Dados fixos dos testes da visão SAP. Nada aqui vai para a tela. */
import type { Poderes } from '../DadosArmazem'

export const poderes = (p: Partial<Poderes> = {}): Poderes => ({
  opera211: false, aprova: false, gestao: false, bases: [], locais: [], veReservas: false,
  importaReservas: false, veDivergencias: false, ehEquipe: false, supervisiona: [], ehAdmin: false, ...p,
})
export const ADMIN = poderes({ opera211: true, aprova: true, gestao: true, bases: ['ITN'], locais: ['211', 'ITN'], veReservas: true, importaReservas: true, veDivergencias: true, ehAdmin: true })
export const OPERADOR_211 = poderes({ opera211: true, locais: ['211'], veReservas: true, veDivergencias: true })
export const OPERADOR_BASE = poderes({ bases: ['ITN'], locais: ['ITN'] })
export const EQUIPE = poderes({ ehEquipe: true, locais: ['ITN'] })
