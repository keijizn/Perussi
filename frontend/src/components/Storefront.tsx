import { Link } from 'react-router-dom'
import Icon from './Icon'

export type Produto = {
  id: string
  nome: string
  descricao: string
  preco: number
  desconto: number
  categoria: string
  imagemUrl: string
  destaque: boolean
  variacoes: { id: string; tamanho: string; cor: string; estoque: number }[]
}
export const moeda = (valor: number) =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const precoFinal = (produto: { preco: number; desconto: number }) =>
  produto.preco * (1 - (produto.desconto || 0) / 100)
export function Brand() {
  return (
    <span className="brand">
      <img
        src="/images/perussi-logo.png"
        alt="Perussi"
        width="653"
        height="266"
      />
    </span>
  )
}
export function Editorial({ compact = false }: { compact?: boolean }) {
  return (
    <section className={`editorial ${compact ? 'editorial-compact' : ''}`}>
      <div className="editorial-photo">
        <img
          src="/images/editorial-chocolate.png"
          alt="Editorial Perussi: elegância em tons naturais"
          loading="lazy"
          width="1536"
          height="1024"
        />
      </div>
      <div className="editorial-copy">
        <p className="eyebrow">O olhar Perussi</p>
        <h2>
          A essência do
          <br />
          feminino contemporâneo.
        </h2>
        <p>
          Uma seleção para acompanhar o seu tempo, o seu estilo, a sua essência.
        </p>
        <Link className="button" to="/produtos">
          Descubra a coleção <Icon name="arrow" />
        </Link>
      </div>
    </section>
  )
}
export function ProductCard({
  produto,
  favorito,
  onFavorite,
  busy = false,
  onAdd,
}: {
  produto: Produto
  favorito?: boolean
  onFavorite?: () => void
  busy?: boolean
  onAdd?: () => void
}) {
  const estoque = produto.variacoes.some((v) => v.estoque > 0)
  return (
    <article className="product-card">
      <div className="product-photo">
        <Link to={`/produtos/${produto.id}`} tabIndex={-1} aria-hidden="true">
          {produto.imagemUrl ? (
            <img src={produto.imagemUrl} alt="" loading="lazy" />
          ) : (
            <div className="product-placeholder">
              <span className="eyebrow">Perussi</span>
              <span>{produto.nome}</span>
            </div>
          )}
        </Link>
        {onFavorite && (
          <button
            className="favorite-button"
            aria-label={`${favorito ? 'Remover' : 'Salvar'} ${produto.nome} ${favorito ? 'dos' : 'nos'} favoritos`}
            aria-pressed={!!favorito}
            disabled={busy}
            onClick={onFavorite}
          >
            <Icon name="heart" filled={favorito} />
          </button>
        )}
        {produto.desconto > 0 && (
          <span className="product-discount">−{produto.desconto}%</span>
        )}
        <div className="product-actions">
          <Link to={`/produtos/${produto.id}`}>
            Ver detalhes <Icon name="arrow" />
          </Link>
          {onAdd && (
            <button disabled={!estoque || busy} onClick={onAdd}>
              {!estoque ? 'Sem estoque' : busy ? 'Aguarde…' : 'Adicionar'}
              <Icon name="bag" />
            </button>
          )}
        </div>
      </div>
      <Link to={`/produtos/${produto.id}`}>
        <p className="product-category">{produto.categoria}</p>
        <h2>{produto.nome}</h2>
      </Link>
      <p className="product-price">
        {produto.desconto > 0 && <del>{moeda(produto.preco)}</del>}{' '}
        {moeda(precoFinal(produto))}
      </p>
    </article>
  )
}
