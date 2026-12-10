import ConfirmacaoEmail from '../../components/ConfirmacaoEmail'
import { useNotification } from '../../contexts/NotificationContext'
import { FormEvent, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { useCart } from '../../contexts/CartContext'
import { api } from '../../services/api'

type Entrega = {
  cep: string
  logradouro: string
  bairro: string
  cidade: string
  estado: string
  frete: number
}

type EnderecoUsuario = {
  cep: string
  logradouro: string
  numero: string
  bairro: string
  cidade: string
  estado: string
  complemento: string
}

export default function CheckoutPage() {
  const notificar = useNotification()
  const [emailConfirmado, setEmailConfirmado] = useState(false)
  const navigate = useNavigate()
  const { itens, totalCarrinho, carregarCarrinho } = useCart()

  const [cep, setCep] = useState('')
  const [logradouro, setLogradouro] = useState('')
  const [numero, setNumero] = useState('')
  const [bairro, setBairro] = useState('')
  const [cidade, setCidade] = useState('')
  const [estado, setEstado] = useState('')
  const [complemento, setComplemento] = useState('')

  const [tentativaCep, setTentativaCep] = useState(0)
  const [entrega, setEntrega] = useState<Entrega | null>(null)
  const [buscandoCep, setBuscandoCep] = useState(false)
  const [finalizando, setFinalizando] = useState(false)
  const [erro, setErro] = useState('')

  async function carregarEnderecoPadrao() {
    try {
      const response = await api.get('/usuarios/me/endereco')
      const endereco: EnderecoUsuario = response.data

      setCep(endereco.cep || '')
      setLogradouro(endereco.logradouro || '')
      setNumero(endereco.numero || '')
      setBairro(endereco.bairro || '')
      setCidade(endereco.cidade || '')
      setEstado(endereco.estado || '')
      setComplemento(endereco.complemento || '')
    } catch {
      // Se o usuário não tiver endereço padrão, mantém os campos vazios.
    }
  }

  useEffect(() => {
    carregarEnderecoPadrao()
  }, [])

  useEffect(() => {
    let cancelado = false
    setEntrega(null)
    setBuscandoCep(false)
    setErro('')
    if (!/^\d{5}-?\d{3}$/.test(cep.trim())) return
    setBuscandoCep(true)
    const timer = window.setTimeout(async () => {
      try {
        const response = await api.get<Entrega>('/pedidos/entrega', {
          params: { cep },
        })
        if (cancelado) return
        const data = response.data
        setEntrega(data)
        setLogradouro(data.logradouro || '')
        setBairro(data.bairro || '')
        setCidade(data.cidade)
        setEstado(data.estado)
      } catch (error: any) {
        if (!cancelado)
          setErro(
            error.response?.data?.erro ||
              'Não foi possível validar o CEP. Tente novamente.',
          )
      } finally {
        if (!cancelado) setBuscandoCep(false)
      }
    }, 350)
    return () => {
      cancelado = true
      window.clearTimeout(timer)
    }
  }, [cep, tentativaCep])

  async function finalizarPedido(event: FormEvent) {
    event.preventDefault()
    setErro('')

    if (!emailConfirmado) {
      setErro('Confirme seu e-mail antes de finalizar a compra.')
      return
    }

    if (!entrega || entrega.cep !== cep.replace('-', '').trim()) {
      setErro(
        'Informe um CEP válido de Curitiba e aguarde a validação da entrega.',
      )
      return
    }

    if (itens.length === 0) {
      setErro('Seu carrinho está vazio.')
      return
    }

    if (!cep || !logradouro || !numero || !bairro || !cidade || !estado) {
      setErro('Preencha todos os campos obrigatórios.')
      return
    }

    try {
      setFinalizando(true)

      const response = await api.post('/pedidos/finalizar', {
        cep,
        logradouro,
        numero,
        bairro,
        cidade,
        estado,
        complemento,
      })

      await carregarCarrinho()

      notificar('Pedido criado! Conclua o pagamento para confirmar a compra.')
      navigate(`/pagamento/${response.data.id}`)
    } catch (error: any) {
      setErro(
        error.response?.data?.erro || 'Não foi possível finalizar o pedido.',
      )
    } finally {
      setFinalizando(false)
    }
  }

  return (
    <section className="page-container mx-auto max-w-7xl px-6 py-14">
      <div className="mb-10">
        <p className="mb-3 text-sm uppercase tracking-[0.35em] text-[var(--accent)]">
          Finalização
        </p>

        <h1 className="font-display text-5xl font-semibold">
          Finalizar compra
        </h1>

        <p className="mt-3 text-zinc-600 dark:text-zinc-300">
          Entregamos somente em Curitiba (PR), com frete fixo de R$ 15,00 por
          pedido.
        </p>
      </div>

      <nav className="checkout-progress" aria-label="Etapas da compra">
        <span>01 · Identificação</span>
        <span className="current" aria-current="step">
          02 · Entrega
        </span>
        <span>03 · Pagamento</span>
      </nav>
      <ConfirmacaoEmail onChange={setEmailConfirmado} />
      <form onSubmit={finalizarPedido} className="grid gap-8 lg:grid-cols-2">
        <div className="page-panel p-6">
          <h2 className="font-display mb-6 text-3xl font-semibold">Endereço</h2>

          <div className="space-y-4">
            <label className="checkout-field">
              <span>CEP</span>
              <input
                value={cep}
                onChange={(event) => {
                  setEntrega(null)
                  setCep(event.target.value)
                }}
                inputMode="numeric"
                maxLength={9}
                aria-label="CEP"
                placeholder="CEP"
                className="w-full rounded-none form-field px-4 py-3 outline-none transition focus:border-[var(--accent)]"
              />
            </label>

            {!entrega && !buscandoCep && /^\d{5}-?\d{3}$/.test(cep.trim()) && (
              <button
                type="button"
                onClick={() => setTentativaCep((n) => n + 1)}
                className="text-sm underline"
              >
                Validar CEP novamente
              </button>
            )}
            {buscandoCep && (
              <p className="text-sm text-zinc-500">Buscando CEP...</p>
            )}

            <label className="checkout-field">
              <span>Logradouro</span>
              <input
                value={logradouro}
                onChange={(event) => setLogradouro(event.target.value)}
                aria-label="Logradouro"
                placeholder="Logradouro"
                className="w-full rounded-none form-field px-4 py-3 outline-none transition focus:border-[var(--accent)]"
              />
            </label>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="checkout-field">
                <span>Número</span>
                <input
                  value={numero}
                  onChange={(event) => setNumero(event.target.value)}
                  aria-label="Número"
                  placeholder="Número"
                  className="w-full rounded-none form-field px-4 py-3 outline-none transition focus:border-[var(--accent)]"
                />
              </label>

              <label className="checkout-field">
                <span>Complemento (opcional)</span>
                <input
                  value={complemento}
                  onChange={(event) => setComplemento(event.target.value)}
                  aria-label="Complemento"
                  placeholder="Complemento"
                  className="w-full rounded-none form-field px-4 py-3 outline-none transition focus:border-[var(--accent)]"
                />
              </label>
            </div>

            <label className="checkout-field">
              <span>Bairro</span>
              <input
                value={bairro}
                onChange={(event) => setBairro(event.target.value)}
                aria-label="Bairro"
                placeholder="Bairro"
                className="w-full rounded-none form-field px-4 py-3 outline-none transition focus:border-[var(--accent)]"
              />
            </label>

            <div className="grid gap-4 md:grid-cols-[1fr_120px]">
              <label className="checkout-field">
                <span>Cidade</span>
                <input
                  value={cidade}
                  readOnly
                  aria-label="Cidade"
                  placeholder="Cidade"
                  className="w-full rounded-none form-field px-4 py-3 outline-none transition focus:border-[var(--accent)]"
                />
              </label>

              <label className="checkout-field">
                <span>UF</span>
                <input
                  value={estado}
                  readOnly
                  aria-label="UF"
                  placeholder="UF"
                  maxLength={2}
                  className="w-full rounded-none form-field px-4 py-3 uppercase outline-none transition focus:border-[var(--accent)]"
                />
              </label>
            </div>

            {erro && (
              <p
                role="alert"
                className="rounded-none bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
              >
                {erro}
              </p>
            )}
          </div>
        </div>

        <aside className="h-fit page-panel p-6">
          <h2 className="font-display text-3xl font-semibold">
            Resumo do Pedido
          </h2>

          <div className="mt-6 space-y-4">
            {itens.map((item) => (
              <div
                key={item.id}
                className="flex justify-between gap-4 border-b border-black/10 pb-4 text-sm dark:border-white/10"
              >
                <div>
                  <p className="font-medium">{item.nomeProduto}</p>
                  <p className="mt-1 text-zinc-500 dark:text-zinc-400">
                    {item.quantidade}x · {item.tamanho} · {item.cor}
                  </p>
                </div>

                <span>
                  R${' '}
                  {(item.precoComDesconto * item.quantidade)
                    .toFixed(2)
                    .replace('.', ',')}
                </span>
              </div>
            ))}

            <div className="flex justify-between text-sm text-zinc-600 dark:text-zinc-300">
              <span>Subtotal</span>
              <span>R$ {totalCarrinho.toFixed(2).replace('.', ',')}</span>
            </div>

            <div className="flex justify-between text-sm text-zinc-600 dark:text-zinc-300">
              <span>Entrega</span>
              <span>{entrega ? 'R$ 15,00' : 'Informe um CEP de Curitiba'}</span>
            </div>

            <div className="border-t border-black/10 pt-4 dark:border-white/10">
              <div className="flex justify-between text-lg font-semibold">
                <span>Total</span>
                <span>
                  {entrega
                    ? `R$ ${(totalCarrinho + entrega.frete).toFixed(2).replace('.', ',')}`
                    : 'Aguardando CEP'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={
              !emailConfirmado ||
              finalizando ||
              buscandoCep ||
              !entrega ||
              itens.length === 0
            }
            className="mt-8 flex w-full justify-center action-button bg-[var(--ink)] px-6 py-3 text-sm font-medium text-[var(--paper)] transition hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[var(--ink)] dark:text-[var(--paper)]"
          >
            {finalizando ? 'Finalizando...' : 'Continuar para pagamento →'}
          </button>
        </aside>
      </form>
    </section>
  )
}
