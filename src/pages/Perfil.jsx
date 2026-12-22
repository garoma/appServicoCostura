
import { useEffect, useState } from 'react';
import StarRating from '../components/StarRating';
import Avatar from '../components/Avatar';

import { getUser, listReviews } from '../services/api';

import {
  CRITERIA_CLIENTE_AVALIA_PROFISSIONAL,
  CRITERIA_PROFISSIONAL_AVALIA_CLIENTE,
  professionalRating,
  clientRating,
} from '../utils/rating';

export default function Perfil({ user, params, go }) {
  const id = params.userId || user.id;

  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    let ativo = true;

    async function carregarPerfil() {
      try {
        setProfile(null);
        setReviews([]);

        const dados = await getUser(id);

        if (!ativo || !dados) return;

        const avaliacoes = await listReviews(id, dados.role);

        if (!ativo) return;

        setProfile(dados);
        setReviews(avaliacoes || []);

      } catch (error) {
        console.error('Erro ao carregar perfil:', error);

        if (ativo) {
          setProfile(null);
          setReviews([]);
        }
      }
    }

    carregarPerfil();

    return () => {
      ativo = false;
    };
  }, [id]);

  if (!profile) {
    return <p className="muted">Carregando...</p>;
  }

  const isPro = profile.role === 'profissional';

  const criterios = isPro
    ? CRITERIA_CLIENTE_AVALIA_PROFISSIONAL
    : CRITERIA_PROFISSIONAL_AVALIA_CLIENTE;

  // Calcula cada indicador separadamente
  const rating = isPro
    ? professionalRating(reviews)
    : clientRating(reviews);

  const reviewCount = reviews.length;

  const indicadores = isPro
    ? [
        {
          key: 'deadline',
          label: 'Prazo de entrega',
          value: rating.deadline,
        },
        {
          key: 'quality',
          label: 'Qualidade do serviço',
          value: rating.quality,
        },
      ]
    : [
        {
          key: 'payment',
          label: 'Pagamento',
          value: rating.payment,
        },
        {
          key: 'informationMaterials',
          label: 'Informações e materiais',
          value: rating.informationMaterials,
        },
      ];

  return (
    <>
      <section className="card profile">
        <Avatar user={profile} size={96} />

        <div>
          <h2>{profile.name}</h2>

          <p className="muted">
            {isPro ? profile.category : 'Cliente'}
            {' · '}
            {profile.city}
          </p>

          {profile.neighborhood && (
            <p className="muted">
              Bairro: {profile.neighborhood}
            </p>
          )}

          <div className="rating-indicators">
            {indicadores.map((indicador) => (
              <div key={indicador.key}>
                <strong>{indicador.label}</strong>

                {indicador.value !== null ? (
                  <StarRating
                    value={indicador.value}
                    showNumber
                  />
                ) : (
                  <p className="muted">
                    Ainda não avaliado
                  </p>
                )}
              </div>
            ))}
          </div>

          <small className="muted">
            ({reviewCount} avaliações recebidas)
          </small>

          {isPro && profile.bio && (
            <p>{profile.bio}</p>
          )}

          {isPro && profile.kinds?.length > 0 && (
            <p className="muted">
              Serviços: {profile.kinds.join(', ')}
            </p>
          )}

          {isPro && profile.pieces?.length > 0 && (
            <p className="muted">
              Peças: {profile.pieces.join(', ')}
            </p>
          )}

          <p className="muted">
            Contato: {profile.phone}
          </p>

          {isPro && user.role === 'usuario' && (
            <button
              className="btn primary"
              onClick={() =>
                go('postarServico', { proId: profile.id })
              }
            >
              Ofertar serviço
            </button>
          )}
        </div>
      </section>

      <section className="card">
        <h3>Estatísticas de serviços</h3>

        <div className="row wrap">
          <div>
            <strong>{profile.totalServicos ?? 0}</strong>
            <p className="muted">Total de serviços</p>
          </div>

          <div>
            <strong>{profile.servicosAbertos ?? 0}</strong>
            <p className="muted">Abertos</p>
          </div>

          <div>
            <strong>{profile.servicosEmAndamento ?? 0}</strong>
            <p className="muted">Em execução</p>
          </div>

          <div>
            <strong>{profile.servicosExecutados ?? 0}</strong>
            <p className="muted">Executados</p>
          </div>

          <div>
            <strong>{profile.servicosFinalizados ?? 0}</strong>
            <p className="muted">Finalizados</p>
          </div>

          <div>
            <strong>{profile.servicosCancelados ?? 0}</strong>
            <p className="muted">Cancelados</p>
          </div>
        </div>
      </section>

      <h3>Avaliações recebidas</h3>

      {reviews.map((r) => (
        <article className="card" key={r.id}>
          <div className="row between">
            <b>{r.fromName}</b>
          </div>

          <div className="rating-review-details">
            {criterios.map((criterio) => (
              <div key={criterio.key}>
                <span>{criterio.label}</span>

                {r[criterio.key] != null ? (
                  <StarRating
                    value={r[criterio.key]}
                    showNumber
                  />
                ) : (
                  <span className="muted">-</span>
                )}
              </div>
            ))}
          </div>

          {r.comment && <p>“{r.comment}”</p>}
        </article>
      ))}

      {!reviews.length && (
        <p className="muted">
          Ainda sem avaliações
        </p>
      )}
    </>
  );
}
