
const SUPABASE_URL = "https://buhdxsajyknpxxfthqdg.supabase.co";

const SUPABASE_KEY = "sb_publishable_FBhlBMU_5obD9odgVWg0jw_Ay2pGP9Q";

const supabase = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

const $ = (id) => document.getElementById(id);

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

  const email = authEmail.value.trim();
  const password = authPassword.value;

  authSubmit.disabled = true;
  authMessage.textContent = "Aguarde...";

  try {
    let resultado;

    if (modoCadastro) {
      resultado = await supabase.auth.signUp({
        email,
        password
      });
    } else {
      resultado = await supabase.auth.signInWithPassword({
        email,
        password
      });
    }

    if (resultado.error) throw resultado.error;

    if (modoCadastro && !resultado.data.session) {
      authMessage.textContent =
        "Conta criada! Verifique seu e-mail para confirmar o cadastro.";
    } else {
      mostrarTela(resultado.data.user);
      authMessage.textContent = "";
    }

  } catch (error) {
    authMessage.textContent = error.message || "Não foi possível entrar.";
  } finally {
    authSubmit.disabled = false;
  }
});

$("logoutBtn").addEventListener("click", async () => {
  await supabase.auth.signOut();
  mostrarTela(null);
});

supabase.auth.onAuthStateChange((event, session) => {
  mostrarTela(session?.user || null);
});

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

// RECONHECIMENTO DE VOZ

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

$("newChat").addEventListener("click", () => {
  messages.innerHTML = "";
  promptInput.value = "";
  $("title").textContent = "Como posso ajudar?";
  $("description").textContent = "Converse com a LCXEET AI.";
});

$("menuBtn").addEventListener("click", () => {
  document.querySelector(".sidebar").classList.toggle("open");
});

// INICIALIZAÇÃO

async function iniciar() {
  const { data, error } = await supabase.auth.getSession();

  if (error) {
    mostrarTela(null);
    return;
  }

  mostrarTela(data.session?.user || null);
}

iniciar();
