import { useSyncExternalStore } from 'react'

/**
 * Mesmo corte do armazem.css: daqui para baixo o painel e os cartões não cabem por cima do mapa,
 * e ele ganha um lugar só dele (ao lado do painel; até 800 px, abaixo).
 */
export const CONSULTA_ESTREITA = '(max-width: 1240px)'

const consulta = () => (typeof window.matchMedia === 'function' ? window.matchMedia(CONSULTA_ESTREITA) : null)

function ouvir(avisar: () => void) {
  const c = consulta()
  c?.addEventListener('change', avisar)
  return () => c?.removeEventListener('change', avisar)
}

/** Acompanha a largura da tela, inclusive quando a pessoa gira o aparelho. */
export function useTelaEstreita(): boolean {
  return useSyncExternalStore(ouvir, () => consulta()?.matches ?? false)
}
