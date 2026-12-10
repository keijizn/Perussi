import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNotification } from '../contexts/NotificationContext'
import { useAuth } from '../contexts/AuthContext'
import { useCart } from '../contexts/CartContext'
import { useTheme } from '../contexts/ThemeContext'
import Icon from '../components/Icon'
import { Brand } from '../components/Storefront'

export default function MainLayout() {
  const notificar = useNotification()
  const { theme, toggleTheme } = useTheme()
  const { quantidadeTotal } = useCart()
  const { user, isAuthenticated, isAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [painel, setPainel] = useState<'menu' | 'conta' | 'busca' | null>(null)
  const [busca, setBusca] = useState('')
  const headerRef = useRef<HTMLElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  useLayoutEffect(() => {
    const header = headerRef.current
    if (!header) return
    const update = () =>
      document.documentElement.style.setProperty(
        '--navbar-height',
        `${header.getBoundingClientRect().height}px`,
      )
    update()
    const observer = new ResizeObserver(update)
    observer.observe(header)
    return () => {
      observer.disconnect()
      document.documentElement.style.removeProperty('--navbar-height')
    }
  }, [])
  useEffect(() => {
    setPainel(null)
  }, [location.pathname, location.search])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])
  useEffect(() => {
    if (painel === 'busca') searchRef.current?.focus()
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPainel(null)
        opener.current?.focus()
      }
    }
    const outside = (e: PointerEvent) => {
      if (!headerRef.current?.contains(e.target as Node)) setPainel(null)
    }
    document.addEventListener('keydown', close)
    document.addEventListener('pointerdown', outside)
    return () => {
      document.removeEventListener('keydown', close)
      document.removeEventListener('pointerdown', outside)
    }
  }, [painel])
  const toggle = (p: typeof painel, button: HTMLButtonElement) => {
    opener.current = button
    setPainel((atual) => (atual === p ? null : p))
  }
  const categories = (
    <>
      <Link to="/produtos">Coleção</Link>
      <Link to="/produtos?categoria=Vestidos">Vestidos</Link>
      <Link to="/produtos?categoria=Conjuntos">Conjuntos</Link>
      <Link to="/produtos?categoria=Acessórios">Acessórios</Link>
    </>
  )
  return (
    <div className="site-shell">
      <a href="#conteudo" className="skip-link">
        Ir para o conteúdo
      </a>
      <header ref={headerRef} className="site-header">
        <div className="announcement">
          ENTREGAS EM CURITIBA <span>·</span> FRETE FIXO DE R$ 15
        </div>
        <div className="header-inner">
          <button
            className="icon-button mobile-menu-button"
            aria-label={painel === 'menu' ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={painel === 'menu'}
            aria-controls="mobile-navigation"
            onClick={(e) => toggle('menu', e.currentTarget)}
          >
            <Icon name={painel === 'menu' ? 'close' : 'menu'} />
          </button>
          <Link to="/" className="brand-link" aria-label="Perussi — início">
            <Brand />
          </Link>
          <nav className="desktop-navigation" aria-label="Coleções">
            {categories}
          </nav>
          <div className="header-actions">
            <button
              className="icon-button"
              aria-label="Buscar produtos"
              aria-expanded={painel === 'busca'}
              aria-controls="search-panel"
              onClick={(e) => toggle('busca', e.currentTarget)}
            >
              <Icon name="search" />
            </button>
            <Link
              className="icon-button header-favorites"
              to="/favoritos"
              aria-label="Favoritos"
            >
              <Icon name="heart" />
            </Link>
            <button
              className="icon-button"
              onClick={toggleTheme}
              aria-label={`Ativar tema ${theme === 'dark' ? 'claro' : 'escuro'}`}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
            <button
              className="icon-button"
              aria-label="Minha conta"
              aria-expanded={painel === 'conta'}
              aria-controls="account-panel"
              onClick={(e) => toggle('conta', e.currentTarget)}
            >
              <Icon name="user" />
            </button>
            <Link
              className="icon-button bag-link"
              to="/carrinho"
              aria-label={`Carrinho, ${quantidadeTotal} itens`}
            >
              <Icon name="bag" />
              {quantidadeTotal > 0 && (
                <span className="bag-count">{quantidadeTotal}</span>
              )}
            </Link>
          </div>
        </div>
        {painel === 'menu' && (
          <nav
            id="mobile-navigation"
            className="mobile-navigation"
            aria-label="Navegação"
          >
            {categories}
            <Link to="/favoritos">Favoritos</Link>
            {isAuthenticated && <Link to="/meus-pedidos">Meus pedidos</Link>}
          </nav>
        )}
        {painel === 'busca' && (
          <form
            id="search-panel"
            className="search-panel"
            onSubmit={(e) => {
              e.preventDefault()
              navigate(`/produtos?busca=${encodeURIComponent(busca.trim())}`)
              setPainel(null)
            }}
          >
            <label htmlFor="site-search" className="eyebrow">
              Encontre sua próxima peça
            </label>
            <div>
              <input
                id="site-search"
                ref={searchRef}
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar na coleção"
                type="search"
              />
              <button className="icon-button" aria-label="Pesquisar">
                <Icon name="arrow" />
              </button>
            </div>
          </form>
        )}
        {painel === 'conta' && (
          <nav
            id="account-panel"
            className="account-panel"
            aria-label="Minha conta"
          >
            <p className="eyebrow">
              {isAuthenticated ? `Olá, ${user?.nome}` : 'Bem-vinda à Perussi'}
            </p>
            {isAuthenticated ? (
              <>
                <Link to="/perfil">Meu perfil</Link>
                <Link to="/meus-pedidos">Meus pedidos</Link>
                {isAdmin && (
                  <>
                    <Link to="/admin">Painel da loja</Link>
                    <Link to="/admin/produtos">Gerenciar produtos</Link>
                    <Link to="/admin/pedidos">Gerenciar pedidos</Link>
                  </>
                )}
                <button
                  onClick={() => {
                    logout()
                    setPainel(null)
                    notificar('Você saiu da sua conta.')
                    navigate('/')
                  }}
                >
                  Sair da conta
                </button>
              </>
            ) : (
              <>
                <Link to="/login">Entrar</Link>
                <Link to="/cadastro">Criar conta</Link>
              </>
            )}
          </nav>
        )}
      </header>
      {location.pathname.startsWith('/admin') && isAdmin && (
        <nav className="admin-navigation" aria-label="Administração">
          <NavLink end to="/admin">
            Visão geral
          </NavLink>
          <NavLink to="/admin/produtos">Produtos e estoque</NavLink>
          <NavLink to="/admin/pedidos">Pedidos</NavLink>
        </nav>
      )}
      <main id="conteudo" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="footer-main">
          <div>
            <Link to="/" aria-label="Perussi — início">
              <Brand />
            </Link>
            <p>
              Moda feminina, atemporal e pensada para valorizar a sua essência.
            </p>
          </div>
          <div>
            <h2>Explore</h2>
            <Link to="/produtos">Nossa coleção</Link>
            <Link to="/favoritos">Seus favoritos</Link>
            <Link to="/carrinho">Sua seleção</Link>
          </div>
          <div>
            <h2>Sua conta</h2>
            <Link to={isAuthenticated ? '/perfil' : '/login'}>Minha conta</Link>
            <Link to="/meus-pedidos">Acompanhar pedidos</Link>
            <Link to="/esqueci-senha">Recuperar acesso</Link>
          </div>
          <div>
            <h2>Conecte-se à Perussi</h2>
            <a
              href="https://www.instagram.com/useperussi/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram da Perussi: @useperussi (abre em nova aba)"
            >
              Instagram · @useperussi
            </a>
            <p>WhatsApp · em breve</p>
            <p>TikTok · em breve</p>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Perussi</span>
          <span>Elegância em cada detalhe.</span>
        </div>
      </footer>
    </div>
  )
}
