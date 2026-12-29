/** Baixa um texto como arquivo CSV. */
export function baixar(nome: string, texto: string) {
  // BOM: o Excel abre o CSV em UTF-8 com os acentos certos.
  const url = URL.createObjectURL(new Blob(['﻿', texto], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  URL.revokeObjectURL(url)
}
