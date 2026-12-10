import { useNotification } from '../../contexts/NotificationContext'
import { FormEvent, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'

export default function LoginPage() {
  const notificar = useNotification()
  const navigate = useNavigate()
  const location = useLocation()
  const { login, sessaoExpirada } = useAuth()

  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setErro('')
    setCarregando(true)

    try {
      await login({ email, senha })
      notificar('Você entrou na sua conta. Bem-vindo à Perussi!')
      navigate('/')
    } catch {
      setErro('Email ou senha inválidos.')
    } finally {
      setCarregando(false)
    }
  }

  return (
    <section className="page-container auth-page mx-auto grid min-h-[calc(100vh-81px)] max-w-7xl grid-cols-1 items-center gap-12 px-6 py-16 lg:grid-cols-2">
      <div>
        <p className="mb-4 text-sm uppercase tracking-[0.35em] text-[var(--accent)]">
          Acesse sua conta
        </p>

        <h1 className="font-display max-w-xl text-5xl font-semibold leading-tight md:text-6xl">
          Entre para continuar sua experiência Perussi.
        </h1>

        <p className="mt-6 max-w-lg text-lg leading-8 text-zinc-600 dark:text-zinc-300">
          Acompanhe seus pedidos, salve favoritos e finalize suas compras com
          praticidade.
        </p>
      </div>

      <div className="page-panel p-8">
        <h2 className="font-display text-3xl font-semibold">Login</h2>
        {location.state?.contaCriada && <p role="status" className="mt-4 text-sm">Conta criada! Verifique o e-mail de confirmação e a pasta de spam. Você pode entrar agora e reenviar o link pelo perfil, se necessário.</p>}
        {location.state?.senhaRedefinida && <p role="status" className="mt-4 text-sm">Senha alterada. Entre com sua nova senha.</p>}
        {location.state?.perfilAtualizado && <p role="status" className="mt-4 text-sm">Dados atualizados. Entre novamente com seu email e senha atuais.</p>}

        {sessaoExpirada && (
          <p role="status" className="mt-4 rounded-none bg-[var(--surface)] px-4 py-3 text-sm text-zinc-900 dark:bg-[var(--surface)] dark:text-zinc-100">
            Sua sessão expirou. Entre novamente para continuar.
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium">Email</label>
            <input
              type="email"
              aria-label="Email" value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="seuemail@exemplo.com"
              className="w-full rounded-none form-field px-4 py-3 outline-none transition focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">Senha</label>
            <input
              type="password"
              aria-label="Senha" value={senha}
              onChange={(event) => setSenha(event.target.value)}
              placeholder="Digite sua senha"
              className="w-full rounded-none form-field px-4 py-3 outline-none transition focus:border-[var(--accent)]"
            />
          </div>

          {erro && (
            <p className="rounded-none bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
              {erro}
            </p>
          )}

          <button
            type="submit"
            disabled={carregando}
            className="w-full action-button bg-[var(--ink)] px-6 py-3 text-sm font-medium text-[var(--paper)] transition hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[var(--ink)] dark:text-[var(--paper)] "
          >
            {carregando ? 'Entrando...' : 'Entrar'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm"><Link to="/esqueci-senha" className="underline">Esqueci minha senha</Link></p>
        <p className="mt-6 text-center text-sm text-zinc-600 dark:text-zinc-300">
          Ainda não tem conta?{' '}
          <Link to="/cadastro" className="font-medium text-[var(--accent)]">
            Criar conta
          </Link>
        </p>
      </div>
    </section>
  )
}
