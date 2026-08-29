import { useState, useEffect, useRef } from "react";

const SAVE_KEY = "bastidores_save_v2";
const INITIAL_STATE = { legitimidade: 48, congresso: 40, judiciario: 50, forcas_armadas: 45, opiniao_publica: 39 };
const STATE_CONFIG = [
  { key: "legitimidade", label: "Legitimidade", icon: "📜" },
  { key: "congresso", label: "Congresso", icon: "🏛️" },
  { key: "judiciario", label: "Judiciário", icon: "⚖️" },
  { key: "forcas_armadas", label: "Forças Armadas", icon: "⚔️" },
  { key: "opiniao_publica", label: "Opinião Pública", icon: "👥" },
];
// Figuras institucionais de Valdoria que podem surgir na V2 — não são estatísticas de jogo,
// apenas referência de contexto para o jogador; quem aparece de fato é decidido pelo narrador.
const ACTORS = [
  ["Novo Comandante", "Forças Armadas"], ["Sen. Ferro", "Congresso"],
  ["Proc. Braga", "Judiciário"], ["R. Lins", "Imprensa"],
  ["Gen. Espada", "?"], ["Dep. Mende", "Congresso"],
];

async function callAPI(messages, turn) {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, version: "v2", turn }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Erro na API");
  if (!data.text?.trim()) throw new Error("Resposta vazia da API");
  return data.text;
}

// Groq's JSON mode makes malformed output rare, but mobile clients occasionally still
// receive text wrapped in stray markdown or with a trailing/leading fragment. Try a clean
// parse first, then fall back to extracting the outermost {...} block before giving up.
function parseGameJSON(raw) {
  // openai/gpt-oss-120b (Groq's reasoning model) occasionally leaks Harmony-format
  // control tokens like <|channel|> or <|return|> into content; strip them defensively.
  const cleaned = raw.replace(/<\|[a-z_]+\|>/gi, "").replace(/```json|```/g, "").trim();
  try { return JSON.parse(cleaned); } catch (e) {}
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch (e) {}
  }
  throw new Error("Não foi possível interpretar a resposta do narrador.");
}

function saveToStorage(data) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); return true; }
  catch (e) { return false; }
}

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function deleteFromStorage() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
}

function StateBar({ label, icon, value }) {
  const danger = value < 25;
  const warning = value < 50;
  const color = danger ? "#e74c3c" : warning ? "#f39c12" : "#2ecc71";
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3, fontSize: 11, color: "#aaa" }}>
        <span>{icon} {label}</span>
        <span style={{ color, fontWeight: 700 }}>{value}%</span>
      </div>
      <div style={{ height: 4, background: "#1a1a2e", borderRadius: 2, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${value}%`, background: color, borderRadius: 2, transition: "width 0.8s ease" }} />
      </div>
    </div>
  );
}

function TypingText({ text, onDone }) {
  const [displayed, setDisplayed] = useState("");
  const idx = useRef(0);
  useEffect(() => {
    setDisplayed(""); idx.current = 0;
    if (!text) return;
    const iv = setInterval(() => {
      idx.current++;
      setDisplayed(text.slice(0, idx.current));
      if (idx.current >= text.length) { clearInterval(iv); onDone?.(); }
    }, 12);
    return () => clearInterval(iv);
  }, [text]);
  return <span>{displayed}</span>;
}

export default function GameV2() {
  const [phase, setPhase] = useState("loading"); // loading | intro | playing | ended
  const [playerName, setPlayerName] = useState("");
  const [messages, setMessages] = useState([]);
  const [narrative, setNarrative] = useState("");
  const [options, setOptions] = useState([]);
  const [gameState, setGameState] = useState(INITIAL_STATE);
  const [activeSituations, setActiveSituations] = useState([]);
  const [alertMsg, setAlertMsg] = useState(null);
  const [activeChar, setActiveChar] = useState(null);
  const [loading, setLoading] = useState(false);
  const [typing, setTyping] = useState(false);
  const [turn, setTurn] = useState(0);
  const [history, setHistory] = useState([]);
  const [savedAt, setSavedAt] = useState(null);
  const [hasSave, setHasSave] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null);
  const [startError, setStartError] = useState(null);
  const [ending, setEnding] = useState(null);
  const logRef = useRef(null);

  useEffect(() => {
    const save = loadFromStorage();
    if (save?.turn > 0) { setHasSave(true); setSavedAt(save.savedAt || null); }
    setPhase("intro");
  }, []);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [narrative, loading]);

  function doSave(data) {
    const ok = saveToStorage(data);
    if (ok) { setSavedAt(data.savedAt); setHasSave(true); }
    return ok;
  }

  function handleSaveButton() {
    setSaveStatus("saving");
    const data = { playerName, messages, narrative, options, gameState, activeSituations,
      alert: alertMsg, activeChar, turn, history, savedAt: Date.now() };
    const ok = doSave(data);
    setSaveStatus(ok ? "saved" : "error");
    setTimeout(() => setSaveStatus(null), 2500);
  }

  function resumeGame() {
    const s = loadFromStorage();
    if (!s) return;
    setPlayerName(s.playerName || ""); setMessages(s.messages || []);
    setNarrative(s.narrative || ""); setOptions(s.options || []);
    setGameState(s.gameState || INITIAL_STATE); setAlertMsg(s.alert || null);
    setActiveSituations(s.activeSituations || []);
    setActiveChar(s.activeChar || null); setTurn(s.turn || 0);
    setHistory(s.history || []); setSavedAt(s.savedAt || null);
    setPhase("playing"); setTyping(false);
  }

  function deleteSave() {
    deleteFromStorage();
    setHasSave(false); setSavedAt(null);
  }

  async function startGame() {
    const name = playerName.trim() || "Vice-Presidente";
    deleteSave();
    setLoading(true); setStartError(null);
    setHistory([]); setTurn(0); setNarrative(""); setOptions([]); setEnding(null); setActiveSituations([]);
    const userMsg = { role: "user", content: `Meu nome é ${name}. Sou o Vice-Presidente de Valdoria. Inicie a crise de sucessão desde o começo, com uma introdução cinematográfica que me situe na crise.` };
    const msgs = [userMsg];
    setMessages(msgs);
    try {
      const raw = await callAPI(msgs, 1);
      const parsed = parseGameJSON(raw);
      const allMsgs = [...msgs, { role: "assistant", content: raw }];
      const st = parsed.estado || INITIAL_STATE;
      const narr = parsed.narrativa || "";
      const opts = parsed.opcoes || [];
      const sits = parsed.situacoes_ativas || [];
      const alt = parsed.alerta || null;
      const chr = parsed.personagem_ativo || null;
      const fin = parsed.final || null;
      setNarrative(narr); setOptions(opts); setGameState(st); setActiveSituations(sits);
      setAlertMsg(alt); setActiveChar(chr); setMessages(allMsgs);
      setTurn(1); setPhase("playing"); setTyping(true);
      doSave({ playerName: name, messages: allMsgs, narrative: narr, options: opts,
        gameState: st, activeSituations: sits, alert: alt, activeChar: chr, turn: 1, history: [], savedAt: Date.now() });
      if (fin) { setEnding(fin); setTimeout(() => { setPhase("ended"); deleteSave(); }, 4500); }
    } catch (e) {
      setStartError("Erro ao iniciar: " + e.message);
    }
    setLoading(false);
  }

  async function chooseOption(opt) {
    if (loading || typing) return;
    // Keep the current options/messages/history so a failed request can be retried
    // without losing the turn — important on flaky mobile connections.
    const prevOptions = options;
    const newHistory = [...history, { turn, text: opt }];
    setLoading(true); setAlertMsg(null);
    const userMsg = { role: "user", content: `Minha decisão: ${opt}` };
    const newMsgs = [...messages, userMsg];
    try {
      const raw = await callAPI(newMsgs, turn + 1);
      const parsed = parseGameJSON(raw);
      const allMsgs = [...newMsgs, { role: "assistant", content: raw }];
      const st = parsed.estado || gameState;
      const narr = parsed.narrativa;
      const opts = parsed.opcoes || [];
      const sits = parsed.situacoes_ativas || activeSituations;
      const alt = parsed.alerta || null;
      const chr = parsed.personagem_ativo || null;
      const fin = parsed.final || null;
      const newTurn = turn + 1;
      setNarrative(narr); setOptions(opts); setGameState(st); setActiveSituations(sits);
      setAlertMsg(alt); setActiveChar(chr); setMessages(allMsgs); setHistory(newHistory);
      setTurn(newTurn); setTyping(true);
      doSave({ playerName, messages: allMsgs, narrative: narr, options: opts,
        gameState: st, activeSituations: sits, alert: alt, activeChar: chr, turn: newTurn, history: newHistory, savedAt: Date.now() });
      if (fin) { setEnding(fin); setTimeout(() => { setPhase("ended"); deleteSave(); }, 4500); }
    } catch (e) {
      setOptions(prevOptions);
      setAlertMsg("Erro de conexão. Sua decisão não foi perdida — tente novamente.");
    }
    setLoading(false);
  }

  const fmtDate = (ts) => {
    if (!ts) return "";
    const d = new Date(ts);
    return `${d.toLocaleDateString("pt-BR")} ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  };

  const saveBtnLabel = saveStatus === "saving" ? "Salvando..." : saveStatus === "saved" ? "✓ Salvo!" : saveStatus === "error" ? "✕ Erro" : "💾 Salvar";
  const saveBtnColor = saveStatus === "saved" ? "#2ecc71" : saveStatus === "error" ? "#e74c3c" : "#555";
  const saveBtnBorder = saveStatus === "saved" ? "#2ecc71" : saveStatus === "error" ? "#e74c3c" : "#2a2a4a";

  if (phase === "loading") return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ color: "#333", fontSize: 11, letterSpacing: "0.3em" }}>carregando...</div>
    </div>
  );

  if (phase === "intro") return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ maxWidth: 520, width: "100%", textAlign: "center" }}>
        <div style={{ fontSize: 11, letterSpacing: "0.4em", color: "#c0392b", marginBottom: 20, textTransform: "uppercase" }}>Nos Bastidores · V2</div>
        <h1 style={{ fontSize: 38, color: "#f0e6d3", margin: "0 0 8px", fontWeight: 400, lineHeight: 1.1 }}>Linha de Sucessão</h1>
        <p style={{ color: "#6b6b7a", fontSize: 13, marginBottom: 32, lineHeight: 1.7 }}>
          O poder caiu. Ninguém sabe ainda quem vai apanhá-lo.<br />Valdoria está entre a Constituição e a força.
        </p>

        {hasSave && (
          <div style={{ marginBottom: 24, background: "#0d0d18", border: "1px solid #2a2a4a", borderRadius: 6, padding: 18, textAlign: "left" }}>
            <div style={{ fontSize: 10, letterSpacing: "0.3em", color: "#555", marginBottom: 8, textTransform: "uppercase" }}>Campanha salva</div>
            {savedAt && <div style={{ fontSize: 11, color: "#444", marginBottom: 12 }}>{fmtDate(savedAt)}</div>}
            <div style={{ display: "flex", gap: 10 }}>
              <button onClick={resumeGame} style={{ flex: 1, padding: "11px", background: "#111120", border: "1px solid #c0392b", borderRadius: 4, color: "#f0e6d3", fontSize: 13, cursor: "pointer" }}>
                ▶ Continuar
              </button>
              <button onClick={deleteSave} style={{ padding: "11px 14px", background: "transparent", border: "1px solid #222", borderRadius: 4, color: "#444", fontSize: 13, cursor: "pointer" }}>✕</button>
            </div>
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <input value={playerName} onChange={(e) => setPlayerName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !loading && startGame()}
            placeholder="Seu nome, Vice-Presidente"
            style={{ width: "100%", background: "#111118", border: "1px solid #2a2a3a", borderRadius: 4, padding: "12px 16px", color: "#f0e6d3", fontSize: 15, outline: "none", fontFamily: "Georgia, serif" }} />
        </div>

        <button onClick={startGame} disabled={loading}
          style={{ width: "100%", padding: "14px", background: loading ? "#1a1a2a" : "#c0392b", color: "#fff", border: "none", borderRadius: 4, fontSize: 13, letterSpacing: "0.2em", textTransform: "uppercase", cursor: loading ? "not-allowed" : "pointer", fontFamily: "Georgia, serif" }}>
          {loading ? "Conectando..." : hasSave ? "Nova Campanha" : "Iniciar a Crise"}
        </button>

        {startError && (
          <div style={{ marginTop: 12, padding: "10px 14px", background: "#1a0808", border: "1px solid #c0392b", borderRadius: 4, fontSize: 12, color: "#e74c3c", textAlign: "left" }}>
            {startError}
          </div>
        )}

        <div style={{ marginTop: 28, paddingTop: 20, borderTop: "1px solid #16162a" }}>
          <a href="/" style={{ fontSize: 11, color: "#444", textDecoration: "none", letterSpacing: "0.1em" }}>← Voltar para a V1</a>
        </div>
      </div>
    </div>
  );

  if (phase === "ended") return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ maxWidth: 560, textAlign: "center" }}>
        <div style={{ fontSize: 11, letterSpacing: "0.4em", color: "#888", marginBottom: 20 }}>FIM DA CAMPANHA</div>
        <h2 style={{ color: "#c0392b", fontSize: 30, fontWeight: 400, marginBottom: 20 }}>{ending?.titulo || "O desfecho de Valdoria"}</h2>
        <p style={{ color: "#ccc", lineHeight: 1.9, marginBottom: 32, textAlign: "left", fontSize: 14 }}>{ending?.narrativa}</p>
        <div style={{ marginBottom: 32, background: "#111118", border: "1px solid #2a2a3a", borderRadius: 6, padding: 20 }}>
          <div style={{ fontSize: 11, color: "#555", marginBottom: 12 }}>TRAJETÓRIA</div>
          {history.map((h, i) => (
            <div key={i} style={{ fontSize: 12, color: "#555", marginBottom: 4, textAlign: "left" }}>
              <span style={{ color: "#333" }}>T{h.turn}:</span> {h.text}
            </div>
          ))}
        </div>
        <button onClick={() => { setPhase("intro"); setMessages([]); setHistory([]); setTurn(0); setGameState(INITIAL_STATE); setActiveSituations([]); setPlayerName(""); setEnding(null); }}
          style={{ padding: "12px 32px", background: "#c0392b", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer", fontSize: 13, fontFamily: "Georgia, serif" }}>
          Nova Campanha
        </button>
      </div>
    </div>
  );

  // MAIN GAME
  return (
    <div style={{ minHeight: "100vh", display: "grid", gridTemplateColumns: "260px 1fr", gridTemplateRows: "50px 1fr auto" }}>

      {/* Header */}
      <div style={{ gridColumn: "1/-1", borderBottom: "1px solid #1a1a2e", padding: "0 20px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#07070f" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 11, letterSpacing: "0.3em", color: "#c0392b", textTransform: "uppercase" }}>Nos Bastidores · V2</span>
          <span style={{ fontSize: 11, color: "#333" }}>Turno {turn}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {savedAt && !saveStatus && <span style={{ fontSize: 10, color: "#2a2a3a" }}>{fmtDate(savedAt)}</span>}
          <button onClick={handleSaveButton} disabled={saveStatus === "saving" || turn === 0}
            style={{ padding: "5px 12px", background: "#0d0d18", border: `1px solid ${saveBtnBorder}`, borderRadius: 4, color: saveBtnColor, fontSize: 11, cursor: turn === 0 ? "not-allowed" : "pointer", fontFamily: "Georgia, serif", transition: "all 0.3s" }}>
            {saveBtnLabel}
          </button>
          {activeChar && <span style={{ fontSize: 11, color: "#444" }}>Em cena: <span style={{ color: "#aaa" }}>{activeChar}</span></span>}
        </div>
      </div>

      {/* Sidebar */}
      <div style={{ borderRight: "1px solid #1a1a2e", padding: 20, background: "#07070f", overflowY: "auto" }}>
        <div style={{ fontSize: 10, letterSpacing: "0.3em", color: "#555", marginBottom: 16, textTransform: "uppercase" }}>Estado institucional</div>
        {STATE_CONFIG.map((m) => <StateBar key={m.key} {...m} value={gameState[m.key] ?? 0} />)}
        {activeSituations.length > 0 && (
          <div style={{ marginTop: 24, borderTop: "1px solid #1a1a2e", paddingTop: 20 }}>
            <div style={{ fontSize: 10, letterSpacing: "0.3em", color: "#555", marginBottom: 12, textTransform: "uppercase" }}>Frentes em aberto</div>
            {activeSituations.map((s, i) => (
              <div key={i} style={{ fontSize: 11, color: "#6b6b7a", marginBottom: 7, lineHeight: 1.4, paddingLeft: 10, borderLeft: "2px solid #2a2a3a" }}>{s}</div>
            ))}
          </div>
        )}
        <div style={{ marginTop: 24, borderTop: "1px solid #1a1a2e", paddingTop: 20 }}>
          <div style={{ fontSize: 10, letterSpacing: "0.3em", color: "#555", marginBottom: 12, textTransform: "uppercase" }}>Figuras de Valdoria</div>
          {ACTORS.map(([name, role]) => (
            <div key={name} style={{ marginBottom: 7, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 12, color: activeChar === name ? "#f0e6d3" : "#555" }}>{name}</span>
              <span style={{ fontSize: 10, color: "#333" }}>{role}</span>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 24, borderTop: "1px solid #1a1a2e", paddingTop: 20 }}>
          <div style={{ fontSize: 10, letterSpacing: "0.3em", color: "#555", marginBottom: 12, textTransform: "uppercase" }}>Registro de decisões</div>
          {history.slice(-6).map((h, i) => (
            <div key={i} style={{ fontSize: 11, color: "#3a3a48", marginBottom: 6, lineHeight: 1.4 }}>
              <span style={{ color: "#2a2a35" }}>T{h.turn}</span> · {h.text}
            </div>
          ))}
        </div>
      </div>

      {/* Narrative */}
      <div style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div ref={logRef} style={{ flex: 1, overflowY: "auto", padding: "28px 32px" }}>
          {alertMsg && (
            <div style={{ background: "#1a0a0a", border: "1px solid #c0392b", borderRadius: 4, padding: "8px 14px", fontSize: 12, color: "#e74c3c", marginBottom: 20 }}>
              ⚠ {alertMsg}
            </div>
          )}
          <div style={{ fontSize: 15, lineHeight: 1.9, color: "#ccc", maxWidth: 700 }}>
            {loading && !narrative
              ? <span style={{ color: "#333", fontSize: 13, animation: "pulse 1s infinite" }}>Processando consequências...</span>
              : typing
              ? <TypingText text={narrative} onDone={() => setTyping(false)} />
              : narrative}
          </div>
        </div>

        {/* Options */}
        <div style={{ borderTop: "1px solid #1a1a2e", padding: "20px 32px", background: "#07070f" }}>
          {!typing && !loading && options.length > 0 && (
            <>
              <div style={{ fontSize: 10, letterSpacing: "0.3em", color: "#555", marginBottom: 12, textTransform: "uppercase" }}>Sua decisão</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {options.map((opt, i) => (
                  <button key={i} onClick={() => chooseOption(opt)}
                    style={{ background: "transparent", border: "1px solid #1e1e30", borderRadius: 4, padding: "11px 16px", color: "#c8bfb0", fontSize: 13, textAlign: "left", cursor: "pointer", fontFamily: "Georgia, serif", lineHeight: 1.5, transition: "all 0.2s" }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#c0392b"; e.currentTarget.style.background = "#0f0508"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = "#1e1e30"; e.currentTarget.style.background = "transparent"; }}>
                    <span style={{ color: "#c0392b", marginRight: 10, fontSize: 11 }}>{["I", "II", "III", "IV", "V"][i]}</span>{opt}
                  </button>
                ))}
              </div>
            </>
          )}
          {(loading || typing) && !ending && (
            <div style={{ fontSize: 12, color: "#333" }}>{loading ? "Aguardando o destino..." : ""}</div>
          )}
          {ending && (
            <div style={{ fontSize: 12, color: "#c0392b" }}>A campanha está chegando ao fim...</div>
          )}
        </div>
      </div>
    </div>
  );
}
