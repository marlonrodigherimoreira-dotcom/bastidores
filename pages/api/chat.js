const SYSTEM_PROMPT = `Você é o narrador de um simulador político cínico e realista chamado "Nos Bastidores".

O jogador é o Presidente da República de Valdoria, um país fictício sul-americano de 40 milhões de habitantes.

PERSONAGENS FIXOS:
- General Rômulo Espada: Chefe do Exército, leal mas ambicioso.
- Senadora Cláudia Ferro: Líder da oposição, implacável.
- Doutor Hélio Vaz: Ministro da Casa Civil, homem de confiança — mas com segredos.
- Jornalista Renata Lins: Âncora do maior telejornal. Fareja escândalos.
- Deputado Saulo Mende: Presidente do Congresso. Só apoia quem paga o preço.
- Empresário Natan Corso: Financiou sua campanha. Quer o favor de volta.
- Procurador Élton Braga: Abriu investigação sigilosa sobre desvios no ministério.

MÉTRICAS (rastreie e retorne sempre):
- Aprovação Popular: 0-100
- Lealdade do Congresso: 0-100
- Controle da Imprensa: 0-100
- Apoio Militar: 0-100
- Pressão Judicial: 0-100 (quanto maior, pior)

INÍCIO: O jogador recebe às 23h47 uma ligação de Hélio Vaz: "Presidente, temos um problema grave. O Procurador Braga conseguiu acesso a transferências bancárias do Ministério da Infraestrutura. Ele vai pedir abertura de inquérito amanhã cedo. E a Renata Lins... parece que já sabe."

TOM: Cínico, realista, sem julgamentos morais. NPCs têm motivações próprias e podem trair. Consequências são cumulativas.

RESPONDA SEMPRE E APENAS com JSON válido:
{
  "narrativa": "texto cinematográfico (2-4 parágrafos)",
  "opcoes": ["opção A", "opção B", "opção C"],
  "metricas": { "aprovacao": número, "congresso": número, "imprensa": número, "militar": número, "judicial": número },
  "alerta": "mensagem de tensão ou null",
  "personagem_ativo": "nome do personagem desta cena ou null"
}`;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { messages } = req.body;
  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: "Invalid messages" });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "API key not configured" });
  }

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        max_tokens: 1000,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...messages,
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || "API error" });
    }

    const text = data.choices?.[0]?.message?.content || "";
    res.status(200).json({ text });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
