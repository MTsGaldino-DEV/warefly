/** Qual visão do Início a pessoa usa. Fica guardada no navegador. */
import { useState } from 'react'

export type Visao = 'panoramica' | 'sap'
export const CHAVE_VISAO = 'warefly:visao'

/** Navegador que bloqueia o armazenamento fica sempre na panorâmica ao abrir. */
export function lerVisao(): Visao {
  try {
    return localStorage.getItem(CHAVE_VISAO) === 'sap' ? 'sap' : 'panoramica'
  } catch {
    return 'panoramica'
  }
}

export function useVisao(): [Visao, (v: Visao) => void] {
  const [visao, setVisao] = useState(lerVisao)
  const trocar = (v: Visao) => {
    setVisao(v)
    try {
      localStorage.setItem(CHAVE_VISAO, v)
    } catch {
      // Sem armazenamento, a escolha vale só enquanto a página estiver aberta.
    }
  }
  return [visao, trocar]
}
