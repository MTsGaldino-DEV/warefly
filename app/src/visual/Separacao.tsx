import { motion } from 'motion/react'
import { useState } from 'react'
import { useDados } from './DadosArmazem'
import { Cab } from './Moldura'
import { consolidarSeparacao, matrizEstoque, nomeLocal, type CodigoLocal, type Solicitacao } from './modelo'
import { Contador, Icone, type ConteudoJanela } from './Paineis'

/**
 * Separação no 211 (operador do 211): o que foi aprovado para cada base e
 * ainda precisa ser separado fisicamente e despachado. "Aprovar e separar"
 * reserva o material no sistema; esta lista é o que falta pôr na caminhonete.
 */
export function GavetaSeparacao({ solicitacoes, onAmpliar }: { solicitacoes: Solicitacao[]; onAmpliar: (j: ConteudoJanela) => void }) {
  const [modo, setModo] = useState<'solicitacao' | 'material'>('solicitacao')
  const separadas = solicitacoes.filter((s) => s.situacao === 'aprovada')
  const aguardando = solicitacoes.filter((s) => s.situacao === 'aguardando')
  const materiais = consolidarSeparacao(separadas)
  return (
    <>
      <div className="resumo-base">
        <div>
          <span className={`numero-medio${aguardando.length ? ' atencao' : ''}`}>
            <Contador valor={aguardando.length} />
          </span>
          <span className="sec">aguardando aprovação</span>
        </div>
        <div>
          <span className="numero-medio">
            <Contador valor={separadas.length} />
          </span>
          <span className="sec">para separar e despachar</span>
        </div>
        <div>
          <span className="numero-medio">
            <Contador valor={materiais.length} />
          </span>
          <span className="sec">materiais diferentes</span>
        </div>
      </div>
      <p className="explica">
        Aprovar e separar reserva o material para a base: ele sai do disponível das outras bases, mas continua no 211 até o despacho. Separe o material desta lista, coloque na caminhonete e gere o despacho.
      </p>
      <button type="button" className="botao-v2 claro baixo" onClick={() => onAmpliar({ tipo: 'estoqueLocais' })}>
        <span className="botao-v2-texto">
          <Icone nome="caixa" /> Estoque de cada local, lado a lado
        </span>
      </button>
      <div className="chips-v2" role="group" aria-label="Ver a separação">
        <button type="button" className="chip-v2" aria-pressed={modo === 'solicitacao'} onClick={() => setModo('solicitacao')}>
          Por solicitação <span className="sec">{separadas.length}</span>
        </button>
        <button type="button" className="chip-v2" aria-pressed={modo === 'material'} onClick={() => setModo('material')}>
          Por material <span className="sec">{materiais.length}</span>
        </button>
      </div>
      <div className="lista-simples">
        {modo === 'solicitacao' &&
          separadas.map((s, n) => (
            <motion.div key={s.id} className="linha-cartao" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(n * 0.04, 0.5) }}>
              <div className="linha-estoque-topo">
                <span>
                  {nomeLocal(s.base)} · <span className="mono sec">{s.numero}</span>
                </span>
                <span className="selo ok">Separar</span>
              </div>
              <ul className="lista-separar">
                {s.itens
                  .filter((i) => i.aprovado > 0)
                  .map((i) => (
                    <li key={i.codigo}>
                      <span className="corta">{i.material}</span>
                      <strong className="num">
                        {i.aprovado.toLocaleString('pt-BR')} <span className="sec">{i.unidade}</span>
                      </strong>
                    </li>
                  ))}
              </ul>
              <span className="sec peq">Aberta em {s.aberta}</span>
              <button type="button" className="botao-v2 baixo" onClick={() => onAmpliar({ tipo: 'analise', id: s.id })}>
                <span className="botao-v2-texto">
                  <Icone nome="caminhao" /> Gerar despacho de {s.numero}
                </span>
              </button>
            </motion.div>
          ))}
        {modo === 'material' &&
          materiais.map((m, n) => (
            <motion.div key={m.codigo} className="linha-cartao" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(n * 0.03, 0.5) }}>
              <div className="linha-estoque-topo">
                <span className="corta">{m.material}</span>
                <strong className="num">
                  {m.total.toLocaleString('pt-BR')} <span className="sec">{m.unidade}</span>
                </strong>
              </div>
              <span className="sec peq">
                <span className="mono">{m.codigo}</span> · {m.bases.map((b) => `${b.base} ${b.qtd.toLocaleString('pt-BR')}`).join(' · ')}
              </span>
            </motion.div>
          ))}
        {separadas.length === 0 && <p className="vazio-v2">Nada aprovado esperando despacho. As solicitações aprovadas e separadas aparecem aqui.</p>}
      </div>
      {aguardando.length > 0 && (
        <section className="grupo-lista">
          <h3>Aguardando aprovação</h3>
          <div className="lista-simples">
            {aguardando.map((s) => (
              <button key={s.id} type="button" className="linha-simples" onClick={() => onAmpliar({ tipo: 'analise', id: s.id })}>
                <Icone nome="caixa" />
                <span className="corta">
                  {nomeLocal(s.base)} · <span className="mono sec">{s.numero}</span>
                </span>
                <span className="sec peq">{s.itens.length} mat.</span>
                <Icone nome="seguir" />
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

/** Estoque de cada local lado a lado: o 211 (físico e disponível) e cada base que a pessoa vê. */
export function JanelaEstoqueLocais({ onFechar, onAbrir }: { onFechar: () => void; onAbrir: (j: ConteudoJanela) => void }) {
  const { estoques, grupos, disponivel211 } = useDados()
  const [busca, setBusca] = useState('')
  const [soBases, setSoBases] = useState(false)
  const bases = grupos.flatMap((g) => g.bases).filter((b) => (estoques[b] ?? []).length > 0)
  const locais: CodigoLocal[] = ['211', ...bases]
  const termo = busca.trim().toLowerCase()
  const linhas = matrizEstoque(estoques, locais)
    .filter((l) => !termo || `${l.material} ${l.codigo}`.toLowerCase().includes(termo))
    .filter((l) => !soBases || bases.some((b) => (l.saldos[b] ?? 0) > 0))
  const valor = (n: number | undefined) => (n === undefined ? <span className="sec">—</span> : n.toLocaleString('pt-BR'))
  return (
    <>
      <Cab icone="caixa" titulo="Estoque por local" subtitulo={`211 Geral e ${bases.length} ${bases.length === 1 ? 'base com estoque' : 'bases com estoque'} · saldo de hoje`} onFechar={onFechar} />
      <div className="janela-corpo">
        <div className="barra-filtros">
          <label className="busca-v2">
            <Icone nome="busca" />
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Material ou código SAP" aria-label="Buscar material" />
          </label>
          <div className="chips-v2" role="group" aria-label="Filtro">
            <button type="button" className="chip-v2" aria-pressed={!soBases} onClick={() => setSoBases(false)}>
              Todos <span className="sec">{matrizEstoque(estoques, locais).length}</span>
            </button>
            <button type="button" className="chip-v2" aria-pressed={soBases} onClick={() => setSoBases(true)}>
              Com saldo em base
            </button>
          </div>
        </div>
        <div className="tabela-matriz-rolagem">
          <table className="tabela-matriz">
            <thead>
              <tr>
                <th scope="col">Material</th>
                <th scope="col" className="num" title="Físico no 211 Geral">
                  211
                </th>
                <th scope="col" className="num" title="Disponível no 211 (físico menos o separado para as bases)">
                  211 disp.
                </th>
                {bases.map((b) => (
                  <th key={b} scope="col" className="num">
                    <button type="button" className="link-coluna" title={`Estoque de ${nomeLocal(b)}`} onClick={() => onAbrir({ tipo: 'local', codigo: b })}>
                      {b}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.codigo}>
                  <th scope="row">
                    <span className="corta">{l.material}</span>
                    <span className="mono sec peq">
                      {l.codigo} · {l.unidade}
                    </span>
                  </th>
                  <td className="num">{valor(l.saldos['211'])}</td>
                  <td className="num sec">{valor(disponivel211.get(l.codigo))}</td>
                  {bases.map((b) => (
                    <td key={b} className={`num${l.saldos[b] === 0 ? ' texto-alerta' : ''}`}>
                      {valor(l.saldos[b])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {linhas.length === 0 && <p className="vazio-v2">Nenhum material com esse filtro.</p>}
        </div>
      </div>
    </>
  )
}
