import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

let sessao = { ehAdmin: true, ehGestora: false }

vi.mock('../../auth/SessaoContext', () => ({ useSessao: () => sessao }))
vi.mock('../../lib/pendencias', () => ({
  usePendencias: () => [{ id: 'sem-cargo', quantidade: 2, para: '/admin/usuarios?cargo=sem' }],
  contagemPorRota: () => ({ '/admin/usuarios': 2 }),
}))

const { Administracao } = await import('./Administracao')

afterEach(cleanup)

function abrir(rota: string, quem = { ehAdmin: true, ehGestora: false }) {
  sessao = quem
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route element={<Administracao />}>
          <Route path="admin" element={<p>tela visao</p>} />
          <Route path="admin/usuarios" element={<p>tela usuarios</p>} />
          <Route path="admin/minimos" element={<p>tela minimos</p>} />
          <Route path="admin/materiais" element={<p>tela materiais</p>} />
          <Route path="cadastros/equipes" element={<p>tela equipes</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

const semAcesso = { ehAdmin: false, ehGestora: false }
const gestora = { ehAdmin: false, ehGestora: true }

describe('moldura da administração', () => {
  it('marca só a tela atual no menu e mostra o número de pendências', () => {
    abrir('/admin/usuarios')
    const usuarios = screen.getByRole('link', { name: /Usuários/ })
    expect(usuarios.getAttribute('aria-current')).toBe('page')
    expect(usuarios.textContent).toBe('Usuários2')
    expect(screen.getByRole('link', { name: 'Visão geral' }).getAttribute('aria-current')).toBeNull()
    expect(screen.getByText('tela usuarios')).not.toBeNull()
  })

  it('gestora que abre uma tela de admin volta para a Visão geral', () => {
    abrir('/admin/usuarios', gestora)
    expect(screen.getByText('tela visao')).not.toBeNull()
    expect(screen.queryByRole('link', { name: /Usuários/ })).toBeNull()
  })

  it('quem não tem Administração abre um cadastro sem o menu', () => {
    abrir('/cadastros/equipes', semAcesso)
    expect(screen.getByText('tela equipes')).not.toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Administração' })).toBeNull()
  })

  it('quem não tem Administração não entra nas telas dela', () => {
    abrir('/admin/minimos', semAcesso)
    expect(screen.queryByText('tela minimos')).toBeNull()
    expect(screen.getByRole('alert').textContent).toBe('Acesso restrito ao administrador e à gestão do almoxarifado.')
  })

  it('tela com guarda própria é quem avisa', () => {
    abrir('/admin/materiais', semAcesso)
    expect(screen.getByText('tela materiais')).not.toBeNull()
  })
})
