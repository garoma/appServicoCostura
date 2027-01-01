
import { useEffect, useState } from 'react';
import Avatar from '../components/Avatar';
import { listCostureiras } from '../services/api';

const maquinasDisponiveis = [
  'Reta industrial',
  'Overloque',
  'Galoneira',
  'Interloque',
  'Duas agulhas',
  'Travete',
  'Caseadeira',
  'Botoneira',
  'Elastiqueira',
  'Máquina de braço',
  'Máquina de cós',
  'Zigue-zague',
  'Pespontadeira'
];

export default function BuscarCostureiros({ go }) {
  const [filters, setFilters] = useState({
    cidade: 'Caruaru',
    bairro: '',
    especialidade: '',
    maquinas: [],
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
  const [mostrarMaquinas, setMostrarMaquinas] = useState(false);

  // PAGINAÇÃO
  const [paginaAtual, setPaginaAtual] = useState(1);
  const itensPorPagina = 10;

  useEffect(() => {
    let ativo = true;

    async function carregarCostureiros() {
      setPaginaAtual(1);
      setLoading(true);
      setError('');

      try {
        if (filters.maquinas.length === 0) {
          if (ativo) {
            setList([]);
            setLoading(false);
          }
          return;
        }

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

  const alternarMaquina = (maquina) => {
    setFilters((anterior) => {
      const selecionadas = anterior.maquinas;

      if (selecionadas.includes(maquina)) {
        return {
          ...anterior,
          maquinas: selecionadas.filter((item) => item !== maquina)
        };
      }

      if (selecionadas.length >= 3) {
        alert('Você pode selecionar no máximo 3 máquinas.');
        return anterior;
      }

      return {
        ...anterior,
        maquinas: [...selecionadas, maquina]
      };
    });
  };

  const limparMaquinas = () => {
    setFilters((anterior) => ({
      ...anterior,
      maquinas: []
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

  // CÁLCULOS DA PAGINAÇÃO
  const totalPaginas = Math.ceil(list.length / itensPorPagina);
  const inicio = (paginaAtual - 1) * itensPorPagina;

  const costureirosPaginados = list.slice(
    inicio,
    inicio + itensPorPagina
  );

  return (
    <>
      <div className="card filters">

        <label className="field">
          Cidade
          <input
            value="Caruaru"
            disabled
            readOnly
            style={{
              background: '#f1f5f9',
              color: '#475569',
              cursor: 'not-allowed'
            }}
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

        {/* SELEÇÃO DE MÁQUINAS */}
        <div className="field" style={{ position: 'relative' }}>
          <strong>Máquinas</strong>

          <button
            type="button"
            className="btn"
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '8px',
              textAlign: 'left',
              minHeight: '42px'
            }}
            onClick={() => setMostrarMaquinas(!mostrarMaquinas)}
          >
            <span>
              {filters.maquinas.length === 0
                ? 'Selecione até 3 máquinas'
                : filters.maquinas.join(', ')}
            </span>

            <span>{mostrarMaquinas ? '▲' : '▼'}</span>
          </button>

          {mostrarMaquinas && (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                zIndex: 20,
                background: '#fff',
                border: '1px solid #ddd',
                borderRadius: '10px',
                padding: '14px',
                boxShadow: '0 6px 18px rgba(0,0,0,0.12)',
                marginTop: '5px'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '12px'
                }}
              >
                <strong>Selecione até 3 máquinas</strong>

                <span className="muted">
                  {filters.maquinas.length}/3
                </span>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '8px'
                }}
              >
                {maquinasDisponiveis.map((maquina) => (
                  <label
                    key={maquina}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '9px',
                      minHeight: '38px',
                      padding: '6px 9px',
                      border: '1px solid #e5e7eb',
                      borderRadius: '6px',
                      background: filters.maquinas.includes(maquina)
                        ? '#eff6ff'
                        : '#fff',
                      cursor: 'pointer',
                      fontSize: '13px',
                      lineHeight: '1.3',
                      boxSizing: 'border-box'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={filters.maquinas.includes(maquina)}
                      disabled={
                        filters.maquinas.length >= 3 &&
                        !filters.maquinas.includes(maquina)
                      }
                      onChange={() => alternarMaquina(maquina)}
                      style={{
                        margin: 0,
                        flexShrink: 0,
                        width: '16px',
                        height: '16px'
                      }}
                    />

                    <span>{maquina}</span>
                  </label>
                ))}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: '14px',
                  gap: '10px'
                }}
              >
                <button
                  type="button"
                  className="btn"
                  onClick={limparMaquinas}
                >
                  Limpar
                </button>

                <button
                  type="button"
                  className="btn primary"
                  onClick={() => setMostrarMaquinas(false)}
                >
                  Concluir
                </button>
              </div>
            </div>
          )}
        </div>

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

      {/* RESULTADOS */}
      <div className="grid cards">

        {loading && (
          <p className="muted">Buscando costureiros...</p>
        )}

        {!loading && error && (
          <p className="muted">{error}</p>
        )}

        {!loading && !error && costureirosPaginados.map((c) => (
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

        {!loading && !error && filters.maquinas.length === 0 && (
          <p className="muted">
            Selecione pelo menos uma máquina para buscar costureiros.
          </p>
        )}

        {!loading && !error &&
          filters.maquinas.length > 0 &&
          list.length === 0 && (
            <p className="muted">
              Nenhum costureiro encontrado com essas máquinas e filtros.
            </p>
          )}

      </div>

      {/* CONTROLES DA PAGINAÇÃO */}
      {!loading && !error && totalPaginas > 1 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '12px',
            margin: '24px 0',
            flexWrap: 'wrap'
          }}
        >
          <button
            type="button"
            className="btn"
            disabled={paginaAtual === 1}
            onClick={() => setPaginaAtual((pagina) => pagina - 1)}
          >
            Anterior
          </button>

          <span>
            Página {paginaAtual} de {totalPaginas}
          </span>

          <button
            type="button"
            className="btn primary"
            disabled={paginaAtual === totalPaginas}
            onClick={() => setPaginaAtual((pagina) => pagina + 1)}
          >
            Próxima
          </button>
        </div>
      )}
    </>
  );
}
