
import { useEffect, useState } from 'react';
import Avatar from '../components/Avatar';
import {
  register,
  listServiceKinds,
  listServiceTypes
} from '../services/api';
import { fileToDataUrl } from '../utils/image';

export default function Cadastro({ onAuth, onRegistered, goLogin }) {
  const [form, setForm] = useState({
    role: 'usuario',
    name: '',
    email: '',
    password: '',
    phone: '',
    address: '',
    neighborhood: '',
    city: 'Caruaru',
    zipCode: '',
    referencePoint: '',
    photo: '',
    kinds: [],
    pieces: [],
    description: '',
    experienceYears: 0,
    specialties: [],
    modality: 'ambas',
    dailyValue: '',
    productionValue: '',
    availability: 'disponivel',
    acceptsHome: true,
    acceptsFactory: true,
    machines: [],
  });

  const [kinds, setKinds] = useState([]);
  const [types, setTypes] = useState([]);
  const [photoFile, setPhotoFile] = useState(null);

  const [error, setError] = useState('');
  const [registered, setRegistered] = useState(false);

  const isPro = form.role === 'profissional';
  const isCostureira = form.role === 'costureira';

  useEffect(() => {
    listServiceKinds().then(setKinds);
    listServiceTypes().then(setTypes);
  }, []);


  const set = (k) => (e) => {
    setForm((prev) => ({
      ...prev,
      [k]: e.target.value
    }));
  };

  const setCep = (e) => {
    const value = e.target.value
      .replace(/\D/g, '')
      .slice(0, 8)
      .replace(/^(\d{5})(\d)/, '$1-$2');

    setForm((prev) => ({
      ...prev,
      zipCode: value
    }));
  };

  const toggle = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: prev[field].includes(value)
        ? prev[field].filter((item) => item !== value)
        : [...prev[field], value]
    }));
  };

  const pickPhoto = async (file) => {
    if (!file) return;

    const tiposPermitidos = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    if (!tiposPermitidos.includes(file.type)) {
      setError('Selecione uma imagem JPG, PNG ou WebP.');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError('A foto deve possuir no máximo 2 MB.');
      return;
    }

    try {
      const photo = await fileToDataUrl(file);

      setForm((prev) => ({
        ...prev,
        photo
      }));

      setPhotoFile(file);
      setError('');
    } catch {
      setError('Não foi possível carregar a foto.');
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');

    if (isPro && form.kinds.length === 0) {
      setError('Selecione pelo menos um serviço que você realiza.');
      return;
    }

    if (isPro && form.pieces.length === 0) {
      setError('Selecione pelo menos um tipo de peça que você atende.');
      return;
    }

    try {
      const resultado = await register({
        ...form,
        city: 'Caruaru',
        photoFile,
        plan: 'taxa_servico',
      });

      // No modo mock, mantém o login automático original.
      if (resultado?.token && resultado?.user) {
        onAuth(resultado);
        return;
      }

      // No modo API, o cadastro não autentica automaticamente.
      setRegistered(true);

    } catch (err) {
      setError(err.message || 'Não foi possível realizar o cadastro.');
    }
  };

  const voltarLogin = () => {
    if (onRegistered) {
      onRegistered();
    } else if (goLogin) {
      goLogin();
    }
  };

  return (
    <div className="auth">
      <form className="card auth-card" onSubmit={submit}>
        <h2 className="brand-dark">Criar conta</h2>

        {registered ? (
          <div className="success-message">
            <p>
              Cadastro realizado com sucesso!
              Agora você pode fazer login.
            </p>

            <button
              className="btn primary"
              type="button"
              onClick={voltarLogin}
            >
              Ir para o login
            </button>
          </div>
        ) : (
          <>
            <div className="photo-pick">
              <Avatar
                user={{
                  name: form.name || '?',
                  photo: form.photo
                }}
                size={72}
              />

              <label className="btn small">
                {form.photo ? 'Trocar foto' : 'Escolher foto'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(e) => pickPhoto(e.target.files[0])}
                />
              </label>
            </div>

            <label className="field">
              Tipo de conta
              <select
                value={form.role}
                onChange={(e) => {
                  setForm((prev) => ({
                    ...prev,
                    role: e.target.value
                  }));
                  setError('');
                }}
              >
                <option value="usuario">
                  Usuário (quero contratar)
                </option>

                <option value="profissional">
                  Profissional (quero trabalhar)
                </option>

                <option value="costureira">
                  Costureira (quero trabalhar por diária ou produção)
                </option>
              </select>
            </label>

            <label className="field">
              Nome
              <input
                value={form.name}
                onChange={set('name')}
                required
              />
            </label>

            <label className="field">
              E-mail
              <input
                type="email"
                value={form.email}
                onChange={set('email')}
                required
              />
            </label>

            <label className="field">
              Senha
              <input
                type="password"
                value={form.password}
                onChange={set('password')}
                required
              />
            </label>

            <label className="field">
              Telefone
              <input
                value={form.phone}
                onChange={set('phone')}
                required
              />
            </label>

            <h3>Endereço</h3>

            <label className="field">
              Endereço
              <input
                value={form.address}
                onChange={set('address')}
                placeholder="Rua, avenida, número..."
                required
              />
            </label>

            <label className="field">
              Bairro
              <input
                value={form.neighborhood}
                onChange={set('neighborhood')}
                required
              />
            </label>

            <label className="field">
              Cidade
              <input
                type="text"
                value="Caruaru"
                readOnly
                style={{
                  backgroundColor: '#f1f1f1',
                  cursor: 'not-allowed'
                }}
              />
            </label>

            <label className="field">
              CEP
              <input
                value={form.zipCode}
                onChange={setCep}
                placeholder="00000-000"
                maxLength={9}
                inputMode="numeric"
                required
              />
            </label>

            <label className="field">
              Ponto de referência
              <input
                value={form.referencePoint}
                onChange={set('referencePoint')}
                placeholder="Próximo a..."
              />
            </label>

            {isPro && (
              <>
                <h3>Informações profissionais</h3>

                <div className="field">
                  <strong>Tipos de serviços que faço</strong>

                  <div className="check-group">
                    {kinds.map((kind) => (
                      <label key={kind}>
                        <input
                          type="checkbox"
                          checked={form.kinds.includes(kind)}
                          onChange={() => toggle('kinds', kind)}
                        />
                        {kind}
                      </label>
                    ))}
                  </div>

                  <small>
                    {form.kinds.length} serviço(s) selecionado(s)
                  </small>
                </div>

                <div className="field">
                  <strong>Tipos de peças que atendo</strong>

                  <div className="check-group">
                    {types.map((type) => (
                      <label key={type}>
                        <input
                          type="checkbox"
                          checked={form.pieces.includes(type)}
                          onChange={() => toggle('pieces', type)}
                        />
                        {type}
                      </label>
                    ))}
                  </div>

                  <small>
                    {form.pieces.length} peça(s) selecionada(s)
                  </small>
                </div>

              </>
            )}

            {isCostureira && (
              <>
                <h3>Informações da Costureira</h3>

                <label className="field">
                  Descrição profissional
                  <textarea
                    value={form.description}
                    onChange={set('description')}
                    placeholder="Conte um pouco sobre sua experiência e seus serviços..."
                    rows={3}
                  />
                </label>

                <label className="field">
                  Anos de experiência
                  <input
                    type="number"
                    min="0"
                    value={form.experienceYears}
                    onChange={set('experienceYears')}
                    required
                  />
                </label>

                <label className="field">
                  Modalidade de trabalho
                  <select
                    value={form.modality}
                    onChange={set('modality')}
                  >
                    <option value="diaria">Por diária</option>
                    <option value="producao">Por produção</option>
                    <option value="ambas">Diária ou produção</option>
                  </select>
                </label>

                <label className="field">
                  Valor da diária (R$)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.dailyValue}
                    onChange={set('dailyValue')}
                    placeholder="Ex.: 120,00"
                  />
                </label>

                <label className="field">
                  Valor por produção (R$)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.productionValue}
                    onChange={set('productionValue')}
                    placeholder="Informe seu valor"
                  />
                </label>

                <label className="field">
                  Disponibilidade
                  <select
                    value={form.availability}
                    onChange={set('availability')}
                  >
                    <option value="disponivel">Disponível</option>
                    <option value="trabalhando">Trabalhando atualmente</option>
                    <option value="indisponivel">Indisponível</option>
                  </select>
                </label>

                <div className="field">
                  <strong>Onde aceita trabalhar?</strong>

                  <label>
                    <input
                      type="checkbox"
                      checked={form.acceptsHome}
                      onChange={(e) =>
                        setForm(prev => ({
                          ...prev,
                          acceptsHome: e.target.checked
                        }))
                      }
                    />
                    Em minha própria casa
                  </label>

                  <label>
                    <input
                      type="checkbox"
                      checked={form.acceptsFactory}
                      onChange={(e) =>
                        setForm(prev => ({
                          ...prev,
                          acceptsFactory: e.target.checked
                        }))
                      }
                    />
                    Na fábrica ou confecção
                  </label>
                </div>
              </>
            )}

            {error && <p className="error">{error}</p>}

            <button className="btn primary" type="submit">
              Cadastrar
            </button>

            <button
              className="btn"
              type="button"
              onClick={goLogin}
            >
              Já tenho conta
            </button>
          </>
        )}
      </form>
    </div>
  );
}
