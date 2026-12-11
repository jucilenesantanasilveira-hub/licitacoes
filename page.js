'use client'
import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'

const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO']
const POR_PAGINA = 20

const dinheiro = (v) => v == null ? 'não informado' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const data = (d) => d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'

function linkEdital(numero) {
  const m = /^(\d+)-\d+-(\d+)\/(\d{4})$/.exec(numero || '')
  return m ? `https://pncp.gov.br/app/editais/${m[1]}/${m[3]}/${parseInt(m[2], 10)}` : null
}

function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [msg, setMsg] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function entrar() {
    setCarregando(true); setMsg('')
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error) setMsg('Não foi possível entrar. Confira e-mail e senha.')
    setCarregando(false)
  }
  async function criar() {
    setCarregando(true); setMsg('')
    const { data: d, error } = await supabase.auth.signUp({ email, password: senha })
    if (error) setMsg(error.message)
    else if (!d.session) setMsg('Conta criada. Abra o e-mail de confirmação que enviamos e depois clique em Entrar.')
    setCarregando(false)
  }

  return (
    <div className="pagina">
      <div className="marca">
        <img src="/logo.png" alt="Logo" />
        <h1>Licitações</h1>
      </div>
      <div className="painel login">
        <label>E-mail<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Senha (mínimo 6 caracteres)<input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
        {msg && <div className="erro">{msg}</div>}
        <button className="btn" onClick={entrar} disabled={carregando || !email || !senha}>Entrar</button>
        <button className="btn verde" onClick={criar} disabled={carregando || !email || senha.length < 6}>Criar conta</button>
      </div>
    </div>
  )
}

function Busca({ sessao }) {
  const [f, setF] = useState({ q: '', uf: '', municipio: '', orgao: '', vmin: '', vmax: '', ate: '', semServicos: true, ordem: 'prazo' })
  const [lista, setLista] = useState([])
  const [total, setTotal] = useState(0)
  const [pag, setPag] = useState(0)
  const [erro, setErro] = useState('')
  const [atualizando, setAtualizando] = useState('')

  const buscar = useCallback(async (p = 0) => {
    setErro('')
    let q = supabase.from('licitacoes').select('*', { count: 'exact' })
      .gte('data_encerramento_proposta', new Date().toISOString())
    if (f.q) q = q.ilike('objeto', `%${f.q.trim()}%`)
    if (f.uf) q = q.eq('uf', f.uf)
    if (f.municipio) q = q.ilike('municipio', `%${f.municipio.trim()}%`)
    if (f.orgao) q = q.ilike('orgao', `%${f.orgao.trim()}%`)
    if (f.vmin) q = q.gte('valor_estimado', Number(f.vmin))
    if (f.vmax) q = q.lte('valor_estimado', Number(f.vmax))
    if (f.ate) q = q.lte('data_encerramento_proposta', f.ate + 'T23:59:59')
    if (f.semServicos) q = q.neq('tipo', 'servico')
    q = f.ordem === 'valor'
      ? q.order('valor_estimado', { ascending: false, nullsFirst: false })
      : q.order('data_encerramento_proposta', { ascending: true })
    const { data: d, count, error } = await q.range(p * POR_PAGINA, p * POR_PAGINA + POR_PAGINA - 1)
    if (error) { setErro(error.message); return }
    setLista(d || []); setTotal(count || 0); setPag(p)
  }, [f])

  useEffect(() => { buscar(0) }, []) // primeira carga

  async function atualizar() {
    let pagina = 1, salvos = 0
    try {
      while (true) {
        setAtualizando(`Buscando licitações… página ${pagina} (${salvos} salvas)`)
        const r = await fetch(`/api/coletar?pagina=${pagina}`, { headers: { Authorization: `Bearer ${sessao.access_token}` } })
        const j = await r.json()
        if (j.erro) { setErro(j.erro); break }
        salvos += j.salvos || 0
        if (j.concluido) { setAtualizando(`Pronto! ${salvos} licitações atualizadas.`); break }
        pagina = j.proxima
      }
    } catch (e) { setErro('Falha ao atualizar: ' + e.message) }
    buscar(0)
  }

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const paginas = Math.ceil(total / POR_PAGINA)

  return (
    <>
      <div className="topo">
        <img src="/logo.png" alt="Logo" />
        <h1>Licitações</h1>
        <button className="btn claro" onClick={() => supabase.auth.signOut()}>Sair</button>
      </div>
      <div className="pagina">
        <div className="painel">
          <div className="filtros">
            <label>Palavra no objeto<input value={f.q} onChange={set('q')} placeholder="ex.: cadeira, papel, luva" /></label>
            <label>Estado
              <select value={f.uf} onChange={set('uf')}><option value="">Todos</option>{UFS.map((u) => <option key={u}>{u}</option>)}</select>
            </label>
            <label>Município<input value={f.municipio} onChange={set('municipio')} /></label>
            <label>Órgão<input value={f.orgao} onChange={set('orgao')} /></label>
            <label>Valor mínimo (R$)<input type="number" value={f.vmin} onChange={set('vmin')} /></label>
            <label>Valor máximo (R$)<input type="number" value={f.vmax} onChange={set('vmax')} /></label>
            <label>Propostas até<input type="date" value={f.ate} onChange={set('ate')} /></label>
            <label>Ordenar por
              <select value={f.ordem} onChange={set('ordem')}><option value="prazo">Prazo mais próximo</option><option value="valor">Maior valor</option></select>
            </label>
            <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <input type="checkbox" checked={f.semServicos} onChange={set('semServicos')} /> Ocultar serviços
            </label>
            <button className="btn" onClick={() => buscar(0)}>Buscar</button>
          </div>
        </div>

        <div className="barra">
          <span className="aviso">{total} licitações com propostas abertas</span>
          <button className="btn verde" onClick={atualizar} disabled={atualizando.startsWith('Buscando')}>Atualizar licitações</button>
        </div>
        {atualizando && <p className="aviso">{atualizando}</p>}
        {erro && <p className="erro">{erro}</p>}
        {!erro && lista.length === 0 && <p className="aviso">Nenhuma licitação encontrada. Se for o primeiro acesso, clique em “Atualizar licitações”.</p>}

        {lista.map((l) => {
          const link = linkEdital(l.numero_controle_pncp)
          return (
            <div className="item" key={l.numero_controle_pncp}>
              <h3>{l.objeto}</h3>
              <div className="meta">
                <span>{l.orgao}</span>
                <span>{l.municipio}/{l.uf}</span>
                <span>{l.modalidade}</span>
                <span className="valor">{dinheiro(l.valor_estimado)}</span>
                <span className="prazo">Propostas até {data(l.data_encerramento_proposta)}</span>
              </div>
              <div className="acoes">{link && <a href={link} target="_blank" rel="noreferrer">Ver edital no PNCP</a>}</div>
            </div>
          )
        })}

        {paginas > 1 && (
          <div className="paginacao">
            <button className="btn verde" disabled={pag === 0} onClick={() => buscar(pag - 1)}>Anterior</button>
            <span>Página {pag + 1} de {paginas}</span>
            <button className="btn verde" disabled={pag + 1 >= paginas} onClick={() => buscar(pag + 1)}>Próxima</button>
          </div>
        )}
      </div>
    </>
  )
}

export default function Home() {
  const [sessao, setSessao] = useState(undefined)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (sessao === undefined) return null
  return sessao ? <Busca sessao={sessao} /> : <Login />
}
