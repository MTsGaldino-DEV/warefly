/** Telas da visão SAP por cargo. Os códigos são identificadores internos: não aparecem na tela. */
import type { Poderes } from '../DadosArmazem'
import { menuDoCargo, type AbaMenu } from '../menu'

export type CodigoTransacao = 'ZWF01' | 'ZWF02' | 'ZWF03' | 'ZWF04' | 'ZWF05' | 'ZWF06' | 'ZWF07'
export type Transacao = { codigo: CodigoTransacao; aba: AbaMenu; nome: string }

const CODIGOS: Record<AbaMenu, CodigoTransacao> = {
  estoque: 'ZWF01', solicitacoes: 'ZWF02', despachos: 'ZWF03', separacao: 'ZWF04',
  reservas: 'ZWF05', equipes: 'ZWF06', divergencias: 'ZWF07',
}

export function transacoesDoCargo(p: Poderes): Transacao[] {
  return menuDoCargo(p)
    .map((m) => ({ codigo: CODIGOS[m.tipo], aba: m.tipo, nome: m.rotulo }))
    .sort((a, b) => a.codigo.localeCompare(b.codigo))
}
