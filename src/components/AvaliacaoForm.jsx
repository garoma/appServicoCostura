
import { useState } from 'react';
import StarRating from './StarRating';

import {
  CRITERIA_CLIENTE_AVALIA_PROFISSIONAL,
  CRITERIA_PROFISSIONAL_AVALIA_CLIENTE,
} from '../utils/rating';

import { createReview } from '../services/api';

export default function AvaliacaoForm({
  fromId,
  toId,
  toName,
  serviceId,
  tipoAvaliacao,
  onDone,
  onCancel,
}) {
  const clienteAvaliaProfissional =
    tipoAvaliacao === 'clienteAvaliaProfissional';

  const criterios = clienteAvaliaProfissional
    ? CRITERIA_CLIENTE_AVALIA_PROFISSIONAL
    : CRITERIA_PROFISSIONAL_AVALIA_CLIENTE;

  const [scores, setScores] = useState({
    quality: 0,
    deadline: 0,
    payment: 0,
    informationMaterials: 0,
  });

  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const complete = criterios.every(
    (criterio) => scores[criterio.key] >= 1
  );

  const submit = async (e) => {
    e.preventDefault();

    if (!complete) {
      setError('Dê uma nota de 1 a 5 para cada critério.');
      return;
    }

    try {
      setSubmitting(true);
      setError('');

      const avaliacao = {
        fromId,
        toId,
        serviceId,
        comment,

        quality: clienteAvaliaProfissional
          ? scores.quality
          : null,

        deadline: clienteAvaliaProfissional
          ? scores.deadline
          : null,

        payment: !clienteAvaliaProfissional
          ? scores.payment
          : null,

        informationMaterials: !clienteAvaliaProfissional
          ? scores.informationMaterials
          : null,
      };

      await createReview(avaliacao);

      onDone();

    } catch (err) {
      console.error('ERRO AO ENVIAR A AVALIAÇÃO:', err);

      setError(
        err.message || 'Não foi possível enviar a avaliação.'
      );

    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="card review-form" onSubmit={submit}>
      <h3>Avaliar {toName}</h3>

      {criterios.map((criterio) => (
        <div className="row between" key={criterio.key}>
          <span>{criterio.label}</span>

          <StarRating
            value={scores[criterio.key]}
            onChange={(nota) =>
              setScores((anterior) => ({
                ...anterior,
                [criterio.key]: nota,
              }))
            }
          />
        </div>
      ))}

      <label className="field">
        Comentário (opcional)

        <textarea
          rows="3"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </label>

      {error && <p className="error">{error}</p>}

      <div className="row">
        <button
          className="btn primary"
          type="submit"
          disabled={submitting || !complete}
        >
          {submitting ? 'Enviando...' : 'Enviar avaliação'}
        </button>

        <button
          className="btn"
          type="button"
          onClick={onCancel}
          disabled={submitting}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
