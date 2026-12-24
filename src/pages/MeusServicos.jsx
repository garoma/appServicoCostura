import { useEffect, useState } from 'react';
import AvaliacaoForm from '../components/AvaliacaoForm';
import StarRating from '../components/StarRating';

import {
  listServices,
  acceptOffer,
  concludeService,
  cancelService,
} from '../services/api';

import { brl } from '../utils/format';

const STATUS = {
  aberto: 'Aberto',
  aceita: 'Em execução',
  executado: 'Aguardando confirmação do cliente',
  concluido: 'Finalizado',
  cancelado: 'Cancelado',
};

export default function MeusServicos({ user, go }) {
  const [services, setServices] = useState([]);
  const [reviewing, setReviewing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionId, setActionId] = useState(null);

  // Paginação
  const [cursorStack, setCursorStack] = useState([null]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);

  const load = async () => {
    if (!user?.id) {
      setError('Não foi possível identificar o usuário logado.');
      setServices([]);
      setHasMore(false);
      setNextCursor(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');

      const cursor = cursorStack[cursorStack.length - 1];

      const resultado = await listServices({
        ownerId: user.id,
        cursor,
        limit: 10,
      });

      // SUPABASE: retorno paginado
      if (!Array.isArray(resultado)) {
        setServices(resultado.items || []);
        setHasMore(resultado.hasMore === true);
        setNextCursor(resultado.nextCursor || null);
      } else {
        // MOCK e API: retorno em array
        setServices(resultado);
        setHasMore(false);
        setNextCursor(null);
      }

    } catch (err) {
      console.error('ERRO AO BUSCAR MEUS SERVIÇOS:', err);
      setError(err.message || 'Erro ao carregar serviços.');
      setServices([]);
      setHasMore(false);
      setNextCursor(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user?.id, cursorStack]);

  // Aceitar oferta de um profissional
  const accept = async (offer) => {
    if (!offer?.id || actionId !== null) return;

    try {
      setActionId(offer.id);
      setError('');

      await acceptOffer(offer.id);
      await load();

    } catch (err) {
      console.error('ERRO AO ACEITAR OFERTA:', err);
      setError(err.message || 'Não foi possível aceitar a oferta.');
    } finally {
      setActionId(null);
    }
  };

  // Confirmar que o serviço foi concluído
  const conclude = async (service) => {
    if (!service?.id || actionId !== null) return;

    try {
      setActionId(service.id);
      setError('');

      await concludeService(service.id);
      await load();

      if (service.proId && service.pro) {
        setReviewing({
          ...service,
          status: 'concluido',
        });
      }

    } catch (err) {
      console.error('ERRO AO CONCLUIR SERVIÇO:', err);
      setError(err.message || 'Não foi possível concluir o serviço.');
    } finally {
      setActionId(null);
    }
  };

  // Cancelar serviço
  const cancel = async (service) => {
    if (!service?.id || actionId !== null) return;

    const confirmado = window.confirm(
      'Deseja realmente cancelar este serviço? As ofertas pendentes serão recusadas.'
    );

    if (!confirmado) return;

    try {
      setActionId(service.id);
      setError('');

      await cancelService(service.id);
      await load();

    } catch (err) {
      console.error('ERRO AO CANCELAR SERVIÇO:', err);
      setError(err.message || 'Não foi possível cancelar o serviço.');
    } finally {
      setActionId(null);
    }
  };

  // Próxima página
  const nextPage = () => {
    if (!hasMore || !nextCursor || loading) return;

    setCursorStack(current => [
      ...current,
      nextCursor,
    ]);
  };

  // Página anterior
  const previousPage = () => {
    if (cursorStack.length <= 1 || loading) return;

    setCursorStack(current => current.slice(0, -1));
  };

  if (loading) {
    return <p className="muted">Carregando seus serviços...</p>;
  }

  if (!user?.id) {
    return (
      <div className="card">
        <p className="error">
          Não foi possível identificar o usuário logado.
        </p>
      </div>
    );
  }

  return (
    <>
      {error && (
        <div className="card">
          <p className="error">{error}</p>

          <button
            className="btn primary"
            onClick={load}
            disabled={loading || actionId !== null}
          >
            Tentar novamente
          </button>
        </div>
      )}

      {reviewing && (
        <AvaliacaoForm
          fromId={user.id}
          toId={reviewing.proId}
          toName={reviewing.pro?.name || 'o profissional'}
          serviceId={reviewing.id}
          tipoAvaliacao="clienteAvaliaProfissional"
          onDone={async () => {
            setReviewing(null);
            await load();
          }}
          onCancel={() => setReviewing(null)}
        />
      )}

      {services.map((s) => {
        const photos = Array.isArray(s.photos) ? s.photos : [];

        const offers = Array.isArray(s.offers)
          ? s.offers.filter(offer =>
              ['pendente', 'aceita'].includes(offer.status)
            )
          : [];

        const busy = actionId === s.id;

        return (
          <article className="card" key={s.id}>
            <div className="row between">
              <h3>
                {s.serviceKind} · {s.type}
              </h3>

              <span className={`badge ${s.status}`}>
                {STATUS[s.status] || s.status}
              </span>
            </div>

            <p>{s.description}</p>

            <p className="muted">
              Quantidade: <b>{s.quantity}</b> peça(s)

              {s.price != null && (
                <>
                  {' '}· Valor combinado: {brl(s.price)} por peça,
                  total {brl(s.total)}
                </>
              )}
            </p>

            {photos.length > 0 && (
              <div className="photos">
                {photos.map((photo, index) => (
                  <img
                    key={index}
                    src={photo}
                    alt={`Foto do serviço ${index + 1}`}
                  />
                ))}
              </div>
            )}

            {/* Ofertas recebidas */}
            {s.status === 'aberto' && (
              <>
                <h4>Ofertas recebidas ({offers.length})</h4>

                {offers.map((offer) => (
                  <div className="row between offer" key={offer.id}>
                    <div>
                      <b>
                        {offer.pro?.name || 'Profissional'}
                      </b>

                      {offer.pro && (
                        <StarRating
                          value={offer.pro.rating}
                          showNumber
                        />
                      )}

                      <div className="muted">
                        {brl(offer.price)} por peça
                        {' '}· total {brl(offer.total)}
                        {' '}· prazo {offer.days} dia(s)
                      </div>
                    </div>

                    <div className="row">
                      <button
                        className="btn small"
                        style={{
                          backgroundColor: '#2563eb',
                          color: '#ffffff',
                          border: 'none',
                        }}
                        onClick={() =>
                          offer.pro &&
                          go?.('perfil', {
                            userId: offer.pro.id,
                          })
                        }
                        disabled={!offer.pro || actionId !== null}
                      >
                        Perfil
                      </button>

                      <button
                        className="btn small primary"
                        onClick={() => accept(offer)}
                        disabled={actionId !== null}
                      >
                        {actionId === offer.id
                          ? 'Aceitando...'
                          : 'Aceitar'}
                      </button>
                    </div>
                  </div>
                ))}

                {!offers.length && (
                  <p className="muted">
                    Aguardando propostas de profissionais.
                  </p>
                )}
              </>
            )}

            {/* Serviço em execução */}
            {s.status === 'aceita' && (
              <div className="row between">
                <span>
                  Profissional: <b>{s.pro?.name || 'Não identificado'}</b>
                </span>

                <span className="muted">
                  Serviço em execução pelo profissional.
                </span>
              </div>
            )}

            {/* Serviço executado, aguardando confirmação */}
            {s.status === 'executado' && (
              <div className="card">
                <p>
                  O profissional informou que terminou o serviço.
                  Confirme se recebeu tudo corretamente.
                </p>

                <button
                  className="btn primary"
                  onClick={() => conclude(s)}
                  disabled={actionId !== null}
                >
                  {busy ? 'Confirmando...' : 'Confirmar conclusão'}
                </button>
              </div>
            )}

            {/* Serviço finalizado */}
            {s.status === 'concluido' && s.pro && (
              s.jaAvaliado ? (
                <span className="badge">Avaliado</span>
              ) : (
                <button
                  className="btn"
                  onClick={() => setReviewing(s)}
                  disabled={actionId !== null}
                >
                  Avaliar {s.pro.name}
                </button>
              )
            )}

            {/* Serviço cancelado */}
            {s.status === 'cancelado' && (
              <p className="muted">
                Este serviço foi cancelado.
              </p>
            )}

            {/* Botão de cancelamento do cliente */}
            {['aberto', 'aceita'].includes(s.status) && (
              <div className="row" style={{ marginTop: '12px' }}>
                <button
                  className="btn"
                  style={{
                    backgroundColor: '#dc2626',
                    color: '#ffffff',
                    border: 'none',
                    cursor: actionId !== null ? 'not-allowed' : 'pointer',
                  }}
                  onClick={() => cancel(s)}
                  disabled={actionId !== null}
                >
                  {busy ? 'Cancelando...' : 'Cancelar serviço'}
                </button>
              </div>
            )}
          </article>
        );
      })}

      {!services.length && !error && (
        <p className="muted">
          Você ainda não postou serviços.
        </p>
      )}

      {/* PAGINAÇÃO: sempre visível */}
      <div
        className="row between"
        style={{
          marginTop: '20px',
          marginBottom: '20px',
          justifyContent: 'center',
          gap: '15px',
        }}
      >
        <button
          className="btn"
          onClick={previousPage}
          disabled={loading || cursorStack.length <= 1}
        >
          Anterior
        </button>

        <span className="muted">
          Página {cursorStack.length}
        </span>

        <button
          className="btn primary"
          onClick={nextPage}
          disabled={loading || !hasMore || !nextCursor}
        >
          Próxima
        </button>
      </div>
    </>
  );
}
