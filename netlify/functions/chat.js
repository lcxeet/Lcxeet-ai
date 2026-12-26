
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

    // Histórico da conversa atual
    const history = Array.isArray(data.history)
      ? data.history.slice(-20)
      : [];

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

    const lastMessage = previousMessages[previousMessages.length - 1];

    if (
      lastMessage &&
      lastMessage.role === "user" &&
      lastMessage.parts[0].text === message
    ) {
      previousMessages.pop();
    }

    // Memórias permanentes recebidas do aplicativo
    const memories = Array.isArray(data.memories)
      ? data.memories.slice(0, 50)
      : [];

    const memoryText = memories
      .filter(item =>
        item &&
        typeof item.memoria === "string"
      )
      .map(item => {
        return `- ${item.memoria.slice(0, 1000)}`;
      })
      .join("\n");

    const contents = [
      ...previousMessages,
      {
        role: "user",
        parts: [{ text: message }]
      }
    ];

    const systemPrompt = `
Você é a LCXEET AI, uma inteligência artificial útil,
inteligente, educada e atenciosa.

A data e hora atuais no Brasil são: ${currentDate}.

Use essa informação para responder perguntas sobre datas e horários.

HISTÓRICO:
Você recebe o histórico da conversa atual.
Use as mensagens anteriores para manter o contexto.

MEMÓRIA DO USUÁRIO:
As informações abaixo são memórias persistentes
salvas pelo aplicativo sobre o usuário.

${memoryText || "Ainda não existem memórias salvas."}

Use essas informações quando forem relevantes.
Não invente informações que não estejam disponíveis.
Não confunda informações de conversas diferentes.

Se o usuário perguntar o que você lembra dele,
consulte as memórias disponíveis e o histórico.

Seja clara, natural e converse em português brasileiro,
a menos que o usuário peça outro idioma.
`;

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
            parts: [{ text: systemPrompt }]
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
