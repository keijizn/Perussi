import { useNotification } from '../../contexts/NotificationContext'
import { ChangeEvent, FormEvent, useEffect, useState } from 'react'
import { api } from '../../services/api'

type Produto = {
  id: string
  nome: string
  descricao: string
  preco: number
  desconto: number
  categoria: string
  imagemUrl: string
  destaque: boolean
  variacoes: {
    id: string
    tamanho: string
    cor: string
    estoque: number
  }[]
}

export default function AdminProductsPage() {
  const notificar = useNotification()
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [produtoSelecionado, setProdutoSelecionado] = useState('')

  const [editandoId, setEditandoId] = useState('')
  const [editandoVariacaoId, setEditandoVariacaoId] = useState('')
  const [novoEstoque, setNovoEstoque] = useState('')

  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [preco, setPreco] = useState('')
  const [desconto, setDesconto] = useState('')
  const [categoria, setCategoria] = useState('')
  const [imagemUrl, setImagemUrl] = useState('')
  const [enviandoImagem, setEnviandoImagem] = useState(false)
  const [destaque, setDestaque] = useState(false)

  const [tamanho, setTamanho] = useState('')
  const [cor, setCor] = useState('')
  const [estoque, setEstoque] = useState('')

  const [mensagem, setMensagem] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [produtoAberto, setProdutoAberto] = useState<string | null>(null)

  async function carregarProdutos() {
    const response = await api.get('/produtos')
    setProdutos(response.data)
  }

  async function uploadImagem(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const arquivo = event.target.files?.[0]

    if (!arquivo) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(arquivo.type) || arquivo.size > 5 * 1024 * 1024) {
      setMensagem('Escolha uma imagem JPG, PNG ou WebP de até 5 MB.')
      event.target.value = ''
      return
    }

    try {
      setEnviandoImagem(true)

      const formData = new FormData()
      formData.append('file', arquivo)

      const response = await api.post(
        '/upload/imagem',
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        },
      )

      setImagemUrl(response.data.url)
      setMensagem('')
      notificar('Imagem enviada com sucesso.')
    } catch {
      setMensagem('Não foi possível enviar a imagem. Verifique o arquivo e tente novamente.')
    } finally {
      setEnviandoImagem(false)
    }
  }

  useEffect(() => {
    carregarProdutos()
  }, [])

  async function salvarProduto(event: FormEvent) {
    event.preventDefault()
    if (enviandoImagem) return
    setMensagem('')
    setCarregando(true)

    const body = {
      nome,
      descricao,
      preco: Number(preco),
      desconto: Number(desconto) || 0,
      categoria,
      imagemUrl,
      destaque,
      variacoes: [],
    }

    try {
      if (editandoId) {
        await api.put(`/produtos/${editandoId}`, body)
        setMensagem('')
        notificar('Produto atualizado com sucesso.')
      } else {
        await api.post('/produtos', body)
        setMensagem('')
        notificar('Produto cadastrado com sucesso.')
      }

      setEditandoId('')
      setNome('')
      setDescricao('')
      setPreco('')
      setDesconto('')
      setCategoria('')
      setImagemUrl('')
      setDestaque(false)

      await carregarProdutos()
    } catch {
      setMensagem('Erro ao salvar produto.')
    } finally {
      setCarregando(false)
    }
  }

  function editarProduto(produto: Produto) {
    setEditandoId(produto.id)
    setNome(produto.nome)
    setDescricao(produto.descricao)
    setPreco(String(produto.preco))
    setDesconto(String(produto.desconto || 0))
    setCategoria(produto.categoria)
    setImagemUrl(produto.imagemUrl || '')
    setDestaque(produto.destaque)
  }

  async function excluirProduto(id: string) {
    const confirmar = window.confirm('Deseja realmente excluir este produto?')

    if (!confirmar) return

    try {
      await api.delete(`/produtos/${id}`)
      await carregarProdutos()
      setMensagem('')
      notificar('Produto excluído com sucesso.')
    } catch {
      setMensagem('Erro ao excluir produto.')
    }
  }

  async function cadastrarVariacao(event: FormEvent) {
    event.preventDefault()
    setMensagem('')

    if (!produtoSelecionado) {
      setMensagem('Selecione um produto.')
      return
    }

    try {
      await api.post('/variacoes', {
        produtoId: produtoSelecionado,
        tamanho,
        cor,
        estoque: Number(estoque),
      })

      setTamanho('')
      setCor('')
      setEstoque('')

      await carregarProdutos()
      setMensagem('')
      notificar('Variação cadastrada com sucesso.')
    } catch {
      setMensagem('Erro ao cadastrar variação.')
    }
  }

  async function salvarEstoque(
    variacaoId: string,
    produtoId: string,
    tamanhoVariacao: string,
    corVariacao: string,
  ) {
    try {
      await api.put(`/variacoes/${variacaoId}`, {
        produtoId,
        tamanho: tamanhoVariacao,
        cor: corVariacao,
        estoque: Number(novoEstoque),
      })

      setEditandoVariacaoId('')
      setNovoEstoque('')

      await carregarProdutos()
      setMensagem('')
      notificar('Estoque atualizado com sucesso.')
    } catch {
      setMensagem('Erro ao atualizar estoque.')
    }
  }

  async function excluirVariacao(id: string) {
    const confirmar = window.confirm('Deseja realmente excluir esta variação?')

    if (!confirmar) return

    try {
      await api.delete(`/variacoes/${id}`)
      await carregarProdutos()
      setMensagem('')
      notificar('Variação excluída com sucesso.')
    } catch {
      setMensagem('Erro ao excluir variação.')
    }
  }

  return (
    <section className="page-container mx-auto max-w-7xl px-6 py-14">
      <div className="mb-10">
        <p className="mb-3 text-sm uppercase tracking-[0.35em] text-[var(--accent)]">
          Administração
        </p>

        <h1 className="font-display text-5xl font-semibold">Produtos</h1>

        <p className="mt-3 text-zinc-600 dark:text-zinc-300">
          Cadastre produtos e gerencie variações do catálogo Perussi.
        </p>
      </div>

      {mensagem && (
        <div className="mb-8 rounded-none bg-[var(--surface)] px-5 py-3 text-sm text-zinc-900 dark:bg-[var(--surface)] dark:text-zinc-100">
          {mensagem}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        <form
          onSubmit={salvarProduto}
          className="page-panel p-6"
        >
          <h2 className="font-display mb-6 text-3xl font-semibold">
            {editandoId ? 'Editar produto' : 'Novo produto'}
          </h2>

          <div className="space-y-4">
            <input
              value={nome}
              onChange={(event) => setNome(event.target.value)}
              aria-label="Nome" placeholder="Nome"
              className="w-full rounded-none form-field px-4 py-3 outline-none focus:border-[var(--accent)]"
            />

            <textarea
              value={descricao}
              onChange={(event) => setDescricao(event.target.value)}
              aria-label="Descrição" placeholder="Descrição"
              rows={4}
              className="w-full rounded-none form-field px-4 py-3 outline-none focus:border-[var(--accent)]"
            />

            <div className="grid gap-4 md:grid-cols-3">
              <input
                value={preco}
                onChange={(event) => setPreco(event.target.value)}
                aria-label="Preço" placeholder="Preço"
                type="number"
                step="0.01"
                className="w-full rounded-none form-field px-4 py-3 outline-none focus:border-[var(--accent)]"
              />

              <input
                value={desconto}
                onChange={(event) => setDesconto(event.target.value)}
                aria-label="Desconto (%)" placeholder="Desconto (%)"
                type="number"
                min="0"
                max="100"
                className="w-full rounded-none form-field px-4 py-3 outline-none focus:border-[var(--accent)]"
              />

              <input
                value={categoria}
                onChange={(event) => setCategoria(event.target.value)}
                aria-label="Categoria" placeholder="Categoria"
                className="w-full rounded-none form-field px-4 py-3 outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="space-y-3">
              <input
                aria-label="Foto do produto" type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={enviandoImagem}
                onChange={uploadImagem}
                className="w-full rounded-none form-field px-4 py-3"
              />

              {enviandoImagem && (
                <p className="text-sm text-zinc-500">
                  Enviando imagem...
                </p>
              )}

              {imagemUrl && (
                <img
                  src={imagemUrl}
                  alt="Preview"
                  className="h-40 rounded-none border border-black/10 object-cover"
                />
              )}
            </div>

            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={destaque}
                onChange={(event) => setDestaque(event.target.checked)}
              />
              Produto em destaque
            </label>

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={carregando || enviandoImagem}
                className="flex-1 action-button bg-[var(--ink)] px-6 py-3 text-sm font-medium text-[var(--paper)] transition hover:bg-[var(--accent)] disabled:opacity-50 dark:bg-[var(--ink)] dark:text-[var(--paper)]"
              >
                {carregando
                  ? 'Salvando...'
                  : editandoId
                    ? 'Atualizar produto'
                    : 'Cadastrar produto'}
              </button>

              {editandoId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditandoId('')
                    setNome('')
                    setDescricao('')
                    setPreco('')
                    setDesconto('')
                    setCategoria('')
                    setImagemUrl('')
                    setDestaque(false)
                  }}
                  className="rounded-none border border-black/10 px-6 py-3 text-sm transition hover:border-[var(--accent)] hover:text-[var(--accent)] dark:border-white/10"
                >
                  Cancelar
                </button>
              )}
            </div>
          </div>
        </form>

        <form
          onSubmit={cadastrarVariacao}
          className="page-panel p-6"
        >
          <h2 className="font-display mb-6 text-3xl font-semibold">
            Nova variação
          </h2>

          <div className="space-y-4">
            <select
              aria-label="Produto da nova variação" value={produtoSelecionado}
              onChange={(event) => setProdutoSelecionado(event.target.value)}
              className="w-full rounded-none form-field px-4 py-3 outline-none focus:border-[var(--accent)]"
            >
              <option value="">Selecione um produto</option>
              {produtos.map((produto) => (
                <option key={produto.id} value={produto.id}>
                  {produto.nome}
                </option>
              ))}
            </select>

            <div className="grid gap-4 md:grid-cols-3">
              <input
                value={tamanho}
                onChange={(event) => setTamanho(event.target.value)}
                aria-label="Tamanho" placeholder="Tamanho"
                className="w-full rounded-none form-field px-4 py-3 outline-none focus:border-[var(--accent)]"
              />

              <input
                value={cor}
                onChange={(event) => setCor(event.target.value)}
                aria-label="Cor" placeholder="Cor"
                className="w-full rounded-none form-field px-4 py-3 outline-none focus:border-[var(--accent)]"
              />

              <input
                value={estoque}
                onChange={(event) => setEstoque(event.target.value)}
                aria-label="Estoque" placeholder="Estoque"
                type="number"
                className="w-full rounded-none form-field px-4 py-3 outline-none focus:border-[var(--accent)]"
              />
            </div>

            <button
              type="submit"
              className="w-full action-button bg-[var(--ink)] px-6 py-3 text-sm font-medium text-[var(--paper)] transition hover:bg-[var(--accent)] dark:bg-[var(--ink)] dark:text-[var(--paper)]"
            >
              Cadastrar variação
            </button>
          </div>
        </form>
      </div>

      <div className="mt-10 page-panel p-6">
        <h2 className="font-display mb-6 text-3xl font-semibold">
          Produtos cadastrados
        </h2>

        <div className="space-y-4">
          {produtos.map((produto) => (
            <div
              key={produto.id}
              className="rounded-none border border-black/10 p-4 dark:border-white/10"
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h3 className="font-display text-2xl font-semibold">
                    {produto.nome}
                  </h3>

                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    {produto.categoria} ·{' '}

                    {produto.desconto > 0 ? (
                      <>
                        <span className="line-through">
                          R$ {produto.preco.toFixed(2).replace('.', ',')}
                        </span>

                        <span className="ml-2 font-medium text-[var(--ink)]">
                          R${' '}
                          {(
                            produto.preco *
                            (1 - (produto.desconto || 0) / 100)
                          )
                            .toFixed(2)
                            .replace('.', ',')}
                        </span>

                        <span className="ml-2 text-red-500">
                          (-{produto.desconto}%)
                        </span>
                      </>
                    ) : (
                      <span>
                        R$ {produto.preco.toFixed(2).replace('.', ',')}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <span className="rounded-none bg-[var(--surface)] px-4 py-2 text-sm dark:bg-[var(--surface)]">
                    {produto.variacoes.length} variação(ões)
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      setProdutoAberto(
                        produtoAberto === produto.id ? null : produto.id,
                      )
                    }
                    className="rounded-none border border-black/10 px-4 py-2 text-sm transition hover:border-[var(--accent)] hover:text-[var(--accent)] dark:border-white/10"
                  >
                    {produtoAberto === produto.id
                      ? '▲ Ocultar'
                      : '▼ Ver variações'}
                  </button>

                  <button
                    type="button"
                    onClick={() => editarProduto(produto)}
                    className="rounded-none border border-blue-300 px-4 py-2 text-sm text-blue-500 transition hover:bg-blue-50 dark:hover:bg-blue-950/20"
                  >
                    Editar
                  </button>

                  <button
                    type="button"
                    onClick={() => excluirProduto(produto.id)}
                    className="rounded-none border border-red-300 px-4 py-2 text-sm text-red-500 transition hover:bg-red-50 dark:hover:bg-red-950/20"
                  >
                    Excluir
                  </button>
                </div>
              </div>

              {produto.variacoes.length > 0 && produtoAberto === produto.id && (
                <div className="mt-4 flex flex-col gap-2">
                  {produto.variacoes.map((variacao) => (
                    <div
                      key={variacao.id}
                      className="flex flex-wrap items-center gap-2 rounded-none border border-black/10 p-2 dark:border-white/10"
                    >
                      <span className="text-sm font-medium">
                        {variacao.tamanho} · {variacao.cor}
                      </span>

                      {editandoVariacaoId === variacao.id ? (
                        <>
                          <input
                            type="number"
                            aria-label="Novo estoque" value={novoEstoque}
                            onChange={(event) =>
                              setNovoEstoque(event.target.value)
                            }
                            className="w-24 rounded form-field px-2 py-1 text-sm"
                          />

                          <button
                            type="button"
                            onClick={() =>
                              salvarEstoque(
                                variacao.id,
                                produto.id,
                                variacao.tamanho,
                                variacao.cor,
                              )
                            }
                            className="action-button bg-[var(--ink)] px-4 py-2 text-xs font-medium text-[var(--paper)] transition hover:opacity-90"
                          >
                            Salvar
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditandoVariacaoId('')
                              setNovoEstoque('')
                            }}
                            className="rounded-none border border-black/10 px-4 py-2 text-xs transition hover:border-zinc-400 dark:border-white/10"
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="text-sm text-zinc-500 dark:text-zinc-400">
                            Estoque: {variacao.estoque}
                          </span>

                          <button
                            type="button"
                            onClick={() => {
                              setEditandoVariacaoId(variacao.id)
                              setNovoEstoque(String(variacao.estoque))
                            }}
                            className="rounded-none border border-black/10 px-4 py-2 text-xs transition hover:border-[var(--accent)] hover:text-[var(--accent)] dark:border-white/10"
                          >
                            Editar Estoque
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => excluirVariacao(variacao.id)}
                        className="rounded-none border border-black/10 px-4 py-2 text-xs transition hover:border-red-400 hover:text-red-500 dark:border-white/10"
                      >
                        Excluir
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
