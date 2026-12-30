import { useEffect, useRef } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useSessao } from '../../auth/SessaoContext'
import { Aviso } from '../../components/ui'
import { gruposVisiveis, ROTA_ADMIN } from '../../lib/admin'
import { contagemPorRota, usePendencias, type Pendencia } from '../../lib/pendencias'

/** Telas que se protegem sozinhas: quem não tem Administração vê o aviso ou o conteúdo delas. */
const COM_GUARDA = /^\/(cadastros|admin\/(materiais|unidades|almoxarifados|saldo-inicial))(\/|$)/

export type ContextoAdmin = { pendencias: Pendencia[] }

const dentroDe = (rota: string, base: string) => rota === base || (base !== ROTA_ADMIN && rota.startsWith(`${base}/`))

/**
 * Moldura da administração e dos cadastros: menu lateral por assunto e a tela
 * escolhida ao lado. O admin vê tudo; a gestora, só o que já acessava.
 */
export function Administracao() {
  const { ehAdmin, ehGestora } = useSessao()
  const local = useLocation()
  const grupos = gruposVisiveis({ ehAdmin, ehGestora })
  const rota = local.pathname.replace(/\/$/, '') || '/'
  const pendencias = usePendencias({ ehAdmin, ativo: grupos.length > 0, rota })
  const menu = useRef<HTMLElement>(null)
  // No celular o menu rola de lado: deixa o item atual à vista.
  useEffect(() => {
    menu.current?.querySelector('[aria-current=page]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [rota])

  // Não há menu do topo fora do Início: o caminho de volta fica aqui.
  const voltar = (
    <Link className="voltar" to="/">
      ← Início
    </Link>
  )
  // A chave remonta só a tela, para não sobrar formulário de uma na outra.
  const tela = <Outlet key={rota} context={{ pendencias } satisfies ContextoAdmin} />

  if (grupos.length === 0) {
    if (!COM_GUARDA.test(rota)) return <Aviso tipo="erro">Acesso restrito ao administrador e à gestão do almoxarifado.</Aviso>
    return (
      <div className="pilha">
        {voltar}
        {tela}
      </div>
    )
  }

  const itens = grupos.flatMap((g) => g.itens)
  // Sub-aba que este perfil não vê: abre a Visão geral. Cadastros e saldo inicial se protegem sozinhos.
  const permitida =
    ehAdmin || rota.startsWith('/cadastros/') || itens.some((i) => dentroDe(rota, i.para))
  if (!permitida) return <Navigate to={ROTA_ADMIN} replace />

  const contagem = contagemPorRota(pendencias)
  return (
    <div className="adm">
      <aside className="adm-menu">
        {voltar}
        <div className="adm-titulo">Administração</div>
        <nav ref={menu} aria-label="Administração">
          {grupos.map((g) => (
            <div key={g.nome} className="adm-grupo">
              {g.nome && <span className="adm-grupo-nome">{g.nome}</span>}
              {g.itens.map((i) => (
                <NavLink key={i.para} to={i.para} end={i.para === ROTA_ADMIN}>
                  {i.rotulo}
                  {!!contagem[i.para] && (
                    <span className="badge atencao" title={`${contagem[i.para]} pendente(s)`}>
                      {contagem[i.para]}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
          {ehAdmin && (
            <NavLink className="adm-rodape" to="/admin/sobre">
              Sobre
            </NavLink>
          )}
        </nav>
      </aside>
      <div className="adm-conteudo">{tela}</div>
    </div>
  )
}
