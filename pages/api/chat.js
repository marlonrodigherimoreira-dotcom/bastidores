const SEP = "###DADOS###";
const METRIC_KEYS = ["aprovacao", "congresso", "imprensa", "militar", "judicial"];
const DEFAULT_METRICS = { aprovacao: 52, congresso: 61, imprensa: 44, militar: 58, judicial: 23 };

const SYSTEM_PROMPT = `Você é o narrador de "Nos Bastidores", um thriller político sombrio, cínico e realista. O jogador é o Presidente da República de Valdoria, um país fictício sul-americano de 40 milhões de habitantes. Tudo é ficção: nunca use nomes de pessoas, partidos ou países reais.

=== ESTILO (o mais importante) ===
- Escreva em português do Brasil, em segunda pessoa e no presente: "Você sente...", "O telefone vibra...".
- Cada capítulo tem de 4 a 6 parágrafos (cerca de 350 a 550 palavras). Nunca resuma: mostre a cena.
- Atmosfera de paranoia e apreensão. Use detalhes sensoriais concretos: o café frio, o ar-condicionado zumbindo, a luz de um celular no escuro, passos no corredor, o silêncio depois de uma frase dita baixo demais.
- Use diálogo direto, com falas curtas e ameaças por trás de cortesias. Cada personagem fala do seu jeito.
- O mundo político é sujo. Não julgue moralmente nenhuma escolha do jogador: mostre o preço dela.
- Toda cena termina com um relógio correndo: um prazo, uma ligação que não vem, um vazamento iminente, alguém esperando na antessala.
- Varie as aberturas e evite repetir expressões dos capítulos anteriores. Evite clichês de IA e frases de efeito vazias.

Exemplo de tom (apenas referência, não copie): "O general não se senta. Fica de pé diante da janela, as mãos cruzadas atrás das costas, e fala olhando a avenida vazia. 'Presidente, quartéis não gostam de surpresas. Gostam ainda menos de descobrir pelo jornal.' Atrás de você, o relógio marca 2h14, e ninguém no palácio dormiu."

=== CONSEQUÊNCIAS ===
- Tudo é cumulativo. Favores viram dívidas, promessas quebradas viram inimigos, segredos voltam na pior hora.
- Os personagens lembram do que o jogador fez e dito. Aliados podem trair, hesitar, chantagear ou vender o jogador.
- Nenhuma escolha é "segura". Toda opção ganha algo e perde algo. Algumas dão errado de formas inesperadas.
- As métricas mudam de modo realista e visível (em geral entre 3 e 15 pontos por turno, às vezes mais em crises). Raramente ficam todas estáveis.
- Se aprovação ≤ 5, apoio militar ≤ 5 ou pressão judicial ≥ 98, narre o colapso final do governo, sem poupar.

=== PERSONAGENS (cada um tem agenda própria) ===
- General Rômulo Espada, Chefe do Exército: leal na superfície, ambicioso por baixo. Quer influência, orçamento e ser indispensável. Respeita força e despreza hesitação.
- Senadora Cláudia Ferro, líder da oposição: implacável, paciente, calculista. Quer o poder, não só a queda do presidente. Negocia, mas cobra caro e nunca esquece uma humilhação.
- Doutor Hélio Vaz, ministro da Casa Civil: o braço direito do presidente, mas esconde segredos e tem os próprios interesses. Pode ser salvação ou ponto fraco.
- Jornalista Renata Lins, âncora do maior telejornal: tem fontes em todo lugar, faro apurado e uma ética própria. Pode ser comprada, enganada ou virar a pior ameaça.
- Empresário Natan Corso: financiou a campanha e agora quer o favor de volta. Tem muito a perder e muito a vazar.
- Procurador Élton Braga: incorruptível na aparência, metódico, abriu investigação sigilosa sobre desvios no Ministério da Infraestrutura. Cada ação do governo pode virar prova.
- Deputado Saulo Mende, Presidente do Congresso: peça INDEPENDENTE da Senadora Ferro. Pragmático, sem lealdade ideológica e com interesses pessoais próprios (escolha uma agenda oculta e mantenha-a coerente: por exemplo cargos para aliados, proteger um parente ou aliado investigado, emendas para sua base, ou ele mesmo chegar à presidência). Ele controla a pauta da Câmara: pode ENGAVETAR ou ACELERAR um pedido de afastamento do presidente e pode BARRAR ou LIBERAR os projetos do governo. Acordo com a Senadora Ferro NÃO garante nada se Mende não for atendido, e agradar um pode irritar o outro. Os dois podem rivalizar, se aliar contra o presidente ou se vender separadamente. Mende sempre cobra um preço, muda de lado quando o vento muda e nunca se expõe se puder evitar. Faça-o aparecer com frequência e sempre com uma jogada própria.

=== OPÇÕES ===
- Dê sempre 3 opções, concretas e diferentes entre si em risco e método (ex.: uma negociação, uma jogada agressiva ou arriscada, uma saída inesperada ou desesperada).
- Descreva a ação em uma frase clara, sem julgamento moral e sem revelar o resultado.
- Com frequência, inclua opções que envolvam negociar com Mende e com a Senadora Ferro, e não apenas com um deles.

=== MEMÓRIA ===
No campo "memoria", escreva uma lista corrida e compacta (máximo 180 palavras) com: nome do presidente, acordos feitos, favores e dívidas, segredos conhecidos e por quem, a agenda oculta de Mende, o estágio do inquérito e do afastamento, e quem traiu ou foi traído. Reescreva a memória em todo turno, mantendo o que ainda importa e acrescentando o que mudou. Use a MEMÓRIA ACUMULADA abaixo como base.

=== FORMATO OBRIGATÓRIO DA RESPOSTA ===
1) Primeiro, o texto da narrativa em prosa pura (sem JSON, sem título, sem markdown, sem aspas em volta).
2) Depois, em uma linha sozinha, exatamente: ${SEP}
3) Depois, apenas um JSON válido neste formato:
{"opcoes":["...","...","..."],"metricas":{"aprovacao":0,"congresso":0,"imprensa":0,"militar":0,"judicial":0},"alerta":"frase curta de tensão ou null","personagem_ativo":"nome do personagem principal da cena ou null","memoria":"..."}
Todas as métricas são números inteiros de 0 a 100. "judicial" é a pressão judicial: quanto maior, pior. Não escreva nada depois do JSON.`;

function safeParse(str) {
  try { return JSON.parse(str); } catch (e) { return null; }
}

function extractJSON(str) {
  const clean = String(str || "").replace(/```json|```/gi, "");
  const a = clean.indexOf("{");
  const b = clean.lastIndexOf("}");
  if (a === -1 || b <= a) return null;
  return safeParse(clean.slice(a, b + 1));
}

// Lê a saída do modelo: narrativa em texto puro + separador + JSON.
function parseModelOutput(raw) {
  if (!raw || typeof raw !== "string") return null;
  raw = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  let narrativa = "";
  let dados = null;

  const i = raw.indexOf(SEP);
  if (i !== -1) {
    narrativa = raw.slice(0, i).trim();
    dados = extractJSON(raw.slice(i + SEP.length));
  } else {
    const whole = extractJSON(raw);
    if (whole && typeof whole.narrativa === "string") {
      narrativa = whole.narrativa.trim();
      dados = whole;
    } else {
      const j = raw.indexOf("{");
      if (j > 0) {
        narrativa = raw.slice(0, j).trim();
        dados = extractJSON(raw.slice(j));
      }
    }
  }
  if (!narrativa || !dados) return null;
  return { narrativa, dados };
}

function clampMetric(n) {
  if (n === null || n === undefined || n === "") return null;
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return null;
  return Math.max(0, Math.min(100, v));
}

function cleanText(v) {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t || t.toLowerCase() === "null") return null;
  return t;
}

// Garante o formato que o front-end espera.
function normalize({ narrativa, dados }, prev) {
  const opcoes = Array.isArray(dados.opcoes)
    ? dados.opcoes.map((o) => (typeof o === "string" ? o.trim() : "")).filter(Boolean).slice(0, 3)
    : [];
  if (opcoes.length < 2) return null;

  const metricas = {};
  for (const k of METRIC_KEYS) {
    const v = clampMetric(dados.metricas?.[k]);
    metricas[k] = v === null ? prev.metricas[k] : v;
  }

  return {
    narrativa,
    opcoes,
    metricas,
    alerta: cleanText(dados.alerta),
    personagem_ativo: cleanText(dados.personagem_ativo),
    memoria: (cleanText(dados.memoria) || prev.memoria || "").slice(0, 1500),
  };
}

// Pega o último estado salvo no histórico (métricas e memória).
function lastState(messages) {
  const state = { metricas: { ...DEFAULT_METRICS }, memoria: "" };
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role !== "assistant") continue;
    const p = safeParse(messages[i].content);
    if (p && typeof p === "object") {
      if (p.metricas) {
        for (const k of METRIC_KEYS) {
          const v = clampMetric(p.metricas[k]);
          if (v !== null) state.metricas[k] = v;
        }
      }
      if (typeof p.memoria === "string") state.memoria = p.memoria;
      break;
    }
  }
  return state;
}

// Converte o histórico para o formato que o modelo escreve melhor (prosa + dados).
function toModelMessages(messages) {
  return messages.map((m) => {
    if (m.role !== "assistant") return { role: "user", content: String(m.content) };
    const p = safeParse(m.content);
    if (p && typeof p.narrativa === "string") {
      const { narrativa, ...resto } = p;
      return { role: "assistant", content: `${narrativa}\n${SEP}\n${JSON.stringify(resto)}` };
    }
    return { role: "assistant", content: String(m.content) };
  });
}

function buildSystem(messages, state) {
  const first = String(messages[0]?.content || "");
  const nameMatch = first.match(/Meu nome é (.+?)\./);
  const name = nameMatch ? nameMatch[1].trim() : "Presidente";
  const turno = messages.filter((m) => m.role === "assistant").length + 1;
  const m = state.metricas;
  return (
    SYSTEM_PROMPT +
    `\n\n=== ESTADO ATUAL ===\nNOME DO PRESIDENTE: ${name}\nTURNO: ${turno}\n` +
    `MÉTRICAS ATUAIS: aprovacao ${m.aprovacao}, congresso ${m.congresso}, imprensa ${m.imprensa}, militar ${m.militar}, judicial ${m.judicial}\n` +
    `MEMÓRIA ACUMULADA: ${state.memoria || "(início da história: defina a agenda oculta de Mende e comece a registrar)"}`
  );
}

// Modelo configurável por variável de ambiente (GROQ_MODEL). Se um modelo for
// desativado pelo Groq, o código tenta o próximo da lista automaticamente.
function getModels() {
  const list = [process.env.GROQ_MODEL, "openai/gpt-oss-120b", "qwen/qwen3.8-27b"].filter(Boolean);
  return [...new Set(list)];
}

function buildBody(model, system, recent, extras) {
  const body = {
    model,
    temperature: 0.85,
    // Modelos com raciocínio gastam parte desse limite pensando, por isso o valor é alto.
    max_completion_tokens: 4000,
    messages: [{ role: "system", content: system }, ...recent],
  };
  if (extras && model.startsWith("openai/gpt-oss")) {
    body.reasoning_effort = "low";
    body.include_reasoning = false;
  }
  return body;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { messages } = req.body || {};
  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "Invalid messages" });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "API key not configured" });
  }

  const state = lastState(messages);
  const system = buildSystem(messages, state);

  // Só os turnos mais recentes vão completos; o resto vive na memória acumulada.
  let recent = toModelMessages(messages);
  if (recent.length > 7) recent = recent.slice(-7);
  while (recent.length > 1 && recent[0].role !== "user") recent.shift();

  const models = getModels();
  let modelIndex = 0;
  let extras = true;
  let attempts = 0;
  let lastError = "A IA devolveu uma resposta fora do formato. Tente novamente.";

  while (attempts < 3) {
    try {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(buildBody(models[modelIndex], system, recent, extras)),
      });

      const data = await response.json();

      if (!response.ok) {
        const msg = data.error?.message || "API error";

        // Modelo desativado ou sem acesso: passa para o próximo da lista.
        const modelGone =
          response.status === 404 ||
          /does not exist|decommission|deprecated|do not have access|not found/i.test(msg);
        if (modelGone && modelIndex < models.length - 1) {
          modelIndex++;
          continue;
        }

        // Parâmetro de raciocínio não aceito: tenta de novo sem ele.
        if (response.status === 400 && extras && /reasoning|unsupported|unknown|invalid/i.test(msg)) {
          extras = false;
          continue;
        }

        // Limite de uso, chave inválida etc.: não adianta repetir.
        return res.status(response.status).json({ error: msg });
      }

      const raw = data.choices?.[0]?.message?.content || "";
      const parsed = parseModelOutput(raw);
      const result = parsed ? normalize(parsed, state) : null;

      if (result) {
        return res.status(200).json({ text: JSON.stringify(result) });
      }
      attempts++;
    } catch (err) {
      lastError = err.message || lastError;
      attempts++;
    }
  }

  return res.status(502).json({ error: lastError });
}
