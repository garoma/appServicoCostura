
import { useEffect, useState } from 'react';
import Avatar from '../components/Avatar';
import {
  getMyProfile,
  updateProfile,
  listServiceKinds,
  listServiceTypes
} from '../services/api';

const initialForm = {
  name: '',
  phone: '',
  email: '',
  address: '',
  neighborhood: '',
  city: '',
  zipCode: '',
  referencePoint: '',
  kinds: [],
  pieces: [],

  // Dados da costureira
  description: '',
  experienceYears: 0,
  specialties: [],
  modality: 'ambas',
  dailyValue: '',
  productionValue: '',
  availability: 'disponivel',
  acceptsHome: false,
  acceptsFactory: false,
  machines: []
};

export default function MeuPerfil({ user, go }) {
  const isPro = user?.role === 'profissional';
  const isCostureira = user?.role === 'costureira';

  const [form, setForm] = useState(initialForm);
  const [photo, setPhoto] = useState(user?.photo || '');
  const [photoFile, setPhotoFile] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);

  const [serviceKinds, setServiceKinds] = useState([]);
  const [serviceTypes, setServiceTypes] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;

    async function carregarPerfil() {
      try {
        setLoading(true);
        setError('');

        const [perfil, servicos, pecas] = await Promise.all([
          getMyProfile(user.role),
          listServiceKinds(),
          listServiceTypes()
        ]);

        if (!active) return;

        setForm({
          ...initialForm,
          name: perfil.name || '',
          phone: perfil.phone || '',
          email: perfil.email || '',
          address: perfil.address || '',
          neighborhood: perfil.neighborhood || '',
          city: perfil.city || '',
          zipCode: perfil.zipCode || '',
          referencePoint: perfil.referencePoint || '',
          kinds: perfil.kinds || [],
          pieces: perfil.pieces || [],
          description: perfil.description || '',
          experienceYears: perfil.experienceYears ?? 0,
          specialties: perfil.specialties || [],
          modality: perfil.modality || 'ambas',
          dailyValue: perfil.dailyValue ?? '',
          productionValue: perfil.productionValue ?? '',
          availability: perfil.availability || 'disponivel',
          acceptsHome: perfil.acceptsHome ?? false,
          acceptsFactory: perfil.acceptsFactory ?? false,
          machines: perfil.machines || []          
        });

        setPhoto(perfil.photo || '');
        setServiceKinds(servicos || []);
        setServiceTypes(pecas || []);
      } catch (err) {
        if (active) {
          setError(err.message || 'Não foi possível carregar seu perfil.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    console.log('MEU PERFIL FOI ABERTO');
    carregarPerfil();

    return () => {
      active = false;
    };
  }, [user?.id, user?.role]);

  function alterarCampo(e) {
    const { name, value } = e.target;
    setForm(current => ({ ...current, [name]: value }));
  }

  function alternarItem(campo, valor) {
    setForm(current => {
      const selecionados = current[campo] || [];

      return {
        ...current,
        [campo]: selecionados.includes(valor)
          ? selecionados.filter(item => item !== valor)
          : [...selecionados, valor]
      };
    });
  }

  function adicionarMaquina() {
    const nome = form.novaMaquina?.trim();

    if (!nome) return;

    setForm(current => ({
      ...current,
      machines: [
        ...(current.machines || []),
        {
          maquina: nome,
          nivel_experiencia: current.nivelNovaMaquina || 'intermediario'
        }
      ],
      novaMaquina: '',
      nivelNovaMaquina: 'intermediario'
    }));
  }

  function removerMaquina(index) {
    setForm(current => ({
      ...current,
      machines: current.machines.filter((_, i) => i !== index)
    }));
  }

  function selecionarFoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    const tiposPermitidos = ['image/jpeg', 'image/png', 'image/webp'];

    if (!tiposPermitidos.includes(file.type)) {
      setError('Selecione uma imagem JPG, PNG ou WebP.');
      e.target.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError('A imagem deve ter no máximo 2 MB.');
      e.target.value = '';
      return;
    }

    setPhotoFile(file);
    setRemovePhoto(false);
    setError('');

    const reader = new FileReader();
    reader.onload = () => setPhoto(reader.result);
    reader.readAsDataURL(file);
  }

  function removerFoto() {
    setPhoto('');
    setPhotoFile(null);
    setRemovePhoto(true);
  }

  async function salvar(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!form.name.trim()) {
      setError('Informe seu nome.');
      return;
    }

    if (!form.phone.trim()) {
      setError('Informe seu telefone.');
      return;
    }

    if (isPro && !form.kinds.length) {
      setError('Selecione pelo menos um serviço.');
      return;
    }

    if (isPro && !form.pieces.length) {
      setError('Selecione pelo menos uma peça.');
      return;
    }

    try {
      setSaving(true);

      await updateProfile(user.role, {
        ...form,
        id: user.id,
        photoFile,
        removePhoto
      });

      setSuccess('Perfil atualizado com sucesso!');
      setPhotoFile(null);
      setRemovePhoto(false);
    } catch (err) {
      setError(err.message || 'Não foi possível salvar seu perfil.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="muted">Carregando seus dados...</p>;
  }

  return (
    <>
      <section className="card">
        <h2>Meu perfil</h2>
        <p className="muted">
          Consulte e atualize seus dados cadastrais.
        </p>

        {error && <p className="error">{error}</p>}
        {success && <p className="success">{success}</p>}

        <form onSubmit={salvar}>
          <div className="profile-photo">
            <Avatar
              user={{ name: form.name, photo }}
              size={96}
            />

            <div>
              <label className="btn secondary"
                style={{
                  backgroundColor: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                }}>
                Alterar foto
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={selecionarFoto}
                  hidden
                />
              </label>

              {photo && (
                <button
                  type="button"
                  className="btn secondary"
                  style={{
                    backgroundColor: '#dc2626',
                    color: '#ffffff',
                    border: 'none',
                  }}
                  onClick={removerFoto}
                >
                  Remover foto
                </button>
              )}

              <small className="muted">
                JPG, PNG ou WebP. Máximo de 2 MB.
              </small>
            </div>
          </div>

          <label>Nome completo</label>
          <input
            name="name"
            value={form.name}
            onChange={alterarCampo}
            required
          />

          <label>Telefone</label>
          <input
            name="phone"
            value={form.phone}
            onChange={alterarCampo}
            required
          />

          <label>E-mail</label>
          <input
            name="email"
            type="email"
            value={form.email}
            onChange={alterarCampo}
          />

          <label>Endereço</label>
          <input
            name="address"
            value={form.address}
            onChange={alterarCampo}
          />

          <label>Bairro</label>
          <input
            name="neighborhood"
            value={form.neighborhood}
            onChange={alterarCampo}
          />

          <label>Cidade</label>
          <input
            name="city"
            value={form.city}
            onChange={alterarCampo}
          />

          <label>CEP</label>
          <input
            name="zipCode"
            value={form.zipCode}
            onChange={alterarCampo}
          />

          <label>Ponto de referência</label>
          <input
            name="referencePoint"
            value={form.referencePoint}
            onChange={alterarCampo}
          />

          {isCostureira && (
            <>
              <hr />
              <h3>Informações profissionais</h3>

              <label>Descrição dos serviços</label>
              <textarea
                name="description"
                value={form.description}
                onChange={alterarCampo}
                rows={4}
                placeholder="Descreva sua experiência e os serviços que realiza..."
              />

              <label>Anos de experiência</label>
              <input
                type="number"
                name="experienceYears"
                min="0"
                value={form.experienceYears}
                onChange={alterarCampo}
              />

              <hr />
              <h3>Especialidades</h3>

              <p className="muted">
                Informe os tipos de serviços que você sabe realizar.
              </p>

              <div className="row wrap">
                {[
                  'Costura',
                  'Botoneira',
                  'Bainha',
                  'Barra',
                  'Pesponto',
                  'Zíper',
                  'Cós',
                  'Bolsos',
                  'Fechamento',
                  'Montagem completa',
                  'Elástico',
                  'Punho',
                  'Gola',
                  'Acabamento',
                  'Revisão',
                  'Jeans',
                  'Malha'
                ].map(item => (
                  <label key={item} className="choice">
                    <input
                      type="checkbox"
                      checked={form.specialties.includes(item)}
                      onChange={() => alternarItem('specialties', item)}
                    />
                    {item}
                  </label>
                ))}
              </div>

              <hr />
              <h3>Máquinas que possui experiência</h3>

              <div className="row wrap">
                <div style={{ flex: 2, minWidth: '180px' }}>
                  <label>Máquina</label>
                  <select
                    name="novaMaquina"
                    value={form.novaMaquina || ''}
                    onChange={alterarCampo}
                  >
                    <option value="">Selecione uma máquina</option>
                    <option value="Reta industrial">Reta industrial</option>
                    <option value="Overloque">Overloque</option>
                    <option value="Galoneira">Galoneira</option>
                    <option value="Interloque">Interloque</option>
                    <option value="Duas agulhas">Duas agulhas</option>
                    <option value="Travete">Travete</option>
                    <option value="Caseadeira">Caseadeira</option>
                    <option value="Botoneira">Botoneira</option>
                    <option value="Elastiqueira">Elastiqueira</option>
                    <option value="Máquina de braço">Máquina de braço</option>
                    <option value="Máquina de cós">Máquina de cós</option>
                    <option value="Zigue-zague">Zigue-zague</option>
                    <option value="Pespontadeira">Pespontadeira</option>
                  </select>                  
                </div>

                <div style={{ flex: 1, minWidth: '150px' }}>
                  <label>Nível</label>
                  <select
                    name="nivelNovaMaquina"
                    value={form.nivelNovaMaquina || 'intermediario'}
                    onChange={alterarCampo}
                  >
                    <option value="basico">Básico</option>
                    <option value="intermediario">Intermediário</option>
                    <option value="avancado">Avançado</option>
                  </select>
                </div>

                <div style={{ alignSelf: 'end' }}>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={adicionarMaquina}
                  >
                    Adicionar
                  </button>
                </div>
              </div>

              {form.machines.map((maquina, index) => (
                <div
                  key={index}
                  className="row wrap"
                  style={{ alignItems: 'center', marginTop: '8px' }}
                >
                  <span>
                    {maquina.maquina} — {maquina.nivel_experiencia}
                  </span>

                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => removerMaquina(index)}
                  >
                    Remover
                  </button>
                </div>
              ))}

              <hr />
              <h3>Modalidade de trabalho</h3>

              <select
                name="modality"
                value={form.modality}
                onChange={alterarCampo}
              >
                <option value="diaria">Diária</option>
                <option value="producao">Produção</option>
                <option value="ambas">Diária e produção</option>
              </select>

              <label>Valor da diária (R$)</label>
              <input
                type="number"
                name="dailyValue"
                min="0"
                step="0.01"
                value={form.dailyValue}
                onChange={alterarCampo}
              />

              <label>Valor por produção (R$)</label>
              <input
                type="number"
                name="productionValue"
                min="0"
                step="0.01"
                value={form.productionValue}
                onChange={alterarCampo}
              />

              <hr />
              <h3>Disponibilidade</h3>

              <select
                name="availability"
                value={form.availability}
                onChange={alterarCampo}
              >
                <option value="disponivel">Disponível</option>
                <option value="indisponivel">Indisponível</option>
              </select>

              <label className="choice">
                <input
                  type="checkbox"
                  name="acceptsHome"
                  checked={form.acceptsHome}
                  onChange={e => setForm(current => ({
                    ...current,
                    acceptsHome: e.target.checked
                  }))}
                />
                Aceito trabalhar em casa
              </label>

              <label className="choice">
                <input
                  type="checkbox"
                  name="acceptsFactory"
                  checked={form.acceptsFactory}
                  onChange={e => setForm(current => ({
                    ...current,
                    acceptsFactory: e.target.checked
                  }))}
                />
                Aceito trabalhar em fábrica
              </label>
            </>
          )}

          {isPro && (
            <>
              <hr />
              <h3>Serviços que realizo</h3>
              <p className="muted">
                Selecione os serviços que você oferece.
              </p>

              <div className="row wrap">
                {serviceKinds.map(item => {
                  const value = typeof item === 'string'
                    ? item
                    : item.nome || item.name;

                  if (!value) return null;

                  return (
                    <label key={value} className="choice">
                      <input
                        type="checkbox"
                        checked={form.kinds.includes(value)}
                        onChange={() => alternarItem('kinds', value)}
                      />
                      {value}
                    </label>
                  );
                })}
              </div>

              <hr />
              <h3>Peças que atendo</h3>
              <p className="muted">
                Selecione os tipos de peças que você trabalha.
              </p>

              <div className="row wrap">
                {serviceTypes.map(item => {
                  const value = typeof item === 'string'
                    ? item
                    : item.nome || item.name;

                  if (!value) return null;

                  return (
                    <label key={value} className="choice">
                      <input
                        type="checkbox"
                        checked={form.pieces.includes(value)}
                        onChange={() => alternarItem('pieces', value)}
                      />
                      {value}
                    </label>
                  );
                })}
              </div>
            </>
          )}

          <p></p>

          <div className="row wrap">
            <button
              type="submit"
              className="btn primary"
              disabled={saving}
            >
              {saving ? 'Salvando...' : 'Salvar alterações'}
            </button>

            {!isCostureira && (
              <button
                type="button"
                className="btn secondary"
                style={{
                    backgroundColor: '#2563eb',
                    color: '#ffffff',
                    border: 'none',
                  }}
                onClick={() => go('perfil', { userId: user.id })}
              >
                Visualizar perfil público
              </button>
            )}
          </div>
        </form>
      </section>
    </>
  );
}
