import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

/**
 * Lista de seleção presa a um campo: abre ao clicar ou digitar, fecha com Esc, Tab ou clique fora,
 * e anda pelas setas. `raiz` envolve o campo e a lista.
 */
export function useLista<T>(itens: T[], onEscolher: (item: T) => void) {
  const [aberto, setAberto] = useState(false)
  const [ativo, setAtivo] = useState(0)
  const raiz = useRef<HTMLDivElement>(null)

  const abrir = (indice = 0) => {
    setAtivo(Math.max(0, indice))
    setAberto(true)
  }
  const fechar = () => setAberto(false)
  const escolher = (item: T) => {
    onEscolher(item)
    fechar()
  }

  useEffect(() => {
    if (!aberto) return
    // Fecha depois do clique, e não na perda de foco: assim a tela não anda antes de o clique valer.
    const fora = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false)
    }
    document.addEventListener('click', fora, true)
    return () => document.removeEventListener('click', fora, true)
  }, [aberto])

  useEffect(() => {
    if (aberto) raiz.current?.querySelector('[role="option"][aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [aberto, ativo])

  const teclas = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!aberto) return abrir()
      setAtivo((a) => Math.max(0, Math.min(a + (e.key === 'ArrowDown' ? 1 : -1), itens.length - 1)))
    } else if (e.key === 'Enter' && aberto && itens[ativo]) {
      e.preventDefault()
      escolher(itens[ativo])
    } else if (e.key === 'Escape' && aberto) {
      e.preventDefault()
      e.stopPropagation()
      fechar()
    } else if (e.key === 'Tab') fechar()
  }

  return { aberto, ativo, raiz, abrir, fechar, escolher, teclas }
}
