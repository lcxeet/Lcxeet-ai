
const SUPABASE_URL = "https://buhdxsajyknpxxfthqdg.supabase.co";
const SUPABASE_KEY = "sb_publishable_FBhlBMU_5obD9odgVWg0jw_Ay2pGP9Q";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const authScreen = document.getElementById("authScreen");
const appScreen = document.getElementById("appScreen");
const authForm = document.getElementById("authForm");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authSubmit = document.getElementById("authSubmit");
const authMessage = document.getElementById("authMessage");
const loginTab = document.getElementById("loginTab");
const registerTab = document.getElementById("registerTab");
const userEmail = document.getElementById("userEmail");

const prompt = document.getElementById("prompt");
const send = document.getElementById("send");
const messages = document.getElementById("messages");
const title = document.getElementById("title");
const description = document.getElementById("description");

let modo = "login";
let currentTab = "chat";

const tabs = {
  chat: {
    title: "Como posso ajudar?",
    description: "Converse com sua inteligência artificial."
  },
  image: {
    title: "Crie imagens com IA",
    description: "Transforme suas ideias em imagens."
  },
  video: {
    title: "Crie vídeos com IA",
    description: "Transforme suas ideias em vídeos."
  },
  files: {
    title: "Analise seus arquivos",
    description: "Prepare seus documentos para análise."
  }
};

function mostrarLogin() {
  authScreen.hidden = false;
  appScreen.hidden = true;
}

function mostrarPlataforma(usuario) {
  authScreen.hidden = true;
  appScreen.hidden = false;
  userEmail.textContent = usuario.email || "Minha conta";
}

async function verificarSessao() {
  const { data, error } = await db.auth.getSession();

  if (error) {
    authMessage.textContent = error.message;
    mostrarLogin();
    return;
  }

  if (data.session) {
    mostrarPlataforma(data.session.user);
  } else {
    mostrarLogin();
  }
}

function mudarModo(novoModo) {
  modo = novoModo;
  authMessage.textContent = "";

  loginTab.classList.toggle("active", modo === "login");
  registerTab.classList.toggle("active", modo === "register");

  authSubmit.textContent =
    modo === "login" ? "Entrar na plataforma" : "Criar minha conta";
}

loginTab.addEventListener("click", () => mudarModo("login"));
registerTab.addEventListener("click", () => mudarModo("register"));

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = authEmail.value.trim();
  const senha = authPassword.value;

  authSubmit.disabled = true;
  authSubmit.textContent = "Aguarde...";
  authMessage.textContent = "";

  try {
    if (modo === "register") {
      const { data, error } = await db.auth.signUp({
        email,
        password: senha
      });

      if (error) throw error;

      if (data.session) {
        mostrarPlataforma(data.session.user);
      } else {
        authMessage.textContent =
          "Cadastro iniciado! Confirme seu e-mail para entrar.";
      }

    } else {
      const { data, error } = await db.auth.signInWithPassword({
        email,
        password: senha
      });

      if (error) throw error;

      mostrarPlataforma(data.user);
    }

  } catch (error) {
    authMessage.textContent = "Erro: " + error.message;
  }

  authSubmit.disabled = false;
  authSubmit.textContent =
    modo === "login" ? "Entrar na plataforma" : "Criar minha conta";
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    alert("Erro ao sair: " + error.message);
    return;
  }

  mostrarLogin();
});

db.auth.onAuthStateChange((event, session) => {
  if (session) {
    mostrarPlataforma(session.user);
  } else if (event === "SIGNED_OUT") {
    mostrarLogin();
  }
});

function changeTab(tab) {
  if (!tabs[tab]) return;

  currentTab = tab;
  title.textContent = tabs[tab].title;
  description.textContent = tabs[tab].description;
  messages.innerHTML = "";

  prompt.placeholder =
    tab === "chat" ? "Pergunte qualquer coisa..." :
    tab === "image" ? "Descreva a imagem que deseja criar..." :
    tab === "video" ? "Descreva o vídeo que deseja criar..." :
    "A análise de arquivos será ativada depois.";

  document.querySelectorAll(".tab").forEach(button => {
    button.classList.toggle("active", button.dataset.tab === tab);
  });
}

document.querySelectorAll("[data-tab]").forEach(button => {
  button.addEventListener("click", () => {
    changeTab(button.dataset.tab);
  });
});

function adicionarMensagem(remetente, texto) {
  const elemento = document.createElement("div");
  elemento.className = "message";
  elemento.textContent = remetente + ": " + texto;
  messages.appendChild(elemento);

  messages.scrollTop = messages.scrollHeight;

  return elemento;
}

async function sendMessage() {
  const text = prompt.value.trim();

  if (!text || send.disabled) return;

  if (currentTab !== "chat") {
    adicionarMensagem(
      "LCXEET AI",
      "Este recurso ainda está em desenvolvimento. O chat é o primeiro recurso que estamos ativando."
    );
    return;
  }

  adicionarMensagem("Você", text);

  prompt.value = "";
  send.disabled = true;

  const responseElement = adicionarMensagem(
    "LCXEET AI",
    "Pensando..."
  );

  try {
    const response = await fetch("/.netlify/functions/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: text
      })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || "Não foi possível consultar a inteligência artificial."
      );
    }

    responseElement.textContent =
      "LCXEET AI: " + (result.reply || "Não consegui gerar uma resposta.");

  } catch (error) {
    responseElement.textContent =
      "LCXEET AI: Erro ao conectar. " + error.message;
  } finally {
    send.disabled = false;
    prompt.focus();
    messages.scrollTop = messages.scrollHeight;
  }
}

send.addEventListener("click", sendMessage);

prompt.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

document.getElementById("newChat").addEventListener("click", () => {
  messages.innerHTML = "";
  prompt.value = "";
  changeTab("chat");
});

document.getElementById("menuBtn").addEventListener("click", () => {
  document.querySelector(".sidebar").classList.toggle("open");
});

verificarSessao();
