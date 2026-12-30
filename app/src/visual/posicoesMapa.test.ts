import { describe, expect, it } from 'vitest'
import type { CodigoBase, Grupo } from './modelo'
import { ALTURA_BASE, LARGURA_BASE, posicoesDoMapa } from './posicoesMapa'

const g = (id: string, ...bases: string[]): Grupo => ({ id, rotulo: id, bases: bases as CodigoBase[] })
const REDE = [g('Pedro', 'ITN', 'TRM'), g('Vinicius', 'RSP', 'AIM', 'CPN'), g('Victor', 'MNT', 'ITB', 'CRC'), g('Elton', 'SMS', 'SJE', 'SEF')]
const caixas = (r: ReturnType<typeof posicoesDoMapa>) => Object.values(r.bases) as { x: number; y: number }[]

describe('posicoesDoMapa', () => {
  it('na tela larga, todas as bases ficam na mesma linha, na ordem dos grupos', () => {
    const r = posicoesDoMapa(REDE, false)
    expect(new Set(caixas(r).map((p) => p.y))).toEqual(new Set([404]))
    expect([r.bases.ITN, r.bases.TRM, r.bases.RSP].map((p) => p?.x)).toEqual([0, 105, 270])
    expect(r.reserva).toEqual({ x: 40, y: 50 })
  })

  it('na tela estreita, os grupos vão de dois em dois e nada se sobrepõe', () => {
    const r = posicoesDoMapa(REDE, true)
    const ps = caixas(r)
    expect(new Set(ps.map((p) => p.y)).size).toBe(2)
    expect(Math.max(...ps.map((p) => p.x + LARGURA_BASE)) - Math.min(...ps.map((p) => p.x))).toBeLessThanOrEqual(700)
    for (const [i, a] of ps.entries()) for (const b of ps.slice(i + 1)) expect(Math.abs(a.x - b.x) >= LARGURA_BASE || Math.abs(a.y - b.y) >= ALTURA_BASE).toBe(true)
  })

  it('na tela estreita, a linha que desce para a segunda fileira passa entre as bases da primeira', () => {
    const r = posicoesDoMapa(REDE, true)
    for (const p of caixas(r)) expect(p.x + LARGURA_BASE <= r.centro || p.x >= r.centro).toBe(true)
  })

  it('na tela estreita, o supervisor de um grupo só continua com ele no centro', () => {
    const r = posicoesDoMapa([REDE[1]], true)
    expect(r.grupos.Vinicius.x).toBe(r.centro)
    expect(r.bases.AIM!.x + LARGURA_BASE / 2).toBe(r.centro)
  })
})
