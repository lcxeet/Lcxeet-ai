

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const apiKey = env.GEMINI_API_KEY;

    if (!apiKey) {
      return resposta({
        error: "A chave GEMINI_API_KEY não está configurada no Cloudflare."
      }, 500);
    }

    const data = await request.json();

    const message = String(data.message || "").trim();
    const history = Array.isArray(data.history) ? data.history : [];
    const memories = Array.isArray(data.memories) ? data.memories : [];
    const memorySaveStatus = data.memorySaveStatus || "";

    if (!message) {
      return resposta({ error: "Digite uma mensagem." }, 400);
    }

    const agora = new Date().toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo"
    });

    const historico = history
      .slice(-20)
      .map(item => {
        const role =
          item.role === "assistant" || item.role === "model"
            ? "model"
            : "user";

        const content = String(
          item.content || item.text || ""
        ).slice(0, 8000);

        return {
          role,
          parts: [{ text: content }]
        };
      })
      .filter(item => item.parts[0].text.trim());

    if (
      historico.length > 0 &&
      historico[historico.length - 1].role === "user" &&
      historico[historico.length - 1].parts[0].text.trim() === message
    ) {
      historico.pop();
    }

    const memoriasTexto = memories
      .slice(0, 50)
      .map(item => {
        if (typeof item === "string") return item;
        return item.memoria || item.text || "";
      })
      .filter(Boolean)
      .map(item => String(item).slice(0, 1000))
      .join("\n");

    let memoryStatusText = "";

    if (memorySaveStatus === "saved") {
      memoryStatusText = "A memória foi salva no banco de dados.";
    } else if (memorySaveStatus === "already_saved") {
      memoryStatusText = "Essa memória já estava salva.";
    } else if (memorySaveStatus === "not_saved") {
      memoryStatusText = "A tentativa de salvar a memória não foi concluída.";
    }

    const systemPrompt = `
Você é a LCXEET AI, também chamada de Yai.

Sua função é conversar, ajudar, ensinar e acompanhar o usuário.

REGRAS:
- Responda sempre em português brasileiro.
- Seja natural, inteligente, educada e amigável.
- Explique assuntos técnicos de maneira simples.
- Considere o histórico da conversa.
- Não invente informações sobre o usuário.
- Não diga que salvou uma memória se ela não foi confirmada pelo aplicativo.
- Quando o usuário pedir código, entregue o arquivo completo quando possível.
- Não confunda informações lembradas com informações que ainda não foram confirmadas.

DATA E HORÁRIO:
${agora}

MEMÓRIAS DO USUÁRIO:
${memoriasTexto || "Ainda não existem memórias disponíveis."}

STATUS DA ÚLTIMA TENTATIVA DE MEMÓRIA:
${memoryStatusText || "Nenhum status informado."}

Você está ajudando o usuário a desenvolver a própria inteligência artificial, chamada LCXEET AI.
`;

    const contents = [
      ...historico,
      {
        role: "user",
        parts: [{ text: message }]
      }
    ];

    const geminiResponse = await fetch(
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
          contents,
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 4096
          }
        })
      }
    );

    const result = await geminiResponse.json();

    if (!geminiResponse.ok) {
      return resposta({
        error: result.error?.message || "Erro ao comunicar com o Gemini."
      }, geminiResponse.status);
    }

    const reply = result.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      return resposta({
        error: "A inteligência artificial não retornou uma resposta."
      }, 500);
    }

    let memorySuggestions = [];

    try {
      const memoryPrompt = `
Analise a mensagem mais recente do usuário e identifique informações pessoais
duradouras que possam ser úteis em conversas futuras.

Mensagem:
${message}

Memórias que já existem:
${memoriasTexto || "Nenhuma"}

Retorne somente um JSON neste formato:
{
  "memories": [
    {
      "memoria": "informação curta e objetiva",
      "categoria": "pessoal"
    }
  ]
}

Categorias permitidas:
pessoal, preferencia, objetivo, trabalho, projeto, geral.

REGRAS:
- Retorne no máximo 3 memórias.
- Não repita informações que já existem.
- Não salve perguntas, assuntos passageiros ou informações temporárias.
- Não salve senhas, CPF, RG, dados bancários ou informações altamente sensíveis.
- Não invente informações.
- Se não houver informação duradoura, retorne uma lista vazia.
`;

      const memoryResponse = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text: memoryPrompt }]
              }
            ],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json"
            }
          })
        }
      );

      if (memoryResponse.ok) {
        const memoryResult = await memoryResponse.json();

        const memoryText = memoryResult.candidates?.[0]?.content?.parts
          ?.map(part => part.text || "")
          .join("");

        if (memoryText) {
          const parsed = JSON.parse(memoryText);

          memorySuggestions = Array.isArray(parsed.memories)
            ? parsed.memories.slice(0, 3)
            : [];
        }
      }
    } catch (memoryError) {
      memorySuggestions = [];
    }

    return resposta({
      reply,
      memorySuggestions
    }, 200);

  } catch (error) {
    return resposta({
      error: error.message || "Erro interno no servidor."
    }, 500);
  }
}

function resposta(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}
