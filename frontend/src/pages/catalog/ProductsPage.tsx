import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'
import { useCart } from '../../contexts/CartContext'
import { useNotification } from '../../contexts/NotificationContext'
import {
  Editorial,
  ProductCard,
  Produto,
  precoFinal,
} from '../../components/Storefront'
import Icon from '../../components/Icon'

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
export default function ProductsPage() {
  const [params, setParams] = useSearchParams()
  const categoria = params.get('categoria') || ''
  const busca = params.get('busca') || ''
  const { isAuthenticated } = useAuth()
  const { carregarCarrinho } = useCart()
  const notificar = useNotification()
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [favoritos, setFavoritos] = useState<string[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const [tamanho, setTamanho] = useState('')
  const [cor, setCor] = useState('')
  const [ordem, setOrdem] = useState('selecao')
  const [filtros, setFiltros] = useState(false)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const operacao = useRef(false)
  useEffect(() => {
    setTamanho('')
    setCor('')
  }, [categoria])
  useEffect(() => {
    let ativo = true
    setCarregando(true)
    setErro(false)
    api
      .get<Produto[]>('/produtos')
      .then((r) => {
        if (ativo) setProdutos(r.data)
      })
      .catch(() => {
        if (ativo) setErro(true)
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
  }, [tentativa])
  useEffect(() => {
    let ativo = true
    setFavoritos([])
    if (isAuthenticated)
      api
        .get<{ produtoId: string }[]>('/favoritos')
        .then((r) => {
          if (ativo) setFavoritos(r.data.map((f) => f.produtoId))
        })
        .catch(() => {})
    return () => {
      ativo = false
    }
  }, [isAuthenticated])
  function filtro(chave: string, valor: string) {
    const next = new URLSearchParams(params)
    if (valor) next.set(chave, valor)
    else next.delete(chave)
    setParams(next, { replace: true })
  }
  async function executar(produto: Produto, favorito: boolean) {
    if (!isAuthenticated) {
      notificar(
        'Entre na sua conta para salvar favoritos ou adicionar ao carrinho.',
        'erro',
      )
      return
    }
    if (operacao.current) return
    operacao.current = true
    setOcupado(produto.id)
    try {
      if (favorito) {
        const salvo = favoritos.includes(produto.id)
        if (salvo) await api.delete(`/favoritos/${produto.id}`)
        else await api.post(`/favoritos/${produto.id}`)
        setFavoritos((ids) =>
          salvo ? ids.filter((id) => id !== produto.id) : [...ids, produto.id],
        )
        notificar(
          salvo
            ? 'Produto removido dos favoritos.'
            : 'Produto salvo nos favoritos.',
        )
      } else {
        const v = produto.variacoes.find((v) => v.estoque > 0)
        if (!v) return
        await api.post('/carrinho', {
          produtoId: produto.id,
          variacaoId: v.id,
          quantidade: 1,
        })
        await carregarCarrinho()
        notificar(`${produto.nome} adicionado ao carrinho.`)
      }
    } catch {
      notificar(
        'Não foi possível concluir. Confira o estoque e tente novamente.',
        'erro',
      )
    } finally {
      operacao.current = false
      setOcupado(null)
    }
  }
  const categorias = Array.from(
    new Set(produtos.map((p) => p.categoria)),
  ).sort()
  const base = produtos.filter(
    (p) => !categoria || normalizar(p.categoria) === normalizar(categoria),
  )
  const tamanhos = Array.from(
    new Set(base.flatMap((p) => p.variacoes.map((v) => v.tamanho))),
  ).sort()
  const cores = Array.from(
    new Set(base.flatMap((p) => p.variacoes.map((v) => v.cor))),
  ).sort()
  const filtrados = base.filter((produto) => {
    const correspondeBusca = normalizar(
      `${produto.nome} ${produto.descricao} ${produto.categoria}`,
    ).includes(normalizar(busca))
    const correspondeVariacao =
      (!tamanho && !cor) ||
      produto.variacoes.some(
        (v) => (!tamanho || v.tamanho === tamanho) && (!cor || v.cor === cor),
      )
    return correspondeBusca && correspondeVariacao
  })
  filtrados.sort((a, b) =>
    ordem === 'menor'
      ? precoFinal(a) - precoFinal(b)
      : ordem === 'maior'
        ? precoFinal(b) - precoFinal(a)
        : ordem === 'nome'
          ? a.nome.localeCompare(b.nome)
          : Number(b.destaque) - Number(a.destaque),
  )
  const titulo = categoria || 'Nossa coleção'
  return (
    <>
      <section className="catalog-hero">
        <img src="/images/editorial-ivory.png" alt="" />
        <div>
          <p className="eyebrow">Perussi</p>
          <h1>{titulo}</h1>
          <p>Seu estilo. Sua essência.</p>
        </div>
      </section>
      <section className="store-section catalog-section">
        <nav className="breadcrumb" aria-label="Localização">
          <Link to="/">Início</Link>
          <span>/</span>
          <span>{titulo}</span>
        </nav>
        <div className="catalog-layout">
          <button
            className="filter-toggle button button-outline"
            aria-expanded={filtros}
            aria-controls="catalog-filters"
            onClick={() => setFiltros(!filtros)}
          >
            {filtros ? 'Fechar filtros' : 'Filtrar coleção'}{' '}
            <Icon name={filtros ? 'close' : 'menu'} />
          </button>
          <aside
            id="catalog-filters"
            className={`catalog-filters ${filtros ? 'filters-open' : ''}`}
          >
            <p className="eyebrow">Filtrar por</p>
            <label htmlFor="catalog-search">Buscar</label>
            <input
              id="catalog-search"
              type="search"
              value={busca}
              onChange={(e) => filtro('busca', e.target.value)}
              placeholder="Nome ou descrição"
            />
            <label htmlFor="category">Categoria</label>
            <select
              id="category"
              value={categoria}
              onChange={(e) => filtro('categoria', e.target.value)}
            >
              <option value="">Todas as peças</option>
              {categoria && !categorias.includes(categoria) && (
                <option>{categoria}</option>
              )}
              {categorias.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <label htmlFor="size-filter">Tamanho</label>
            <select
              id="size-filter"
              value={tamanho}
              onChange={(e) => setTamanho(e.target.value)}
            >
              <option value="">Todos os tamanhos</option>
              {tamanhos.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <label htmlFor="color-filter">Cor</label>
            <select
              id="color-filter"
              value={cor}
              onChange={(e) => setCor(e.target.value)}
            >
              <option value="">Todas as cores</option>
              {cores.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            {(busca || categoria || tamanho || cor) && (
              <button
                className="text-link"
                onClick={() => {
                  setParams({})
                  setTamanho('')
                  setCor('')
                }}
              >
                Limpar filtros ×
              </button>
            )}
          </aside>
          <div className="catalog-results">
            <div className="catalog-toolbar">
              <h2>
                {titulo} <span>({filtrados.length} peças)</span>
              </h2>
              <label>
                Ordenar por{' '}
                <select
                  value={ordem}
                  onChange={(e) => setOrdem(e.target.value)}
                >
                  <option value="selecao">Destaques</option>
                  <option value="menor">Menor preço</option>
                  <option value="maior">Maior preço</option>
                  <option value="nome">Nome</option>
                </select>
              </label>
            </div>
            {carregando ? (
              <p className="empty-state" role="status">
                Carregando a coleção…
              </p>
            ) : erro ? (
              <div className="empty-state">
                <h2>A coleção não carregou.</h2>
                <button
                  className="button"
                  onClick={() => setTentativa((n) => n + 1)}
                >
                  Tentar novamente
                </button>
              </div>
            ) : filtrados.length === 0 ? (
              <div className="empty-state">
                <h2>Nenhuma peça encontrada</h2>
                <p>Experimente outra busca ou categoria.</p>
              </div>
            ) : (
              <div className="product-grid">
                {filtrados.map((p) => (
                  <ProductCard
                    key={p.id}
                    produto={p}
                    favorito={favoritos.includes(p.id)}
                    busy={ocupado === p.id}
                    onFavorite={() => executar(p, true)}
                    onAdd={() => executar(p, false)}
                  />
                ))}
              </div>
            )}
            <Editorial compact />
          </div>
        </div>
      </section>
    </>
  )
}
