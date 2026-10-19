import { useEffect, useMemo, useState } from 'react'
import { useSessao } from '../../auth/SessaoContext'
import { MaterialBusca, MaterialRotulo } from '../../components/MaterialBusca'
import { Aviso, Campo, PaginaTopo, Vazio } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { lerNumero } from '../../lib/formato'
import { supabase } from '../../lib/supabase'

type Qual = 'local' | 'kit' | 'equipe'
type Linha = { material_id: string; qtd: string }

const QUAIS: { valor: Qual; rotulo: string; ajuda: string }[] = [
  { valor: 'local', rotulo: 'Estoque mínimo de um local', ajuda: 'Abaixo do mínimo o local fica vermelho no mapa; até 20% acima, amarelo.' },
  { valor: 'kit', rotulo: 'Kit do carro por tipo de equipe', ajuda: 'Toda equipe do tipo herda o kit. O carro abaixo do kit fica vermelho no mapa da base.' },
  { valor: 'equipe', rotulo: 'Ajuste do kit de uma equipe', ajuda: 'Muda o kit só desta equipe. Quantidade 0 tira o material do kit dela.' },
]
const TIPOS = [
  { valor: 'multifuncional', rotulo: 'Moto/Multifuncional' },
  { valor: 'moto', rotulo: 'Moto' },
] as const

/**
 * Administração › Mínimos (gestora e admin): estoque mínimo de cada local,
 * kit mínimo do carro por tipo de equipe e ajuste por equipe. Gravar troca a
 * lista inteira; cada gravação entra no log.
 */
export function Minimos() {
  const { almoxarifados } = useSessao()
  const locais = almoxarifados.filter((a) => a.tipo === 'regional' || a.tipo === 'base')
  const [qual, setQual] = useState<Qual>('local')
  const [alvo, setAlvo] = useState('')
  const [equipes, setEquipes] = useState<{ id: string; nome: string }[]>([])
  const [estado, setEstado] = useState<{ chave: string; linhas: Linha[] } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)
  const chave = `${qual}:${alvo}`
  const usados = useMemo(() => new Set((estado?.linhas ?? []).map((l) => l.material_id)), [estado])

  useEffect(() => {
    let ativo = true
    supabase
      .from('equipes')
      .select('id, nome')
      .eq('ativa', true)
      .order('nome')
      .then(({ data }) => ativo && setEquipes(data ?? []))
    return () => {
      ativo = false
    }
  }, [])

  useEffect(() => {
    if (!alvo) return
    let ativo = true
    const consulta =
      qual === 'local'
        ? supabase.from('minimos_local').select('material_id, qtd').eq('almox_id', alvo)
        : qual === 'kit'
          ? supabase.from('kit_minimo').select('material_id, qtd').eq('tipo', alvo as 'moto' | 'multifuncional')
          : supabase.from('equipe_minimos').select('material_id, qtd').eq('equipe_id', alvo)
    consulta.then(({ data, error }) => {
      if (!ativo) return
      if (error) setErro(mensagemErro(error))
      setEstado({ chave, linhas: (data ?? []).map((l) => ({ material_id: l.material_id, qtd: String(l.qtd).replace('.', ',') })) })
    })
    return () => {
      ativo = false
    }
  }, [qual, alvo, chave])

  const linhas = estado?.chave === chave ? estado.linhas : null
  const mudar = (f: (l: Linha[]) => Linha[]) => {
    setEstado((e) => (e ? { ...e, linhas: f(e.linhas) } : e))
    setOk(null)
    setErro(null)
  }

  async function salvar() {
    if (!linhas) return
    const itens = linhas.map((l) => ({ material_id: l.material_id, qtd: lerNumero(l.qtd) }))
    if (itens.some((i) => Number.isNaN(i.qtd) || i.qtd < 0)) return setErro('Preencha todas as quantidades com números de zero para cima.')
    setGravando(true)
    setErro(null)
    try {
      const { error } =
        qual === 'local'
          ? await supabase.rpc('rpc_definir_minimos_local', { p_almox_id: alvo, p_itens: itens })
          : qual === 'kit'
            ? await supabase.rpc('rpc_definir_kit_minimo', { p_tipo: alvo as 'moto' | 'multifuncional', p_itens: itens })
            : await supabase.rpc('rpc_definir_minimos_equipe', { p_equipe_id: alvo, p_itens: itens })
      if (error) throw error
      // Zero sai da lista do local e do kit; na equipe fica (tira o material do kit dela).
      if (qual !== 'equipe') mudar((l) => l.filter((x) => lerNumero(x.qtd) > 0))
      setOk('Mínimos gravados. O mapa passa a usar estes valores na próxima atualização do Início.')
    } catch (e) {
      setErro(mensagemErro(e))
    } finally {
      setGravando(false)
    }
  }

  const ajuda = QUAIS.find((q) => q.valor === qual)?.ajuda
  return (
    <div className="pilha">
      <PaginaTopo titulo="Mínimos" sub="Estoque mínimo dos locais e kit mínimo do carro das equipes. Só a gestão do almoxarifado e o administrador alteram." />
      <div className="cartao linha-fim">
        <Campo rotulo="O que definir">
          <select
            value={qual}
            onChange={(e) => {
              setQual(e.target.value as Qual)
              setAlvo('')
              setOk(null)
            }}
          >
            {QUAIS.map((q) => (
              <option key={q.valor} value={q.valor}>
                {q.rotulo}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo={qual === 'local' ? 'Local' : qual === 'kit' ? 'Tipo de equipe' : 'Equipe'} style={{ minWidth: 260 }}>
          <select value={alvo} onChange={(e) => setAlvo(e.target.value)}>
            <option value="">Escolha</option>
            {qual === 'local' &&
              locais.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.codigo} · {a.nome}
                </option>
              ))}
            {qual === 'kit' &&
              TIPOS.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.rotulo}
                </option>
              ))}
            {qual === 'equipe' &&
              equipes.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nome}
                </option>
              ))}
          </select>
        </Campo>
      </div>
      {ajuda && <p className="sec">{ajuda}</p>}
      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{ok}</Aviso>
      {!alvo ? (
        <Vazio>Escolha {qual === 'local' ? 'o local' : qual === 'kit' ? 'o tipo de equipe' : 'a equipe'} para ver e editar os mínimos.</Vazio>
      ) : !linhas ? (
        <p className="sec">Carregando…</p>
      ) : (
        <>
          <div className="tabela-envoltorio">
            <table aria-label="Mínimos">
              <thead>
                <tr>
                  <th>Material</th>
                  <th style={{ width: 160 }}>Mínimo</th>
                  <th style={{ width: 90 }} />
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.material_id}>
                    <td>
                      <MaterialRotulo id={l.material_id} compacto />
                    </td>
                    <td>
                      <input
                        inputMode="decimal"
                        value={l.qtd}
                        aria-label="Quantidade mínima"
                        onChange={(e) => mudar((ls) => ls.map((x) => (x.material_id === l.material_id ? { ...x, qtd: e.target.value } : x)))}
                      />
                    </td>
                    <td className="acoes-celula">
                      <button type="button" className="botao fantasma" onClick={() => mudar((ls) => ls.filter((x) => x.material_id !== l.material_id))}>
                        Tirar
                      </button>
                    </td>
                  </tr>
                ))}
                {linhas.length === 0 && (
                  <tr>
                    <td colSpan={3} className="sec">
                      Nenhum mínimo definido. Adicione os materiais abaixo.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="cartao linha-fim">
            <div style={{ flex: 1, minWidth: 260 }}>
              <MaterialBusca rotulo="Adicionar material" excluir={usados} onEscolher={(m) => mudar((ls) => [...ls, { material_id: m.id, qtd: '' }])} />
            </div>
            <button type="button" className="botao primario" onClick={() => void salvar()} disabled={gravando}>
              {gravando ? 'Gravando…' : 'Gravar mínimos'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
