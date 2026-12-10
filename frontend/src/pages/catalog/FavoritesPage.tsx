import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { useNotification } from '../../contexts/NotificationContext'
import { api } from '../../services/api'
import { ProductCard, Produto } from '../../components/Storefront'

type Favorito = {
  id: string
  produtoId: string
  nomeProduto: string
  descricao: string
  preco: number
  desconto: number
  categoria: string
  imagemUrl: string
}
export default function FavoritesPage() {
  const notificar = useNotification()
  const { isAuthenticated } = useAuth()
  const [favoritos, setFavoritos] = useState<Favorito[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const operacao = useRef(false)
  useEffect(() => {
    let ativo = true
    if (!isAuthenticated) {
      setFavoritos([])
      setCarregando(false)
      return
    }
    setCarregando(true)
    setErro(false)
    api
      .get<Favorito[]>('/favoritos')
      .then((r) => {
        if (ativo) setFavoritos(r.data)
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
  }, [isAuthenticated, tentativa])
  async function remover(produtoId: string) {
    if (operacao.current) return
    operacao.current = true
    setOcupado(produtoId)
    try {
      await api.delete(`/favoritos/${produtoId}`)
      setFavoritos((f) => f.filter((p) => p.produtoId !== produtoId))
      notificar('Produto removido dos favoritos.')
    } catch {
      notificar('Não foi possível remover o favorito. Tente novamente.', 'erro')
    } finally {
      operacao.current = false
      setOcupado(null)
    }
  }
  return (
    <section className="store-section">
      <p className="eyebrow">Seleção pessoal</p>
      <h1 className="page-title">Seus favoritos</h1>
      {!isAuthenticated ? (
        <div className="empty-state">
          <h2>Guarde as peças que fazem seu estilo.</h2>
          <p>Entre na sua conta para ver e salvar seus favoritos.</p>
          <Link to="/login" className="button">
            Entrar na minha conta
          </Link>
        </div>
      ) : carregando ? (
        <p className="empty-state" role="status">
          Carregando favoritos…
        </p>
      ) : erro ? (
        <div className="empty-state">
          <p>Não foi possível carregar seus favoritos.</p>
          <button className="button" onClick={() => setTentativa((n) => n + 1)}>
            Tentar novamente
          </button>
        </div>
      ) : favoritos.length === 0 ? (
        <div className="empty-state">
          <h2>Sua seleção começa aqui.</h2>
          <p>Toque no coração de uma peça para encontrá-la depois.</p>
          <Link className="button" to="/produtos">
            Explorar coleção
          </Link>
        </div>
      ) : (
        <div className="product-grid home-products">
          {favoritos.map((f) => {
            const produto: Produto = {
              ...f,
              id: f.produtoId,
              nome: f.nomeProduto,
              destaque: false,
              variacoes: [],
            }
            return (
              <ProductCard
                key={f.id}
                produto={produto}
                favorito
                busy={ocupado === f.produtoId}
                onFavorite={() => remover(f.produtoId)}
              />
            )
          })}
        </div>
      )}
    </section>
  )
}
