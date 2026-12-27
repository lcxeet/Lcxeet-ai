
const SUPABASE_URL = "https://buhdxsajyknpxxfthqdg.supabase.co";
const SUPABASE_KEY = "sb_publishable_FBhlBMU_5obD9odgVWg0jw_Ay2pGP9Q";

const $ = (id) => document.getElementById(id);

let supabaseClient = null;
let modoCadastro = false;
let reconhecimento = null;
let gravando = false;
let enviando = false;
let usuarioAtual = null;
let conversaAtual = null;
let historicoMensagens = [];
let salvandoHistorico = false;
let memoriasUsuario = [];
let menuHistoryOpen = false;

let textoAntesGravacao = "";
let cancelamentoVoz = false;

const authScreen = $("authScreen");
const appScreen = $("appScreen");
const authForm = $("authForm");
const authEmail = $("authEmail");
const authPassword = $("authPassword");
const authSubmit = $("authSubmit");
const authMessage = $("authMessage");
const promptInput = $("prompt");
const sendButton = $("send");
const micButton = $("mic");
const cancelRecordingButton = $("cancelRecordingBtn");
const voiceWave = $("voiceWave");
const messages = $("messages");

const sidebar = $("sidebar") || document.querySelector(".sidebar");
const sidebarOverlay = $("sidebarOverlay");
const menuButton = $("menuBtn");
const closeMenuButton = $("closeMenuBtn");

// =========================================
// MENSAGENS E INTERFACE
// =========================================

function mostrarMensagem(texto, tipo = "ai") {
  const div = document.createElement("div");
  div.className = `message ${tipo}`;
  div.textContent = texto;

  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
}

function mostrarTela(usuario) {
  if (usuario) {
    authScreen.hidden = true;
    appScreen.hidden = false;

    $("userEmail").textContent = usuario.email || "Usuário";
  } else {
    authScreen.hidden = false;
    appScreen.hidden = true;
  }
}

function mostrarErroLogin(texto) {
  authMessage.textContent = texto;
  authMessage.style.color = "#ff7777";
}

function inicializarSupabase() {
  if (!window.supabase || !window.supabase.createClient) {
    mostrarErroLogin(
      "Não foi possível carregar o sistema de login. Atualize a página."
    );

    authSubmit.disabled = true;
    return false;
  }

  try {
    supabaseClient = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_KEY
    );

    return true;
  } catch (error) {
    mostrarErroLogin(
      "Erro ao iniciar o sistema de login: " + error.message
    );

    authSubmit.disabled = true;
    return false;
  }
}

// =========================================
// MENU E NAVEGAÇÃO MOBILE
// =========================================

function menuEstaAberto() {
  return sidebar?.classList.contains("open") || false;
}

function abrirMenu() {
  if (!sidebar || window.innerWidth > 800) return;

  sidebar.classList.add("open");
  sidebarOverlay?.classList.add("open");

  document.body.style.overflow = "hidden";

  if (!menuHistoryOpen) {
    window.history.pushState(
      { lcxeetMenu: true },
      "",
      window.location.href
    );

    menuHistoryOpen = true;
  }
}

function fecharMenu(restaurarHistorico = true) {
  if (!sidebar) return;

  sidebar.classList.remove("open");
  sidebarOverlay?.classList.remove("open");

  document.body.style.overflow = "";

  if (restaurarHistorico && menuHistoryOpen) {
    menuHistoryOpen = false;
    window.history.back();
  } else {
    menuHistoryOpen = false;
  }
}

menuButton?.addEventListener("click", () => {
  if (menuEstaAberto()) {
    fecharMenu();
  } else {
    abrirMenu();
  }
});

closeMenuButton?.addEventListener("click", () => {
  fecharMenu();
});

sidebarOverlay?.addEventListener("click", () => {
  fecharMenu();
});

window.addEventListener("popstate", () => {
  if (menuEstaAberto()) {
    fecharMenu(false);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menuEstaAberto()) {
    fecharMenu();
  }
});

window.addEventListener("resize", () => {
  if (window.innerWidth > 800) {
    fecharMenu(false);
  }
});

// =========================================
// MEMÓRIA PERMANENTE
// =========================================

async function carregarMemorias() {
  if (!supabaseClient || !usuarioAtual) {
    memoriasUsuario = [];
    return [];
  }

  try {
    const { data, error } = await supabaseClient
      .from("memoria_usuario")
      .select("id, memoria, categoria, criada_em")
      .eq("usuario_id", usuarioAtual.id)
      .order("criada_em", { ascending: false })
      .limit(50);

    if (error) throw error;

    memoriasUsuario = data || [];

    console.log("Memórias carregadas:", memoriasUsuario.length);

    return memoriasUsuario;
  } catch (error) {
    console.error("Erro ao carregar memórias:", error);
    return [];
  }
}

// =========================================
// NORMALIZAR TEXTO
// =========================================

function normalizarTexto(texto) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

// =========================================
// RECONHECER INFORMAÇÕES IMPORTANTES
// =========================================

function extrairMemoriaAutomatica(texto) {
  const frase = texto.trim().replace(/[.!?]+$/, "");

  if (!frase || frase.length < 5 || frase.length > 300) {
    return null;
  }

  const normalizada = normalizarTexto(frase);

  const bloqueios = [
    /senha/i,
    /password/i,
    /cartao de credito/i,
    /numero do cartao/i,
    /\bcpf\b/i,
    /\brg\b/i,
    /chave pix/i,
    /diagnostico/i,
    /doenca/i,
    /remedio/i
  ];

  if (bloqueios.some((regra) => regra.test(normalizada))) {
    return null;
  }

  const regras = [
    {
      regex: /^(?:meu nome e|me chamo)\s+(.+)$/i,
      categoria: "pessoal",
      montar: (v) => "O nome do usuário é " + v
    },
    {
      regex: /^minha cor favorita e\s+(.+)$/i,
      categoria: "preferencia",
      montar: (v) => "A cor favorita do usuário é " + v
    },
    {
      regex: /^(?:eu gosto de|gosto de)\s+(.+)$/i,
      categoria: "preferencia",
      montar: (v) => "O usuário gosta de " + v
    },
    {
      regex: /^(?:eu nao gosto de|nao gosto de)\s+(.+)$/i,
      categoria: "preferencia",
      montar: (v) => "O usuário não gosta de " + v
    },
    {
      regex: /^meu jogo favorito e\s+(.+)$/i,
      categoria: "preferencia",
      montar: (v) => "O jogo favorito do usuário é " + v
    },
    {
      regex: /^(?:eu jogo|jogo)\s+(.+)$/i,
      categoria: "preferencia",
      montar: (v) => "O usuário joga " + v
    },
    {
      regex: /^(?:eu trabalho como|trabalho como)\s+(.+)$/i,
      categoria: "trabalho",
      montar: (v) => "O usuário trabalha como " + v
    },
    {
      regex: /^(?:eu trabalho em|trabalho em|trabalho na|trabalho no|trabalho numa|trabalho num)\s+(.+)$/i,
      categoria: "trabalho",
      montar: (v) => "O usuário trabalha em " + v
    },
    {
      regex: /^moro em\s+(.+)$/i,
      categoria: "pessoal",
      montar: (v) => "O usuário mora em " + v
    },
    {
      regex: /^sou de\s+(.+)$/i,
      categoria: "pessoal",
      montar: (v) => "O usuário é de " + v
    },
    {
      regex: /^meu objetivo e\s+(.+)$/i,
      categoria: "objetivo",
      montar: (v) => "O objetivo do usuário é " + v
    },
    {
      regex: /^(?:quero|pretendo|planejo)\s+(?:montar|construir|criar|comprar)\s+(.+)$/i,
      categoria: "objetivo",
      montar: (v) => "O usuário quer " + v
    },
    {
      regex: /^(?:quero|pretendo|planejo)\s+aprender\s+(?:a\s+)?(.+)$/i,
      categoria: "objetivo",
      montar: (v) => "O usuário quer aprender " + v
    },
    {
      regex: /^(?:estou montando|estou construindo|estou criando)\s+(.+)$/i,
      categoria: "projeto",
      montar: (v) => "O usuário está desenvolvendo " + v
    },
    {
      regex: /^(?:estou aprendendo|estou estudando)\s+(.+)$/i,
      categoria: "objetivo",
      montar: (v) => "O usuário está aprendendo " + v
    },
    {
      regex: /^(?:costumo jogar|geralmente jogo)\s+(.+)$/i,
      categoria: "preferencia",
      montar: (v) => "O usuário costuma jogar " + v
    },
    {
      regex: /^prefiro\s+(.+)$/i,
      categoria: "preferencia",
      montar: (v) => "O usuário prefere " + v
    }
  ];

  for (const regra of regras) {
    const resultado = frase.match(regra.regex);

    if (resultado && resultado[1]) {
      const valor = resultado[1].trim();

      if (valor.length < 2) return null;

      return {
        memoria: regra.montar(valor),
        categoria: regra.categoria
      };
    }
  }

  if (
    /programacao|programar|programador|programadora/.test(normalizada) &&
    /minha propria ia|minha propria inteligencia artificial|criar.*ia|criar.*inteligencia artificial|desenvolver.*ia|desenvolver.*inteligencia artificial/.test(normalizada)
  ) {
    return {
      memoria: "Está aprendendo programação com o objetivo de desenvolver sua própria inteligência artificial.",
      categoria: "objetivo"
    };
  }

  if (
    /quero aprender|pretendo aprender|estou aprendendo|estou estudando/.test(normalizada) &&
    /aplicativo|aplicativos|app|apps/.test(normalizada)
  ) {
    return {
      memoria: "O usuário tem interesse em aprender a desenvolver aplicativos.",
      categoria: "objetivo"
    };
  }

  return null;
}

function normalizarMemoria(texto) {
  return normalizarTexto(texto)
    .replace(/[.!?]/g, "")
    .trim();
}

// =========================================
// SALVAR MEMÓRIA
// =========================================

async function salvarMemoria(memoria, categoria = "geral") {
  if (!supabaseClient || !usuarioAtual || !memoria) {
    return {
      sucesso: false,
      motivo: "sem_usuario"
    };
  }

  try {
    const memoriaNormalizada = normalizarMemoria(memoria);

    const duplicada = memoriasUsuario.some((item) =>
      normalizarMemoria(item.memoria) === memoriaNormalizada
    );

    if (duplicada) {
      return {
        sucesso: true,
        duplicada: true
      };
    }

    const { data, error } = await supabaseClient
      .from("memoria_usuario")
      .insert({
        usuario_id: usuarioAtual.id,
        memoria,
        categoria
      })
      .select("id, memoria, categoria, criada_em")
      .single();

    if (error) throw error;

    memoriasUsuario.unshift(data);

    console.log("Memória salva:", data);

    return {
      sucesso: true,
      duplicada: false
    };
  } catch (error) {
    console.error("Erro ao salvar memória:", error);

    return {
      sucesso: false,
      motivo: error.message || "Erro desconhecido"
    };
  }
}

// =========================================
// MEMÓRIAS IDENTIFICADAS PELA IA
// =========================================

async function salvarMemoriasInteligentes(sugestoes) {
  if (!Array.isArray(sugestoes) || !usuarioAtual) {
    return;
  }

  const categoriasPermitidas = [
    "pessoal",
    "preferencia",
    "objetivo",
    "trabalho",
    "projeto",
    "geral"
  ];

  const bloqueios = [
    /senha/i,
    /password/i,
    /\bcpf\b/i,
    /\brg\b/i,
    /cartão/i,
    /conta bancária/i,
    /chave pix/i,
    /diagnóstico/i,
    /doença/i,
    /medicamento/i,
    /remédio/i,
    /endereço exato/i
  ];

  for (const item of sugestoes.slice(0, 3)) {
    if (!item || typeof item.memoria !== "string") {
      continue;
    }

    const memoria = item.memoria.trim();

    if (memoria.length < 5 || memoria.length > 300) {
      continue;
    }

    if (bloqueios.some((regra) => regra.test(memoria))) {
      continue;
    }

    const categoria = categoriasPermitidas.includes(item.categoria)
      ? item.categoria
      : "geral";

    const resultado = await salvarMemoria(memoria, categoria);

    if (!resultado.sucesso) {
      console.error(
        "Não foi possível salvar sugestão:",
        resultado.motivo
      );
    }
  }

  await carregarMemorias();
}

// =========================================
// PROCESSAMENTO DE MEMÓRIA
// =========================================

async function processarMemoria(texto) {
  const frase = texto.trim();

  const pedido = /^(?:por favor[, ]*)?(?:(?:quero|gostaria) que\s+(?:você\s+)?)?(?:guarde|lembre|salve|registre|memorize)(?:\s+na memória)?(?:\s+que)?[\s,:-]*/i;

  let memoria = null;
  let categoria = "geral";
  let conteudo = frase;

  if (pedido.test(frase)) {
    conteudo = frase.replace(pedido, "").trim();

    if (!conteudo) {
      return {
        sucesso: false,
        motivo: "texto_vazio"
      };
    }
  }

  const memoriaAutomatica = extrairMemoriaAutomatica(conteudo);

  if (memoriaAutomatica) {
    memoria = memoriaAutomatica.memoria;
    categoria = memoriaAutomatica.categoria;
  } else if (pedido.test(frase)) {
    memoria = conteudo;
    categoria = "geral";
  } else {
    return {
      sucesso: false,
      ignorada: true
    };
  }

  const resultado = await salvarMemoria(memoria, categoria);

  if (!resultado.sucesso) {
    mostrarMensagem(
      "Não consegui salvar essa informação na memória. Motivo: " +
      resultado.motivo,
      "ai"
    );
  }

  return resultado;
}

// =========================================
// HISTÓRICO DE CONVERSAS
// =========================================

function prepararHistorico() {
  const areaHistorico = document.querySelector(".history-section");

  if (!areaHistorico) return;

  if ($("historyList")) return;

  const area = document.createElement("div");
  area.id = "historyArea";
  area.className = "history-area";

  const lista = document.createElement("div");
  lista.id = "historyList";
  lista.className = "history-list";

  area.appendChild(lista);
  areaHistorico.appendChild(area);
}

function renderizarHistorico(lista) {
  prepararHistorico();

  const area = $("historyList");

  if (!area) return;

  area.innerHTML = "";

  if (!lista.length) {
    const vazio = document.createElement("div");
    vazio.textContent = "Nenhuma conversa salva ainda.";
    vazio.style.fontSize = "12px";
    vazio.style.opacity = "0.65";
    vazio.style.padding = "8px";

    area.appendChild(vazio);
    return;
  }

  lista.forEach((conversa) => {
    const botao = document.createElement("button");

    botao.type = "button";
    botao.textContent = conversa.titulo || "Nova conversa";
    botao.title = conversa.titulo || "Nova conversa";

    if (conversa.id === conversaAtual) {
      botao.classList.add("active");
    }

    botao.addEventListener("click", () => {
      abrirConversa(conversa.id);
    });

    area.appendChild(botao);
  });
}

async function carregarHistorico() {
  if (!supabaseClient || !usuarioAtual) return;

  prepararHistorico();

  const { data, error } = await supabaseClient
    .from("conversas")
    .select("id, titulo, mensagens, criada_em, atualizada_em")
    .eq("usuario_id", usuarioAtual.id)
    .order("atualizada_em", { ascending: false });

  if (error) {
    console.error("Erro ao carregar histórico:", error);

    mostrarMensagem(
      "Não consegui carregar o histórico: " + error.message,
      "ai"
    );

    return;
  }

  renderizarHistorico(data || []);
}

async function salvarHistorico() {
  if (!supabaseClient || !usuarioAtual || salvandoHistorico) return;

  salvandoHistorico = true;

  try {
    if (!conversaAtual) {
      const primeiroTexto =
        historicoMensagens.find((m) => m.role === "user")?.content ||
        "Nova conversa";

      const titulo = primeiroTexto.slice(0, 55);

      const { data, error } = await supabaseClient
        .from("conversas")
        .insert({
          usuario_id: usuarioAtual.id,
          titulo,
          mensagens: historicoMensagens
        })
        .select("id")
        .single();

      if (error) throw error;

      conversaAtual = data.id;
    } else {
      const { error } = await supabaseClient
        .from("conversas")
        .update({
          mensagens: historicoMensagens,
          atualizada_em: new Date().toISOString()
        })
        .eq("id", conversaAtual)
        .eq("usuario_id", usuarioAtual.id);

      if (error) throw error;
    }

    await carregarHistorico();

  } catch (error) {
    console.error("Erro ao salvar conversa:", error);

    mostrarMensagem(
      "Não consegui salvar esta conversa: " + error.message,
      "ai"
    );

  } finally {
    salvandoHistorico = false;
  }
}

async function abrirConversa(id) {
  if (!supabaseClient || !usuarioAtual) return;

  const { data, error } = await supabaseClient
    .from("conversas")
    .select("id, titulo, mensagens")
    .eq("id", id)
    .eq("usuario_id", usuarioAtual.id)
    .single();

  if (error) {
    mostrarMensagem(
      "Erro ao abrir conversa: " + error.message,
      "ai"
    );

    return;
  }

  conversaAtual = data.id;

  historicoMensagens = Array.isArray(data.mensagens)
    ? data.mensagens
    : [];

  messages.innerHTML = "";

  historicoMensagens.forEach((mensagem) => {
    mostrarMensagem(
      mensagem.content,
      mensagem.role === "user" ? "user" : "ai"
    );
  });

  $("title").textContent = data.titulo || "Conversa anterior";
  $("description").textContent = "Continuando uma conversa anterior.";

  await carregarHistorico();

  if (window.innerWidth <= 800) {
    fecharMenu();
  }
}

// =========================================
// LOGIN E CADASTRO
// =========================================

$("loginTab").addEventListener("click", () => {
  modoCadastro = false;

  $("loginTab").classList.add("active");
  $("registerTab").classList.remove("active");

  authSubmit.textContent = "Entrar na plataforma";
  authPassword.autocomplete = "current-password";
  authMessage.textContent = "";
});

$("registerTab").addEventListener("click", () => {
  modoCadastro = true;

  $("registerTab").classList.add("active");
  $("loginTab").classList.remove("active");

  authSubmit.textContent = "Criar minha conta";
  authPassword.autocomplete = "new-password";
  authMessage.textContent = "";
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  event.stopPropagation();

  if (!supabaseClient) {
    mostrarErroLogin(
      "Sistema de login não inicializado. Atualize a página."
    );

    return;
  }

  const email = authEmail.value.trim();
  const password = authPassword.value;

  if (!email || !password) {
    mostrarErroLogin("Preencha o e-mail e a senha.");
    return;
  }

  authSubmit.disabled = true;

  authMessage.style.color = "#a78bfa";
  authMessage.textContent = "Conectando à sua conta...";

  try {
    let resultado;

    if (modoCadastro) {
      resultado = await supabaseClient.auth.signUp({
        email,
        password
      });
    } else {
      resultado = await supabaseClient.auth.signInWithPassword({
        email,
        password
      });
    }

    if (resultado.error) throw resultado.error;

    if (modoCadastro && !resultado.data.session) {
      authMessage.textContent =
        "Conta criada! Verifique seu e-mail para confirmar o cadastro.";

      return;
    }

    if (resultado.data.session) {
      usuarioAtual = resultado.data.user;

      mostrarTela(usuarioAtual);

      authMessage.textContent = "";
      authPassword.value = "";

      await carregarHistorico();
      await carregarMemorias();

    } else {
      mostrarErroLogin(
        "Não foi possível iniciar a sessão. Verifique seu e-mail."
      );
    }

  } catch (error) {
    mostrarErroLogin(
      error.message || "Não foi possível entrar. Tente novamente."
    );

  } finally {
    authSubmit.disabled = false;
  }
});

// =========================================
// SAIR DA CONTA
// =========================================

$("logoutBtn").addEventListener("click", async () => {
  if (!supabaseClient) return;

  const botao = $("logoutBtn");
  botao.disabled = true;

  try {
    cancelarGravacao();

    const { error } = await supabaseClient.auth.signOut();

    if (error) throw error;

    usuarioAtual = null;
    conversaAtual = null;
    historicoMensagens = [];
    memoriasUsuario = [];

    messages.innerHTML = "";

    fecharMenu(false);
    mostrarTela(null);

  } catch (error) {
    mostrarMensagem(
      "Erro ao sair: " + error.message,
      "ai"
    );

  } finally {
    botao.disabled = false;
  }
});

// =========================================
// ACOMPANHAR SESSÃO
// =========================================

async function iniciar() {
  if (!inicializarSupabase()) return;

  prepararHistorico();

  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (session && session.user) {
      usuarioAtual = session.user;
      mostrarTela(session.user);

      if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
        setTimeout(async () => {
          await carregarHistorico();
          await carregarMemorias();
        }, 0);
      }

    } else if (event === "SIGNED_OUT") {
      usuarioAtual = null;
      conversaAtual = null;
      historicoMensagens = [];
      memoriasUsuario = [];

      messages.innerHTML = "";

      mostrarTela(null);
    }
  });

  try {
    const { data, error } = await supabaseClient.auth.getSession();

    if (error) throw error;

    usuarioAtual = data.session?.user || null;

    mostrarTela(usuarioAtual);

    if (usuarioAtual) {
      await carregarHistorico();
      await carregarMemorias();
    }

  } catch (error) {
    mostrarTela(null);

    mostrarErroLogin(
      "Erro ao verificar sua sessão: " + error.message
    );
  }
}

// =========================================
// CONVERSA COM A INTELIGÊNCIA ARTIFICIAL
// =========================================

async function enviarMensagem() {
  const texto = promptInput.value.trim();

  if (!texto || enviando) return;

  if (gravando) {
    pararGravacao();
  }

  enviando = true;
  sendButton.disabled = true;

  mostrarMensagem(texto, "user");

  promptInput.value = "";

  historicoMensagens.push({
    role: "user",
    content: texto
  });

  const carregando = document.createElement("div");

  carregando.className = "message ai";
  carregando.textContent = "LCXEET AI está pensando...";

  messages.appendChild(carregando);

  try {
    const resultadoMemoria = await processarMemoria(texto);

    await carregarMemorias();

    const resposta = await fetch("/api/chat", {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        message: texto,
        history: historicoMensagens,
        memories: memoriasUsuario,

        memorySaveStatus: resultadoMemoria.sucesso
          ? (resultadoMemoria.duplicada ? "already_saved" : "saved")
          : (resultadoMemoria.motivo || "not_saved")
      })
    });

    const dados = await resposta.json();

    if (!resposta.ok) {
      throw new Error(dados.error || "Erro ao consultar a IA.");
    }

    if (Array.isArray(dados.memorySuggestions)) {
      console.log(
        "Sugestões de memória recebidas:",
        dados.memorySuggestions
      );

      await salvarMemoriasInteligentes(dados.memorySuggestions);

    } else {
      console.warn("O servidor não enviou sugestões de memória.");
    }

    carregando.remove();

    const respostaTexto =
      dados.reply || "Não consegui gerar uma resposta.";

    mostrarMensagem(respostaTexto, "ai");

    historicoMensagens.push({
      role: "assistant",
      content: respostaTexto
    });

    await salvarHistorico();

  } catch (error) {
    carregando.remove();

    console.error("Erro ao enviar mensagem:", error);

    mostrarMensagem(
      "Erro: " + (error.message || "Não foi possível conectar."),
      "ai"
    );

  } finally {
    enviando = false;
    sendButton.disabled = false;

    promptInput.focus();
  }
}

sendButton.addEventListener("click", enviarMensagem);

promptInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    enviarMensagem();
  }
});

// =========================================
// MICROFONE E RECONHECIMENTO DE VOZ
// =========================================

function atualizarInterfaceVoz(ativo) {
  gravando = ativo;

  if (micButton) {
    micButton.textContent = ativo ? "🔴" : "🎙️";
    micButton.title = ativo
      ? "Parar de ouvir"
      : "Falar com a LCXEET AI";

    micButton.setAttribute(
      "aria-label",
      ativo ? "Parar reconhecimento de voz" : "Iniciar reconhecimento de voz"
    );

    micButton.classList.toggle("recording", ativo);
  }

  if (voiceWave) {
    voiceWave.hidden = !ativo;
  }

  if (cancelRecordingButton) {
    cancelRecordingButton.hidden = !ativo;
  }
}

function pararGravacao() {
  if (!reconhecimento || !gravando) return;

  cancelamentoVoz = false;

  try {
    reconhecimento.stop();
  } catch (error) {
    console.warn("Não foi possível parar o reconhecimento:", error);
    atualizarInterfaceVoz(false);
  }
}

function cancelarGravacao() {
  if (!reconhecimento || !gravando) return;

  cancelamentoVoz = true;

  // Restaura exatamente o texto que existia antes de falar.
  promptInput.value = textoAntesGravacao;

  try {
    reconhecimento.abort();
  } catch (error) {
    console.warn("Erro ao cancelar reconhecimento:", error);
  }

  atualizarInterfaceVoz(false);
}

const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRecognition) {
  reconhecimento = new SpeechRecognition();

  reconhecimento.lang = "pt-BR";
  reconhecimento.continuous = false;
  reconhecimento.interimResults = true;

  reconhecimento.onstart = () => {
    atualizarInterfaceVoz(true);
  };

  reconhecimento.onresult = (event) => {
    let textoFinal = "";

    for (let i = 0; i < event.results.length; i++) {
      const texto = event.results[i][0].transcript;

      if (event.results[i].isFinal) {
        textoFinal += texto;
      }
    }

    if (!cancelamentoVoz && textoFinal) {
      promptInput.value = (
        textoAntesGravacao + " " + textoFinal
      ).trim();
    }
  };

  reconhecimento.onerror = (event) => {
    const erros = {
      "not-allowed": "Permita o acesso ao microfone no navegador.",
      "no-speech": "Não detectei sua voz. Tente novamente.",
      "network": "Erro de conexão durante o reconhecimento de voz.",
      "audio-capture": "Não consegui acessar o microfone."
    };

    if (
      event.error !== "aborted" &&
      !cancelamentoVoz
    ) {
      mostrarMensagem(
        erros[event.error] || "Erro no reconhecimento de voz.",
        "ai"
      );
    }
  };

  reconhecimento.onend = () => {
    atualizarInterfaceVoz(false);

    if (cancelamentoVoz) {
      promptInput.value = textoAntesGravacao;
    }

    cancelamentoVoz = false;
  };

  micButton.addEventListener("click", () => {
    if (gravando) {
      pararGravacao();
      return;
    }

    textoAntesGravacao = promptInput.value.trim();
    cancelamentoVoz = false;

    try {
      reconhecimento.start();

    } catch (error) {
      console.error("Erro ao iniciar microfone:", error);

      mostrarMensagem(
        "Não foi possível iniciar o microfone. Tente novamente.",
        "ai"
      );
    }
  });

  cancelRecordingButton?.addEventListener("click", () => {
    cancelarGravacao();
  });

} else {
  micButton.addEventListener("click", () => {
    mostrarMensagem(
      "Seu navegador não oferece reconhecimento de voz. Tente usar o Google Chrome atualizado.",
      "ai"
    );
  });
}

// =========================================
// ABAS DA PLATAFORMA
// =========================================

const abas = {
  chat: {
    title: "Como posso ajudar?",
    description: "Converse com a LCXEET AI."
  },

  image: {
    title: "Criar imagens",
    description: "A ferramenta de geração de imagens será integrada aqui."
  },

  video: {
    title: "Criar vídeos",
    description: "A ferramenta de geração de vídeos será integrada aqui."
  },

  files: {
    title: "Analisar arquivos",
    description: "A ferramenta de análise de arquivos será integrada aqui."
  }
};

document.querySelectorAll("[data-tab]").forEach((botao) => {
  botao.addEventListener("click", () => {
    const aba = botao.dataset.tab;

    if (!abas[aba]) return;

    document.querySelectorAll(".tab[data-tab]").forEach((item) => {
      item.classList.toggle("active", item === botao);
    });

    $("title").textContent = abas[aba].title;
    $("description").textContent = abas[aba].description;

    if (aba !== "chat") {
      mostrarMensagem(
        "Esta ferramenta ainda está em desenvolvimento.",
        "ai"
      );
    }

    if (window.innerWidth <= 800) {
      fecharMenu();
    }
  });
});

// =========================================
// NOVA CONVERSA
// =========================================

$("newChat").addEventListener("click", async () => {
  if (gravando) {
    cancelarGravacao();
  }

  conversaAtual = null;
  historicoMensagens = [];

  messages.innerHTML = "";
  promptInput.value = "";

  $("title").textContent = "Como posso ajudar?";
  $("description").textContent = "Converse com a LCXEET AI.";

  document.querySelectorAll(".tab[data-tab]").forEach((item) => {
    item.classList.toggle(
      "active",
      item.dataset.tab === "chat"
    );
  });

  await carregarHistorico();

  if (window.innerWidth <= 800) {
    fecharMenu();
  }

  promptInput.focus();
});

// =========================================
// INICIAR PLATAFORMA
// =========================================

atualizarInterfaceVoz(false);
iniciar();
