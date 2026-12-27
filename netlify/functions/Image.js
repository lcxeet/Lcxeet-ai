
export async function onRequestPost({ request, env }) {
  try {
    if (!env.AI) {
      return resposta({
        error: "Workers AI não está conectado. Verifique a associação AI no Cloudflare."
      }, 500);
    }

    const data = await request.json();
    const prompt = String(data.prompt || "").trim();

    if (!prompt) {
      return resposta({
        error: "Digite uma descrição para criar a imagem."
      }, 400);
    }

    if (prompt.length > 2048) {
      return resposta({
        error: "A descrição ultrapassou 2048 caracteres."
      }, 400);
    }

    const resultado = await env.AI.run(
      "@cf/black-forest-labs/flux-1-schnell",
      {
        prompt: prompt,
        steps: 4
      }
    );

    if (!resultado || !resultado.image) {
      return resposta({
        error: "O Cloudflare não retornou a imagem."
      }, 500);
    }

    return resposta({
      success: true,
      dataURI: "data:image/jpeg;base64," + resultado.image
    });

  } catch (erro) {
    return resposta({
      error: erro.message || "Erro interno ao gerar imagem."
    }, 500);
  }
}

export async function onRequestGet() {
  return resposta({
    message: "Servidor de imagens LCXEET AI funcionando.",
    method: "POST"
  });
}

function resposta(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
