import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../services/api'
import OrderCardDetails from '../../components/OrderCardDetails'

type PedidoItem = {
  produtoId: string
  nomeProduto: string
  tamanho: string
  cor: string
  quantidade: number
  precoUnitario: number
}

type Pedido = {
  id: string
  total: number
  subtotal: number
  frete: number | null
  status: string
  metodoPagamento: string
  pagamentoParcelas?: number | null
  pagamentoTotalPago?: number | null
  criadoEm: string
  cep: string
  logradouro: string
  numero: string
  bairro: string
  cidade: string
  estado: string
  complemento: string
  itens: PedidoItem[]
}

export default function MyOrdersPage() {
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const atualizarDetalhesPedido = useCallback(async (id: string) => {
    const response = await api.get<Pedido>(`/pedidos/${id}/meu`)
    if (response.data.pagamentoParcelas == null || response.data.pagamentoTotalPago == null) {
      throw new Error('Detalhes ainda indisponíveis')
    }
    setPedidos(atuais => atuais.map(pedido => pedido.id === id ? response.data : pedido))
  }, [])

  function formatarMetodoPagamento(metodo?: string) {
    if (metodo === 'PIX') return 'PIX'
    if (metodo === 'CARTAO') return 'Cartão de Crédito'
    return '-'
  }

  async function carregarPedidos() {
      setCarregando(true)
      setErro('')
      try {
        const response = await api.get('/pedidos/meus')
        setPedidos(response.data)
      } catch {
        setErro('Não foi possível carregar seus pedidos. Tente novamente.')
      } finally {
        setCarregando(false)
      }
  }

  useEffect(() => {
    carregarPedidos()
  }, [])

  return (
    <section className="page-container mx-auto max-w-7xl px-6 py-14">
      <div className="mb-12">
        <p className="mb-3 text-sm uppercase tracking-[0.35em] text-[var(--accent)]">
          Histórico
        </p>

        <h1 className="font-display text-5xl font-semibold">Meus Pedidos</h1>

        <p className="mt-4 max-w-2xl text-zinc-600 dark:text-zinc-300">
          Acompanhe suas compras realizadas na Perussi.
        </p>
      </div>

      <button type="button" onClick={carregarPedidos} disabled={carregando} className="mb-6 rounded-none border border-black/10 px-5 py-3 text-sm dark:border-white/10 disabled:opacity-50">
        Atualizar pedidos
      </button>

      {erro && <p role="alert" className="mb-6 text-red-500">{erro}</p>}

      {carregando ? (
        <p className="text-zinc-500">Carregando pedidos...</p>
      ) : erro ? null : pedidos.length === 0 ? (
        <div className="page-panel p-10 text-center">
          <h2 className="font-display text-3xl font-semibold">
            Nenhum pedido encontrado
          </h2>

          <p className="mt-3 text-zinc-600 dark:text-zinc-300">
            Seus pedidos aparecerão aqui depois da finalização da compra.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {pedidos.map((pedido) => (
            <article
              key={pedido.id}
              className="page-panel p-6"
            >
              <div className="flex flex-col gap-4 border-b border-black/10 pb-5 dark:border-white/10 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent)]">
                    Pedido
                  </p>

                  <h2 className="font-display mt-2 text-2xl font-semibold">
                    #{pedido.id.slice(0, 8)}
                  </h2>

                  <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                    {new Date(pedido.criadoEm).toLocaleString('pt-BR')}
                  </p>
                </div>

                <div className="flex flex-col gap-2 md:items-end">
                  <span className="rounded-none bg-[var(--surface)] px-4 py-2 text-sm font-medium text-zinc-950 dark:bg-[var(--surface)] dark:text-zinc-100">
                    {pedido.status}
                  </span>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    Pagamento: {formatarMetodoPagamento(pedido.metodoPagamento)}
                  </p>

                  <p className="text-sm">Produtos: R$ {pedido.subtotal.toFixed(2).replace('.', ',')}</p>
                  <p className="text-sm">Frete: {pedido.frete == null ? 'Não registrado (pedido anterior)' : `R$ ${pedido.frete.toFixed(2).replace('.', ',')}`}</p>
                  <strong className="text-xl">
                    Total do pedido: R$ {pedido.total.toFixed(2).replace('.', ',')}
                  </strong>
                  <OrderCardDetails pedido={pedido} onUpdated={atualizarDetalhesPedido} />
                  {pedido.status === 'PENDENTE' && (
                    <div className="mt-3 flex max-w-sm flex-col gap-2 md:items-end">
                      <Link
                        to={`/pagamento/${pedido.id}`}
                        aria-label={`Retomar pagamento do pedido ${pedido.id.slice(0, 8)}`}
                        className="action-button bg-[var(--ink)] px-6 py-3 text-center text-sm font-medium text-white dark:bg-[var(--ink)] dark:text-[var(--paper)]"
                      >
                        Retomar pagamento
                      </Link>
                      <p className="text-sm text-zinc-500 dark:text-zinc-400 md:text-right">
                        {pedido.metodoPagamento === 'CARTAO'
                          ? 'Acompanhe a confirmação do cartão sem criar outra cobrança.'
                          : 'Retome o pagamento deste pedido, se a reserva ainda estiver válida.'}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
                <div className="space-y-4">
                  {pedido.itens.map((item) => (
                    <div
                      key={`${pedido.id}-${item.produtoId}-${item.tamanho}-${item.cor}`}
                      className="flex justify-between gap-4 rounded-none bg-black/5 p-4 dark:bg-white/5"
                    >
                      <div>
                        <h3 className="font-display text-xl font-semibold">
                          {item.nomeProduto}
                        </h3>

                        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                          {item.quantidade}x · {item.tamanho} · {item.cor}
                        </p>
                      </div>

                      <span className="text-sm font-medium">
                        R${' '}
                        {(item.precoUnitario * item.quantidade)
                          .toFixed(2)
                          .replace('.', ',')}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="rounded-none border border-black/10 p-4 text-sm dark:border-white/10">
                  <p className="mb-2 text-xs uppercase tracking-[0.25em] text-[var(--accent)]">
                    Entrega
                  </p>

                  <p>{pedido.logradouro}, {pedido.numero}</p>
                  {pedido.complemento && <p>{pedido.complemento}</p>}
                  <p>{pedido.bairro}</p>
                  <p>
                    {pedido.cidade} - {pedido.estado}
                  </p>
                  <p>CEP: {pedido.cep}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
