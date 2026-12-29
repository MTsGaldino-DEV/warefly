/** Alternador entre a visão panorâmica (mapa) e a visão no estilo SAP. */
import { motion } from 'motion/react'
import type { Visao } from './visao'

const OPCOES: { id: Visao; rotulo: string }[] = [
  { id: 'panoramica', rotulo: 'Panorâmica' },
  { id: 'sap', rotulo: 'SAP' },
]

export function PilulaVisao({ visao, onTrocar }: { visao: Visao; onTrocar: (v: Visao) => void }) {
  return (
    <div className="pilula-visao" role="group" aria-label="Visão">
      {OPCOES.map((o) => (
        <button key={o.id} type="button" className="pilula" aria-pressed={visao === o.id} onClick={() => onTrocar(o.id)}>
          {visao === o.id && <motion.span layoutId="visao-ativa" className="pilula-fundo" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
          <span>{o.rotulo}</span>
        </button>
      ))}
    </div>
  )
}
