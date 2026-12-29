/** Códigos das transações da visão SAP. São nomes próprios do Warefly, com o prefixo Z. */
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

/** Lê o que foi digitado no campo de comando. Aceita o "/n" do SAP na frente. */
export function resolverComando(texto: string, p: Poderes): { ok: true; transacao: Transacao } | { ok: false; aviso: string } {
  const codigo = texto.trim().toUpperCase().replace(/^\/N/, '').trim()
  const transacao = transacoesDoCargo(p).find((t) => t.codigo === codigo)
  if (transacao) return { ok: true, transacao }
  const existe = (Object.values(CODIGOS) as string[]).includes(codigo)
  return { ok: false, aviso: existe ? `Sem acesso à transação ${codigo}.` : `Transação ${codigo} não existe.` }
}
