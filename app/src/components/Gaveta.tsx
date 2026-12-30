import { useEffect, useId, useRef, type ReactNode } from 'react'

const FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'

/**
 * Painel lateral para criar e editar sem sair da lista. Fecha no ✕ ou no Esc
 * (clicar fora não fecha, para não perder o que foi digitado).
 */
export function Gaveta({ titulo, sub, onFechar, children }: { titulo: ReactNode; sub?: ReactNode; onFechar: () => void; children: ReactNode }) {
  const id = useId()
  const painel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    painel.current?.focus()
    return () => antes?.focus?.()
  }, [])

  function tecla(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      // Com a lista suspensa aberta, o Esc é dela (o alvo é a opção).
      if (e.target instanceof HTMLOptionElement) return
      e.stopPropagation()
      onFechar()
    }
    if (e.key !== 'Tab' || !painel.current) return
    const itens = [...painel.current.querySelectorAll<HTMLElement>(FOCAVEIS)]
    const primeiro = itens[0]
    const ultimo = itens[itens.length - 1]
    if (e.shiftKey && (document.activeElement === primeiro || document.activeElement === painel.current)) {
      e.preventDefault()
      ultimo?.focus()
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault()
      primeiro?.focus()
    }
  }

  return (
    <div className="gaveta-veu">
      <div ref={painel} className="gaveta-painel" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} onKeyDown={tecla}>
        <div className="gaveta-topo">
          <div>
            <h2 id={id}>{titulo}</h2>
            {sub && <p className="sec peq">{sub}</p>}
          </div>
          <button type="button" className="botao fantasma peq" aria-label="Fechar painel" onClick={onFechar}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
