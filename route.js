import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../../../lib/supabase'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

const PNCP = 'https://pncp.gov.br/api/consulta/v1/contratacoes/proposta'

function classificar(objeto = '') {
  const t = objeto.toLowerCase()
  if (/servi[çc]os?\b|contrata[çc][ãa]o de empresa|manuten[çc][ãa]o|loca[çc][ãa]o|obras?\b|engenharia|reforma|consultoria|assessoria/.test(t)) {
    if (!/aquisi[çc][ãa]o|fornecimento de (materiais|produtos)/.test(t)) return 'servico'
  }
  if (/aquisi[çc][ãa]o|compras?\b|fornecimento|material|materiais|registro de pre[çc]os|equipamentos?|g[êe]neros|medicamentos?/.test(t)) return 'produto'
  return 'indefinido'
}

function linhaPNCP(c) {
  return {
    numero_controle_pncp: c.numeroControlePNCP,
    objeto: c.objetoCompra,
    orgao: c.orgaoEntidade?.razaoSocial,
    cnpj_orgao: c.orgaoEntidade?.cnpj,
    uf: c.unidadeOrgao?.ufSigla,
    municipio: c.unidadeOrgao?.municipioNome,
    modalidade: c.modalidadeNome,
    situacao: c.situacaoCompraNome,
    valor_estimado: c.valorTotalEstimado,
    data_publicacao: c.dataPublicacaoPncp,
    data_abertura_proposta: c.dataAberturaProposta,
    data_encerramento_proposta: c.dataEncerramentoProposta,
    tipo: classificar(c.objetoCompra),
    link_origem: c.linkSistemaOrigem,
    fonte: 'pncp',
    dados_brutos: c,
    atualizado_em: new Date().toISOString(),
  }
}

export async function GET(req) {
  const segredo = process.env.SUPABASE_SECRET_KEY
  if (!segredo) return Response.json({ erro: 'Falta configurar SUPABASE_SECRET_KEY na Vercel.' }, { status: 500 })

  // Só usuários logados podem atualizar
  const token = (req.headers.get('authorization') || '').replace('Bearer ', '')
  const anon = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
  const { data: u } = await anon.auth.getUser(token)
  if (!u?.user) return Response.json({ erro: 'Faça login para atualizar.' }, { status: 401 })

  const admin = createClient(SUPABASE_URL, segredo)
  const { searchParams } = new URL(req.url)
  let pagina = Number(searchParams.get('pagina') || 1)
  const limite = Date.now() + 45000
  const dataFinal = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10).replace(/-/g, '')
  let salvos = 0
  let totalPaginas = pagina

  while (Date.now() < limite) {
    const r = await fetch(`${PNCP}?dataFinal=${dataFinal}&pagina=${pagina}&tamanhoPagina=50`, {
      headers: { accept: 'application/json' },
      cache: 'no-store',
    })
    if (r.status === 204) return Response.json({ concluido: true, salvos })
    if (!r.ok) {
      const txt = (await r.text()).slice(0, 300)
      return Response.json({ erro: `PNCP respondeu ${r.status}: ${txt}` }, { status: 502 })
    }
    const j = await r.json()
    const mapa = new Map()
    for (const c of j.data || []) if (c.numeroControlePNCP) mapa.set(c.numeroControlePNCP, linhaPNCP(c))
    const linhas = [...mapa.values()]
    if (linhas.length) {
      const { error } = await admin.from('licitacoes').upsert(linhas, { onConflict: 'numero_controle_pncp' })
      if (error) return Response.json({ erro: 'Banco: ' + error.message }, { status: 500 })
      salvos += linhas.length
    }
    totalPaginas = j.totalPaginas || pagina
    if (pagina >= totalPaginas) return Response.json({ concluido: true, salvos, totalPaginas })
    pagina++
  }
  return Response.json({ concluido: false, proxima: pagina, totalPaginas, salvos })
}
