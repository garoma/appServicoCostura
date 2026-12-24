
import { useEffect, useState } from 'react';
import Avatar from '../components/Avatar';
import {
  listProfessionals,
  listServiceKinds,
  listServiceTypes,
  listReviews
} from '../services/api';

import { professionalRating } from '../utils/rating';

export default function BuscarProfissionais({ go }) {
  const [filters, setFilters] = useState({
    q: '',
    kind: '',
    piece: ''
  });

  const [list, setList] = useState([]);
  const [ratings, setRatings] = useState({});
  const [kinds, setKinds] = useState([]);
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cursorStack, setCursorStack] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);

  useEffect(() => {
    Promise.all([
      listServiceKinds(),
      listServiceTypes()
    ])
      .then(([servicos, pecas]) => {
        setKinds(servicos);
        setTypes(pecas);
      })
      .catch((err) => {
        console.error('Erro ao carregar filtros:', err);
      });
  }, []);

  useEffect(() => {
    let ativo = true;

    async function carregarProfissionais() {
      setLoading(true);
      setError('');

      try {
        const cursor = cursorStack.length > 0
          ? cursorStack[cursorStack.length - 1]
          : null;

        const resultado = await listProfessionals(filters, cursor);

        if (!ativo) return;

        // SUPABASE retorna objeto paginado.
        // MOCK/API continuam retornando array.
        const paginado = !Array.isArray(resultado);

        const profissionais = paginado
          ? resultado.items || []
          : resultado || [];

        setList(profissionais);
        setHasMore(paginado && resultado.hasMore === true);
        setNextCursor(paginado ? resultado.nextCursor : null);
        const avaliacoesPorProfissional = {};

        if (paginado) {
          // As avaliações já vieram do PostgreSQL.
          profissionais.forEach((profissional) => {
            avaliacoesPorProfissional[profissional.id] =
              profissional.rating || {
                deadline: null,
                quality: null
              };
          });
        } else {
          // Mantém o comportamento original de MOCK/API.
          await Promise.all(
            profissionais.map(async (profissional) => {
              const id = profissional.id;
              if (!id) return;

              try {
                const avaliacoes = await listReviews(
                  id,
                  'profissional'
                );

                avaliacoesPorProfissional[id] =
                  professionalRating(avaliacoes || []);
              } catch (err) {
                console.error(
                  `Erro ao carregar avaliações do profissional ${id}:`,
                  err
                );

                avaliacoesPorProfissional[id] =
                  professionalRating([]);
              }
            })
          );
        }

        if (ativo) {
          setRatings(avaliacoesPorProfissional);
        }

      } catch (err) {
        console.error('Erro ao buscar profissionais:', err);

        if (ativo) {
          setList([]);
          setRatings({});
          setNextCursor(null);
          setHasMore(false);
          setError('Não foi possível carregar os profissionais.');
        }
      } finally {
        if (ativo) setLoading(false);
      }
    }

    carregarProfissionais();

    return () => {
      ativo = false;
    };
  }, [filters, cursorStack]);

  const atualizarFiltro = (campo) => (e) => {
    const valor = e.target.value;

    setCursorStack([]);

    setFilters((anterior) => ({
      ...anterior,
      [campo]: valor
    }));
  };

  const exibirNota = (nota) => {
    if (nota === null || nota === undefined) {
      return 'Ainda não avaliado';
    }

    return `${nota.toFixed(1).replace('.', ',')} / 5`;
  };

  return (
    <>
      <div className="card filters">
        <label className="field">
          Buscar por nome
          <input
            placeholder="Nome do profissional"
            value={filters.q}
            onChange={atualizarFiltro('q')}
          />
        </label>

        <label className="field">
          Tipo de serviço
          <select
            value={filters.kind}
            onChange={atualizarFiltro('kind')}
          >
            <option value="">Todos</option>
            {kinds.map((servico) => (
              <option key={servico} value={servico}>
                {servico}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          Tipo de peça
          <select
            value={filters.piece}
            onChange={atualizarFiltro('piece')}
          >
            <option value="">Todas</option>
            {types.map((peca) => (
              <option key={peca} value={peca}>
                {peca}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid cards">
        {loading && (
          <p className="muted">Carregando profissionais...</p>
        )}

        {!loading && error && (
          <p className="muted">{error}</p>
        )}

        {!loading && !error && list.map((p) => {
          const id = p.id;
          const nome = p.nome ?? p.name;
          const bairro = p.bairro ?? '';
          const cidade = p.cidade ?? p.city ?? '';
          const servicos = p.servicos ?? p.kinds ?? [];
          const pecas = p.pecas ?? p.pieces ?? [];

          const avaliacao = ratings[id] || {
            deadline: null,
            quality: null
          };

          return (
            <article className="card" key={id}>
              <div className="row">
                <Avatar user={p} size={52} />

                <div>
                  <h3>{nome}</h3>
                  <p className="muted">
                    {[bairro, cidade].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>

              {servicos.length > 0 && (
                <p className="muted">
                  Serviços: {servicos.join(', ')}
                </p>
              )}

              {pecas.length > 0 && (
                <p className="muted">
                  Peças: {pecas.join(', ')}
                </p>
              )}

              <div
                style={{
                  background: '#f8fafc',
                  borderRadius: '8px',
                  padding: '12px',
                  margin: '12px 0'
                }}
              >
                <strong>Avaliações dos clientes</strong>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '10px',
                    marginTop: '10px',
                    flexWrap: 'wrap'
                  }}
                >
                  <div>
                    <div className="muted">
                      Prazo de entrega
                    </div>
                    <strong>
                      {exibirNota(avaliacao.deadline)}
                    </strong>
                  </div>

                  <div>
                    <div className="muted">
                      Qualidade do serviço
                    </div>
                    <strong>
                      {exibirNota(avaliacao.quality)}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="row">
                <button
                  className="btn"
                  style={{
                    backgroundColor: '#2563eb',
                    color: '#ffffff',
                    border: 'none',
                  }}
                  onClick={() => go('perfil', { userId: id })}
                >
                  Ver perfil
                </button>

                <button
                  className="btn primary"
                  onClick={() => go('postarServico', { proId: id })}
                >
                  Ofertar serviço
                </button>
              </div>
            </article>
          );
        })}

        {!loading && !error && list.length === 0 && (
          <p className="muted">
            Nenhum profissional encontrado com esses filtros.
          </p>
        )}
      </div>

      {!loading && !error && (
        <div
          className="row"
          style={{
            justifyContent: 'center',
            gap: '12px',
            margin: '20px 0'
          }}
        >
          <button
            className="btn"
            disabled={cursorStack.length === 0}
            onClick={() => {
              setCursorStack((anterior) => anterior.slice(0, -1));
            }}
          >
            Página anterior
          </button>

          <button
            className="btn primary"
            disabled={!hasMore || !nextCursor}
            onClick={() => {
              setCursorStack((anterior) => [
                ...anterior,
                nextCursor
              ]);
            }}
          >
            Próxima página
          </button>
        </div>
      )}
    </>
  );
}
