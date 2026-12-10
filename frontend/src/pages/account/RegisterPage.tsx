import { useNotification } from '../../contexts/NotificationContext'
import { FormEvent, useState } from 'react'
import { isAxiosError } from 'axios'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'

export default function RegisterPage() {
  const notificar = useNotification()
  const navigate = useNavigate()
  const { register } = useAuth()

  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setErro('')

    if (!nome || !email || !senha || !confirmarSenha) {
      setErro('Preencha todos os campos.')
      return
    }

    if (senha !== confirmarSenha) {
      setErro('As senhas não coincidem.')
      return
    }

    try {
      setCarregando(true)

      await register({
        nome,
        email,
        senha,
      })

      notificar('Conta criada com sucesso! Entre com seu e-mail e senha.')
      navigate('/login', { state: { contaCriada: true } })
    } catch (error: unknown) {
      let mensagem = 'Não foi possível criar a conta. Tente novamente.'
      if (isAxiosError(error)) {
        if (!error.response) {
          mensagem = 'Não foi possível conectar à loja. Verifique sua conexão e tente novamente.'
        } else if ([400, 409, 429].includes(error.response.status)) {
          const data = error.response.data
          const detalhes = Array.isArray(data?.mensagens)
            ? data.mensagens.filter((item: unknown): item is string => typeof item === 'string' && item.trim().length > 0)
            : []
          if (detalhes.length) mensagem = detalhes.join(' ')
          else if (typeof data?.erro === 'string' && data.erro.trim()) mensagem = data.erro
        }
      }
      setErro(mensagem)
    } finally {
      setCarregando(false)
    }
  }

  return (
    <section className="page-container auth-page mx-auto grid min-h-[calc(100vh-81px)] max-w-7xl grid-cols-1 items-center gap-12 px-6 py-16 lg:grid-cols-2">
      <div>
        <p className="mb-4 text-sm uppercase tracking-[0.35em] text-[var(--accent)]">
          Crie sua conta
        </p>

        <h1 className="font-display max-w-xl text-5xl font-semibold leading-tight md:text-6xl">
          Comece sua experiência Perussi.
        </h1>

        <p className="mt-6 max-w-lg text-lg leading-8 text-zinc-600 dark:text-zinc-300">
          Salve favoritos, acompanhe seus pedidos e finalize suas compras com
          mais praticidade.
        </p>
      </div>

      <div className="page-panel p-8">
        <h2 className="font-display text-3xl font-semibold">Cadastro</h2>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium">Nome</label>
            <input
              aria-label="Nome" value={nome}
              onChange={(event) => setNome(event.target.value)}
              placeholder="Seu nome"
              className="w-full rounded-none form-field px-4 py-3 outline-none transition focus:border-[var(--accent)]"
            />
          </div>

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

          <div>
            <label className="mb-2 block text-sm font-medium">
              Confirmar senha
            </label>
            <input
              type="password"
              aria-label="Confirmar senha" value={confirmarSenha}
              onChange={(event) => setConfirmarSenha(event.target.value)}
              placeholder="Repita sua senha"
              className="w-full rounded-none form-field px-4 py-3 outline-none transition focus:border-[var(--accent)]"
            />
          </div>

          {erro && (
            <p role="alert" className="rounded-none bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
              {erro}
            </p>
          )}

          <button
            type="submit"
            disabled={carregando}
            className="w-full action-button bg-[var(--ink)] px-6 py-3 text-sm font-medium text-[var(--paper)] transition hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[var(--ink)] dark:text-[var(--paper)] "
          >
            {carregando ? 'Criando conta...' : 'Criar conta'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-zinc-600 dark:text-zinc-300">
          Já tem conta?{' '}
          <Link to="/login" className="font-medium text-[var(--accent)]">
            Entrar
          </Link>
        </p>
      </div>
    </section>
  )
}
