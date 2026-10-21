/** Colunas da planilha que o TraceOne importa na atribuição de medidores. */
export const COLUNAS_TRACEONE = ['Material (SAP)', 'N° de série do medidor', 'Matrícula do recebedor', 'Data de atribuição'] as const

export type SerialAtribuido = { materialSap: string; serial: string; matricula: string; data: string }

/** "2026-10-21" → "21/10/2026". */
const dataBr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

/** Matriz da planilha: o cabeçalho e uma linha por serial, na ordem da data. */
export function linhasTraceOne(lista: SerialAtribuido[]): string[][] {
  const ordenada = [...lista].sort((a, b) => a.data.localeCompare(b.data) || a.serial.localeCompare(b.serial))
  return [[...COLUNAS_TRACEONE], ...ordenada.map((l) => [l.materialSap, l.serial, l.matricula, dataBr(l.data)])]
}

/** Seriais sem matrícula de quem recebeu não entram no TraceOne: a planilha avisa antes. */
export const semMatricula = (lista: SerialAtribuido[]) => lista.filter((l) => !l.matricula.trim())

export const nomeArquivoTraceOne = (de: string, ate: string) => `traceone-medidores-${de}-a-${ate}.xlsx`
