
import { useState } from 'react';
import { login } from '../services/api';

const LOGIN_SALVO = 'appServicosCostura_ultimoLogin';

const obterLoginSalvo = () => {
  try {
    const salvo = localStorage.getItem(LOGIN_SALVO);
    return salvo ? JSON.parse(salvo) : {};
  } catch {
    return {};
  }
};

export default function Login({ onAuth, goRegister, message }) {
  const [perfil, setPerfil] = useState(() => {
    return obterLoginSalvo().perfil || 'usuario';
  });

  const [identificador, setIdentificador] = useState(() => {
    return obterLoginSalvo().identificador || '';
  });

  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const salvarUltimoLogin = (novoPerfil, novoIdentificador) => {
    try {
      localStorage.setItem(
        LOGIN_SALVO,
        JSON.stringify({
          perfil: novoPerfil,
          identificador: novoIdentificador
        })
      );
    } catch (err) {
      console.error('Não foi possível salvar o último login:', err);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      salvarUltimoLogin(perfil, identificador);

      const resultado = await login(
        perfil,
        identificador,
        password
      );

      onAuth(resultado);
    } catch (err) {
      setError(err.message || 'Não foi possível realizar o login.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth">
      <form className="card auth-card" onSubmit={submit}>
        <h2 className="brand-dark">Portal da Costura em Caruaru</h2>

        <p className="muted">
          Entre para postar serviços e encontrar Profissionais qualilifcados.
        </p>

        {message && (
          <p className="success-message">
            {message}
          </p>
        )}

        <label className="field">
          Tipo de acesso
          <select
            value={perfil}
            onChange={(e) => {
              const novoPerfil = e.target.value;

              setPerfil(novoPerfil);
              setIdentificador('');
              setError('');

              salvarUltimoLogin(novoPerfil, '');
            }}
          >
            <option value="usuario">Cliente</option>
            <option value="profissional">Profissional</option>
            <option value="costureira">Costureira</option>
            <option value="admin">Administrador</option>
          </select>
        </label>

        <label className="field">
          {perfil === 'admin' ? 'E-mail' : 'E-mail ou telefone'}

          <input
            type={perfil === 'admin' ? 'email' : 'text'}
            value={identificador}
            onChange={(e) => {
              const valor = e.target.value;

              setIdentificador(valor);
              salvarUltimoLogin(perfil, valor);
            }}
            placeholder={
              perfil === 'admin'
                ? 'Digite seu e-mail'
                : 'Digite seu e-mail ou telefone'
            }
            required
          />
        </label>

        <label className="field">
          Senha

          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        {error && <p className="error">{error}</p>}

        <button
          className="btn primary"
          type="submit"
          disabled={loading}
        >
          {loading ? 'Entrando...' : 'Entrar'}
        </button>

        {perfil !== 'admin' && (
          <button
            className="btn"
            type="button"
            onClick={goRegister}
          >
            Criar conta
          </button>
        )}
      </form>
    </div>
  );
}
