import { useEffect, useState } from 'react';
import Avatar from '../components/Avatar';
import { listCostureiras } from '../services/api';

export default function BuscarCostureiros({ go }) {
  const [filters, setFilters] = useState({
    cidade: '',
    bairro: '',
    especialidade: '',
    maquina: '',
    modalidade: '',
    experienciaMinima: '',
    valorDiariaMax: '',
    valorProducaoMax: '',
    aceitaTrabalhoEmCasa: null,
    aceitaTrabalhoEmFabrica: null
  });

  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let ativo = true;

    async function carregarCostureiros() {
      setLoading(true);
      setError('');

      try {
        const resultado = await listCostureiras(filters);

        if (ativo) {
          setList(resultado || []);
        }
      } catch (err) {
        console.error('Erro ao buscar costureiros:', err);

        if (ativo) {
          setList([]);
          setError('Não foi possível carregar os costureiros.');
        }
      } finally {
        if (ativo) setLoading(false);
      }
    }

    carregarCostureiros();

    return () => {
      ativo = false;
    };
  }, [filters]);

  const atualizarFiltro = (campo) => (e) => {
    const valor = e.target.value;

    setFilters((anterior) => ({
      ...anterior,
      [campo]: valor
    }));
  };

  const abrirWhatsApp = (telefone) => {
    const numero = String(telefone || '').replace(/\D/g, '');

    if (!numero) {
      alert('Telefone não informado.');
      return;
    }

    const numeroWhatsApp = numero.startsWith('55')
      ? numero
      : `55${numero}`;

    window.open(
      `https://wa.me/${numeroWhatsApp}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const formatarValor = (valor) => {
    if (valor === null || valor === undefined || valor === '') {
      return 'A combinar';
    }

    return Number(valor).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    });
  };

  return (
    <>
      <div className="card filters">

        <label className="field">
          Cidade
          <input
            placeholder="Ex.: Caruaru"
            value={filters.cidade}
            onChange={atualizarFiltro('cidade')}
          />
        </label>

        <label className="field">
          Bairro
          <input
            placeholder="Informe o bairro"
            value={filters.bairro}
            onChange={atualizarFiltro('bairro')}
          />
        </label>

        <label className="field">
          Especialidade
          <input
            placeholder="Ex.: Costura jeans"
            value={filters.especialidade}
            onChange={atualizarFiltro('especialidade')}
          />
        </label>

        <label className="field">
          Máquina
          <input
            placeholder="Ex.: Overloque"
            value={filters.maquina}
            onChange={atualizarFiltro('maquina')}
          />
        </label>

        <label className="field">
          Modalidade
          <select
            value={filters.modalidade}
            onChange={atualizarFiltro('modalidade')}
          >
            <option value="">Todas</option>
            <option value="diaria">Diária</option>
            <option value="producao">Produção</option>
            <option value="ambas">Ambas</option>
          </select>
        </label>

        <label className="field">
          Experiência mínima (anos)
          <input
            type="number"
            min="0"
            value={filters.experienciaMinima}
            onChange={atualizarFiltro('experienciaMinima')}
          />
        </label>

        <label className="field">
          Valor máximo da diária (R$)
          <input
            type="number"
            min="0"
            value={filters.valorDiariaMax}
            onChange={atualizarFiltro('valorDiariaMax')}
          />
        </label>

        <label className="field">
          Valor máximo por produção (R$)
          <input
            type="number"
            min="0"
            value={filters.valorProducaoMax}
            onChange={atualizarFiltro('valorProducaoMax')}
          />
        </label>

        <label className="field">
          Trabalha em casa?
          <select
            value={
              filters.aceitaTrabalhoEmCasa === null
                ? ''
                : String(filters.aceitaTrabalhoEmCasa)
            }
            onChange={(e) =>
              setFilters((anterior) => ({
                ...anterior,
                aceitaTrabalhoEmCasa:
                  e.target.value === ''
                    ? null
                    : e.target.value === 'true'
              }))
            }
          >
            <option value="">Indiferente</option>
            <option value="true">Sim</option>
            <option value="false">Não</option>
          </select>
        </label>

        <label className="field">
          Trabalha em fábrica?
          <select
            value={
              filters.aceitaTrabalhoEmFabrica === null
                ? ''
                : String(filters.aceitaTrabalhoEmFabrica)
            }
            onChange={(e) =>
              setFilters((anterior) => ({
                ...anterior,
                aceitaTrabalhoEmFabrica:
                  e.target.value === ''
                    ? null
                    : e.target.value === 'true'
              }))
            }
          >
            <option value="">Indiferente</option>
            <option value="true">Sim</option>
            <option value="false">Não</option>
          </select>
        </label>

      </div>

      <div className="grid cards">

        {loading && (
          <p className="muted">Buscando costureiros...</p>
        )}

        {!loading && error && (
          <p className="muted">{error}</p>
        )}

        {!loading && !error && list.map((c) => (
          <article className="card" key={c.id}>

            <div className="row">
              <Avatar user={c} size={52} />

              <div>
                <h3>{c.nome ?? c.name}</h3>
                <p className="muted">
                  {[c.bairro, c.cidade].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>

            {c.descricao && (
              <p className="muted">{c.descricao}</p>
            )}

            <p>
              <strong>Experiência:</strong>{' '}
              {c.experienciaAnos ?? 0} anos
            </p>

            {c.especialidades?.length > 0 && (
              <p>
                <strong>Especialidades:</strong>{' '}
                {c.especialidades.join(', ')}
              </p>
            )}

            {c.maquinas?.length > 0 && (
              <div>
                <strong>Máquinas:</strong>
                {c.maquinas.map((m, index) => (
                  <p className="muted" key={m.id || index}>
                    {m.maquina} — {m.nivel_experiencia}
                  </p>
                ))}
              </div>
            )}

            <div
              style={{
                background: '#f8fafc',
                borderRadius: '8px',
                padding: '12px',
                margin: '12px 0'
              }}
            >
              <strong>Valores e modalidade</strong>

              <p>
                Modalidade:{' '}
                {c.modalidade === 'diaria'
                  ? 'Diária'
                  : c.modalidade === 'producao'
                    ? 'Produção'
                    : 'Diária e produção'}
              </p>

              <p>
                Diária: {formatarValor(c.valorDiaria)}
              </p>

              <p>
                Produção: {formatarValor(c.valorProducao)}
              </p>
            </div>

            <p>
              <strong>Trabalho em casa:</strong>{' '}
              {c.aceitaTrabalhoEmCasa ? 'Sim' : 'Não'}
            </p>

            <p>
              <strong>Trabalho em fábrica:</strong>{' '}
              {c.aceitaTrabalhoEmFabrica ? 'Sim' : 'Não'}
            </p>

            <button
              className="btn primary"
              onClick={() => abrirWhatsApp(c.telefone)}
            >
              Conversar pelo WhatsApp
            </button>

          </article>
        ))}

        {!loading && !error && list.length === 0 && (
          <p className="muted">
            Nenhum costureiro encontrado com esses filtros.
          </p>
        )}

      </div>
    </>
  );
}
