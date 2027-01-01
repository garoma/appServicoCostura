
import { API_CONFIG, FEES } from "/src/config/apiConfig.js";
import { db, persistMockDb } from "/src/data/mockData.js";
import { supabase } from '/src/config/supabaseClient.js';

import {
  CRITERIA_CLIENTE_AVALIA_PROFISSIONAL,
  CRITERIA_PROFISSIONAL_AVALIA_CLIENTE,
} from "/src/utils/rating.js";

const E = API_CONFIG.endpoints;

let seq = 1000;

const nextId = () => ++seq;
const today = () => new Date().toISOString().slice(0, 10);
const sameId = (a, b) => String(a) === String(b);

const safe = ({ password, ...user }) => user;

const find = (list, id) =>
  list.find((item) => sameId(item.id, id));


const withRating = (user) => {
  if (!user) return null;

  const reviews = db.reviews.filter(
    (review) => sameId(review.toId, user.id)
  );

  const tipoAvaliacao =
    user.role === 'profissional'
      ? 'clienteAvaliaProfissional'
      : 'profissionalAvaliaCliente';

  const criterios =
    user.role === 'profissional'
      ? CRITERIA_CLIENTE_AVALIA_PROFISSIONAL
      : CRITERIA_PROFISSIONAL_AVALIA_CLIENTE;

  // Considera somente avaliações que possuem todos
  // os critérios exigidos para aquela modalidade.
  const avaliacoesValidas = reviews.filter((review) =>
    criterios.every(
      (criterio) =>
        review[criterio.key] !== null &&
        review[criterio.key] !== undefined &&
        Number(review[criterio.key]) >= 1 &&
        Number(review[criterio.key]) <= 5
    )
  );

  return {
    ...safe(user),
    rating: averageRating(avaliacoesValidas, tipoAvaliacao),
    reviewCount: avaliacoesValidas.length,
  };
};


const obterEstatisticasServicos = (source = {}) => ({
  totalServicos: Number(
    source.totalServicos ?? source.TotalServicos ?? 0
  ),

  servicosAbertos: Number(
    source.servicosAbertos ?? source.ServicosAbertos ?? 0
  ),

  servicosEmAndamento: Number(
    source.servicosEmAndamento ?? source.ServicosEmAndamento ?? 0
  ),

  servicosExecutados: Number(
    source.servicosExecutados ?? source.ServicosExecutados ?? 0
  ),

  servicosFinalizados: Number(
    source.servicosFinalizados ?? source.ServicosFinalizados ?? 0
  ),

  servicosCancelados: Number(
    source.servicosCancelados ?? source.ServicosCancelados ?? 0
  ),
});

const withServiceStats = (user) => {
  if (!user) return null;

  const services = db.services.filter((service) =>
    user.role === 'profissional'
      ? sameId(service.proId, user.id)
      : sameId(service.ownerId, user.id)
  );

  return {
    ...user,

    totalServicos: services.length,

    servicosAbertos: services.filter(
      (s) => s.status === 'aberto'
    ).length,

    servicosEmAndamento: services.filter(
      (s) => s.status === 'aceita'
    ).length,

    servicosExecutados: services.filter(
      (s) => s.status === 'executado'
    ).length,

    servicosFinalizados: services.filter(
      (s) => s.status === 'concluido'
    ).length,

    servicosCancelados: services.filter(
      (s) => s.status === 'cancelado'
    ).length,
  };
};

// ======================================================
// INFRAESTRUTURA: MOCK OU API REAL
// ======================================================

async function http(path, method = 'GET', body) {
  const token = localStorage.getItem('token');
  const isFormData = body instanceof FormData;

  const headers = {};

  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_CONFIG.BASE_URL}${path}`, {
    method,
    headers,
    body: body
      ? isFormData
        ? body
        : JSON.stringify(body)
      : undefined,
  });

  const texto = await response.text();

  let data = null;

  try {
    data = texto ? JSON.parse(texto) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new Error(
      data?.erro ||
      data?.mensagem ||
      data?.message ||
      data?.title ||
      'Erro ao comunicar com o servidor.'
    );
  }

  return data;
}

async function call(mock, path, method = 'GET', body) {
  if (!API_CONFIG.USE_MOCK) {
    return http(path, method, body);
  }

  await new Promise((resolve) => setTimeout(resolve, 200));

  const result = mock();

  // Salva as alterações feitas no banco fake.
  // Também é seguro executar em operações de consulta.
  persistMockDb();

  return structuredClone(result);
}

const fileToBase64 = (file) =>
  new Promise((resolve, reject) => {
    if (!file) {
      resolve(null);
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const resultado = String(reader.result || '');
      resolve(resultado.split(',')[1] || '');
    };

    reader.onerror = () => {
      reject(new Error('Não foi possível ler uma das fotos.'));
    };

    reader.readAsDataURL(file);
  });

// ======================================================
// AUTENTICAÇÃO
// ======================================================


export const login = (perfil, identificador, senha) => {

  // MODO SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    return loginSupabase(perfil, identificador, senha)
      .then((result) => {
        result.user = salvarUsuarioLogado(result.user, perfil);
        return result;
      });
  }

  // MODO MOCK E API - comportamento original
  const endpoint =
    perfil === 'admin'
      ? E.loginAdmin
      : perfil === 'profissional'
        ? E.loginProfissional
        : E.loginCliente;

  const body =
    perfil === 'admin'
      ? { email: identificador, senha }
      : { identificador, senha };

  return call(
    () => {
      const user = db.users.find((item) => {
        const identification =
          perfil === 'admin'
            ? item.email === identificador
            : item.email === identificador ||
              item.phone === identificador;

        return (
          identification &&
          item.password === senha &&
          item.role === perfil
        );
      });

      if (!user) {
        throw new Error('E-mail, telefone ou senha inválidos.');
      }

      if (user.blocked) {
        throw new Error('Conta bloqueada. Fale com o suporte.');
      }

      return {
        token: 'mock-token',
        user: safe(user),
      };
    },
    endpoint,
    'POST',
    body
  ).then((result) => {
    if (result.user) return result;

    if (perfil === 'admin') {
      return {
        token: result.token,
        user: {
          id: null,
          name: result.nome,
          email: result.email,
          role: 'admin',
        },
      };
    }

    const photo = result.foto
      ? `data:${result.fotoContentType || 'image/jpeg'};base64,${result.foto}`
      : null;

    if (perfil === 'profissional') {
      return {
        token: result.token,
        user: {
          id: result.profissionalId,
          name: result.nome,
          phone: result.telefone,
          email: result.email,
          photo,
          role: 'profissional',
        },
      };
    }

    return {
      token: result.token,
      user: {
        id: result.clienteId,
        name: result.nome,
        phone: result.telefone,
        email: result.email,
        photo,
        role: 'usuario',
      },
    };
  }).then((result) => {
    result.user = salvarUsuarioLogado(result.user, perfil);
    return result;
  });
};

// AUTENTICAÇÃO SUPABASE
async function loginSupabase(perfil, identificador, senha) {
  if (!supabase) {
    throw new Error('Supabase não está configurado.');
  }

  const funcoes = {
    admin: 'login_admin',
    profissional: 'login_profissional',
    usuario: 'login_cliente',
    cliente: 'login_cliente',
    costureira: 'login_costureira',
  };

  const funcao = funcoes[perfil];

  if (!funcao) {
    throw new Error('Perfil de usuário inválido.');
  }

  const { data, error } = await supabase.rpc(funcao, {
    p_identificador: identificador.trim(),
    p_senha: senha,
  });

  if (error) {
    console.error('Erro no login Supabase:', error);
    throw new Error('Não foi possível realizar o login.');
  }

  if (!data) {
    throw new Error('E-mail, telefone ou senha inválidos.');
  }

  const photo = data.foto
    ? `data:${data.fotoContentType || 'image/jpeg'};base64,${data.foto}`
    : null;

  return {
    user: {
      id: data.id,
      name: data.nome,
      email: data.email || '',
      phone: data.telefone || '',
      photo,
      role: data.role,
    },
  };
}

export const register = async (data) => {
  const profissional = data.role === 'profissional';
  const costureira = data.role === 'costureira';

  // MODO SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    if (!supabase) {
      throw new Error('Supabase não está configurado.');
    }

    if (!data.name?.trim()) {
      throw new Error('O nome é obrigatório.');
    }

    if (!data.phone?.trim()) {
      throw new Error('O telefone é obrigatório.');
    }

    if (!data.password || data.password.length < 8) {
      throw new Error('A senha deve possuir pelo menos 8 caracteres.');
    }

    if (!data.address?.trim()) {
      throw new Error('O endereço é obrigatório.');
    }

    if (!data.neighborhood?.trim()) {
      throw new Error('O bairro é obrigatório.');
    }

    if (!data.city?.trim()) {
      throw new Error('A cidade é obrigatória.');
    }

    if (!data.zipCode?.trim()) {
      throw new Error('O CEP é obrigatório.');
    }

    if (profissional) {
      if (!data.kinds || data.kinds.length === 0) {
        throw new Error('Informe pelo menos um serviço realizado.');
      }

      if (!data.pieces || data.pieces.length === 0) {
        throw new Error('Informe pelo menos um tipo de peça atendida.');
      }
    }

    let foto = null;
    let fotoContentType = null;

    if (data.photoFile) {
      const arrayBuffer = await data.photoFile.arrayBuffer();

      foto = '\\x' +
        Array.from(new Uint8Array(arrayBuffer))
          .map((byte) => byte.toString(16).padStart(2, '0'))
          .join('');

      fotoContentType = data.photoFile.type || 'image/jpeg';
    }

    const id = crypto.randomUUID();

    let resultado;
    let error;

    if (costureira) {
      ({ data: resultado, error } = await supabase.rpc(
        'cadastrar_costureira',
        {
          p_id: id,
          p_nome: data.name.trim(),
          p_telefone: data.phone.trim(),
          p_senha: data.password,
          p_email: data.email?.trim() || null,
          p_cidade: data.city.trim(),
          p_bairro: data.neighborhood.trim(),
          p_endereco: data.address.trim(),
          p_descricao: data.description?.trim() || null,
          p_experiencia_anos: Number(data.experienceYears) || 0,
          p_especialidades: data.specialties || [],
          p_modalidade: data.modality || 'ambas',
          p_valor_diaria: data.dailyValue !== ''
            ? Number(data.dailyValue)
            : null,
          p_valor_producao: data.productionValue !== ''
            ? Number(data.productionValue)
            : null,
          p_disponibilidade: data.availability || 'disponivel',
          p_aceita_trabalho_em_casa: data.acceptsHome,
          p_aceita_trabalho_em_fabrica: data.acceptsFactory
        }
      ));

    } else if (profissional) {
      ({ data: resultado, error } = await supabase.rpc(
        'cadastrar_profissional',
        {
          p_id: id,
          p_nome: data.name.trim(),
          p_telefone: data.phone.trim(),
          p_senha: data.password,
          p_email: data.email?.trim() || null,
          p_endereco: data.address.trim(),
          p_bairro: data.neighborhood.trim(),
          p_cidade: data.city.trim(),
          p_cep: data.zipCode.trim(),
          p_ponto_referencia: data.referencePoint?.trim() || null,
          p_servicos: data.kinds,
          p_pecas: data.pieces,
          p_foto: foto,
          p_foto_content_type: fotoContentType
        }
      ));

    } else {
      ({ data: resultado, error } = await supabase.rpc(
        'cadastrar_cliente',
        {
          p_id: id,
          p_nome: data.name.trim(),
          p_telefone: data.phone.trim(),
          p_senha: data.password,
          p_email: data.email?.trim() || null,
          p_endereco: data.address.trim(),
          p_bairro: data.neighborhood.trim(),
          p_cidade: data.city.trim(),
          p_cep: data.zipCode.trim(),
          p_ponto_referencia: data.referencePoint?.trim() || null,
          p_foto: foto,
          p_foto_content_type: fotoContentType
        }
      ));
    }

    if (error) {
      console.error('Erro no cadastro Supabase:', error);
      throw new Error(error.message);
    }

    return resultado;
  }

  // MODO MOCK E API - comportamento original
  const endpoint = profissional
    ? E.registerProfissional
    : E.registerCliente;

  const body = new FormData();

  const commonData = {
    Nome: data.name,
    Telefone: data.phone,
    Email: data.email,
    Senha: data.password,
    Endereco: data.address,
    Bairro: data.neighborhood,
    Cidade: data.city,
    Cep: data.zipCode,
    PontoReferencia: data.referencePoint,
  };

  Object.entries(commonData).forEach(([key, value]) => {
    body.append(key, value ?? '');
  });

  if (profissional) {
    (data.kinds || []).forEach((service, index) => {
      body.append(`Servicos[${index}]`, service);
    });

    (data.pieces || []).forEach((piece, index) => {
      body.append(`Pecas[${index}]`, piece);
    });
  }

  if (data.photoFile) {
    body.append('Foto', data.photoFile);
  }

  return call(
    () => {
      if (db.users.some((user) => user.email === data.email)) {
        throw new Error('E-mail já cadastrado.');
      }

      const { photoFile, ...mockData } = data;

      const user = {
        id: nextId(),
        blocked: false,
        plan: 'taxa_servico',
        ...mockData,
      };

      db.users.push(user);

      return {
        token: 'mock-token',
        user: safe(user),
      };
    },
    endpoint,
    'POST',
    body
  );
};

function salvarUsuarioLogado(user, perfil) {
  const usuarioLogado = {
    ...user,
    perfil: perfil === 'usuario' ? 'cliente' : perfil,
  };

  localStorage.setItem('user', JSON.stringify(usuarioLogado));

  return usuarioLogado;
}

// ======================================================
// PERFIL
// ======================================================


export const updateProfile = (perfil, data) => {
  const profissional = perfil === 'profissional';
  const costureira = perfil === 'costureira';

  // MODO SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    return (async () => {
      const loggedUser = JSON.parse(
        localStorage.getItem('user') || 'null'
      );

      if (!loggedUser?.id) {
        throw new Error('Usuário não encontrado.');
      }

      const fotoBase64 = data.photoFile
        ? await arquivoParaBase64(data.photoFile)
        : null;

      // DADOS ESPECÍFICOS DA COSTUREIRA
      if (costureira) {
        const dadosCostureira = {
          nome: data.name,
          telefone: data.phone,
          email: data.email,
          cidade: data.city,
          bairro: data.neighborhood,
          endereco: data.address,
          descricao: data.description || '',
          experiencia_anos: Number(data.experienceYears || 0),
          especialidades: data.specialties || [],
          modalidade: data.modality || 'ambas',
          valor_diaria: data.dailyValue === '' ? null : data.dailyValue,
          valor_producao: data.productionValue === '' ? null : data.productionValue,
          disponibilidade: data.availability || 'disponivel',
          aceita_trabalho_em_casa: Boolean(data.acceptsHome),
          aceita_trabalho_em_fabrica: Boolean(data.acceptsFactory),
          maquinas: (data.machines || []).map(m => ({
            maquina: m.maquina,
            nivel_experiencia: m.nivel_experiencia
          })),
          removerFoto: Boolean(data.removePhoto),
          fotoBase64,
          fotoContentType: data.photoFile?.type || null,
        };

        const { data: resultado, error } = await supabase.rpc(
          'atualizar_perfil_costureira',
          {
            p_id: loggedUser.id,
            p_dados: dadosCostureira,
          }
        );

        if (error) {
          throw new Error(error.message);
        }

        if (!resultado) {
          throw new Error('Não foi possível atualizar o cadastro.');
        }

        const usuarioAtualizado = {
          ...loggedUser,
          id: resultado.id,
          name: resultado.nome,
          phone: resultado.telefone,
          email: resultado.email || '',
          city: resultado.cidade,
          neighborhood: resultado.bairro,
          address: resultado.endereco || '',
          description: resultado.descricao || '',
          experienceYears: resultado.experiencia_anos ?? 0,
          specialties: resultado.especialidades || [],
          modality: resultado.modalidade || 'ambas',
          dailyValue: resultado.valor_diaria ?? '',
          productionValue: resultado.valor_producao ?? '',
          availability: resultado.disponibilidade || 'disponivel',
          acceptsHome: resultado.aceita_trabalho_em_casa ?? false,
          acceptsFactory: resultado.aceita_trabalho_em_fabrica ?? false,
          machines: resultado.maquinas || [],
          perfil: 'costureira',
          role: 'costureira',
          photo: resultado.foto
            ? `data:${resultado.fotoContentType || 'image/jpeg'};base64,${resultado.foto}`
            : null,
        };

        localStorage.setItem(
          'user',
          JSON.stringify(usuarioAtualizado)
        );

        return usuarioAtualizado;
      }

      // CLIENTE E PROFISSIONAL: MANTÉM A RPC ORIGINAL
      const dados = {
        nome: data.name,
        telefone: data.phone,
        email: data.email,
        endereco: data.address,
        bairro: data.neighborhood,
        cidade: data.city,
        cep: data.zipCode,
        pontoReferencia: data.referencePoint || '',
        removerFoto: Boolean(data.removePhoto),
        fotoBase64,
        fotoContentType: data.photoFile?.type || null,
        servicos: profissional ? (data.kinds || []) : [],
        pecas: profissional ? (data.pieces || []) : [],
      };

      const { data: resultado, error } = await supabase.rpc(
        'atualizar_perfil',
        {
          p_id: loggedUser.id,
          p_perfil: profissional ? 'profissional' : 'cliente',
          p_dados: dados,
        }
      );

      if (error) {
        throw new Error(error.message);
      }

      if (!resultado) {
        throw new Error('Não foi possível atualizar o perfil.');
      }

      const usuarioAtualizado = {
        ...loggedUser,
        id: resultado.id,
        name: resultado.nome,
        phone: resultado.telefone,
        email: resultado.email,
        address: resultado.endereco,
        neighborhood: resultado.bairro,
        city: resultado.cidade,
        zipCode: resultado.cep,
        referencePoint: resultado.pontoReferencia,
        perfil: profissional ? 'profissional' : 'cliente',
        photo: resultado.foto
          ? `data:${resultado.fotoContentType};base64,${resultado.foto}`
          : null,
      };

      if (profissional) {
        usuarioAtualizado.kinds = resultado.servicos || [];
        usuarioAtualizado.pieces = resultado.pecas || [];
      }

      localStorage.setItem(
        'user',
        JSON.stringify(usuarioAtualizado)
      );

      return usuarioAtualizado;
    })();
  }

  // MOCK E API: manter implementação original
  const endpoint = profissional
    ? '/api/profissionais/perfil'
    : '/api/clientes/perfil';

  const body = new FormData();

  const fields = {
    Nome: data.name,
    Telefone: data.phone,
    Email: data.email,
    Endereco: data.address,
    Bairro: data.neighborhood,
    Cidade: data.city,
    Cep: data.zipCode,
    PontoReferencia: data.referencePoint,
    RemoverFoto: data.removePhoto ? 'true' : 'false',
  };

  Object.entries(fields).forEach(([key, value]) => {
    body.append(key, value ?? '');
  });

  if (profissional) {
    (data.kinds || []).forEach((service, index) => {
      body.append(`Servicos[${index}]`, service);
    });

    (data.pieces || []).forEach((piece, index) => {
      body.append(`Pecas[${index}]`, piece);
    });
  }

  if (data.photoFile) {
    body.append('Foto', data.photoFile);
  }

  return call(
    () => {
      const user = find(db.users, data.id);

      if (!user) {
        throw new Error('Usuário não encontrado.');
      }

      Object.assign(user, {
        name: data.name,
        phone: data.phone,
        email: data.email,
        address: data.address,
        neighborhood: data.neighborhood,
        city: data.city,
        zipCode: data.zipCode,
        referencePoint: data.referencePoint,
      });

      if (profissional) {
        user.kinds = data.kinds || [];
        user.pieces = data.pieces || [];
      }

      return safe(user);
    },
    endpoint,
    'PUT',
    body
  );
};

async function arquivoParaBase64(arquivo) {
  if (!arquivo) return null;

  const buffer = await arquivo.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  let binary = '';

  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary);
}

export const getMyProfile = async (perfil) => {
  let result;

  if (API_CONFIG.MODE === 'SUPABASE') {
    // Recupera os dados gravados durante o login
    const loggedUser = JSON.parse(
      localStorage.getItem('user') || '{}'
    );

    const id = loggedUser.id;

    // Usa o perfil gravado no login
    const perfilSalvo =
      loggedUser.perfil ||
      (loggedUser.role === 'profissional'
        ? 'profissional'
        : loggedUser.role === 'costureira'
          ? 'costureira'
          : loggedUser.role === 'usuario'
            ? 'cliente'
            : perfil);
            
    console.log('Dados recuperados do login:', {
      id,
      perfil: perfilSalvo,
      usuario: loggedUser,
    });

    if (id == null) {
      throw new Error('ID do usuário não encontrado no login.');
    }

    if (!['cliente', 'profissional', 'costureira'].includes(perfilSalvo)) {
      throw new Error('Perfil inválido ou não identificado.');
    }

    // Consulta somente a tabela correspondente ao perfil
    const tabela =
      perfilSalvo === 'profissional'
        ? 'Profissionais'
        : perfilSalvo === 'costureira'
          ? 'Costureiras'
          : 'Clientes';

    console.log('Consultando tabela:', tabela, 'ID:', id);

    const { data, error } = await supabase
      .from(tabela)
      .select('*')
      .eq('id', id)
      .maybeSingle();

      console.log('RESULTADO DA CONSULTA DO PERFIL:', data);
      console.log('ERRO DA CONSULTA DO PERFIL:', error);

    if (error) {
      console.error('Erro ao consultar perfil:', error);
      throw new Error(error.message);
    }

    if (!data) {
      throw new Error(
        `Usuário não encontrado na tabela ${tabela}. ID: ${id}`
      );
    }

    let maquinas = [];

    if (perfilSalvo === 'costureira') {
      const { data: maquinasData, error: maquinasError } = await supabase
        .from('CostureiraMaquinas')
        .select('id, maquina, nivel_experiencia')
        .eq('costureira_id', id);

      if (maquinasError) {
        throw new Error(maquinasError.message);
      }

      maquinas = maquinasData || [];
    }

    // Converte a foto BYTEA para Base64
    let foto = '';

    const fotoHex = data.Foto;
    const fotoContentType = data.FotoContentType;

    if (fotoHex) {
      const hex = fotoHex.replace(/^\\x/, '');
      let binary = '';

      for (let i = 0; i < hex.length; i += 2) {
        binary += String.fromCharCode(
          parseInt(hex.substring(i, i + 2), 16)
        );
      }

      foto = btoa(binary);
    }

    result = {
      ...data,
      foto,
      fotoContentType,
      maquinas,
    };

  } else {
    // Mantém o comportamento original de MOCK e API
    const profissional = perfil === 'profissional';

    const endpoint = profissional
      ? '/api/profissionais/perfil'
      : '/api/clientes/perfil';

    result = await call(
      () => {
        const loggedUser = JSON.parse(
          localStorage.getItem('user') || '{}'
        );

        const user = find(db.users, loggedUser.id);

        if (!user) {
          throw new Error('Usuário não encontrado.');
        }

        return safe(user);
      },
      endpoint
    );
  }

  return {
    id: result.id,
    name: result.nome || result.name || '',
    phone: result.telefone || result.phone || '',
    email: result.email || '',
    address: result.endereco || result.address || '',
    neighborhood: result.bairro || result.neighborhood || '',
    city: result.cidade || result.city || '',
    zipCode: result.cep || result.zipCode || '',
    referencePoint:
      result.ponto_referencia ||
      result.pontoReferencia ||
      result.referencePoint ||
      '',
    photo: result.foto
      ? `data:${result.fotoContentType || 'image/jpeg'};base64,${result.foto}`
      : result.photo || '',
    kinds: result.servicos || result.kinds || [],
    pieces: result.pecas || result.pieces || [],
    description: result.descricao || '',
    experienceYears: result.experiencia_anos ?? 0,
    specialties: result.especialidades || [],
    modality: result.modalidade || 'ambas',
    dailyValue: result.valor_diaria ?? '',
    productionValue: result.valor_producao ?? '',
    availability: result.disponibilidade || 'disponivel',
    acceptsHome: result.aceita_trabalho_em_casa ?? false,
    acceptsFactory: result.aceita_trabalho_em_fabrica ?? false,
    machines: result.maquinas || [],    
  };
};

async function buscarPerfilPublico(id) {
  try {
    let cliente;
    let fotoPerfilCliente = null;

    if (API_CONFIG.MODE === 'SUPABASE') {
      const { data, error } = await supabase
        .from('Clientes')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw new Error(error.message);
      if (!data) throw new Error('Cliente não encontrado.');

      cliente = data;

      // Busca a foto do cliente pela RPC
      const { data: dadosFoto, error: erroFoto } = await supabase
        .rpc('buscar_foto_cliente', {
          p_cliente_id: id
        });

      if (erroFoto) {
        console.error('Erro ao buscar foto do cliente:', erroFoto.message);
      }

      fotoPerfilCliente = dadosFoto?.[0]?.foto_base64
        ? `data:${dadosFoto[0].foto_content_type || 'image/jpeg'};base64,${dadosFoto[0].foto_base64}`
        : null;

      const { data: servicos, error: erroServicos } = await supabase
        .from('servicos')
        .select('status')
        .eq('owner_id', id);

      if (erroServicos) throw new Error(erroServicos.message);

      const lista = servicos || [];

      cliente.totalServicos = lista.length;

      cliente.servicosAbertos = lista.filter(
        s => s.status === 'aberto'
      ).length;

      cliente.servicosEmAndamento = lista.filter(
        s => s.status === 'aceita'
      ).length;

      cliente.servicosExecutados = lista.filter(
        s => s.status === 'executado'
      ).length;

      cliente.servicosFinalizados = lista.filter(
        s => s.status === 'concluido'
      ).length;

      cliente.servicosCancelados = lista.filter(
        s => s.status === 'cancelado'
      ).length;

    } else {
      cliente = await http(`/api/clientes/${id}`);
    }

    return {
      id: cliente.id,
      name: cliente.nome,
      role: 'usuario',
      phone: cliente.telefone,
      city: cliente.cidade,
      neighborhood: cliente.bairro,

      photo: API_CONFIG.MODE === 'SUPABASE'
        ? fotoPerfilCliente
        : (() => {
            const foto = converterFotoSupabase(
              cliente.Foto ?? cliente.foto
            );

            const contentType =
              cliente.FotoContentType ||
              cliente.fotoContentType ||
              'image/jpeg';

            return foto
              ? `data:${contentType};base64,${foto}`
              : null;
          })(),

      rating: 0,
      reviewCount: 0,

      ...obterEstatisticasServicos(cliente),
    };

  } catch (erro) {
    if (
      !erro.message.includes('404') &&
      !erro.message.toLowerCase().includes('cliente não encontrado')
    ) {
      throw erro;
    }
  }

  let profissional;
  let fotoPerfilProfissional = null;

  if (API_CONFIG.MODE === 'SUPABASE') {
    const { data, error } = await supabase
      .from('Profissionais')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) throw new Error('Profissional não encontrado.');

    profissional = data;

    // Busca a foto do profissional pela RPC
    const { data: dadosFoto, error: erroFoto } = await supabase
      .rpc('buscar_foto_profissional', {
        p_profissional_id: id
      });

    if (erroFoto) {
      console.error('Erro ao buscar foto do profissional:', erroFoto.message);
    }

    fotoPerfilProfissional = dadosFoto?.[0]?.foto_base64
      ? `data:${dadosFoto[0].foto_content_type || 'image/jpeg'};base64,${dadosFoto[0].foto_base64}`
      : null;

    const { data: servicos, error: erroServicos } = await supabase
      .from('servicos')
      .select('status')
      .eq('pro_id', id);

    if (erroServicos) throw new Error(erroServicos.message);

    const lista = servicos || [];

    profissional.totalServicos = lista.length;

    profissional.servicosAbertos = lista.filter(
      s => s.status === 'aberto'
    ).length;

    profissional.servicosEmAndamento = lista.filter(
      s => s.status === 'aceita'
    ).length;

    profissional.servicosExecutados = lista.filter(
      s => s.status === 'executado'
    ).length;

    profissional.servicosFinalizados = lista.filter(
      s => s.status === 'concluido'
    ).length;

    profissional.servicosCancelados = lista.filter(
      s => s.status === 'cancelado'
    ).length;

  } else {
    profissional = await http(`/api/profissionais/${id}`);
  }

  return {
    id: profissional.id,
    name: profissional.nome,
    role: 'profissional',
    phone: profissional.telefone,
    city: profissional.cidade,
    neighborhood: profissional.bairro,
    category: profissional.servicos?.[0] || '',
    kinds: profissional.servicos || [],
    pieces: profissional.pecas || [],

    photo: API_CONFIG.MODE === 'SUPABASE'
      ? fotoPerfilProfissional
      : profissional.Foto
        ? `data:${profissional.FotoContentType || 'image/jpeg'};base64,${profissional.Foto}`
        : profissional.foto
          ? `data:${profissional.fotoContentType || 'image/jpeg'};base64,${profissional.foto}`
          : null,

    rating: 0,
    reviewCount: 0,

    ...obterEstatisticasServicos(profissional),
  };
}

// ======================================================
// USUÁRIOS E PROFISSIONAIS
// ======================================================

export const getUser = (id) => {
  if (API_CONFIG.USE_MOCK) {
    return call(
      () => withServiceStats(
        withRating(find(db.users, id))
      ),
      E.user(id)
    );
  }

  return buscarPerfilPublico(id);
};

export const listProfessionals = async (filters = {}, cursor = null) => {

  // SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    const { data, error } = await supabase.rpc(
      'listar_profissionais',
      {
        p_q: filters.q?.trim() || null,
        p_kind: filters.kind || null,
        p_piece: filters.piece || null,
        p_cursor_nome: cursor?.nome || null,
        p_cursor_id: cursor?.id || null,
        p_limite: 10
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    const profissionais = data?.items || [];

    let fotosPorId = {};

    if (profissionais.length > 0) {
      const ids = profissionais.map(p => p.id);

      const { data: fotosData, error: fotosError } =
        await supabase.rpc('buscar_fotos_profissionais', {
          p_profissional_ids: ids
        });

      if (fotosError) {
        console.error('Erro ao buscar fotos:', fotosError);
      } else {
        const fotos = Array.isArray(fotosData) ? fotosData : [];

        fotosPorId = Object.fromEntries(
          fotos.map(foto => [
            foto.id,
            `data:${foto.foto_content_type || 'image/jpeg'};base64,${foto.foto_base64}`
          ])
        );
      }
    }

    return {
      items: profissionais.map((professional) => ({
        id: professional.id,
        nome: professional.nome,
        name: professional.nome,
        telefone: professional.telefone,
        email: professional.email,
        status: professional.status,
        bairro: professional.bairro,
        cidade: professional.cidade,
        servicos: professional.servicos || [],
        pecas: professional.pecas || [],
        photo: fotosPorId[professional.id] || null,
        rating: {
          deadline: professional.deadline != null
            ? Number(professional.deadline)
            : null,
          quality: professional.quality != null
            ? Number(professional.quality)
            : null
        },
        reviewCount: Number(professional.reviewCount || 0)
      })),
      hasMore: data?.hasMore === true,
      nextCursor: data?.nextCursor || null
    };

  }

  // MOCK / API — comportamento original
  return call(
    () =>
      db.users
        .filter(
          (user) =>
            user.role === 'profissional' &&
            !user.blocked
        )
        .map(withRating)
        .filter(
          (professional) =>
            (!filters.maxPrice ||
              professional.basePrice <= filters.maxPrice) &&
            professional.rating >= (filters.minRating || 0) &&
            (!filters.kind ||
              professional.kinds?.includes(filters.kind)) &&
            (!filters.piece ||
              professional.pieces?.includes(filters.piece)) &&
            (!filters.q ||
              professional.name
                .toLowerCase()
                .includes(filters.q.toLowerCase()))
        )
        .sort((a, b) =>
          filters.sort === 'price'
            ? a.basePrice - b.basePrice
            : b.rating - a.rating
        ),

    `${E.professionals}?${new URLSearchParams({
      nome: filters.q || '',
      servico: filters.kind || '',
      peca: filters.piece || ''
    })}`,

    'GET'
  );
};

export const setPlan = (userId, plan) =>
  call(
    () => {
      const user = find(db.users, userId);

      if (!user) throw new Error('Usuário não encontrado.');

      user.plan = plan;

      return { ok: true };
    },
    E.plan(userId),
    'PUT',
    { plan }
  );

// ======================================================
// SERVIÇOS
// ======================================================


export const listServices = async ({
  ownerId,
  forProId,
  cursor = null,
  limit = 10
} = {}) => {

  // SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
      // SERVIÇOS DISPONÍVEIS PARA O PROFISSIONAL
      if (forProId != null) {

        const { data, error } = await supabase.rpc(
          'listar_servicos_disponiveis',
          {
            p_profissional_id: forProId,
            p_cursor_criado_em: cursor?.criadoEmUtc || null,
            p_cursor_id: cursor?.id || null,
            p_limite: limit
          }
        );

        if (error) throw error;

        const resultado = Array.isArray(data?.items)
          ? data.items
          : [];

        const items = resultado.map((item) => ({
          id: item.id,
          tipoServicoId: item.tipoServicoId,
          serviceKind: item.serviceKind,
          tipoPecaId: item.tipoPecaId,
          type: item.type,
          quantity: item.quantidade,
          description: item.descricao,
          targetProId: item.targetProId,
          status: item.status,

          owner: {
            id: item.clienteId,
            name: item.clienteNome,
            city: item.clienteCidade,
            neighborhood: item.clienteBairro,

            rating: {
              payment: item.clientePaymentRating != null
                ? Number(item.clientePaymentRating)
                : null,

              informationMaterials:
                item.clienteInformationMaterialsRating != null
                  ? Number(item.clienteInformationMaterialsRating)
                  : null,
            },

            reviewCount: Number(item.clienteReviewCount || 0),
          },

          proId: null,
          pro: null,
          jaAvaliado: false,

          photos: [1, 2, 3]
            .map((n) => {
              const foto = item[`foto${n}`];
              const tipo = item[`foto${n}ContentType`];

              return foto
                ? `data:${tipo || 'image/jpeg'};base64,${foto}`
                : null;
            })
            .filter(Boolean),

          createdAt: item.criadoEmUtc,
          offers: []
        }));

        return {
          items,
          hasMore: data?.hasMore === true,
          nextCursor: data?.nextCursor || null
        };
      }

    // MEUS SERVIÇOS
    const loggedUser = JSON.parse(
      localStorage.getItem('user') || 'null'
    );

    const clienteId = ownerId || loggedUser?.id;

    if (!clienteId) {
      throw new Error('Não foi possível identificar o cliente logado.');
    }

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidRegex.test(String(clienteId))) {
      console.error('ID inválido para consulta Supabase:', clienteId);

      throw new Error(
        'O usuário logado possui um ID inválido. Faça login novamente.'
      );
    }

    const { data, error } = await supabase.rpc(
      'listar_meus_servicos',
      {
        p_owner_id: clienteId,
        p_cursor_criado_em: cursor?.criadoEmUtc || null,
        p_cursor_id: cursor?.id || null,
        p_limite: limit
      }
    );

    if (error) throw error;

    const resultado = Array.isArray(data?.items)
      ? data.items
      : [];

    const items = resultado.map((item) => {

      // FOTOS
      const photos = [
        item.foto1
          ? `data:${item.foto1ContentType || 'image/jpeg'};base64,${item.foto1}`
          : null,

        item.foto2
          ? `data:${item.foto2ContentType || 'image/jpeg'};base64,${item.foto2}`
          : null,

        item.foto3
          ? `data:${item.foto3ContentType || 'image/jpeg'};base64,${item.foto3}`
          : null
      ].filter(Boolean);

      // OFERTAS
      const offers = Array.isArray(item.offers)
        ? item.offers.map((oferta) => ({
            id: oferta.id,
            price: oferta.price,
            quantity: oferta.quantity,
            total: oferta.total,
            days: oferta.days,
            status: oferta.status,
            proId: oferta.proId,

            pro: oferta.pro
              ? {
                  id: oferta.pro.id,
                  name: oferta.pro.name,
                  rating: oferta.pro.rating != null
                    ? Number(oferta.pro.rating)
                    : null,
                  reviewCount: Number(
                    oferta.pro.reviewCount || 0
                  )
                }
              : null
          }))
        : [];

      return {
        id: item.id,
        serviceKind: item.serviceKind,
        type: item.type,
        quantity: item.quantidade,
        description: item.descricao,
        targetProId: item.targetProId,
        proId: item.proId,
        status: item.status,
        jaAvaliado: item.jaAvaliado ?? false,

        owner: {
          id: clienteId
        },

        pro: item.pro
          ? {
              id: item.pro.id,
              name: item.pro.name
            }
          : null,

        photos,
        createdAt: item.criadoEmUtc,
        offers
      };
    });

    // RETORNO PAGINADO
    return {
      items,
      hasMore: data?.hasMore === true,
      nextCursor: data?.nextCursor || null
    };
  }

  // API REAL - MANTIDO
  if (!API_CONFIG.USE_MOCK) {

    const endpoint = forProId != null
      ? E.servicosDisponiveis
      : E.meusServicos;

    const resultado = await http(endpoint);

    return (Array.isArray(resultado) ? resultado : []).map((item) => ({
      id: item.id,
      serviceKind: item.serviceKind,
      type: item.type,
      quantity: item.quantidade,
      description: item.descricao,
      targetProId: item.targetProId,
      proId: item.proId,
      status: item.status,
      jaAvaliado: item.jaAvaliado ?? item.JaAvaliado ?? false,

      owner: {
        id: item.clienteId,
        name: item.clienteNome,
        city: item.clienteCidade,
        neighborhood: item.clienteBairro,
      },

      pro: item.proId
        ? { id: item.proId, name: item.profissionalNome }
        : null,

      photos: [1, 2, 3]
        .map((n) => {
          const foto = item[`foto${n}`];
          const tipo = item[`foto${n}ContentType`];

          return foto
            ? `data:${tipo || 'image/jpeg'};base64,${foto}`
            : null;
        })
        .filter(Boolean),

      createdAt: item.criadoEmUtc,

      offers: (Array.isArray(item.ofertas) ? item.ofertas : []).map((oferta) => ({
        id: oferta.id,
        price: oferta.preco,
        quantity: oferta.quantidade,
        total: oferta.valorTotal,
        days: oferta.prazoDias,
        status: oferta.status,
        proId: oferta.profissionalId,

        pro: {
          id: oferta.profissionalId,
          name: oferta.profissionalNome,
        },
      })),
    }));
  }

  // MOCK - MANTIDO
  return call(
    () => db.services
      .filter((service) =>
        ownerId == null ? true : sameId(service.ownerId, ownerId)
      )
      .filter((service) =>
        forProId == null ||
        (
          service.status === 'aberto' &&
          (
            service.targetProId == null ||
            sameId(service.targetProId, forProId)
          )
        )
      )
      .map((service) => ({
        ...service,

        owner: withRating(find(db.users, service.ownerId)),

        pro: service.proId
          ? withRating(find(db.users, service.proId))
          : null,

        offers: db.offers
          .filter((offer) => sameId(offer.serviceId, service.id))
          .map((offer) => ({
            ...offer,
            pro: withRating(find(db.users, offer.proId))
          })),
      })),

    E.services +
      (ownerId != null
        ? `?ownerId=${ownerId}`
        : forProId != null
          ? `?forProId=${forProId}`
          : ''),

    'GET'
  );
};

export const createService = async (data) => {
  // MOCK
  if (API_CONFIG.MODE === 'MOCK' || API_CONFIG.USE_MOCK) {
    return call(
      () => {
        const service = {
          id: nextId(),
          proId: null,
          status: 'aberto',
          ...data,
        };

        db.services.unshift(service);

        return service;
      },
      E.services,
      'POST',
      data
    );
  }

  const fotos = data.photos || [];

  const payload = {
    tipoServicoId: data.serviceKindId,
    tipoPecaId: data.typeId,
    quantidade: Number(data.quantity),
    descricao: data.description,
    targetProId: data.targetProId || null,
  };

  for (let i = 0; i < 3; i++) {
    const foto = fotos[i];
    const numero = i + 1;

    payload[`foto${numero}`] = foto?.file
      ? await fileToBase64(foto.file)
      : null;

    payload[`foto${numero}ContentType`] = foto?.file
      ? foto.file.type || 'image/jpeg'
      : null;
  }

  // SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    const loggedUser = JSON.parse(
      localStorage.getItem('user') || 'null'
    );

    if (!loggedUser?.id) {
      throw new Error('Cliente não encontrado.');
    }

    const { data: id, error } = await supabase.rpc(
      'criar_servico',
      {
        p_owner_id: loggedUser.id,
        p_dados: payload,
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    return { id };
  }

  // API
  return http(E.criarServico, 'POST', payload);
};

export const concludeService = async (id) => {
  // SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    const loggedUser = JSON.parse(
      localStorage.getItem('user') || '{}'
    );

    if (!loggedUser.id) {
      throw new Error('Cliente não identificado.');
    }

    const { data, error } = await supabase.rpc(
      'concluir_servico',
      {
        p_servico_id: id,
        p_cliente_id: loggedUser.id,
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    return data;
  }

  // MOCK / API — comportamento original
  return call(
    () => {
      const service = find(db.services, id);

      if (!service) {
        throw new Error('Serviço não encontrado.');
      }

      // Evita gerar pagamentos e avançar a produção duas vezes.
      if (service.status === 'concluido') {
        return service;
      }

      if (!service.proId) {
        throw new Error('Este serviço ainda não possui profissional.');
      }

      service.status = 'concluido';

      const professional = find(db.users, service.proId);

      const saleInfo = {
        serviceKind: service.serviceKind,
        pieceType: service.type,
        unitPrice: service.price,
        quantity: service.quantity,
        total: service.total,
      };

      db.payments.push({
        id: nextId(),
        payerId: service.ownerId,
        payerRole: 'usuario',
        type: 'taxa_servico',
        ...saleInfo,
        amount: +(
          (service.total || 0) * FEES.userServiceRate
        ).toFixed(2),
        status: 'pendente',
        date: today(),
      });

      if (professional?.plan === 'taxa_servico') {
        db.payments.push({
          id: nextId(),
          payerId: professional.id,
          payerRole: 'profissional',
          type: 'taxa_servico',
          ...saleInfo,
          amount: +(
            (service.total || 0) * FEES.proServiceRate
          ).toFixed(2),
          status: 'pendente',
          date: today(),
        });
      }

      advanceProduction(service);

      return service;
    },
    E.conclude(id),
    'POST'
  );
};

// ======================================================
// OFERTAS
// ======================================================

export const listOffers = async ({ proId } = {}) => {

  // SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    const loggedUser = JSON.parse(
      localStorage.getItem('user') || 'null'
    );

    const profissionalId = proId || loggedUser?.id;

    if (!profissionalId) {
      throw new Error('Não foi possível identificar o profissional logado.');
    }

    const { data, error } = await supabase.rpc(
      'listar_minhas_ofertas',
      {
        p_profissional_id: profissionalId
      }
    );

    if (error) throw error;

    return (Array.isArray(data) ? data : []).map((item) => ({
      id: item.id,
      price: item.price,
      total: item.total,
      days: item.days,
      status: item.status,
      jaAvaliado: item.jaAvaliado ?? false,
      service: item.service
        ? {
            id: item.service.id,
            serviceKind: item.service.serviceKind,
            type: item.service.type,
            quantity: item.service.quantity,
            description: item.service.description,
            status: item.service.status,
            owner: item.service.owner
              ? {
                  id: item.service.owner.id,
                  name: item.service.owner.name,
                  city: item.service.owner.city,
                  phone: item.service.owner.phone,
                  rating: item.service.owner.rating ?? 0
                }
              : null
          }
        : null
    }));
  }

  // MOCK / API
  return call(
    () =>
      db.offers
        .filter((offer) =>
          proId == null
            ? true
            : sameId(offer.proId, proId)
        )
        .map((offer) => {
          const service = find(db.services, offer.serviceId);

          if (!service) {
            return {
              ...offer,
              jaAvaliado: false,
              service: null,
            };
          }

          const jaAvaliado = db.reviews.some(
            (review) =>
              sameId(review.serviceId, service.id) &&
              sameId(review.fromId, proId)
          );

          return {
            ...offer,
            jaAvaliado,
            service: {
              ...service,
              owner: withRating(
                find(db.users, service.ownerId)
              ),
            },
          };
        }),
    E.offers,
    'GET'
  );
};

export const createOffer = async (data) => {

  // SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {

    const loggedUser = JSON.parse(
      localStorage.getItem('user') || 'null'
    );

    const profissionalId = loggedUser?.id;

    if (!profissionalId) {
      throw new Error('Não foi possível identificar o profissional logado.');
    }

    const price = Number(data.price);
    const quantity = Number(data.quantity);
    const days = Number(data.days);

    if (!Number.isFinite(price) || price <= 0) {
      throw new Error('Informe um preço válido.');
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error('Quantidade de peças inválida.');
    }

    if (!Number.isInteger(days) || days <= 0) {
      throw new Error('Informe um prazo válido.');
    }

    const { data: ofertaId, error } = await supabase.rpc(
      'criar_oferta',
      {
        p_servico_id: data.serviceId,
        p_profissional_id: profissionalId,
        p_preco: price,
        p_quantidade: quantity,
        p_prazo_dias: days
      }
    );

    if (error) throw error;

    return {
      id: ofertaId,
      serviceId: data.serviceId,
      proId: profissionalId,
      price,
      quantity,
      total: +(price * quantity).toFixed(2),
      days,
      status: 'pendente'
    };
  }

  // MOCK
  return call(
    () => {
      const service = find(db.services, data.serviceId);

      if (!service) {
        throw new Error('Serviço não encontrado.');
      }

      if (service.status !== 'aberto') {
        throw new Error('Este serviço não está mais disponível.');
      }

      if (
        service.targetProId != null &&
        !sameId(service.targetProId, data.proId)
      ) {
        throw new Error('Este serviço foi direcionado a outro profissional.');
      }

      const professional = find(db.users, data.proId);

      if (
        !professional ||
        professional.role !== 'profissional' ||
        professional.blocked
      ) {
        throw new Error('Profissional inválido ou bloqueado.');
      }

      const price = Number(data.price);
      const quantity = Number(service.quantity);
      const days = Number(data.days);

      if (!Number.isFinite(price) || price <= 0) {
        throw new Error('Informe um preço válido.');
      }

      if (!Number.isInteger(days) || days <= 0) {
        throw new Error('Informe um prazo válido.');
      }

      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new Error('Quantidade de peças inválida.');
      }

      const existingOffer = db.offers.find(
        (offer) =>
          sameId(offer.serviceId, service.id) &&
          sameId(offer.proId, data.proId) &&
          ['pendente', 'aceita'].includes(offer.status)
      );

      if (existingOffer) {
        throw new Error('Você já possui uma oferta ativa para este serviço.');
      }

      const offer = {
        id: nextId(),
        serviceId: service.id,
        proId: data.proId,
        price,
        quantity,
        total: +(price * quantity).toFixed(2),
        days,
        status: 'pendente',
      };

      db.offers.push(offer);

      return offer;
    },
    E.offers,
    'POST',
    API_CONFIG.USE_MOCK
      ? data
      : {
          servicoId: data.serviceId,
          preco: Number(data.price),
          quantidade: Number(data.quantity),
          prazoDias: Number(data.days),
        }
  );
};

export const acceptOffer = async (id) => {
  const loggedUser = JSON.parse(
    localStorage.getItem('user') || 'null'
  );

  if (!loggedUser?.id) {
    throw new Error('Usuário não identificado.');
  }

  // SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    const { data, error } = await supabase.rpc(
      'aceitar_oferta',
      {
        p_oferta_id: id,
        p_cliente_id: loggedUser.id,
      }
    );

    if (error) throw new Error(error.message);

    return data;
  }

  // MOCK / API
  return call(
    () => {
      const offer = find(db.offers, id);

      if (!offer) {
        throw new Error('Oferta não encontrada.');
      }

      const service = find(db.services, offer.serviceId);

      if (!service) {
        throw new Error('Serviço relacionado à oferta não encontrado.');
      }

      if (offer.status === 'aceita') {
        return offer;
      }

      if (offer.status !== 'pendente') {
        throw new Error('Esta oferta não está mais disponível.');
      }

      if (service.status !== 'aberto') {
        throw new Error('Este serviço não está mais aberto.');
      }

      if (!sameId(service.ownerId, loggedUser.id)) {
        throw new Error('Você não tem permissão para aceitar esta oferta.');
      }

      offer.status = 'aceita';

      db.offers
        .filter(item =>
          sameId(item.serviceId, service.id) &&
          !sameId(item.id, offer.id)
        )
        .forEach(item => {
          item.status = 'recusada';
        });

      Object.assign(service, {
        proId: offer.proId,
        price: offer.price,
        total: offer.total,
        status: 'aceita',
      });

      return offer;
    },
    E.acceptOffer(id),
    'POST'
  );
};

export const cancelOffer = async (id) => {
  const loggedUser = JSON.parse(
    localStorage.getItem('user') || 'null'
  );

  if (!loggedUser?.id) {
    throw new Error('Usuário não identificado.');
  }

  if (API_CONFIG.MODE === 'SUPABASE') {
    const { data, error } = await supabase.rpc(
      'cancelar_oferta',
      {
        p_oferta_id: id,
        p_profissional_id: loggedUser.id,
      }
    );

    if (error) throw new Error(error.message);

    return data;
  }

  if (API_CONFIG.MODE === 'MOCK' || API_CONFIG.USE_MOCK) {
    return call(
      () => {
        const offer = find(db.offers, id);

        if (!offer) {
          throw new Error('Oferta não encontrada.');
        }

        if (!sameId(offer.proId, loggedUser.id)) {
          throw new Error('Você não tem autorização para cancelar esta oferta.');
        }

        // if (offer.status !== 'pendente') {
        //   throw new Error('Somente ofertas pendentes podem ser canceladas.');
        // }

        offer.status = 'cancelada';

        return offer;
      },
      E.offers,
      'POST'
    );
  }

  // API: requer endpoint correspondente no backend C#.
  return http(
    `/api/ofertas/${id}/cancelar`,
    'POST',
    { profissionalId: loggedUser.id }
  );
};

export const cancelService = async (id) => {
  const loggedUser = JSON.parse(
    localStorage.getItem('user') || '{}'
  );

  if (!loggedUser?.id) {
    throw new Error('Usuário não identificado.');
  }

  // SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    const { data, error } = await supabase.rpc(
      'cancelar_servico',
      {
        p_servico_id: id,
        p_usuario_id: loggedUser.id,
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    return data;
  }

  // MOCK
  if (API_CONFIG.MODE === 'MOCK' || API_CONFIG.USE_MOCK) {
    return call(
      () => {
        const service = find(db.services, id);

        if (!service) {
          throw new Error('Serviço não encontrado.');
        }

        if (!['aberto', 'aceita'].includes(service.status)) {
          throw new Error('Este serviço não pode ser cancelado.');
        }

        const isOwner = sameId(service.ownerId, loggedUser.id);
        const isProfessional =
          sameId(service.proId, loggedUser.id) &&
          service.status === 'aceita';

        if (!isOwner && !isProfessional) {
          throw new Error(
            'Você não tem permissão para cancelar este serviço.'
          );
        }

        service.status = 'cancelado';

        db.offers
          .filter(offer =>
            sameId(offer.serviceId, service.id) &&
            offer.status === 'pendente'
          )
          .forEach(offer => {
            offer.status = 'recusada';
          });

        return service;
      },
      '',
      'POST'
    );
  }

  // API
  return http(
    `/api/servicos/${id}/cancelar`,
    'POST',
    { usuarioId: loggedUser.id }
  );

  // MOCK / API — comportamento original
  return call(
    () => {
      const offer = find(db.offers, id);

      if (!offer)
        throw Error('Oferta não encontrada.');

      const service = find(db.services, offer.serviceId);

      if (!service)
        throw Error('Serviço relacionado à oferta não encontrado.');

      if (offer.status === 'aceita')
        return offer;

      if (offer.status !== 'pendente')
        throw Error('Esta oferta não está mais disponível.');

      if (service.status !== 'aberto')
        throw Error('Este serviço não está mais aberto.');

      offer.status = 'aceita';

      db.offers
        .filter(item =>
          sameId(item.serviceId, service.id) &&
          !sameId(item.id, offer.id)
        )
        .forEach(item => {
          item.status = 'recusada';
        });

      Object.assign(service, {
        proId: offer.proId,
        price: offer.price,
        total: offer.total,
        status: 'em_andamento',
      });

      return offer;
    },
    E.acceptOffer(id),
    'POST'
  );
};

export const markServiceExecuted = async (id) => {
  // SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    const loggedUser = JSON.parse(
      localStorage.getItem('user') || '{}'
    );

    if (!loggedUser.id) {
      throw new Error('Profissional não identificado.');
    }

    const { data, error } = await supabase.rpc(
      'marcar_servico_executado',
      {
        p_servico_id: id,
        p_profissional_id: loggedUser.id,
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    return data;
  }

  // MOCK / API
  return call(
    () => {
      const service = find(db.services, id);

      if (!service) {
        throw new Error('Serviço não encontrado.');
      }

      if (service.status === 'executado') {
        return service;
      }

      if (service.status !== 'aceita') {
        throw new Error(
          'Somente serviços aceitos podem ser marcados como executados.'
        );
      }

      if (!service.proId) {
        throw new Error('Profissional não identificado no serviço.');
      }

      service.status = 'executado';

      return service;
    },
    E.executed(id),
    'POST'
  );
};

// ======================================================
// FABRICAÇÃO COMPLETA
// ======================================================

export const listFabricationSteps = (pieceType) =>
  call(
    () => {
      const config = db.fabricationSteps.find(
        (item) => item.pieceType === pieceType
      );

      return config ? config.steps : [];
    },
    E.fabricationSteps +
      `?pieceType=${encodeURIComponent(pieceType)}`,
    'GET'
  );

export const saveFabricationSteps = (pieceType, steps) =>
  call(
    () => {
      let config = db.fabricationSteps.find(
        (item) => item.pieceType === pieceType
      );

      if (!config) {
        config = {
          id: nextId(),
          pieceType,
          steps: [],
        };

        db.fabricationSteps.push(config);
      }

      config.steps = steps.map((serviceKind, index) => ({
        serviceKind,
        order: index + 1,
      }));

      return config;
    },
    E.fabricationSteps,
    'PUT',
    { pieceType, steps }
  );

export const updateFabricationStepProgress = (
  serviceId,
  etapaStatus,
  percentualConclusao = 0
) =>
  call(
    () => {
      const service = find(db.services, serviceId);

      if (!service) {
        throw new Error('Etapa não encontrada.');
      }

      if (!service.pecaCompleta) {
        throw new Error(
          'Este serviço não pertence a uma fabricação completa.'
        );
      }

      if (service.status === 'concluido') {
        throw new Error('Esta etapa já foi finalizada.');
      }

      if (service.status !== 'em_andamento') {
        throw new Error(
          'A etapa precisa ter uma oferta aceita antes de iniciar.'
        );
      }

      const allowedStatuses = [
        'nao_iniciada',
        'iniciada',
        'em_desenvolvimento',
        'finalizada',
      ];

      if (!allowedStatuses.includes(etapaStatus)) {
        throw new Error('Status de etapa inválido.');
      }

      let percentage = Number(percentualConclusao) || 0;

      percentage = Math.max(0, Math.min(100, percentage));

      if (etapaStatus === 'finalizada') {
        percentage = 100;
      } else if (etapaStatus !== 'em_desenvolvimento') {
        percentage = 0;
      } else {
        percentage = Math.min(99, Math.max(1, percentage));
      }

      service.etapaStatus = etapaStatus;
      service.percentualConclusao = percentage;

      return service;
    },
    `${E.services}/${serviceId}/progress`,
    'PUT',
    { etapaStatus, percentualConclusao }
  );

export const createCompleteProduction = (data) =>
  call(
    () => {
      const config = db.fabricationSteps.find(
        (item) => item.pieceType === data.type
      );

      if (!config || !config.steps?.length) {
        throw new Error(
          'Não existe sequência cadastrada para esta peça.'
        );
      }

      const stepsSnapshot = config.steps
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((step, index) => ({
          order: index + 1,
          serviceKind: step.serviceKind,
        }));

      const productionId = nextId();

      const production = {
        id: productionId,
        ownerId: data.ownerId,
        pieceType: data.type,
        quantity: Number(data.quantity),
        description: data.description,
        photos: data.photos || [],
        steps: stepsSnapshot,
        status: 'em_andamento',
        currentStepOrder: stepsSnapshot[0].order,
        serviceIds: [],
        createdAt: today(),
        completedAt: null,
      };

      db.productions.unshift(production);

      const firstStep = stepsSnapshot[0];

      const service = {
        id: nextId(),
        ownerId: data.ownerId,
        serviceKind: firstStep.serviceKind,
        type: data.type,
        quantity: Number(data.quantity),
        description: data.description,
        photos: production.photos,
        targetProId: null,
        proId: null,
        status: 'aberto',
        pecaCompleta: true,
        fabricacaoId: productionId,
        etapaFabricacaoOrdem: firstStep.order,
        etapaStatus: 'nao_iniciada',
        percentualConclusao: 0,
      };

      db.services.unshift(service);
      production.serviceIds.push(service.id);

      return {
        ...production,
        services: [service],
      };
    },
    E.services,
    'POST',
    data
  );

export const listProductions = ({ ownerId } = {}) =>
  call(
    () =>
      db.productions
        .filter((production) =>
          ownerId == null
            ? true
            : sameId(production.ownerId, ownerId)
        )
        .map((production) => {
          const services = db.services
            .filter((service) =>
              sameId(service.fabricacaoId, production.id)
            )
            .sort(
              (a, b) =>
                a.etapaFabricacaoOrdem - b.etapaFabricacaoOrdem
            );

          const steps = (production.steps || [])
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((step) => {
              const service = services.find((item) =>
                sameId(item.etapaFabricacaoOrdem, step.order)
              );

              const status =
                service?.etapaStatus ||
                (service?.status === 'concluido'
                  ? 'finalizada'
                  : 'nao_iniciada');

              const percentage =
                status === 'finalizada'
                  ? 100
                  : status === 'em_desenvolvimento'
                    ? Number(service?.percentualConclusao || 0)
                    : 0;

              return {
                order: step.order,
                serviceKind: step.serviceKind,
                status,
                percentualConclusao: percentage,
                serviceStatus: service?.status || 'nao_criado',
                pro: service?.proId
                  ? withRating(find(db.users, service.proId))
                  : null,
              };
            });

          const total = steps.length;

          const completed = steps.filter(
            (step) => step.status === 'finalizada'
          ).length;

          const sumProgress = steps.reduce(
            (sum, step) => sum + step.percentualConclusao,
            0
          );

          const progress = total
            ? Math.round(sumProgress / total)
            : 0;

          return {
            ...production,
            steps,
            totalSteps: total,
            completedSteps: completed,
            remainingSteps: total - completed,
            progress,
            services: services.map((service) => ({
              ...service,
              pro: service.proId
                ? withRating(find(db.users, service.proId))
                : null,
            })),
            owner: withRating(
              find(db.users, production.ownerId)
            ),
          };
        }),
    E.services + '/productions' +
      (ownerId != null ? `?ownerId=${ownerId}` : ''),
    'GET'
  );

// Libera a próxima etapa da fabricação completa.
function advanceProduction(service) {
  if (!service.pecaCompleta || !service.fabricacaoId) {
    return;
  }

  const production = db.productions.find(
    (item) => sameId(item.id, service.fabricacaoId)
  );

  if (!production || production.status === 'concluida') {
    return;
  }

  const steps = (production.steps || [])
    .slice()
    .sort((a, b) => a.order - b.order);

  const nextStep = steps.find(
    (step) => step.order > service.etapaFabricacaoOrdem
  );

  // Última etapa: verifica se todas foram concluídas.
  if (!nextStep) {
    const allFinished = steps.every((step) => {
      const currentService = db.services.find(
        (item) =>
          sameId(item.fabricacaoId, production.id) &&
          sameId(item.etapaFabricacaoOrdem, step.order)
      );

      return (
        currentService?.etapaStatus === 'finalizada' ||
        currentService?.status === 'concluido'
      );
    });

    if (allFinished) {
      production.status = 'concluida';
      production.completedAt = today();
    }

    return;
  }

  // Não cria novamente uma etapa que já existe.
  const alreadyCreated = db.services.some(
    (item) =>
      sameId(item.fabricacaoId, production.id) &&
      sameId(item.etapaFabricacaoOrdem, nextStep.order)
  );

  if (alreadyCreated) return;

  const nextService = {
    id: nextId(),
    ownerId: production.ownerId,
    serviceKind: nextStep.serviceKind,
    type: production.pieceType,
    quantity: production.quantity,
    description: production.description,
    photos: production.photos,
    targetProId: null,
    proId: null,
    status: 'aberto',
    pecaCompleta: true,
    fabricacaoId: production.id,
    etapaFabricacaoOrdem: nextStep.order,
    etapaStatus: 'nao_iniciada',
    percentualConclusao: 0,
  };

  db.services.unshift(nextService);
  production.serviceIds.push(nextService.id);
  production.currentStepOrder = nextStep.order;
}

// ======================================================
// AVALIAÇÕES
// ======================================================


export const listReviews = async (toId, role) => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    let query = supabase
      .from('Avaliacoes')
      .select('*');

    if (role === 'profissional') {
      query = query
        .eq('ProfissionalId', toId)
        .neq('AvaliadorId', toId);
    } else {
      query = query
        .eq('ClienteId', toId)
        .neq('AvaliadorId', toId);
    }

    const { data, error } = await query.order(
      'CriadoEmUtc',
      { ascending: false }
    );

    if (error) throw new Error(error.message);

    const avaliacoes = data || [];

    const avaliadorIds = [
      ...new Set(
        avaliacoes
          .map(a => a.AvaliadorId)
          .filter(Boolean)
      )
    ];

    let clientes = [];
    let profissionais = [];

    if (avaliadorIds.length > 0) {
      const [
        resultadoClientes,
        resultadoProfissionais
      ] = await Promise.all([
        supabase
          .from('Clientes')
          .select('id,nome')
          .in('id', avaliadorIds),

        supabase
          .from('Profissionais')
          .select('id,nome')
          .in('id', avaliadorIds)
      ]);

      if (resultadoClientes.error) {
        throw new Error(resultadoClientes.error.message);
      }

      if (resultadoProfissionais.error) {
        throw new Error(resultadoProfissionais.error.message);
      }

      clientes = resultadoClientes.data || [];
      profissionais = resultadoProfissionais.data || [];
    }

    const nomes = new Map([
      ...clientes.map(c => [c.id, c.nome]),
      ...profissionais.map(p => [p.id, p.nome])
    ]);

    return avaliacoes.map(review => ({
      id: review.Id,
      fromId: review.AvaliadorId,
      fromName: nomes.get(review.AvaliadorId) || 'Usuário',

      comment: review.Comentario,

      // Avaliação do profissional
      quality: review.Qualidade,
      deadline: review.Prazo,

      // Avaliação do cliente
      payment: review.Pagamento,
      informationMaterials: review.InformacoesMateriais,

      clienteId: review.ClienteId,
      profissionalId: review.ProfissionalId,
      servicoId: review.ServicoId,
      criadoEmUtc: review.CriadoEmUtc
    }));
  }

  // MOCK / API
  return call(
    () =>
      db.reviews
        .filter((review) => sameId(review.toId, toId))
        .map((review) => ({
          ...review,
          fromName: find(db.users, review.fromId)?.name,
        })),
    E.reviews + `?toId=${toId}`,
    'GET'
  );
};

export const createReview = async (data) => {
  // SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    const loggedUser = JSON.parse(
      localStorage.getItem('user') || '{}'
    );

    if (!loggedUser.id) {
      throw new Error('Avaliador não identificado.');
    }

    const { data: avaliacaoId, error } = await supabase.rpc(
      'criar_avaliacao',
      {
        p_servico_id: data.serviceId,
        p_avaliador_id: loggedUser.id,

        // Cliente avalia profissional
        p_qualidade: data.quality ?? null,
        p_prazo: data.deadline ?? null,

        // Profissional avalia cliente
        p_pagamento: data.payment ?? null,
        p_informacoes_materiais:
          data.informationMaterials ?? null,

        p_comentario: data.comment?.trim() || null,
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    return {
      id: avaliacaoId,
      ...data,
      fromId: loggedUser.id,
      quality: data.quality ?? null,
      deadline: data.deadline ?? null,
      payment: data.payment ?? null,
      informationMaterials:
        data.informationMaterials ?? null,
    };
  }

  // MOCK / API — comportamento preservado
  return call(
    () => {
      const service = find(db.services, data.serviceId);

      if (data.serviceId && !service) {
        throw new Error('Serviço não encontrado.');
      }

      const duplicate = db.reviews.some(
        (review) =>
          sameId(review.serviceId, data.serviceId) &&
          sameId(review.fromId, data.fromId)
      );

      if (duplicate) {
        throw new Error('Este serviço já foi avaliado por você.');
      }

      const review = {
        id: nextId(),
        ...data,
        quality: data.quality ?? null,
        deadline: data.deadline ?? null,
        payment: data.payment ?? null,
        informationMaterials:
          data.informationMaterials ?? null,
      };

      db.reviews.push(review);

      return review;
    },
    E.reviews,
    'POST',
    {
      servicoId: data.serviceId,
      quality: data.quality ?? null,
      deadline: data.deadline ?? null,
      payment: data.payment ?? null,
      informationMaterials:
        data.informationMaterials ?? null,
      comment: data.comment,
    }
  );
};
    
// ======================================================
// ADMINISTRAÇÃO: PAGAMENTOS E USUÁRIOS
// ======================================================

export const listPayments = () =>
  call(
    () =>
      db.payments.map((payment) => ({
        ...payment,
        payerName: find(db.users, payment.payerId)?.name,
      })),
    E.payments,
    'GET'
  );

export const payPayment = (id) =>
  call(
    () => {
      const payment = find(db.payments, id);

      if (!payment) {
        throw new Error('Pagamento não encontrado.');
      }

      payment.status = 'pago';

      return { ok: true };
    },
    E.payPayment(id),
    'POST'
  );

export const listUsers = async () => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    const [clientesResult, profissionaisResult] = await Promise.all([
      supabase
        .from('Clientes')
        .select('id, nome, email, status')
        .order('nome', { ascending: true }),

      supabase
        .from('Profissionais')
        .select('id, nome, email, status')
        .order('nome', { ascending: true }),
    ]);

    if (clientesResult.error) {
      throw new Error(clientesResult.error.message);
    }

    if (profissionaisResult.error) {
      throw new Error(profissionaisResult.error.message);
    }

    const clientes = (clientesResult.data || []).map((user) => ({
      id: user.id,
      name: user.nome,
      email: user.email || '',
      role: 'cliente',
      blocked: user.status !== 'Ativo',
    }));

    const profissionais = (profissionaisResult.data || []).map((user) => ({
      id: user.id,
      name: user.nome,
      email: user.email || '',
      role: 'profissional',
      blocked: user.status !== 'Ativo',
    }));

    return [...clientes, ...profissionais].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }

  return call(
    () =>
      db.users
        .filter((user) => user.role !== 'admin')
        .map(safe),
    E.users,
    'GET'
  );
};

export const toggleBlock = async (id, role) => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    if (!['cliente', 'profissional'].includes(role)) {
      throw new Error('Tipo de usuário inválido.');
    }

    const { data, error } = await supabase.rpc(
      'alternar_bloqueio_usuario',
      {
        p_id: String(id),
        p_tipo: role,
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    return data;
  }

  return call(
    () => {
      const user = find(db.users, id);

      if (!user) {
        throw new Error('Usuário não encontrado.');
      }

      user.blocked = !user.blocked;

      return safe(user);
    },
    E.block(id),
    'POST'
  );
};

export const listAdminPayments = async () => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    const [clientesResult, profissionaisResult] = await Promise.all([
      supabase
        .from('Clientes')
        .select('id, nome, email, "TaxaMensal", "TaxaAcumuladaAtraso", "DataPagamento", criado_em_utc')
        .order('nome'),

      supabase
        .from('Profissionais')
        .select('id, nome, email, "TaxaMensal", "TaxaAcumuladaAtraso", "DataPagamento", criado_em_utc')
        .order('nome'),
    ]);

    if (clientesResult.error) {
      throw new Error(clientesResult.error.message);
    }

    if (profissionaisResult.error) {
      throw new Error(profissionaisResult.error.message);
    }

    const mapUser = (user, role) => ({
      id: user.id,
      name: user.nome,
      email: user.email || '',
      role,
      monthlyFee: Number(user.TaxaMensal || 0),
      accumulatedFee: Number(user.TaxaAcumuladaAtraso || 0),
      paymentDate: user.DataPagamento || user.criado_em_utc,
    });

    return [
      ...(clientesResult.data || []).map(u => mapUser(u, 'cliente')),
      ...(profissionaisResult.data || []).map(u => mapUser(u, 'profissional')),
    ].sort((a, b) => a.name.localeCompare(b.name));
  }

  return call(
    () => db.users
      .filter(user => user.role !== 'admin')
      .map(user => ({
        ...safe(user),
        monthlyFee: Number(user.monthlyFee || 0),
        accumulatedFee: Number(user.accumulatedFee || 0),
        paymentDate: user.paymentDate || user.createdAt,
      })),
    E.adminPayments,
    'GET'
  );
};

export const updateMonthlyFee = async (id, role, value) => {
  if (!['cliente', 'profissional'].includes(role)) {
    throw new Error('Tipo de usuário inválido.');
  }

  const fee = Number(value);

  if (!Number.isFinite(fee) || fee < 0) {
    throw new Error('Informe uma mensalidade válida.');
  }

  if (API_CONFIG.MODE === 'SUPABASE') {
    const table = role === 'cliente' ? 'Clientes' : 'Profissionais';

    const { data, error } = await supabase
      .from(table)
      .update({ TaxaMensal: fee })
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    return data;
  }

  return call(
    () => {
      const user = find(db.users, id);
      if (!user) throw new Error('Usuário não encontrado.');

      user.monthlyFee = fee;
      return user;
    },
    E.updateMonthlyFee(id),
    'PUT'
  );
};

export const confirmMonthlyPayment = async (id, role) => {
  if (!['cliente', 'profissional'].includes(role)) {
    throw new Error('Tipo de usuário inválido.');
  }

  const today = new Date().toISOString().slice(0, 10);

  if (API_CONFIG.MODE === 'SUPABASE') {
    const table = role === 'cliente' ? 'Clientes' : 'Profissionais';

    const { data, error } = await supabase
      .from(table)
      .update({
        DataPagamento: today,
        TaxaAcumuladaAtraso: 0,
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    return data;
  }

  return call(
    () => {
      const user = find(db.users, id);
      if (!user) throw new Error('Usuário não encontrado.');

      user.paymentDate = today;
      user.accumulatedFee = 0;

      return user;
    },
    E.confirmMonthlyPayment(id),
    'POST'
  );
};

// ======================================================
// TIPOS DE SERVIÇOS
// ======================================================

const getServiceKindRecords = () => {
  const dadosAtuais = Array.isArray(db.serviceKindsAdmin)
    ? db.serviceKindsAdmin
    : [];

  // Migra automaticamente os tipos antigos, que eram strings.
  if (
    !Array.isArray(db.serviceKindsAdmin) ||
    (dadosAtuais.length === 0 &&
      Array.isArray(db.serviceKinds) &&
      db.serviceKinds.length > 0)
  ) {
    db.serviceKindsAdmin = (db.serviceKinds || []).map(
      (item, index) => ({
        id: index + 1,
        nome: typeof item === 'string' ? item : item.nome,
        ativo: typeof item === 'string' ? true : item.ativo !== false,
      })
    );
  } else {
    db.serviceKindsAdmin = dadosAtuais
      .map((item, index) => ({
        id: item.id ?? index + 1,
        nome: typeof item === 'string' ? item : item.nome || item.name || '',
        ativo: typeof item === 'string' ? true : item.ativo !== false,
      }))
      .filter((item) => item.nome);
  }

  return db.serviceKindsAdmin;
};

const syncActiveServiceKinds = () => {
  const records = getServiceKindRecords();

  // Mantém a estrutura antiga para não quebrar outras telas.
  db.serviceKinds = records
    .filter((item) => item.ativo)
    .map((item) => item.nome);
};

const getActiveServiceKindNames = () => {
  const records = getServiceKindRecords();

  return records
    .filter((item) => item.ativo)
    .map((item) => item.nome);
};

// ======================================================
// PROFISSIONAIS E CLIENTES
// ======================================================

export const listServiceKinds = async () => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    if (!supabase) {
      throw new Error('Supabase não está configurado.');
    }

    const { data, error } = await supabase
      .from('tiposservicos')
      .select('nome')
      .eq('ativo', true)
      .order('nome');

    if (error) throw new Error(error.message);

    return (data || []).map((item) => item.nome);
  }

  const result = await call(
    () => getActiveServiceKindNames(),
    E.tiposServicos + '/ativos',
    'GET'
  );

  return (Array.isArray(result) ? result : []).map((item) =>
    typeof item === 'string' ? item : item.nome
  );
};


export const listServiceKindOptions = async () => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    if (!supabase) {
      throw new Error('Supabase não está configurado.');
    }

    const { data, error } = await supabase
      .from('tiposservicos')
      .select('id, nome')
      .eq('ativo', true)
      .order('nome');

    if (error) throw new Error(error.message);

    return (data || []).map((item) => ({
      id: item.id,
      nome: item.nome,
    }));
  }

  const result = await call(
    () => getServiceKindRecords().filter((item) => item.ativo),
    E.tiposServicos + '/ativos',
    'GET'
  );

  return (Array.isArray(result) ? result : []).map((item) => ({
    id: item.id,
    nome: item.nome ?? item.name ?? '',
  }));
};

// ======================================================
// ADMINISTRADOR
// ======================================================


export const listAdminServiceKinds = async () => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    const { data, error } = await supabase
      .from('tiposservicos')
      .select('id, nome, ativo')
      .order('nome', { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    return data || [];
  }

  return call(
    () => getServiceKindRecords(),
    E.tiposServicos,
    'GET'
  );
};

export const createServiceKind = async (nome) => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    const nomeLimpo = String(nome || '').trim();

    if (!nomeLimpo) {
      throw new Error('Informe o nome do tipo de serviço.');
    }

    const { data, error } = await supabase.rpc(
      'criar_tipo_servico',
      { p_nome: nomeLimpo }
    );

    if (error) {
      throw new Error(error.message);
    }

    return data;
  }

  return call(
    () => {
      const nomeLimpo = String(nome || '').trim();

      if (!nomeLimpo) {
        throw new Error('Informe o nome do tipo de serviço.');
      }

      const records = getServiceKindRecords();

      const existe = records.some(
        (item) => item.nome.toLowerCase() === nomeLimpo.toLowerCase()
      );

      if (existe) {
        throw new Error('Este tipo de serviço já está cadastrado.');
      }

      const nextId =
        records.reduce(
          (max, item) => Math.max(max, Number(item.id) || 0),
          0
        ) + 1;

      const novoTipo = {
        id: nextId,
        nome: nomeLimpo,
        ativo: true,
      };

      records.push(novoTipo);

      syncActiveServiceKinds();

      return novoTipo;
    },
    E.tiposServicos,
    'POST',
    { nome }
  );
};

export const updateServiceKind = async (id, nome) => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    const nomeLimpo = String(nome || '').trim();

    if (!nomeLimpo) {
      throw new Error('Informe o nome do tipo de serviço.');
    }

    const { data, error } = await supabase.rpc(
      'atualizar_tipo_servico',
      {
        p_id: String(id),
        p_nome: nomeLimpo,
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    return data;
  }

  return call(
    () => {
      const nomeLimpo = String(nome || '').trim();

      if (!nomeLimpo) {
        throw new Error('Informe o nome do tipo de serviço.');
      }

      const records = getServiceKindRecords();

      const tipo = records.find(
        (item) => String(item.id) === String(id)
      );

      if (!tipo) {
        throw new Error('Tipo de serviço não encontrado.');
      }

      const duplicado = records.some(
        (item) =>
          String(item.id) !== String(id) &&
          item.nome.toLowerCase() === nomeLimpo.toLowerCase()
      );

      if (duplicado) {
        throw new Error('Já existe outro tipo com esse nome.');
      }

      tipo.nome = nomeLimpo;

      syncActiveServiceKinds();

      return tipo;
    },
    `${E.tiposServicos}/${id}`,
    'PUT',
    { id, nome }
  );
};

export const toggleServiceKind = async (id, ativo) => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    const { data, error } = await supabase.rpc(
      'alterar_status_tipo_servico',
      {
        p_id: String(id),
        p_ativo: Boolean(ativo),
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    return data;
  }

  return call(
    () => {
      const records = getServiceKindRecords();

      const tipo = records.find(
        (item) => String(item.id) === String(id)
      );

      if (!tipo) {
        throw new Error('Tipo de serviço não encontrado.');
      }

      tipo.ativo = Boolean(ativo);

      syncActiveServiceKinds();

      return tipo;
    },
    `${E.tiposServicos}/${id}/status`,
    'PATCH',
    { id, ativo }
  );
};
  
// ======================================================
// TIPOS DE PEÇAS
// ======================================================

const getServiceTypeRecords = () => {
  const dadosAtuais = Array.isArray(db.serviceTypesAdmin)
    ? db.serviceTypesAdmin
    : [];

  // Migra automaticamente os tipos antigos, que eram strings.
  if (
    !Array.isArray(db.serviceTypesAdmin) ||
    (dadosAtuais.length === 0 &&
      Array.isArray(db.serviceTypes) &&
      db.serviceTypes.length > 0)
  ) {
    db.serviceTypesAdmin = (db.serviceTypes || []).map(
      (item, index) => ({
        id: index + 1,
        nome: typeof item === 'string' ? item : item.nome,
        ativo: typeof item === 'string' ? true : item.ativo !== false,
      })
    );
  } else {
    db.serviceTypesAdmin = dadosAtuais
      .map((item, index) => ({
        id: item.id ?? index + 1,
        nome: typeof item === 'string' ? item : item.nome || item.name || '',
        ativo: typeof item === 'string' ? true : item.ativo !== false,
      }))
      .filter((item) => item.nome);
  }

  return db.serviceTypesAdmin;
};

const syncActiveServiceTypes = () => {
  const records = getServiceTypeRecords();

  // Mantém a lista de textos para compatibilidade com as telas existentes.
  db.serviceTypes = records
    .filter((item) => item.ativo)
    .map((item) => item.nome);
};

const getActiveServiceTypeNames = () => {
  return getServiceTypeRecords()
    .filter((item) => item.ativo)
    .map((item) => item.nome);
};

// ======================================================
// LISTAR TIPOS DE PEÇAS ATIVOS
// ======================================================

export const listServiceTypes = async () => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    if (!supabase) {
      throw new Error('Supabase não está configurado.');
    }

    const { data, error } = await supabase
      .from('tipospecas')
      .select('nome')
      .eq('ativo', true)
      .order('nome');

    if (error) throw new Error(error.message);

    return (data || []).map((item) => item.nome);
  }

  const result = await call(
    () => getActiveServiceTypeNames(),
    E.tiposPecas + '/ativos',
    'GET'
  );

  return (Array.isArray(result) ? result : []).map((item) =>
    typeof item === 'string' ? item : item.nome
  );
};

export const listServiceTypeOptions = async () => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    if (!supabase) {
      throw new Error('Supabase não está configurado.');
    }

    const { data, error } = await supabase
      .from('tipospecas')
      .select('id, nome')
      .eq('ativo', true)
      .order('nome');

    if (error) throw new Error(error.message);

    return (data || []).map((item) => ({
      id: item.id,
      nome: item.nome,
    }));
  }

  const result = await call(
    () => getServiceTypeRecords().filter((item) => item.ativo),
    E.tiposPecas + '/ativos',
    'GET'
  );

  return (Array.isArray(result) ? result : []).map((item) => ({
    id: item.id,
    nome: item.nome ?? item.name ?? '',
  }));
};

// ======================================================
// LISTAR TODOS OS TIPOS DE PEÇAS - ADMIN
// ======================================================


export const listAdminServiceTypes = async () => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    const { data, error } = await supabase
      .from('tipospecas')
      .select('id, nome, ativo')
      .order('nome', { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    return data || [];
  }

  return call(
    () => getServiceTypeRecords(),
    E.tiposPecas,
    'GET'
  );
};

export const createServiceType = async (nome) => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    const nomeLimpo = String(nome || '').trim();

    if (!nomeLimpo) {
      throw new Error('Informe o nome do tipo de peça.');
    }

    const { data, error } = await supabase.rpc(
      'criar_tipo_peca',
      { p_nome: nomeLimpo }
    );

    if (error) {
      throw new Error(error.message);
    }

    return data;
  }

  return call(
    () => {
      const nomeLimpo = String(nome || '').trim();

      if (!nomeLimpo) {
        throw new Error('Informe o nome do tipo de peça.');
      }

      const records = getServiceTypeRecords();

      const existe = records.some(
        (item) => item.nome.toLowerCase() === nomeLimpo.toLowerCase()
      );

      if (existe) {
        throw new Error('Este tipo de peça já está cadastrado.');
      }

      const nextId =
        records.reduce(
          (max, item) => Math.max(max, Number(item.id) || 0),
          0
        ) + 1;

      const novoTipo = {
        id: nextId,
        nome: nomeLimpo,
        ativo: true,
      };

      records.push(novoTipo);
      syncActiveServiceTypes();

      return novoTipo;
    },
    E.tiposPecas,
    'POST',
    { nome }
  );
};

export const updateServiceType = async (id, nome) => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    const nomeLimpo = String(nome || '').trim();

    if (!nomeLimpo) {
      throw new Error('Informe o nome do tipo de peça.');
    }

    const { data, error } = await supabase.rpc(
      'atualizar_tipo_peca',
      {
        p_id: String(id),
        p_nome: nomeLimpo,
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    return data;
  }

  return call(
    () => {
      const nomeLimpo = String(nome || '').trim();

      if (!nomeLimpo) {
        throw new Error('Informe o nome do tipo de peça.');
      }

      const records = getServiceTypeRecords();

      const tipo = records.find(
        (item) => String(item.id) === String(id)
      );

      if (!tipo) {
        throw new Error('Tipo de peça não encontrado.');
      }

      const duplicado = records.some(
        (item) =>
          String(item.id) !== String(id) &&
          item.nome.toLowerCase() === nomeLimpo.toLowerCase()
      );

      if (duplicado) {
        throw new Error('Já existe outro tipo de peça com esse nome.');
      }

      tipo.nome = nomeLimpo;

      syncActiveServiceTypes();

      return tipo;
    },
    `${E.tiposPecas}/${id}`,
    'PUT',
    { id, nome }
  );
};

export const toggleServiceType = async (id, ativo) => {
  if (API_CONFIG.MODE === 'SUPABASE') {
    const { data, error } = await supabase.rpc(
      'alterar_status_tipo_peca',
      {
        p_id: String(id),
        p_ativo: Boolean(ativo),
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    return data;
  }

  return call(
    () => {
      const records = getServiceTypeRecords();

      const tipo = records.find(
        (item) => String(item.id) === String(id)
      );

      if (!tipo) {
        throw new Error('Tipo de peça não encontrado.');
      }

      tipo.ativo = Boolean(ativo);

      syncActiveServiceTypes();

      return tipo;
    },
    `${E.tiposPecas}/${id}/status`,
    'PATCH',
    { id, ativo }
  );
};

const converterFotoSupabase = (foto) => {
  if (!foto) return null;

  // Converte BYTEA hexadecimal do PostgreSQL para Base64.
  if (typeof foto === 'string' && foto.startsWith('\\x')) {
    const hex = foto.substring(2);
    let binario = '';

    for (let i = 0; i < hex.length; i += 2) {
      binario += String.fromCharCode(
        parseInt(hex.substring(i, i + 2), 16)
      );
    }

    return btoa(binario);
  }

  // Já está em Base64.
  return foto;
};

export const getAdminDashboard = async () => {
  // MODO SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    const { data, error } = await supabase.rpc('obter_dashboard_admin');

    if (error) {
      throw new Error(error.message);
    }

    return {
      totalUsuarios: Number(data?.totalUsuarios ?? data?.total_usuarios ?? 0),
      totalServicos: Number(data?.totalServicos ?? data?.total_servicos ?? 0),
      totalOfertas: Number(data?.totalOfertas ?? data?.total_ofertas ?? 0),
      servicosPorStatus: {
        aberto: Number(data?.servicosPorStatus?.aberto ?? data?.aberto ?? 0),
        em_andamento: Number(data?.servicosPorStatus?.em_andamento ?? data?.em_andamento ?? 0),
        executado: Number(data?.servicosPorStatus?.executado ?? data?.executado ?? 0),
        concluido: Number(data?.servicosPorStatus?.concluido ?? data?.concluido ?? 0),
        cancelado: Number(data?.servicosPorStatus?.cancelado ?? data?.cancelado ?? 0),
      },
    };
  }

  // MODO MOCK
  if (API_CONFIG.MODE === 'MOCK' || API_CONFIG.USE_MOCK) {
    return call(
      () => {
        const services = db.services || [];
        const offers = db.offers || [];

        const countStatus = (status) =>
          services.filter((service) => service.status === status).length;

        return {
          totalUsuarios: (db.users || []).filter(
            (user) => user.role !== 'admin'
          ).length,
          totalServicos: services.length,
          totalOfertas: offers.length,
          servicosPorStatus: {
            aberto: countStatus('aberto'),
            em_andamento: countStatus('em_andamento'),
            executado: countStatus('executado'),
            concluido: countStatus('concluido'),
            cancelado: countStatus('cancelado'),
          },
        };
      },
      E.adminDashboard,
      'GET'
    );
  }

  // MODO API
  return http(E.adminDashboard);
};


export const listCostureiras = async (filters = {}) => {

  // MODO SUPABASE
  if (API_CONFIG.MODE === 'SUPABASE') {
    const { data, error } = await supabase.rpc(
      'buscar_costureiros',
      {
        p_cidade: filters.cidade?.trim() || null,
        p_bairro: filters.bairro?.trim() || null,
        p_especialidade: filters.especialidade || null,

        p_maquinas: filters.maquinas?.length
          ? filters.maquinas.slice(0, 3)
          : null,

        p_modalidade: filters.modalidade || null,

        p_experiencia_minima:
          filters.experienciaMinima !== '' &&
          filters.experienciaMinima != null
            ? Number(filters.experienciaMinima)
            : null,

        p_valor_diaria_max:
          filters.valorDiariaMax !== '' &&
          filters.valorDiariaMax != null
            ? Number(filters.valorDiariaMax)
            : null,

        p_valor_producao_max:
          filters.valorProducaoMax !== '' &&
          filters.valorProducaoMax != null
            ? Number(filters.valorProducaoMax)
            : null,

        p_aceita_trabalho_em_casa:
          filters.aceitaTrabalhoEmCasa ?? null,

        p_aceita_trabalho_em_fabrica:
          filters.aceitaTrabalhoEmFabrica ?? null,
      }
    );

    if (error) {
      console.error('Erro ao buscar costureiras:', error);
      throw new Error(error.message);
    }

    return (data || []).map((costureira) => {
      const foto = costureira.foto;

      return {
        id: costureira.id,
        nome: costureira.nome,
        name: costureira.nome,
        telefone: costureira.telefone,
        cidade: costureira.cidade,
        bairro: costureira.bairro,
        descricao: costureira.descricao,
        experienciaAnos: costureira.experiencia_anos,
        especialidades: costureira.especialidades || [],
        modalidade: costureira.modalidade,
        valorDiaria: costureira.valor_diaria,
        valorProducao: costureira.valor_producao,
        aceitaTrabalhoEmCasa: costureira.aceita_trabalho_em_casa,
        aceitaTrabalhoEmFabrica: costureira.aceita_trabalho_em_fabrica,

        photo: foto
          ? `data:${costureira.fotocontenttype || 'image/jpeg'};base64,${foto}`
          : null,

        maquinas: costureira.maquinas || [],
      };
    });
  }

  // MODO MOCK / API
  return call(
    () => {
      const registros = (db.costureiras || [])
        .filter((item) =>
          item.status === 'ativo' &&
          item.disponibilidade === 'disponivel'
        )
        .filter((item) =>
          !filters.cidade ||
          item.cidade?.toLowerCase().includes(filters.cidade.toLowerCase())
        )
        .filter((item) =>
          !filters.bairro ||
          item.bairro?.toLowerCase().includes(filters.bairro.toLowerCase())
        )
        .filter((item) =>
          !filters.especialidade ||
          item.especialidades?.some((e) =>
            e.toLowerCase().includes(filters.especialidade.toLowerCase())
          )
        )
        .filter((item) =>
          !filters.maquina ||
          item.maquinas?.some((m) =>
            m.maquina?.toLowerCase().includes(filters.maquina.toLowerCase())
          )
        )
        .filter((item) =>
          !filters.modalidade ||
          item.modalidade === filters.modalidade ||
          item.modalidade === 'ambas'
        )
        .filter((item) =>
          filters.experienciaMinima == null ||
          filters.experienciaMinima === '' ||
          Number(item.experiencia_anos) >= Number(filters.experienciaMinima)
        )
        .filter((item) =>
          filters.valorDiariaMax == null ||
          filters.valorDiariaMax === '' ||
          Number(item.valor_diaria) <= Number(filters.valorDiariaMax)
        )
        .filter((item) =>
          filters.valorProducaoMax == null ||
          filters.valorProducaoMax === '' ||
          Number(item.valor_producao) <= Number(filters.valorProducaoMax)
        )
        .filter((item) =>
          filters.aceitaTrabalhoEmCasa == null ||
          item.aceita_trabalho_em_casa === filters.aceitaTrabalhoEmCasa
        )
        .filter((item) =>
          filters.aceitaTrabalhoEmFabrica == null ||
          item.aceita_trabalho_em_fabrica === filters.aceitaTrabalhoEmFabrica
        );

      return registros;
    },
    '/api/costureiras/buscar',
    'GET',
    filters
  );
};
