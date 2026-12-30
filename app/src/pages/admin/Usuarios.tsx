import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useSessao } from "../../auth/SessaoContext";
import { Gaveta } from "../../components/Gaveta";
import {
  Aviso,
  Campo,
  Carregando,
  PaginaTopo,
  StatusBadge,
} from "../../components/ui";
import { mensagemErro } from "../../lib/erros";
import { CARGOS, cargosDoUsuario, type Cargo } from "../../lib/perfis";
import {
  supabase,
  type Almox,
  type Atribuicao,
  type Enum,
  type Perfil,
} from "../../lib/supabase";
import { dadosOuErro, listaOuErro, useConsulta } from "../../lib/useConsulta";

type Grupo = {
  id: string;
  nome: string;
  ativo: boolean;
  supervisor_id: string | null;
  operador_base_id: string | null;
};
type Membro = { colaborador_id: string; equipes: { nome: string } | null };
type Filtro = "todos" | Cargo | "sem" | "inativos";

/** As RPCs aceitam nulo (tira a pessoa do grupo), mas o tipo gerado não sabe. */
const semUsuario = (id: string | null) => id as string;

const ROTULO = Object.fromEntries(
  CARGOS.map((c) => [c.id, c.rotulo]),
) as Record<Cargo, string>;

/**
 * Usuários do Warefly (só o admin): cadastro, senha e cargos num lugar só.
 * Os cargos continuam sendo o papel admin, as atribuições nos locais e os
 * grupos; a equipe é vinculada na tela de Equipes.
 */
export function AdminUsuarios() {
  const { almoxarifados, recarregarPerfil, perfil: eu } = useSessao();
  const [selecionado, setSelecionado] = useState<string | "novo" | null>(null);
  const [busca, setBusca] = useState("");
  // A Visão geral abre a lista já filtrada por quem está sem cargo.
  const [parametros] = useSearchParams();
  const [filtro, setFiltro] = useState<Filtro>(
    parametros.get("cargo") === "sem" ? "sem" : "todos",
  );
  const [abaInicial, setAbaInicial] = useState<Aba>("Dados");
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const consulta = useConsulta(async () => {
    const [perfis, atribuicoes, grupos, membros] = await Promise.all([
      listaOuErro(supabase.from("perfis").select("*").order("nome")),
      listaOuErro(supabase.from("atribuicoes").select("*")),
      listaOuErro(
        supabase
          .from("grupos")
          .select("id, nome, ativo, supervisor_id, operador_base_id")
          .order("nome"),
      ),
      listaOuErro(
        supabase
          .from("equipe_membros")
          .select("colaborador_id, equipes(nome)")
          .is("fim", null),
      ),
    ]);
    return {
      perfis,
      atribuicoes,
      grupos: grupos as Grupo[],
      membros: membros as unknown as Membro[],
    };
  }, []);

  const dados = consulta.dados;
  const ctx = useMemo(
    () => ({
      almoxarifados,
      atribuicoes: dados?.atribuicoes ?? [],
      grupos: dados?.grupos ?? [],
      membros: dados?.membros ?? [],
    }),
    [almoxarifados, dados],
  );
  const perfis = dados?.perfis ?? [];
  const comCargos = perfis.map((p) => ({ p, cargos: cargosDoUsuario(p, ctx) }));
  const termo = busca.trim().toLowerCase();
  const lista = comCargos.filter(({ p, cargos }) => {
    if (
      termo &&
      ![p.nome, p.email, p.matricula, p.matricula_cemig].some((t) =>
        t?.toLowerCase().includes(termo),
      )
    )
      return false;
    if (filtro === "inativos") return !p.ativo;
    if (filtro === "sem") return p.ativo && cargos.length === 0;
    if (filtro !== "todos") return cargos.includes(filtro);
    return true;
  });
  const atual =
    selecionado && selecionado !== "novo"
      ? (perfis.find((p) => p.id === selecionado) ?? null)
      : null;

  function abrir(id: string | null, aba: Aba = "Dados") {
    setErro(null);
    setOk(null);
    setAbaInicial(aba);
    setSelecionado(id);
  }

  async function executar(fn: () => Promise<unknown>, mensagem: string) {
    setErro(null);
    setOk(null);
    try {
      await fn();
      setOk(mensagem);
      await consulta.recarregar();
      if (selecionado === eu?.id) await recarregarPerfil();
      return true;
    } catch (e) {
      setErro(mensagemErro(e));
      return false;
    }
  }

  return (
    <div className="pilha">
      <PaginaTopo
        titulo="Usuários"
        sub="Cadastro, senha e cargos de quem usa o Warefly. Um usuário pode somar cargos, como supervisor de um grupo e operador de base de outro."
        acoes={
          <button type="button" className="botao primario" onClick={() => abrir("novo")}>
            Novo usuário
          </button>
        }
      />
      <Aviso tipo="erro">{selecionado ? null : erro}</Aviso>
      <Aviso tipo="sucesso">{selecionado ? null : ok}</Aviso>
      {consulta.carregando && <Carregando />}
      <Aviso tipo="erro">{consulta.erro}</Aviso>

      <div className="linha-fim">
        <Campo rotulo="Buscar" style={{ flex: "1 1 260px" }}>
          <input
            type="search"
            placeholder="Nome, e-mail ou matrícula"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </Campo>
        <Campo rotulo="Cargo" style={{ minWidth: 220 }}>
          <select
            value={filtro}
            onChange={(e) => setFiltro(e.target.value as Filtro)}
          >
            <option value="todos">Todos</option>
            {CARGOS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.rotulo}
              </option>
            ))}
            <option value="sem">Ativos sem cargo</option>
            <option value="inativos">Inativos</option>
          </select>
        </Campo>
      </div>

      <div className="tabela-envoltorio">
          <table aria-label="Usuários">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Cargos</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {lista.map(({ p, cargos }) => (
                <tr
                  key={p.id}
                  className="clicavel"
                  onClick={() => abrir(p.id)}
                  aria-selected={p.id === selecionado}
                >
                  <td>
                    <button type="button" className="botao-link">
                      {p.nome}
                    </button>
                    <div className="sec peq">
                      {p.email}
                      {(p.matricula || p.matricula_cemig) &&
                        ` · ${[p.matricula, p.matricula_cemig].filter(Boolean).join(" / ")}`}
                    </div>
                  </td>
                  <td>
                    <div className="chips">
                      {cargos.map((c) => (
                        <StatusBadge
                          key={c}
                          tom={
                            c === "admin"
                              ? "alerta"
                              : c === "equipe"
                                ? "transito"
                                : "info"
                          }
                        >
                          {ROTULO[c]}
                        </StatusBadge>
                      ))}
                      {p.ativo && cargos.length === 0 && (
                        <span className="sec peq">Sem cargo</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <StatusBadge tom={p.ativo ? "ok" : "neutro"}>
                      {p.ativo ? "Ativo" : "Inativo"}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
              {!consulta.carregando && lista.length === 0 && (
                <tr>
                  <td colSpan={3} className="sec">
                    Nenhum usuário com esse filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
      </div>

      {selecionado === "novo" ? (
        <Gaveta titulo="Novo usuário" onFechar={() => abrir(null)}>
          <Aviso tipo="erro">{erro}</Aviso>
          <NovoUsuario
            onCriar={async (dados) => {
              let id: string | null = null;
              const deu = await executar(async () => {
                id = await dadosOuErro(
                  supabase.rpc("rpc_admin_criar_usuario", dados),
                );
              }, `${dados.p_nome.trim()} cadastrado. Agora marque os cargos.`);
              if (deu && id) {
                setAbaInicial("Cargos");
                setSelecionado(id);
              }
              return deu;
            }}
          />
        </Gaveta>
      ) : atual && dados ? (
        <Gaveta titulo={atual.nome} sub={atual.email} onFechar={() => abrir(null)}>
          <Aviso tipo="erro">{erro}</Aviso>
          <Aviso tipo="sucesso">{ok}</Aviso>
          <DetalheUsuario
            key={atual.id}
            abaInicial={abaInicial}
            perfil={atual}
            cargos={cargosDoUsuario(atual, ctx)}
            souEu={atual.id === eu?.id}
            almoxarifados={almoxarifados}
            atribuicoes={dados.atribuicoes.filter(
              (a) => a.usuario_id === atual.id,
            )}
            grupos={dados.grupos}
            nomes={new Map(perfis.map((p) => [p.id, p.nome]))}
            equipe={
              dados.membros.find((m) => m.colaborador_id === atual.id)?.equipes
                ?.nome ?? null
            }
            executar={executar}
          />
        </Gaveta>
      ) : null}
    </div>
  );
}

const ABAS = ["Dados", "Cargos", "Senha"] as const;
type Aba = (typeof ABAS)[number];

type Executar = (
  fn: () => Promise<unknown>,
  mensagem: string,
) => Promise<boolean>;

function NovoUsuario({
  onCriar,
}: {
  onCriar: (dados: {
    p_email: string;
    p_nome: string;
    p_matricula: string;
    p_matricula_cemig: string;
    p_senha: string;
    p_admin: boolean;
  }) => Promise<boolean>;
}) {
  const [email, setEmail] = useState("");
  const [nome, setNome] = useState("");
  const [matricula, setMatricula] = useState("");
  const [cemig, setCemig] = useState("");
  const [senha, setSenha] = useState("");
  const [admin, setAdmin] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    await onCriar({
      p_email: email,
      p_nome: nome,
      p_matricula: matricula,
      p_matricula_cemig: cemig,
      p_senha: senha,
      p_admin: admin,
    });
    setEnviando(false);
  }

  return (
    <form className="pilha" onSubmit={enviar} aria-label="Novo usuário">
      <p className="sec peq">
        A pessoa entra com o e-mail e a senha daqui. Os cargos você marca logo
        depois de cadastrar.
      </p>
      <div className="grade-2">
        <Campo rotulo="Nome *">
          <input
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
          />
        </Campo>
        <Campo rotulo="E-mail *" ajuda="É o login.">
          <input
            required
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Campo>
        <Campo rotulo="Matrícula Engelmig" ajuda="Só números.">
          <input
            inputMode="numeric"
            value={matricula}
            onChange={(e) => setMatricula(e.target.value)}
          />
        </Campo>
        <Campo
          rotulo="Matrícula CEMIG"
          ajuda="Ex.: e252135. Informe ao menos uma das duas."
        >
          <input value={cemig} onChange={(e) => setCemig(e.target.value)} />
        </Campo>
        <CampoSenha rotulo="Senha *" valor={senha} onMudar={setSenha} />
        <label className="linha" style={{ alignSelf: "center" }}>
          <input
            type="checkbox"
            style={{ width: "auto", minHeight: 0 }}
            checked={admin}
            onChange={(e) => setAdmin(e.target.checked)}
          />
          Administrador
        </label>
      </div>
      <div className="acoes">
        <button className="botao primario" type="submit" disabled={enviando}>
          {enviando ? "Cadastrando…" : "Cadastrar usuário"}
        </button>
      </div>
    </form>
  );
}

function CampoSenha({
  rotulo,
  valor,
  onMudar,
}: {
  rotulo: string;
  valor: string;
  onMudar: (v: string) => void;
}) {
  const [ver, setVer] = useState(false);
  return (
    <div className="pilha" style={{ gap: "var(--esp-2)" }}>
      <div className="linha-fim">
        <Campo rotulo={rotulo} style={{ flex: 1 }}>
          <input
            required
            minLength={8}
            type={ver ? "text" : "password"}
            autoComplete="new-password"
            value={valor}
            onChange={(e) => onMudar(e.target.value)}
          />
        </Campo>
        <button
          type="button"
          className="botao fantasma peq"
          aria-pressed={ver}
          onClick={() => setVer(!ver)}
        >
          {ver ? "Ocultar" : "Mostrar"}
        </button>
      </div>
      <span className="sec peq">
        Mínimo de 8 caracteres. Passe para a pessoa por um canal seguro.
      </span>
    </div>
  );
}

function DetalheUsuario({
  perfil,
  cargos,
  souEu,
  almoxarifados,
  atribuicoes,
  grupos,
  nomes,
  equipe,
  executar,
  abaInicial,
}: {
  abaInicial: Aba;
  perfil: Perfil;
  cargos: Cargo[];
  souEu: boolean;
  almoxarifados: Almox[];
  atribuicoes: Atribuicao[];
  grupos: Grupo[];
  nomes: Map<string, string>;
  equipe: string | null;
  executar: Executar;
}) {
  const [nome, setNome] = useState(perfil.nome);
  const [matricula, setMatricula] = useState(perfil.matricula ?? "");
  const [cemig, setCemig] = useState(perfil.matricula_cemig ?? "");
  const [senha, setSenha] = useState("");
  const [aba, setAba] = useState<Aba>(abaInicial);

  const regionais = almoxarifados.filter(
    (a) => a.tipo === "regional" && a.ativo,
  );
  const bases = almoxarifados
    .filter((a) => a.tipo === "base" && a.ativo)
    .sort((a, b) => a.codigo.localeCompare(b.codigo));
  const gruposAtivos = grupos.filter((g) => g.ativo);
  const tem = (almox: string, funcao: Enum<"funcao_atribuicao">) =>
    atribuicoes.some((a) => a.almox_id === almox && a.funcao === funcao);

  const salvarCadastro = () =>
    executar(
      () =>
        dadosOuErro(
          supabase.rpc("rpc_salvar_colaborador", {
            p_id: perfil.id,
            p_nome: nome,
            p_matricula: matricula,
            p_matricula_cemig: cemig,
            p_ativo: perfil.ativo,
            p_papel: perfil.papel,
          }),
        ),
      `${nome.trim()} atualizado.`,
    );

  const situacao = (
    mudanca: { ativo?: boolean; admin?: boolean },
    mensagem: string,
  ) =>
    executar(
      () =>
        dadosOuErro(
          supabase.rpc("rpc_admin_situacao_usuario", {
            p_id: perfil.id,
            p_ativo: mudanca.ativo ?? perfil.ativo,
            p_admin: mudanca.admin ?? perfil.papel === "admin",
          }),
        ),
      mensagem,
    );

  const atribuir = (
    linhas: { almox_id: string; funcao: Enum<"funcao_atribuicao"> }[],
    ligar: boolean,
    mensagem: string,
  ) =>
    executar(async () => {
      if (ligar) {
        await dadosOuErro(
          supabase.from("atribuicoes").upsert(
            linhas.map((l) => ({ ...l, usuario_id: perfil.id })),
            {
              onConflict: "almox_id,usuario_id,funcao",
              ignoreDuplicates: true,
            },
          ),
        );
      } else {
        for (const l of linhas) {
          await dadosOuErro(
            supabase
              .from("atribuicoes")
              .delete()
              .eq("almox_id", l.almox_id)
              .eq("usuario_id", perfil.id)
              .eq("funcao", l.funcao),
          );
        }
      }
    }, mensagem);

  const nomeDe = (id: string | null) =>
    id ? (nomes.get(id) ?? "outro usuário") : null;

  return (
    <div className="pilha">
      <div className="nav-pilulas" role="tablist" aria-label="Partes do cadastro">
        {ABAS.map((a) => (
          <button
            key={a}
            type="button"
            role="tab"
            aria-selected={aba === a}
            aria-pressed={aba === a}
            onClick={() => setAba(a)}
          >
            {a}
          </button>
        ))}
      </div>

      {aba === "Dados" && (
      <form
        className="cartao pilha"
        aria-label="Cadastro"
        onSubmit={(e) => {
          e.preventDefault();
          void salvarCadastro();
        }}
      >
        <div>
          <StatusBadge tom={perfil.ativo ? "ok" : "neutro"}>
            {perfil.ativo ? "Ativo" : "Inativo"}
          </StatusBadge>
        </div>
        <div className="grade-2">
          <Campo rotulo="Nome">
            <input
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
            />
          </Campo>
          <Campo rotulo="Matrícula Engelmig">
            <input
              value={matricula}
              onChange={(e) => setMatricula(e.target.value)}
            />
          </Campo>
          <Campo rotulo="Matrícula CEMIG">
            <input value={cemig} onChange={(e) => setCemig(e.target.value)} />
          </Campo>
        </div>
        <div className="acoes">
          {!souEu && (
            <button
              type="button"
              className="botao fantasma"
              onClick={() =>
                situacao(
                  { ativo: !perfil.ativo },
                  perfil.ativo
                    ? `${perfil.nome} inativado. Não entra mais e saiu da equipe.`
                    : `${perfil.nome} reativado.`,
                )
              }
            >
              {perfil.ativo ? "Inativar" : "Reativar"}
            </button>
          )}
          <button className="botao primario" type="submit">
            Salvar cadastro
          </button>
        </div>
      </form>
      )}

      {aba === "Cargos" && (
      <section className="cartao pilha" aria-label="Cargos">
        {!perfil.ativo && (
          <Aviso tipo="atencao">
            Usuário inativo: os cargos ficam guardados, mas ele não entra.
          </Aviso>
        )}

        <OpcaoCargo cargo="admin">
          <Marcar
            rotulo="Administrador"
            marcado={cargos.includes("admin")}
            desabilitado={souEu}
            ajuda={
              souEu
                ? "Você não tira o seu próprio acesso de administrador."
                : undefined
            }
            onMudar={(v) =>
              situacao(
                { admin: v },
                v
                  ? `${perfil.nome} agora é administrador.`
                  : `${perfil.nome} deixou de ser administrador.`,
              )
            }
          />
        </OpcaoCargo>

        <OpcaoCargo cargo="gestora">
          {regionais.map((r) => (
            <Marcar
              key={r.id}
              rotulo={`Gestora do ${r.codigo}`}
              marcado={tem(r.id, "responsavel")}
              onMudar={(v) =>
                atribuir(
                  [{ almox_id: r.id, funcao: "responsavel" }],
                  v,
                  v
                    ? `${perfil.nome} é gestão do ${r.codigo}.`
                    : `${perfil.nome} saiu da gestão do ${r.codigo}.`,
                )
              }
            />
          ))}
        </OpcaoCargo>

        <OpcaoCargo cargo="operador211">
          {regionais.map((r) => (
            <Marcar
              key={r.id}
              rotulo={`Operador do ${r.codigo}`}
              marcado={tem(r.id, "operador")}
              onMudar={(v) =>
                atribuir(
                  [{ almox_id: r.id, funcao: "operador" }],
                  v,
                  v
                    ? `${perfil.nome} opera o ${r.codigo}.`
                    : `${perfil.nome} não opera mais o ${r.codigo}.`,
                )
              }
            />
          ))}
        </OpcaoCargo>

        <OpcaoCargo cargo="supervisor">
          <p className="sec peq">
            Bases que ele supervisiona (solicita e consulta o estoque):
          </p>
          <div className="grade-cartoes">
            {bases.map((b) => (
              <Marcar
                key={b.id}
                rotulo={`${b.codigo} · ${b.nome}`}
                marcado={tem(b.id, "supervisor")}
                onMudar={(v) =>
                  atribuir(
                    [
                      { almox_id: b.id, funcao: "responsavel" },
                      { almox_id: b.id, funcao: "supervisor" },
                    ],
                    v,
                    v
                      ? `${perfil.nome} supervisiona ${b.codigo}.`
                      : `${perfil.nome} não supervisiona mais ${b.codigo}.`,
                  )
                }
              />
            ))}
          </div>
          <p className="sec peq">Grupos de equipes que ele supervisiona:</p>
          <div className="grade-cartoes">
            {gruposAtivos.map((g) => {
              const meu = g.supervisor_id === perfil.id;
              const outro =
                !meu && g.supervisor_id ? nomeDe(g.supervisor_id) : null;
              return (
                <Marcar
                  key={g.id}
                  rotulo={g.nome}
                  marcado={meu}
                  ajuda={
                    outro
                      ? `Hoje: ${outro}. Marcar troca o supervisor.`
                      : undefined
                  }
                  onMudar={(v) =>
                    executar(
                      () =>
                        dadosOuErro(
                          supabase.rpc("rpc_definir_supervisor_grupo", {
                            p_grupo_id: g.id,
                            p_supervisor_id: semUsuario(v ? perfil.id : null),
                          }),
                        ),
                      v
                        ? `${perfil.nome} supervisiona o grupo ${g.nome}.`
                        : `Grupo ${g.nome} ficou sem supervisor.`,
                    )
                  }
                />
              );
            })}
          </div>
        </OpcaoCargo>

        <OpcaoCargo cargo="operadorBase">
          <p className="sec peq">
            Grupo em que ele é o operador de base (opera as bases do supervisor
            do grupo):
          </p>
          <div className="grade-cartoes">
            {gruposAtivos.map((g) => {
              const meu = g.operador_base_id === perfil.id;
              const outro =
                !meu && g.operador_base_id ? nomeDe(g.operador_base_id) : null;
              return (
                <Marcar
                  key={g.id}
                  rotulo={g.nome}
                  marcado={meu}
                  ajuda={
                    outro
                      ? `Hoje: ${outro}. Marcar troca o operador.`
                      : undefined
                  }
                  onMudar={(v) =>
                    executar(
                      () =>
                        dadosOuErro(
                          supabase.rpc("rpc_definir_operador_base_grupo", {
                            p_grupo_id: g.id,
                            p_operador_id: semUsuario(v ? perfil.id : null),
                          }),
                        ),
                      v
                        ? `${perfil.nome} é operador de base do grupo ${g.nome}.`
                        : `Grupo ${g.nome} ficou sem operador de base.`,
                    )
                  }
                />
              );
            })}
          </div>
        </OpcaoCargo>

        <OpcaoCargo cargo="equipe">
          <p className="peq">
            {equipe
              ? `Integra a equipe ${equipe}.`
              : "Não está em nenhuma equipe."}{" "}
            O vínculo com a equipe é feito na tela de Equipes.
          </p>
        </OpcaoCargo>
      </section>
      )}

      {aba === "Senha" && (
      <form
        className="cartao pilha"
        aria-label="Senha"
        onSubmit={async (e) => {
          e.preventDefault();
          const deu = await executar(
            () =>
              dadosOuErro(
                supabase.rpc("rpc_admin_redefinir_senha", {
                  p_id: perfil.id,
                  p_senha: senha,
                }),
              ),
            `Senha de ${perfil.nome} trocada. Passe a nova senha para a pessoa.`,
          );
          if (deu) setSenha("");
        }}
      >
        <CampoSenha rotulo="Nova senha" valor={senha} onMudar={setSenha} />
        <div className="acoes">
          <button
            className="botao secundario"
            type="submit"
            disabled={!perfil.ativo || senha.length < 8}
          >
            Trocar senha
          </button>
        </div>
      </form>
      )}
    </div>
  );
}

function OpcaoCargo({
  cargo,
  children,
}: {
  cargo: Cargo;
  children: ReactNode;
}) {
  const info = CARGOS.find((c) => c.id === cargo)!;
  return (
    <div className="pilha separada" role="group" aria-label={info.rotulo}>
      <div>
        <h3>{info.rotulo}</h3>
        <p className="sec peq">{info.descricao}</p>
      </div>
      {children}
    </div>
  );
}

function Marcar({
  rotulo,
  marcado,
  onMudar,
  desabilitado,
  ajuda,
}: {
  rotulo: string;
  marcado: boolean;
  onMudar: (v: boolean) => void;
  desabilitado?: boolean;
  ajuda?: string;
}) {
  return (
    <label
      className="linha peq"
      style={{ alignItems: "flex-start", flexWrap: "nowrap" }}
    >
      <input
        type="checkbox"
        style={{ width: "auto", minHeight: 0, marginTop: 3 }}
        checked={marcado}
        disabled={desabilitado}
        onChange={(e) => onMudar(e.target.checked)}
      />
      <span>
        {rotulo}
        {ajuda && (
          <span className="sec peq" style={{ display: "block" }}>
            {ajuda}
          </span>
        )}
      </span>
    </label>
  );
}
