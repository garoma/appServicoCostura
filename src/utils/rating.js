
// CLIENTE avaliando PROFISSIONAL
export const CRITERIA_CLIENTE_AVALIA_PROFISSIONAL = [
  {
    key: 'deadline',
    label: 'Cumprimento do prazo de entrega',
  },
  {
    key: 'quality',
    label: 'Qualidade do serviço executado',
  },
];

// PROFISSIONAL avaliando CLIENTE
export const CRITERIA_PROFISSIONAL_AVALIA_CLIENTE = [
  {
    key: 'payment',
    label: 'Pagamento pelos serviços executados',
  },
  {
    key: 'informationMaterials',
    label: 'Informações e materiais para execução do serviço',
  },
];

// Calcula a média independente de cada critério
export const averageByCriterion = (reviews, criterion) => {
  const validReviews = (reviews || [])
    .map((review) => Number(review[criterion]))
    .filter((nota) => Number.isFinite(nota) && nota >= 1 && nota <= 5);

  if (!validReviews.length) return null;

  return (
    validReviews.reduce((total, nota) => total + nota, 0) /
    validReviews.length
  );
};

// Indicadores recebidos pelo profissional
export const professionalRating = (reviews) => ({
  deadline: averageByCriterion(reviews, 'deadline'),
  quality: averageByCriterion(reviews, 'quality'),
});

// Indicadores recebidos pelo cliente
export const clientRating = (reviews) => ({
  payment: averageByCriterion(reviews, 'payment'),
  informationMaterials: averageByCriterion(
    reviews,
    'informationMaterials'
  ),
});
