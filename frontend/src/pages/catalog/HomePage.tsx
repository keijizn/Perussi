import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../services/api'
import Icon from '../../components/Icon'
import { Editorial, ProductCard, Produto } from '../../components/Storefront'

export default function HomePage() {
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [estado, setEstado] = useState<'carregando' | 'pronto' | 'erro'>(
    'carregando',
  )
  useEffect(() => {
    let ativo = true
    api
      .get<Produto[]>('/produtos')
      .then((r) => {
        if (ativo) {
          setProdutos(r.data)
          setEstado('pronto')
        }
      })
      .catch(() => {
        if (ativo) setEstado('erro')
      })
    return () => {
      ativo = false
    }
  }, [])
  const selecao = [
    ...produtos.filter((p) => p.destaque),
    ...produtos.filter((p) => !p.destaque),
  ].slice(0, 4)
  const categorias = Array.from(
    new Set(produtos.map((p) => p.categoria).filter(Boolean)),
  ).slice(0, 4)
  return (
    <>
      <section className="home-hero">
        <img
          className="hero-image"
          src="/images/editorial-ivory.png"
          alt="Editorial de moda Perussi em tons de marfim"
          fetchPriority="high"
          width="1774"
          height="887"
        />
        <div className="hero-copy">
          <p className="eyebrow">Um novo olhar para o essencial</p>
          <h1>
            Elegância
            <br />
            atemporal.
          </h1>
          <p className="hero-description">
            Peças para expressar sua essência.
            <br />
            Em todos os seus momentos.
          </p>
          <Link to="/produtos" className="button">
            Explorar a coleção <Icon name="arrow" />
          </Link>
        </div>
        <span className="hero-caption">PERUSSI · EDITORIAL</span>
      </section>
      {categorias.length > 0 && (
        <section className="store-section">
          <h2 className="section-title">Compre por categoria</h2>
          <div className="category-grid">
            {categorias.map((categoria) => {
              const p = produtos.find(
                (p) => p.categoria === categoria && p.imagemUrl,
              )
              return (
                <Link
                  key={categoria}
                  to={`/produtos?categoria=${encodeURIComponent(categoria)}`}
                  className="category-tile"
                >
                  {p ? (
                    <img src={p.imagemUrl} alt="" loading="lazy" />
                  ) : (
                    <span className="category-monogram">P</span>
                  )}
                  <span>
                    {categoria}
                    <Icon name="arrow" />
                  </span>
                </Link>
              )
            })}
          </div>
        </section>
      )}
      <section className="store-section">
        <div className="section-heading">
          <h2 className="section-title">Encontre sua próxima peça</h2>
          <Link to="/produtos" className="text-link">
            Ver coleção <Icon name="arrow" />
          </Link>
        </div>
        {estado === 'carregando' ? (
          <p className="empty-state" role="status">
            Preparando a coleção…
          </p>
        ) : estado === 'erro' ? (
          <div className="empty-state">
            <p>A coleção não carregou agora.</p>
            <Link className="text-link" to="/produtos">
              Tentar novamente <Icon name="arrow" />
            </Link>
          </div>
        ) : selecao.length === 0 ? (
          <p className="empty-state">Novas peças em breve.</p>
        ) : (
          <div className="product-grid home-products">
            {selecao.map((produto) => (
              <ProductCard key={produto.id} produto={produto} />
            ))}
          </div>
        )}
      </section>
      <Editorial />
    </>
  )
}
