import { Link } from 'react-router-dom'
import { useState, useRef } from 'react'
import { useCart } from '../../contexts/CartContext'
import { moeda } from '../../components/Storefront'
import Icon from '../../components/Icon'

export default function CartPage() {
  const { itens, totalCarrinho, carregando, removerItem, atualizarQuantidade } =
    useCart()
  const [ocupado, setOcupado] = useState(false)
  const bloqueio = useRef(false)
  async function alterar(id: string, quantidade?: number) {
    if (bloqueio.current) return
    bloqueio.current = true
    setOcupado(true)
    try {
      if (quantidade === undefined || quantidade <= 0) await removerItem(id)
      else await atualizarQuantidade(id, quantidade)
    } finally {
      bloqueio.current = false
      setOcupado(false)
    }
  }
  return (
    <section className="store-section cart-page">
      <p className="eyebrow">Sua seleção</p>
      <h1 className="page-title">Seu carrinho</h1>
      {carregando ? (
        <p role="status" className="empty-state">
          Carregando carrinho…
        </p>
      ) : itens.length === 0 ? (
        <div className="empty-state">
          <Icon name="bag" />
          <h2>Sua próxima peça espera por você.</h2>
          <p>Explore a coleção e encontre seus novos favoritos.</p>
          <Link className="button" to="/produtos">
            Explorar coleção <Icon name="arrow" />
          </Link>
        </div>
      ) : (
        <div className="cart-layout">
          <div>
            <p className="eyebrow cart-count">
              {itens.reduce((n, i) => n + i.quantidade, 0)} peças selecionadas
            </p>
            <div className="cart-items">
              {itens.map((item) => (
                <article className="cart-item" key={item.id}>
                  <div className="cart-photo">
                    {item.imagemUrl ? (
                      <img src={item.imagemUrl} alt={item.nomeProduto} />
                    ) : (
                      <Icon name="bag" />
                    )}
                  </div>
                  <div className="cart-item-copy">
                    <h2>{item.nomeProduto}</h2>
                    <p>Cor: {item.cor}</p>
                    <p>Tamanho: {item.tamanho}</p>
                    <span className="muted">
                      {moeda(item.precoComDesconto)} por peça
                    </span>
                  </div>
                  <div className="quantity-stepper">
                    <button
                      aria-label={`Diminuir quantidade de ${item.nomeProduto}`}
                      disabled={ocupado}
                      onClick={() => alterar(item.id, item.quantidade - 1)}
                    >
                      −
                    </button>
                    <output>{item.quantidade}</output>
                    <button
                      aria-label={`Aumentar quantidade de ${item.nomeProduto}`}
                      disabled={
                        ocupado || item.quantidade >= item.estoqueDisponivel
                      }
                      onClick={() => alterar(item.id, item.quantidade + 1)}
                    >
                      +
                    </button>
                  </div>
                  <strong className="cart-item-total">
                    {moeda(item.precoComDesconto * item.quantidade)}
                  </strong>
                  <button
                    className="icon-button cart-remove"
                    aria-label={`Remover ${item.nomeProduto}`}
                    disabled={ocupado}
                    onClick={() => alterar(item.id)}
                  >
                    <Icon name="close" />
                  </button>
                </article>
              ))}
            </div>
            <Link className="text-link continue-shopping" to="/produtos">
              ← Continuar comprando
            </Link>
          </div>
          <aside className="order-summary">
            <h2>Resumo do pedido</h2>
            <dl>
              <div>
                <dt>Subtotal</dt>
                <dd>{moeda(totalCarrinho)}</dd>
              </div>
              <div>
                <dt>Entrega em Curitiba</dt>
                <dd>R$ 15,00</dd>
              </div>
              <div className="summary-total">
                <dt>Total</dt>
                <dd>{moeda(totalCarrinho + 15)}</dd>
              </div>
            </dl>
            <Link to="/checkout" className="button">
              Finalizar compra <Icon name="arrow" />
            </Link>
            <p className="summary-note">
              <Icon name="truck" />
              Entrega confirmada após validar seu CEP.
            </p>
            <p className="summary-note">
              <Icon name="check" />
              Pagamento via PIX.
            </p>
          </aside>
        </div>
      )}
    </section>
  )
}
