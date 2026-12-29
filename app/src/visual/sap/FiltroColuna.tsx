/** Filtro de coluna no jeito do Excel: caixa com os valores para marcar. Nada marcado mostra tudo. */
import { useLayoutEffect, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  titulo: string
  /** Valores oferecidos; calculados só quando a caixa abre. */
  valores: () => string[]
  marcados: string[]
  onMarcar: (marcados: string[]) => void
}

const LARGURA = 260
const semAcento = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function FiltroColuna({ titulo, valores, marcados, onMarcar }: Props) {
  const [aberto, setAberto] = useState(false)
  const [procura, setProcura] = useState('')
  const [lugar, setLugar] = useState({ top: 0, left: 0, maxHeight: 0 })
  const botao = useRef<HTMLButtonElement>(null)
  const caixa = useRef<HTMLDivElement>(null)

  const fechar = () => {
    setAberto(false)
    setProcura('')
  }

  // A caixa fica fora da tabela, para não ser cortada; acompanha o botão quando a tela rola ou muda.
  useLayoutEffect(() => {
    if (!aberto) return
    const posicionar = () => {
      const r = botao.current!.getBoundingClientRect()
      // Não passa do fim da tela: a lista de valores rola dentro da caixa.
      setLugar({ top: r.bottom, left: Math.max(0, Math.min(r.right - LARGURA, window.innerWidth - LARGURA)), maxHeight: Math.max(160, window.innerHeight - r.bottom - 8) })
    }
    posicionar()
    window.addEventListener('resize', posicionar)
    window.addEventListener('scroll', posicionar, true)
    return () => {
      window.removeEventListener('resize', posicionar)
      window.removeEventListener('scroll', posicionar, true)
    }
  }, [aberto])

  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => {
      const alvo = e.target as Node
      if (!caixa.current?.contains(alvo) && !botao.current?.contains(alvo)) fechar()
    }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  }, [aberto])

  const tecla = (e: KeyboardEvent) => {
    // F2 aqui dentro não abre o documento por trás da caixa.
    e.stopPropagation()
    if (e.key !== 'Escape') return
    e.preventDefault()
    fechar()
    botao.current?.focus()
  }

  const termo = semAcento(procura.trim())
  const lista = aberto ? valores().filter((v) => semAcento(v || '(em branco)').includes(termo)) : []
  const alternar = (v: string) => onMarcar(marcados.includes(v) ? marcados.filter((m) => m !== v) : [...marcados, v])

  return (
    <>
      <button
        ref={botao}
        type="button"
        className={marcados.length ? 'sap-funil ativo' : 'sap-funil'}
        aria-label={marcados.length ? `Filtrar ${titulo} (${marcados.length} marcados)` : `Filtrar ${titulo}`}
        aria-expanded={aberto}
        onClick={() => (aberto ? fechar() : setAberto(true))}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={marcados.length ? 'M3 5h18l-7 8v6l-4-2v-4z' : 'M6 9l6 6 6-6'} />
        </svg>
      </button>
      {aberto &&
        createPortal(
          <div ref={caixa} className="sap-filtro-caixa" role="dialog" aria-label={`Filtro de ${titulo}`} style={lugar} onKeyDown={tecla}>
            <input type="search" aria-label="Procurar valor" placeholder="Procurar..." value={procura} onChange={(e) => setProcura(e.target.value)} autoFocus />
            <button type="button" disabled={!marcados.length} onClick={() => onMarcar([])}>
              Limpar seleção
            </button>
            <div className="sap-filtro-lista">
              {lista.map((v) => (
                <label key={v}>
                  <input type="checkbox" checked={marcados.includes(v)} onChange={() => alternar(v)} />
                  <span>{v || '(em branco)'}</span>
                </label>
              ))}
              {!lista.length && <p>Nenhum valor.</p>}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
