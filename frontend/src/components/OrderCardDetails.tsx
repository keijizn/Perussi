import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../services/api'

type Props = {
  pedido: {
    id: string
    total: number
    status: string
    metodoPagamento: string
    pagamentoParcelas?: number | null
    pagamentoTotalPago?: number | null
  }
  onUpdated?: (id: string) => Promise<void>
}

const moeda = (valor: number) => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export default function OrderCardDetails({ pedido, onUpdated }: Props) {
  const [consultando, setConsultando] = useState(false)
  const [erro, setErro] = useState('')
  const tentativaAutomatica = useRef<string | null>(null)
  const elegivel = pedido.metodoPagamento === 'CARTAO' && ['PAGO', 'ENVIADO', 'ENTREGUE'].includes(pedido.status)

  const parcelas = pedido.pagamentoParcelas
  const pago = pedido.pagamentoTotalPago
  const confirmado = Number.isInteger(parcelas) && parcelas! > 0 && pago != null && Number.isFinite(pago) && pago >= pedido.total

  const consultar = useCallback(async () => {
    setConsultando(true)
    setErro('')
    try {
      await api.post(`/pagamentos/${pedido.id}/atualizar-detalhes`)
      await onUpdated?.(pedido.id)
    } catch {
      setErro('Não foi possível consultar o parcelamento. Tente novamente mais tarde.')
    } finally {
      setConsultando(false)
    }
  }, [pedido.id, onUpdated])

  useEffect(() => {
    if (!elegivel || confirmado || !onUpdated || tentativaAutomatica.current === pedido.id) return
    tentativaAutomatica.current = pedido.id
    void consultar()
  }, [elegivel, confirmado, onUpdated, pedido.id, consultar])

  if (!elegivel) return null

  return (
    <div className="mt-2 max-w-sm border-t border-black/10 pt-3 text-sm dark:border-white/10 md:text-right">
      {confirmado ? <>
        <p>Parcelamento: {parcelas}x de {Math.round(pago! * 100) % parcelas! !== 0 ? 'aprox. ' : ''}{moeda(pago! / parcelas!)}</p>
        <p className="mt-1">Juros do parcelamento: {moeda(pago! - pedido.total)}</p>
        <p className="mt-2 font-semibold">Total no cartão: {moeda(pago!)}</p>
      </> : <>
        <p className="text-zinc-500 dark:text-zinc-400" role="status">{onUpdated && !erro ? 'Consultando detalhes do cartão…' : 'Detalhes do parcelamento ainda não registrados.'}</p>
        {onUpdated && erro && <button type="button" disabled={consultando} onClick={consultar}
          className="mt-2 underline underline-offset-4 disabled:opacity-50">
          Tentar novamente
        </button>}
        {erro && <p role="alert" className="mt-2 text-red-600 dark:text-red-400">{erro}</p>}
      </>}
    </div>
  )
}
