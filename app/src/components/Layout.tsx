import { Outlet, useLocation } from 'react-router-dom'

/**
 * Moldura das telas logadas. O Início (Armazem) desenha a própria barra e abre os menus em gavetas;
 * cadastros e Administração abrem pelo endereço ou pelo menu da conta.
 */
export function Layout() {
  const local = useLocation()
  // A moldura da administração não remonta ao trocar de tela (ela mesma recarrega o conteúdo).
  const chave = /^\/(admin|cadastros)(\/|$)/.test(local.pathname) ? 'administracao' : local.pathname
  return (
    <div className="app foco">
      <main className="conteudo-foco" key={chave}>
        <Outlet />
      </main>
    </div>
  )
}
