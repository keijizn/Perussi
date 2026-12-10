import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useNotification } from '../../contexts/NotificationContext'
import CardPaymentForm, {
  type CardTokenData,
} from '../../components/CardPaymentForm'
import { api } from '../../services/api'

type Payment = {
  paymentId: string
  status: string
  qrCode?: string
  qrCodeBase64?: string
}
type Config = {
  cartaoHabilitado: boolean
  publicKey: string
  maxParcelas: number
  metodo: string | null
  iniciado: boolean
  email: string
}
type Summary = {
  subtotal: number
  frete: number | null
  total: number
  metodoPagamento?: string
}

export default function PaymentPage() {
  const notificar = useNotification()
  const { pedidoId } = useParams()
  const navigate = useNavigate()
  const [resumo, setResumo] = useState<Summary | null>(null)
  const [config, setConfig] = useState<Config | null>(null)
  const [metodo, setMetodo] = useState('PIX')
  const [iniciado, setIniciado] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [verificando, setVerificando] = useState(true)
  const [mensagem, setMensagem] = useState('')
  const [pagamento, setPagamento] = useState<Payment | null>(null)
  const [retryCard, setRetryCard] = useState(false)
  const busy = useRef(false)
  const lastCard = useRef<CardTokenData | null>(null)
  const resultadoNotificado = useRef(false)
  const mostrarResultado = useCallback(
    (status: string) => {
      if (resultadoNotificado.current) return
      resultadoNotificado.current = true
      const approved = ['PAGO', 'ENVIADO', 'ENTREGUE', 'approved'].includes(
        status,
      )
      notificar(
        approved
          ? 'Pagamento aprovado! Sua compra está confirmada.'
          : 'Pagamento não concluído. Confira a situação em Meus Pedidos.',
        approved ? 'sucesso' : 'erro',
      )
      navigate('/meus-pedidos')
    },
    [navigate, notificar],
  )

  useEffect(() => {
    let disposed = false
    resultadoNotificado.current = false
    lastCard.current = null
    setVerificando(true)
    setResumo(null)
    setConfig(null)
    setPagamento(null)
    setIniciado(false)
    setRetryCard(false)
    setMensagem('')
    async function load() {
      try {
        const order = await api.get(`/pedidos/${pedidoId}/meu`)
        if (disposed) return
        if (order.data.status !== 'PENDENTE') {
          mostrarResultado(order.data.status)
          return
        }
        setResumo(order.data)
        try {
          const response = await api.get<Config>(
            `/pagamentos/${pedidoId}/configuracao`,
          )
          if (disposed) return
          setConfig(response.data)
          setIniciado(response.data.iniciado)
          setMetodo(response.data.metodo || 'PIX')
        } catch {
          if (!disposed) {
            setMetodo(order.data.metodoPagamento || 'PIX')
            setIniciado(Boolean(order.data.metodoPagamento))
            setMensagem(
              'Cartão indisponível no momento. O PIX continua disponível para novos pagamentos.',
            )
          }
        }
      } catch {
        if (!disposed)
          setMensagem(
            'Não foi possível carregar o pedido. Volte para Meus Pedidos e tente novamente.',
          )
      } finally {
        if (!disposed) setVerificando(false)
      }
    }
    void load()
    return () => {
      disposed = true
      lastCard.current = null
    }
  }, [pedidoId, mostrarResultado])

  useEffect(() => {
    if (!iniciado || !resumo) return
    let disposed = false
    let checking = false
    const timer = window.setInterval(async () => {
      if (checking || resultadoNotificado.current) return
      checking = true
      try {
        const response = await api.get(`/pedidos/${pedidoId}/meu`)
        if (!disposed && response.data.status !== 'PENDENTE')
          mostrarResultado(response.data.status)
      } catch {
        /* Keep the existing payment and wait for the next check. */
      } finally {
        checking = false
      }
    }, 5000)
    return () => {
      disposed = true
      window.clearInterval(timer)
    }
  }, [iniciado, resumo, pedidoId, mostrarResultado])

  async function pagar(card?: CardTokenData) {
    if (busy.current || !resumo) return
    busy.current = true
    setCarregando(true)
    setIniciado(true)
    setRetryCard(false)
    setMensagem('')
    if (card) lastCard.current = card // Memory only: identical retry after timeout.
    try {
      const response = card
        ? await api.post<Payment>('/pagamentos/cartao', { pedidoId, ...card })
        : await api.post<Payment>('/pagamentos/criar', {
            pedidoId,
            metodoPagamento: 'PIX',
          })
      setPagamento(response.data)
      lastCard.current = null
      if (['approved', 'cancelled', 'rejected'].includes(response.data.status))
        mostrarResultado(response.data.status)
      else
        setMensagem(
          card
            ? 'Pagamento enviado. Aguardando confirmação do Mercado Pago.'
            : 'PIX disponível. A confirmação aparecerá automaticamente.',
        )
    } catch (error: any) {
      setMensagem(
        error.response?.data?.erro ||
          'Não foi possível confirmar o resultado. Acompanhe em Meus Pedidos ou consulte novamente; não crie outra cobrança.',
      )
      setRetryCard(Boolean(card) && error.response?.status !== 409)
    } finally {
      busy.current = false
      setCarregando(false)
    }
  }

  async function copiarPix() {
    if (!pagamento?.qrCode) return
    try {
      await navigator.clipboard.writeText(pagamento.qrCode)
      notificar('Código PIX copiado.')
    } catch {
      notificar('Selecione e copie o código PIX manualmente.', 'erro')
    }
  }

  if (verificando)
    return (
      <section className="page-container py-14">
        <p role="status">Verificando pedido...</p>
      </section>
    )
  return (
    <section className="payment-page page-container mx-auto max-w-4xl px-6 py-14">
      <p className="eyebrow">Pagamento</p>
      <h1 className="font-display text-5xl">Finalizar pagamento</h1>
      <p className="mt-3 text-[var(--muted)]">
        Escolha como deseja concluir seu pedido.
      </p>
      {resumo && (
        <div className="mt-6 border border-[var(--line)] p-4 space-y-2">
          <p>Produtos: R$ {resumo.subtotal.toFixed(2).replace('.', ',')}</p>
          <p>
            Frete:{' '}
            {resumo.frete == null
              ? 'Não registrado (pedido anterior)'
              : `R$ ${resumo.frete.toFixed(2).replace('.', ',')}`}
          </p>
          <p className="font-semibold">
            Total: R$ {resumo.total.toFixed(2).replace('.', ',')}
          </p>
        </div>
      )}
      {resumo && (
        <div className="payment-panel page-panel mt-8 p-4 sm:p-8">
          <fieldset disabled={carregando || iniciado}>
            <legend className="mb-4">Método de pagamento</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['PIX', 'CARTAO'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={metodo === option}
                  disabled={
                    iniciado ||
                    carregando ||
                    (option === 'CARTAO' && !config?.cartaoHabilitado)
                  }
                  onClick={() => {
                    setMetodo(option)
                    setMensagem('')
                  }}
                  className={`border p-4 text-left disabled:cursor-default ${metodo === option ? 'border-[var(--ink)] bg-[var(--surface)]' : 'border-[var(--line)]'}`}
                >
                  <span className="block font-medium">
                    {option === 'PIX' ? 'PIX' : 'Cartão de crédito'}
                  </span>
                  <span className="mt-1 block text-sm text-[var(--muted)]">
                    {option === 'PIX'
                      ? 'QR Code ou código copia e cola'
                      : config?.cartaoHabilitado
                        ? 'Até 6 parcelas · ambiente de teste'
                        : 'Disponível em breve'}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
          {metodo === 'PIX' && (
            <div className="mt-8">
              {pagamento?.qrCode && (
                <>
                  {pagamento.qrCodeBase64 && (
                    <img
                      className="mx-auto w-full max-w-64 bg-white p-4"
                      alt="QR Code PIX"
                      src={`data:image/png;base64,${pagamento.qrCodeBase64}`}
                    />
                  )}
                  <p className="mt-4 text-sm">
                    Escaneie o QR Code ou copie o código abaixo.
                  </p>
                  <p className="mt-4 break-all bg-[var(--surface)] p-4 font-mono text-xs">
                    {pagamento.qrCode}
                  </p>
                  <button
                    className="button mt-4 w-full"
                    type="button"
                    onClick={copiarPix}
                  >
                    Copiar código PIX
                  </button>
                </>
              )}
              <button
                className="button button-primary mt-4 w-full"
                type="button"
                disabled={carregando}
                onClick={() => void pagar()}
              >
                {carregando
                  ? 'Consultando PIX...'
                  : iniciado
                    ? 'Recuperar PIX deste pedido'
                    : 'Gerar PIX'}
              </button>
            </div>
          )}
          {metodo === 'CARTAO' && config?.cartaoHabilitado && !iniciado && (
            <div className="mt-8">
              <p className="mb-4 text-sm">
                Ambiente de teste: utilize somente os cartões de teste do
                Mercado Pago.
              </p>
              <CardPaymentForm
                publicKey={config.publicKey}
                amount={resumo.total}
                email={config.email}
                maxParcelas={config.maxParcelas}
                onSubmit={pagar}
              />
            </div>
          )}
          {metodo === 'CARTAO' && iniciado && (
            <p role="status" className="mt-6">
              {carregando
                ? 'Consultando pagamento...'
                : 'Este pedido já tem uma tentativa de pagamento. Aguardando confirmação.'}
            </p>
          )}
          {retryCard && (
            <button
              className="button mt-4"
              disabled={carregando}
              onClick={() => {
                if (lastCard.current) void pagar(lastCard.current)
              }}
            >
              Consultar a mesma tentativa
            </button>
          )}
        </div>
      )}
      {mensagem && (
        <p
          role="status"
          className="mt-6 border border-[var(--line)] bg-[var(--surface)] p-4"
        >
          {mensagem}
        </p>
      )}
      <Link to="/meus-pedidos" className="mt-6 block text-center underline">
        Voltar para Meus Pedidos
      </Link>
    </section>
  )
}
