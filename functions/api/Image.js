

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    if (!env.AI) {
      return resposta({
        error: "Workers AI não está configurado. Verifique a associação AI no Cloudflare."
      }, 500);
    }

    const data = await request.json();
    const prompt = String(data.prompt || "").trim();

    if (!prompt) {
      return resposta({ error: "Descreva a imagem que deseja criar." }, 400);
    }

    if (prompt.length > 2048) {
      return resposta({
        error: "A descrição deve ter no máximo 2048 caracteres."
      }, 400);
    }

    const resultado = await env.AI.run(
      "@cf/black-forest-labs/flux-1-schnell",
      {
        prompt,
        steps: 4
      }
    );

    if (!resultado || !resultado.image) {
      return resposta({
        error: "O gerador não retornou uma imagem."
      }, 500);
    }

    return resposta({
      success: true,
      dataURI: `data:image/jpeg;base64,${resultado.image}`
    });

  } catch (error) {
    return resposta({
      error: error.message || "Erro ao gerar imagem."
    }, 500);
  }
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
