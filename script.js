
const SUPABASE_URL = "https://buhdxsajyknpxxfthqdg.supabase.co";
const SUPABASE_KEY = "sb_publishable_FBhlBMU_5obD9odgVWg0jw_Ay2pGP9Q";

const $ = (id) => document.getElementById(id);

let supabaseClient = null;
let modoCadastro = false;
let reconhecimento = null;
let gravando = false;
let enviando = false;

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
const messages = $("messages");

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
      "Não foi possível carregar o sistema de login. Atualize a página e tente novamente."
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
    mostrarErroLogin("Erro ao iniciar o sistema de login: " + error.message);
    authSubmit.disabled = true;
    return false;
  }
}

// ABAS DE LOGIN E CADASTRO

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

// LOGIN E CADASTRO

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  event.stopPropagation();

  if (!supabaseClient) {
    mostrarErroLogin("Sistema de login não inicializado. Atualize a página.");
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
        email: email,
        password: password
      });
    } else {
      resultado = await supabaseClient.auth.signInWithPassword({
        email: email,
        password: password
      });
    }

    if (resultado.error) {
      throw resultado.error;
    }

    if (modoCadastro && !resultado.data.session) {
      authMessage.style.color = "#a78bfa";
      authMessage.textContent =
        "Conta criada! Verifique seu e-mail para confirmar o cadastro.";
      return;
    }

    if (resultado.data.session) {
      mostrarTela(resultado.data.user);
      authMessage.textContent = "";
      authPassword.value = "";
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

// SAIR DA CONTA

$("logoutBtn").addEventListener("click", async () => {
  if (!supabaseClient) return;

  const botao = $("logoutBtn");
  botao.disabled = true;

  try {
    const { error } = await supabaseClient.auth.signOut();

    if (error) throw error;

    mostrarTela(null);
  } catch (error) {
    mostrarMensagem("Erro ao sair: " + error.message, "ai");
  } finally {
    botao.disabled = false;
  }
});

// ACOMPANHAR SESSÃO

async function iniciar() {
  if (!inicializarSupabase()) return;

  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (session && session.user) {
      mostrarTela(session.user);
    } else if (event === "SIGNED_OUT") {
      mostrarTela(null);
    }
  });

  try {
    const { data, error } = await supabaseClient.auth.getSession();

    if (error) throw error;

    mostrarTela(data.session?.user || null);

  } catch (error) {
    mostrarTela(null);
    mostrarErroLogin(
      "Erro ao verificar sua sessão: " + error.message
    );
  }
}

// CONVERSA COM A INTELIGÊNCIA ARTIFICIAL

async function enviarMensagem() {
  const texto = promptInput.value.trim();

  if (!texto || enviando) return;

  enviando = true;
  sendButton.disabled = true;

  mostrarMensagem(texto, "user");
  promptInput.value = "";

  const carregando = document.createElement("div");
  carregando.className = "message ai";
  carregando.textContent = "LCXEET AI está pensando...";
  messages.appendChild(carregando);

  try {
    const resposta = await fetch("/.netlify/functions/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: texto
      })
    });

    const dados = await resposta.json();

    carregando.remove();

    if (!resposta.ok) {
      throw new Error(dados.error || "Erro ao consultar a IA.");
    }

    mostrarMensagem(
      dados.reply || "Não consegui gerar uma resposta.",
      "ai"
    );

  } catch (error) {
    carregando.remove();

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

// MICROFONE

const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRecognition) {
  reconhecimento = new SpeechRecognition();

  reconhecimento.lang = "pt-BR";
  reconhecimento.continuous = false;
  reconhecimento.interimResults = true;

  reconhecimento.onstart = () => {
    gravando = true;
    micButton.textContent = "🔴";
    micButton.title = "Ouvindo... toque para parar";
    micButton.classList.add("recording");
  };

  reconhecimento.onresult = (event) => {
    let textoFinal = "";
    let textoParcial = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const texto = event.results[i][0].transcript;

      if (event.results[i].isFinal) {
        textoFinal += texto;
      } else {
        textoParcial += texto;
      }
    }

    if (textoFinal) {
      promptInput.value =
        (promptInput.value + " " + textoFinal).trim();
    }

    if (textoParcial) {
      micButton.title = "Ouvindo: " + textoParcial;
    }
  };

  reconhecimento.onerror = (event) => {
    const erros = {
      "not-allowed": "Permita o acesso ao microfone no navegador.",
      "no-speech": "Não detectei sua voz. Tente novamente.",
      "network": "Erro de conexão durante o reconhecimento de voz.",
      "audio-capture": "Não consegui acessar o microfone."
    };

    if (event.error !== "aborted") {
      mostrarMensagem(
        erros[event.error] || "Erro no reconhecimento de voz.",
        "ai"
      );
    }
  };

  reconhecimento.onend = () => {
    gravando = false;
    micButton.textContent = "🎙️";
    micButton.title = "Falar com a LCXEET AI";
    micButton.classList.remove("recording");
  };

  micButton.addEventListener("click", () => {
    if (gravando) {
      reconhecimento.stop();
    } else {
      try {
        reconhecimento.start();
      } catch (error) {
        mostrarMensagem(
          "Não foi possível iniciar o microfone. Tente novamente.",
          "ai"
        );
      }
    }
  });

} else {
  micButton.addEventListener("click", () => {
    mostrarMensagem(
      "Seu navegador não oferece reconhecimento de voz. Tente usar o Google Chrome atualizado.",
      "ai"
    );
  });
}

// ABAS DA PLATAFORMA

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

    document.querySelectorAll(".tab").forEach((item) => {
      item.classList.toggle("active", item.dataset.tab === aba);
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
      document.querySelector(".sidebar").classList.remove("open");
    }
  });
});

// NOVA CONVERSA

$("newChat").addEventListener("click", () => {
  messages.innerHTML = "";
  promptInput.value = "";

  $("title").textContent = "Como posso ajudar?";
  $("description").textContent = "Converse com a LCXEET AI.";
});

// MENU

$("menuBtn").addEventListener("click", () => {
  document.querySelector(".sidebar").classList.toggle("open");
});

// INICIAR PLATAFORMA

iniciar();
