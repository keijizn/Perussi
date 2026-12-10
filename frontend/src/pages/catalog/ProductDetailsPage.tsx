import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'
import { useCart } from '../../contexts/CartContext'
import { useNotification } from '../../contexts/NotificationContext'
import {
  Editorial,
  Produto,
  moeda,
  precoFinal,
} from '../../components/Storefront'
import Icon from '../../components/Icon'

export default function ProductDetailsPage() {
  const { id } = useParams()
  const { isAuthenticated } = useAuth()
  const { carregarCarrinho } = useCart()
  const notificar = useNotification()
  const [produto, setProduto] = useState<Produto | null>(null)
  const [variacaoId, setVariacaoId] = useState('')
  const [quantidade, setQuantidade] = useState(1)
  const [carregando, setCarregando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const envio = useRef(false)
  useEffect(() => {
    let ativo = true
    setCarregando(true)
    setProduto(null)
    setVariacaoId('')
    setQuantidade(1)
    api
      .get<Produto>(`/produtos/${id}`)
      .then((r) => {
        if (!ativo) return
        setProduto(r.data)
        setVariacaoId(r.data.variacoes.find((v) => v.estoque > 0)?.id || '')
      })
      .catch(() => {})
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
  }, [id, tentativa])
  const selecionada = produto?.variacoes.find((v) => v.id === variacaoId)
  async function adicionar() {
    if (!isAuthenticated) {
      notificar('Faça login para adicionar ao carrinho.', 'erro')
      return
    }
    if (
      !produto ||
      !selecionada ||
      quantidade > selecionada.estoque ||
      envio.current
    )
      return
    envio.current = true
    setEnviando(true)
    try {
      await api.post('/carrinho', {
        produtoId: produto.id,
        variacaoId,
        quantidade,
      })
      await carregarCarrinho()
      notificar('Produto adicionado ao carrinho.')
    } catch {
      notificar(
        'Não foi possível atualizar o carrinho. Confira o estoque e tente novamente.',
        'erro',
      )
    } finally {
      envio.current = false
      setEnviando(false)
    }
  }
  if (carregando)
    return (
      <section className="store-section empty-state" role="status">
        Carregando sua peça…
      </section>
    )
  if (!produto)
    return (
      <section className="store-section empty-state">
        <h1>Não foi possível carregar esta peça.</h1>
        <button className="button" onClick={() => setTentativa((n) => n + 1)}>
          Tentar novamente
        </button>
        <Link className="text-link" to="/produtos">
          Voltar à coleção
        </Link>
      </section>
    )
  return (
    <section className="store-section product-details">
      <nav className="breadcrumb" aria-label="Localização">
        <Link to="/">Início</Link>
        <span>/</span>
        <Link to="/produtos">Coleção</Link>
        <span>/</span>
        <span>{produto.nome}</span>
      </nav>
      <div className="detail-layout">
        <div className="detail-photo">
          {produto.imagemUrl ? (
            <img src={produto.imagemUrl} alt={produto.nome} />
          ) : (
            <div className="product-placeholder">
              <span className="eyebrow">Perussi</span>
              <span>{produto.nome}</span>
            </div>
          )}
        </div>
        <div className="detail-copy">
          <p className="eyebrow">{produto.categoria}</p>
          <h1>{produto.nome}</h1>
          <div className="detail-price">
            {produto.desconto > 0 && <del>{moeda(produto.preco)}</del>}
            <span>{moeda(precoFinal(produto))}</span>
          </div>
          <p className="detail-description">{produto.descricao}</p>
          <fieldset className="variation-fieldset">
            <legend>Tamanho e cor</legend>
            <div className="variation-options">
              {produto.variacoes.map((v) => (
                <button
                  key={v.id}
                  className={v.id === variacaoId ? 'selected' : ''}
                  disabled={v.estoque <= 0 || enviando}
                  aria-pressed={v.id === variacaoId}
                  onClick={() => {
                    setVariacaoId(v.id)
                    setQuantidade(1)
                  }}
                >
                  {v.tamanho}
                  <span>{v.cor}</span>
                  {v.estoque <= 0 && <small>Esgotado</small>}
                </button>
              ))}
            </div>
            <p className="muted">
              {selecionada
                ? `${selecionada.estoque} unidades disponíveis`
                : 'Peça indisponível no momento.'}
            </p>
          </fieldset>
          <label className="quantity-label" id="quantity-label">
            Quantidade
          </label>
          <div
            className="quantity-stepper"
            role="group"
            aria-labelledby="quantity-label"
          >
            <button
              aria-label="Diminuir quantidade"
              disabled={quantidade <= 1 || enviando}
              onClick={() => setQuantidade((n) => Math.max(1, n - 1))}
            >
              −
            </button>
            <output aria-live="polite">{quantidade}</output>
            <button
              aria-label="Aumentar quantidade"
              disabled={
                !selecionada || quantidade >= selecionada.estoque || enviando
              }
              onClick={() => setQuantidade((n) => n + 1)}
            >
              +
            </button>
          </div>
          <button
            className="button detail-add"
            disabled={!selecionada || selecionada.estoque <= 0 || enviando}
            onClick={adicionar}
          >
            {enviando
              ? 'Adicionando…'
              : !selecionada
                ? 'Sem estoque'
                : 'Adicionar ao carrinho'}
            <Icon name="arrow" />
          </button>
          <div className="detail-benefits">
            <p>
              <Icon name="truck" />
              Entrega em Curitiba por R$ 15,00
            </p>
          </div>
          <details className="detail-accordion">
            <summary>Sobre esta peça</summary>
            <p>{produto.descricao}</p>
          </details>
        </div>
      </div>
      <Editorial compact />
    </section>
  )
}
