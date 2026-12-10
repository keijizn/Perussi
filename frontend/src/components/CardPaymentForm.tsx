import { useEffect, useId, useRef, useState } from 'react'
import { useTheme } from '../contexts/ThemeContext'

export type CardTokenData = {
  token: string
  bandeira: string
  parcelas: number
  documentoTipo: string
  documentoNumero: string
}
type Controller = { unmount(): Promise<void> }
type FormData = {
  token: string
  payment_method_id: string
  installments: number
  payer: { identification: { type: string; number: string } }
}
type MercadoPagoConstructor = new (
  key: string,
  options: { locale: string },
) => {
  bricks(): {
    create(type: string, id: string, settings: object): Promise<Controller>
  }
}
declare global {
  interface Window {
    MercadoPago?: MercadoPagoConstructor
  }
}
let sdkPromise: Promise<MercadoPagoConstructor> | undefined
let lifecycle: Promise<void> = Promise.resolve()
function loadSdk() {
  if (window.MercadoPago) return Promise.resolve(window.MercadoPago)
  if (!sdkPromise) {
    sdkPromise = new Promise<MercadoPagoConstructor>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://sdk.mercadopago.com/js/v2'
      script.async = true
      const timer = window.setTimeout(fail, 20000)
      function fail() {
        window.clearTimeout(timer)
        script.remove()
        reject(new Error('Não foi possível carregar o formulário seguro.'))
      }
      script.onerror = fail
      script.onload = () => {
        window.clearTimeout(timer)
        if (window.MercadoPago) resolve(window.MercadoPago)
        else fail()
      }
      document.head.appendChild(script)
    }).catch((error) => {
      sdkPromise = undefined
      throw error
    })
  }
  return sdkPromise
}

export default function CardPaymentForm({
  publicKey,
  amount,
  email,
  maxParcelas,
  onSubmit,
}: {
  publicKey: string
  amount: number
  email: string
  maxParcelas: number
  onSubmit(data: CardTokenData): Promise<void>
}) {
  const { theme } = useTheme()
  const id = `card-${useId().replace(/:/g, '')}`
  const submit = useRef(onSubmit)
  submit.current = onSubmit
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let disposed = false
    let controller: Controller | undefined
    let submitting = false
    setReady(false)
    setError('')
    // Serialize creation and cleanup, including StrictMode and theme changes.
    lifecycle = lifecycle
      .catch(() => {})
      .then(async () => {
        try {
          const MercadoPago = await loadSdk()
          if (disposed) return
          controller = await new MercadoPago(publicKey, { locale: 'pt-BR' })
            .bricks()
            .create('cardPayment', id, {
              initialization: { amount, payer: { email } },
              customization: {
                visual: {
                hideFormTitle: true,
                  style: { theme: theme === 'dark' ? 'dark' : 'default' },
                },
                paymentMethods: {
                  types: { excluded: ['debit_card', 'prepaid_card'] },
                  minInstallments: 1,
                  maxInstallments: maxParcelas,
                },
              },
              callbacks: {
                onReady: () => {
                  if (!disposed) setReady(true)
                },
                onError: () => {
                  if (!disposed)
                    setError(
                      'Não foi possível carregar ou validar o cartão. Confira os campos ou tente novamente.',
                    )
                },
                onSubmit: async (data: FormData) => {
                  if (disposed || submitting)
                    throw new Error('Pagamento já em andamento.')
                  submitting = true
                  try {
                    await submit.current({
                      token: data.token,
                      bandeira: data.payment_method_id,
                      parcelas: Number(data.installments),
                      documentoTipo: data.payer.identification.type,
                      documentoNumero: data.payer.identification.number,
                    })
                  } finally {
                    submitting = false
                  }
                },
              },
            })
        } catch {
          if (!disposed)
            setError(
              'Não foi possível carregar o formulário seguro. Tente novamente.',
            )
        }
      })
    return () => {
      disposed = true
      lifecycle = lifecycle
        .catch(() => {})
        .then(async () => {
          await controller?.unmount()
        })
    }
  }, [publicKey, amount, email, maxParcelas, theme, id, attempt])
  return (
    <div className="card-payment-form">
      {!ready && !error && <p role="status">Carregando formulário seguro...</p>}
      <div id={id} />
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="button mt-4"
            onClick={() => setAttempt((value) => value + 1)}
          >
            Recarregar formulário
          </button>
        </div>
      )}
      <p className="mt-4 text-sm text-[var(--muted)]">
        Os dados do cartão são enviados diretamente ao Mercado Pago. Confira o
        valor de cada parcela e os juros antes de confirmar.
      </p>
    </div>
  )
}
