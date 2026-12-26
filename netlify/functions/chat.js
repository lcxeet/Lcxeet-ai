
exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: JSON.stringify({
        error: "Método não permitido."
      })
    };
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error("Chave do Gemini não encontrada no servidor.");
    }

    const data = JSON.parse(event.body || "{}");
    const message = data.message;

    if (!message || typeof message !== "string") {
      return {
        statusCode: 400,
        body: JSON.stringify({
          error: "Digite uma mensagem."
        })
      };
    }

    const currentDate = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      dateStyle: "full",
      timeStyle: "short"
    }).format(new Date());

    // Recebe as mensagens anteriores enviadas pelo aplicativo
    const history = Array.isArray(data.history)
      ? data.history.slice(-20)
      : [];

    // Converte o histórico para o formato do Gemini
    const previousMessages = history
      .filter(item =>
        item &&
        typeof item.content === "string" &&
        ["user", "assistant", "model"].includes(item.role)
      )
      .map(item => ({
        role: item.role === "assistant" ? "model" : item.role,
        parts: [{
          text: item.content.slice(0, 8000)
        }]
      }));

    // Evita enviar a mensagem atual duas vezes
    const lastMessage = previousMessages[previousMessages.length - 1];

    if (
      lastMessage &&
      lastMessage.role === "user" &&
      lastMessage.parts[0].text === message
    ) {
      previousMessages.pop();
    }

    const contents = [
      ...previousMessages,
      {
        role: "user",
        parts: [{ text: message }]
      }
    ];

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `Você é a LCXEET AI, uma inteligência artificial útil, inteligente, educada e atenciosa.

A data e hora atuais no Brasil são: ${currentDate}.

Use essa informação para responder corretamente perguntas sobre datas e horários.

Você recebe o histórico de mensagens da conversa atual.
Use as mensagens anteriores para manter o contexto, lembrar o que o usuário acabou de contar e dar continuidade natural ao diálogo.

Não afirme que não consegue considerar conversas anteriores quando elas estiverem presentes no contexto recebido.

Se não tiver uma informação no histórico, não invente.

Seja clara, natural e converse em português brasileiro, a menos que o usuário peça outro idioma.`
            }]
          },
          contents: contents
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error?.message || "Erro ao consultar o Gemini."
      );
    }

    const reply =
      result.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("") || "Não consegui gerar uma resposta.";

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ reply })
    };

  } catch (error) {
    return {
      statusCode: 500,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        error: error.message || "Erro interno."
      })
    };
  }
};
