import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Colaborador } from '../visual/modelo'

function semAcento(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function combina(c: Colaborador, termo: string, digitos: string): boolean {
  if (digitos && (c.matricula.includes(digitos) || (c.matriculaCemig?.includes(digitos) ?? false))) return true
  return termo.length >= 2 && semAcento(c.nome).includes(termo)
}

/** Campo de busca por nome, matrícula Engelmig ou matrícula CEMIG; o valor digitado continua sendo a matrícula em uso. */
export function ColaboradorBusca({
  colaboradores,
  value,
  onChange,
  onEscolher,
  rotulo = 'Matrícula de quem retira',
  placeholder = 'Nome, matrícula Engelmig ou CEMIG',
  autoFocus,
}: {
  colaboradores: Colaborador[]
  value: string
  onChange: (v: string) => void
  onEscolher?: (c: Colaborador) => void
  rotulo?: string
  placeholder?: string
  autoFocus?: boolean
}) {
  const [aberto, setAberto] = useState(false)
  const [ativo, setAtivo] = useState(0)
  const id = useId()
  const fechar = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancelarFechamento = () => {
    if (fechar.current) clearTimeout(fechar.current)
    fechar.current = null
  }
  useEffect(() => cancelarFechamento, [])

  const resultados = useMemo(() => {
    const termo = semAcento(value.trim())
    const digitos = value.replace(/\D/g, '')
    if (!termo && !digitos) return []
    return colaboradores.filter((c) => combina(c, termo, digitos)).slice(0, 20)
  }, [colaboradores, value])

  function escolher(c: Colaborador) {
    onChange(c.matricula)
    onEscolher?.(c)
    setAberto(false)
    setAtivo(0)
  }

  return (
    <div className="busca">
      <label className="campo-bloco">
        <span>{rotulo}</span>
        <input
          className="campo-texto grande"
          value={value}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={aberto && resultados.length > 0}
          aria-controls={id}
          autoComplete="off"
          autoFocus={autoFocus}
          onChange={(e) => {
            cancelarFechamento()
            onChange(e.target.value)
            setAberto(true)
            setAtivo(0)
          }}
          onFocus={() => {
            cancelarFechamento()
            setAberto(true)
          }}
          onBlur={() => {
            fechar.current = setTimeout(() => setAberto(false), 150)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setAtivo((a) => Math.min(a + 1, resultados.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setAtivo((a) => Math.max(a - 1, 0))
            } else if (e.key === 'Enter' && resultados[ativo]) {
              e.preventDefault()
              escolher(resultados[ativo])
            } else if (e.key === 'Escape') {
              setAberto(false)
            }
          }}
        />
      </label>
      {aberto && resultados.length > 0 && (
        <div className="busca-resultados" id={id} role="listbox">
          {resultados.map((c, i) => (
            <button
              type="button"
              key={c.matricula}
              role="option"
              aria-selected={i === ativo}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => escolher(c)}
            >
              {c.nome} <span className="mono sec">{c.matricula}{c.matriculaCemig ? ` · CEMIG ${c.matriculaCemig}` : ''}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
