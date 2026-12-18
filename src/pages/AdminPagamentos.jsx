
import { useEffect, useState } from 'react';
import {
  listAdminPayments,
  updateMonthlyFee,
  confirmMonthlyPayment,
  getAdminDashboard,
} from '../services/api';
import { brl, dateBR } from '../utils/format';

const calcularMeses = (dataPagamento) => {
  if (!dataPagamento) return 0;

  const inicio = new Date(`${String(dataPagamento).slice(0, 10)}T12:00:00`);
  const hoje = new Date();

  let meses =
    (hoje.getFullYear() - inicio.getFullYear()) * 12 +
    hoje.getMonth() - inicio.getMonth();

  if (hoje.getDate() < inicio.getDate()) meses--;

  return Math.max(0, meses);
};

const STATUS_SERVICOS = [
  { key: 'aberto', label: 'Aguardando profissional' },
  { key: 'em_andamento', label: 'Em andamento' },
  { key: 'executado', label: 'Aguardando confirmação' },
  { key: 'concluido', label: 'Concluídos' },
  { key: 'cancelado', label: 'Cancelados' },
];

export default function AdminPagamentos() {
  const [users, setUsers] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('todos');
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [fees, setFees] = useState({});

  const load = async () => {
    try {
      setLoading(true);
      setError('');

      const [usersData, dashboardData] = await Promise.all([
        listAdminPayments(),
        getAdminDashboard(),
      ]);

      setUsers(usersData);
      setDashboard(dashboardData);
    } catch (err) {
      setError(err.message || 'Erro ao carregar painel administrativo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const getMonths = (user) => calcularMeses(user.paymentDate);

  const getAccumulated = (user) =>
    getMonths(user) * Number(user.monthlyFee || 0);

  const shown = users.filter((user) => {
    const matchesRole = role === 'todos' || user.role === role;

    const matchesSearch =
      `${user.name} ${user.email}`
        .toLowerCase()
        .includes(q.toLowerCase());

    return matchesRole && matchesSearch;
  });

  const saveFee = async (user) => {
    const value = Number(fees[user.id] ?? user.monthlyFee ?? 0);

    try {
      setSavingId(user.id);
      setError('');
      setMessage('');

      await updateMonthlyFee(user.id, user.role, value);

      setMessage(`Mensalidade de ${user.name} atualizada.`);
      await load();
    } catch (err) {
      setError(err.message || 'Erro ao atualizar mensalidade.');
    } finally {
      setSavingId(null);
    }
  };

  const markPaid = async (user) => {
    if (!window.confirm(`Confirma o pagamento de ${user.name}?`)) return;

    try {
      setSavingId(user.id);
      setError('');
      setMessage('');

      await confirmMonthlyPayment(user.id, user.role);

      setMessage(`Pagamento de ${user.name} confirmado.`);
      await load();
    } catch (err) {
      setError(err.message || 'Erro ao confirmar pagamento.');
    } finally {
      setSavingId(null);
    }
  };

  const statusCounts = dashboard?.servicosPorStatus || {};

  return (
    <>
      <div className="grid cards">
        <div className="card">
          <small className="muted">Usuários cadastrados</small>
          <h2>{dashboard?.totalUsuarios ?? '-'}</h2>
          <small className="muted">Clientes e profissionais</small>
        </div>

        <div className="card">
          <small className="muted">Serviços publicados</small>
          <h2>{dashboard?.totalServicos ?? '-'}</h2>
          <small className="muted">Total de solicitações</small>
        </div>

        <div className="card">
          <small className="muted">Ofertas realizadas</small>
          <h2>{dashboard?.totalOfertas ?? '-'}</h2>
          <small className="muted">Propostas dos profissionais</small>
        </div>

        <div className="card">
          <small className="muted">Serviços concluídos</small>
          <h2>{statusCounts.concluido ?? 0}</h2>
          <small className="muted">Trabalhos finalizados</small>
        </div>
      </div>

      <div className="card">
        <h3>Acompanhamento dos serviços</h3>

        <div className="grid cards">
          {STATUS_SERVICOS.map((item) => (
            <div className="card" key={item.key}>
              <small className="muted">{item.label}</small>
              <h2>{statusCounts[item.key] ?? 0}</h2>
            </div>
          ))}
        </div>
      </div>

      {error && <div className="card error">{error}</div>}
      {message && <div className="card success">{message}</div>}

      <div className="card filters">
        <label className="field">
          Buscar usuário ou profissional
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Nome ou e-mail"
          />
        </label>

        <label className="field">
          Tipo
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="todos">Todos</option>
            <option value="cliente">Clientes</option>
            <option value="profissional">Profissionais</option>
          </select>
        </label>
      </div>

      <div className="table-wrap card">
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Tipo</th>
              <th>Taxa mensal</th>
              <th>Data pagamento</th>
              <th>Meses</th>
              <th>Taxa acumulada</th>
              <th>Ações</th>
            </tr>
          </thead>

          <tbody>
            {shown.map((user) => {
              const months = getMonths(user);
              const accumulated = getAccumulated(user);
              const busy = savingId === user.id;

              return (
                <tr key={`${user.role}-${user.id}`}>
                  <td>
                    <b>{user.name}</b>
                    <br />
                    <small className="muted">{user.email}</small>
                  </td>

                  <td>
                    {user.role === 'cliente' ? 'Cliente' : 'Profissional'}
                  </td>

                  <td>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      style={{ width: 100 }}
                      value={fees[user.id] ?? user.monthlyFee}
                      disabled={busy}
                      onChange={(e) =>
                        setFees((current) => ({
                          ...current,
                          [user.id]: e.target.value,
                        }))
                      }
                    />

                    <button
                      className="btn small"
                      disabled={busy}
                      onClick={() => saveFee(user)}
                    >
                      Salvar
                    </button>
                  </td>

                  <td>
                    {user.paymentDate ? dateBR(user.paymentDate) : '-'}
                  </td>

                  <td>{months}</td>

                  <td><b>{brl(accumulated)}</b></td>

                  <td>
                    <button
                      className="btn small primary"
                      disabled={busy || accumulated <= 0}
                      onClick={() => markPaid(user)}
                    >
                      {busy ? 'Salvando...' : 'Confirmar pagamento'}
                    </button>
                  </td>
                </tr>
              );
            })}

            {!loading && shown.length === 0 && (
              <tr>
                <td colSpan="7">Nenhum usuário encontrado.</td>
              </tr>
            )}
          </tbody>
        </table>

        {loading && <p>Carregando informações...</p>}
      </div>
    </>
  );
}
