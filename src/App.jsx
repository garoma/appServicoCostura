
import { useState, useEffect } from 'react';
import Layout from './components/Layout';
import Login from './pages/Login';
import Cadastro from './pages/Cadastro';
import MeuPerfil from './pages/MeuPerfil';
import PostarServico from './pages/PostarServico';
import MeusServicos from './pages/MeusServicos';
import BuscarProfissionais from './pages/BuscarProfissionais';
import ServicosDisponiveis from './pages/ServicosDisponiveis';
import MinhasOfertas from './pages/MinhasOfertas';
import Planos from './pages/Planos';
import Perfil from './pages/Perfil';
import AdminPagamentos from './pages/AdminPagamentos';
import AdminBloqueios from './pages/AdminBloqueios';
import BuscarCostureiros from './pages/BuscarCostureiros';

import FazerPecaCompleta from './pages/FazerPecaCompleta';
import MinhasProducoes from './pages/MinhasProducoes';
import EtapasFabricacao from './pages/EtapasFabricacao';
import Producoes from './pages/Producoes';
import AdminTiposServicos from './pages/AdminTiposServicos';
import AdminTiposPecas from './pages/AdminTiposPecas';
import { API_CONFIG } from './config/apiConfig';

const PAGES = {
  postarServico: PostarServico,
  meusServicos: MeusServicos,
  buscarProfissionais: BuscarProfissionais,
  buscarCostureiros: BuscarCostureiros,
  servicosDisponiveis: ServicosDisponiveis,
  minhasOfertas: MinhasOfertas,
  planos: Planos,
  adminTiposServicos: AdminTiposServicos,
  adminTiposPecas: AdminTiposPecas,
  meuPerfil: MeuPerfil,
  perfil: Perfil,
  adminPagamentos: AdminPagamentos,
  adminBloqueios: AdminBloqueios,
  fazerPecaCompleta: FazerPecaCompleta,
  minhasProducoes: MinhasProducoes,
  etapasFabricacao: EtapasFabricacao,
  producoes: Producoes,
};

const menuFor = (user) => {
  const meuPerfil = {
    page: 'meuPerfil',
    label: 'Meu perfil',
    icon: '👤',
  };

  if (user.role === 'admin')
    return [
      { page: 'adminPagamentos', label: 'Pagamentos', icon: '💳' },
      { page: 'adminBloqueios', label: 'Bloqueios', icon: '🚫' },
      { page: 'adminTiposServicos', label: 'Tipos de serviços', icon: '✂️' },
      { page: 'adminTiposPecas', label: 'Tipos de peças', icon: '👖' },
    ];

  if (user.role === 'profissional')
    return [
      { page: 'servicosDisponiveis', label: 'Serviços disponíveis', icon: '🔎' },
      { page: 'buscarCostureiros', label: 'Buscar costureiros', icon: '🧵' },
      { page: 'minhasOfertas', label: 'Minhas ofertas', icon: '📨' },
      meuPerfil,
    ];

    if (user.role === 'costureira')
      return [
        { page: 'meuPerfil', label: 'Meu cadastro', icon: '👤' },
      ];
      
  return [
    { page: 'buscarProfissionais', label: 'Buscar profissionais', icon: '🔎' },
    { page: 'buscarCostureiros', label: 'Buscar costureiros', icon: '🧵' },
    { page: 'postarServico', label: 'Postar serviço', icon: '📝' },
    { page: 'meusServicos', label: 'Meus serviços', icon: '📋' },
    meuPerfil,
  ];
};

// Botão de instalação PWA
function BotaoInstalar({ installPrompt, instalado, mensagem, instalar }) {
  if (instalado) return null;

  return (
    <div style={{
      padding: '10px 15px',
      backgroundColor: '#eff6ff',
      borderBottom: '1px solid #bfdbfe'
    }}>
      <button
        type="button"
        onClick={instalar}
        style={{
          width: '100%',
          padding: '12px',
          border: 'none',
          borderRadius: '8px',
          backgroundColor: '#2563eb',
          color: '#ffffff',
          fontSize: '15px',
          fontWeight: 'bold',
          cursor: 'pointer'
        }}
      >
        📲 Instalar App Serviços de Costura
      </button>

      {mensagem && (
        <p style={{
          margin: '8px 0 0',
          fontSize: '13px',
          color: '#1e40af'
        }}>
          {mensagem}
        </p>
      )}
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(
    () => JSON.parse(localStorage.getItem('user') || 'null')
  );

  const [authView, setAuthView] = useState('login');
  const [authMessage, setAuthMessage] = useState('');
  const [route, setRoute] = useState({ page: null, params: {} });

  const [installPrompt, setInstallPrompt] = useState(null);
  const [mensagemInstalacao, setMensagemInstalacao] = useState('');
  const [instalado, setInstalado] = useState(false);

  useEffect(() => {
    const verificarInstalado = () => {
      return window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true;
    };

    setInstalado(verificarInstalado());

    const receberEvento = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };

    const instalacaoConcluida = () => {
      setInstalado(true);
      setInstallPrompt(null);
      setMensagemInstalacao('Aplicativo instalado com sucesso!');
    };

    window.addEventListener('beforeinstallprompt', receberEvento);
    window.addEventListener('appinstalled', instalacaoConcluida);

    return () => {
      window.removeEventListener('beforeinstallprompt', receberEvento);
      window.removeEventListener('appinstalled', instalacaoConcluida);
    };
  }, []);

  const instalar = async () => {
    if (instalado) return;

    if (!installPrompt) {
      setMensagemInstalacao(
        'O Chrome ainda não disponibilizou a instalação. Verifique o menu do navegador.'
      );
      return;
    }

    await installPrompt.prompt();

    const resultado = await installPrompt.userChoice;

    setMensagemInstalacao(
      resultado.outcome === 'accepted'
        ? 'Instalação solicitada.'
        : 'Instalação cancelada.'
    );

    setInstallPrompt(null);
  };

  const go = (page, params = {}) =>
    setRoute({ page, params });

  const handleAuth = ({ token, user: u }) => {
    const modoSupabase = API_CONFIG.MODE === 'SUPABASE';

    if (!u || (!modoSupabase && !token)) {
      throw new Error('Não foi possível iniciar a sessão.');
    }

    if (modoSupabase) {
      localStorage.removeItem('token');
    } else {
      localStorage.setItem('token', token);
    }

    localStorage.setItem('user', JSON.stringify(u));

    setAuthMessage('');
    setUser(u);
    setRoute({ page: null, params: {} });
  };

  const handleRegistered = () => {
    setAuthMessage(
      'Cadastro realizado com sucesso! Entre com seu e-mail ou telefone e senha.'
    );
    setAuthView('login');
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');

    setUser(null);
    setAuthMessage('');
    setRoute({ page: null, params: {} });
    setAuthView('login');
  };

  if (!user) {
    return authView === 'login'
      ? (
        <Login
          onAuth={handleAuth}
          goRegister={() => {
            setAuthMessage('');
            setAuthView('cadastro');
          }}
          message={authMessage}
        />
      )
      : (
        <Cadastro
          onAuth={handleAuth}
          onRegistered={handleRegistered}
          goLogin={() => {
            setAuthMessage('');
            setAuthView('login');
          }}
        />
      );
  }

  const menu = menuFor(user);

  const paginasSomenteAdmin = [
    'adminTiposServicos',
    'adminTiposPecas',
  ];

  let page = route.page || menu[0].page;

  if (
    paginasSomenteAdmin.includes(page) &&
    user.role !== 'admin'
  ) {
    page = menu[0].page;
  }

  const Page = PAGES[page];

  if (!Page) {
    return (
      <Layout
        user={user}
        menu={menu}
        page={page}
        go={go}
        onLogout={logout}
      >
        <BotaoInstalar
          installPrompt={installPrompt}
          instalado={instalado}
          mensagem={mensagemInstalacao}
          instalar={instalar}
        />        
        <div>Página não encontrada.</div>
      </Layout>
    );
  }

  return (
    <Layout
      user={user}
      menu={menu}
      page={page}
      go={go}
      onLogout={logout}
    >
      <BotaoInstalar
        installPrompt={installPrompt}
        instalado={instalado}
        mensagem={mensagemInstalacao}
        instalar={instalar}
      />
      <Page
        key={page + JSON.stringify(route.params)}
        user={user}
        go={go}
        params={route.params}
      />
    </Layout>
  );
}
