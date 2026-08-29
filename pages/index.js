import { useState, useEffect, useRef } from "react";

const SAVE_KEY = "bastidores_save_v1";
const INITIAL_METRICS = { aprovacao: 52, congresso: 61, imprensa: 44, militar: 58, judicial: 23 };
const METRIC_CONFIG = [
  { key: "aprovacao", label: "Aprovação Popular", icon: "👥", good: true },
  { key: "congresso", label: "Congresso", icon: "🏛️", good: true },
  { key: "imprensa", label: "Imprensa", icon: "📺", good: true },
  { key: "militar", label: "Apoio Militar", icon: "⚔️", good: true },
  { key: "judicial", label: "Pressão Judicial", icon: "⚖️", good: false },
];
const ACTORS = [
  ["Gen. Espada", "Exército"], ["Sen. Ferro", "Oposição"],
  ["Hélio Vaz", "Casa Civil"], ["R. Lins", "Imprensa"],
  ["Dep. Mende", "Congresso"], ["N. Corso", "Empresário"],
  ["Proc. Braga", "Judiciário"],
];

async function callAPI(messages) {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Erro na API");
  if (!data.text?.trim()) throw new Error("Resposta vazia da API");
  return data.text;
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

function MetricBar({ label, icon, value, good }) {
  const danger = good ? value < 30 : value > 70;
  const warning = good ? value < 50 : value > 50;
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
    }, 16);
    return () => clearInterval(iv);
  }, [text]);
  return <span>{displayed}</span>;
}

export default function Game() {
  const [phase, setPhase] = useState("loading");
  const [playerName, setPlayerName] = useState("");
  const [messages, setMessages] = useState([]);
  const [narrative, setNarrative] = useState("");
  const [options, setOptions] = useState([]);
  const [metrics, setMetrics] = useState(INITIAL_METRICS);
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
    const data = { playerName, messages, narrative, options, metrics,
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
    setMetrics(s.metrics || INITIAL_METRICS); setAlertMsg(s.alert || null);
    setActiveChar(s.activeChar || null); setTurn(s.turn || 0);
    setHistory(s.history || []); setSavedAt(s.savedAt || null);
    setPhase("playing"); setTyping(false);
  }

  function deleteSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    setHasSave(false); setSavedAt(null);
  }

  async function startGame() {
    const name = playerName.trim() || "Presidente";
    deleteSave();
    setLoading(true); setStartError(null);
    setHistory([]); setTurn(0); setNarrative(""); setOptions([]);
    const userMsg = { role: "user", content: `Meu nome é ${name}. Inicie a história no momento da ligação de Hélio Vaz.` };
    const msgs = [userMsg];
    setMessages(msgs);
    try {
      const raw = await callAPI(msgs);
      const parsed = JSON.parse(raw.replace(/<\|[a-z_]+\|>/gi, "").replace(/```json|```/g, "").trim());
      const allMsgs = [...msgs, { role: "assistant", content: raw }];
      const mets = parsed.metricas || INITIAL_METRICS;
      const narr = parsed.narrativa || "";
      const opts = parsed.opcoes || [];
      const alt = parsed.alerta || null;
      const chr = parsed.personagem_ativo || null;
      setNarrative(narr); setOptions(opts); setMetrics(mets);
      setAlertMsg(alt); setActiveChar(chr); setMessages(allMsgs);
      setTurn(1); setPhase("playing"); setTyping(true);
      doSave({ playerName: name, messages: allMsgs, narrative: narr, options: opts,
        metrics: mets, alert: alt, activeChar: chr, turn: 1, history: [], savedAt: Date.now() });
    } catch (e) {
      setStartError("Erro ao iniciar: " + e.message);
    }
    setLoading(false);
  }

  async function chooseOption(opt) {
    if (loading || typing) return;
    const newHistory = [...history, { turn, text: opt }];
    setHistory(newHistory); setLoading(true); setOptions([]); setAlertMsg(null);
    const userMsg = { role: "user", content: `Minha escolha: ${opt}` };
    const newMsgs = [...messages, userMsg];
    setMessages(newMsgs);
    try {
      const raw = await callAPI(newMsgs);
      const parsed = JSON.parse(raw.replace(/<\|[a-z_]+\|>/gi, "").replace(/```json|```/g, "").trim());
      const allMsgs = [...newMsgs, { role: "assistant", content: raw }];
      const mets = parsed.metricas || metrics;
      const narr = parsed.narrativa;
      const opts = parsed.opcoes || [];
      const alt = parsed.alerta || null;
      const chr = parsed.personagem_ativo || null;
      const newTurn = turn + 1;
      setNarrative(narr); setOptions(opts); setMetrics(mets);
      setAlertMsg(alt); setActiveChar(chr); setMessages(allMsgs);
      setTurn(newTurn); setTyping(true);
      doSave({ playerName, messages: allMsgs, narrative: narr, options: opts,
        metrics: mets, alert: alt, activeChar: chr, turn: newTurn, history: newHistory, savedAt: Date.now() });
      if (mets.aprovacao <= 5 || mets.militar <= 5 || mets.judicial >= 98) {
        setTimeout(() => { setPhase("gameover"); deleteSave(); }, 4000);
      }
    } catch (e) {
      setAlertMsg("Erro de conexão. Tente novamente.");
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

  const gameoverReason = metrics.aprovacao <= 5
    ? "Sua aprovação colapsou. O Congresso votou seu impeachment."
    : metrics.militar <= 5 ? "O General Espada retirou o apoio. Você não tem mais poder real."
    : "O Procurador Braga obteve provas suficientes. O STF decretou sua prisão.";

  if (phase === "loading") return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ color: "#333", fontSize: 11, letterSpacing: "0.3em" }}>carregando...</div>
    </div>
  );

  if (phase === "intro") return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ maxWidth: 500, width: "100%", textAlign: "center" }}>
        <div style={{ fontSize: 11, letterSpacing: "0.4em", color: "#c0392b", marginBottom: 20, textTransform: "uppercase" }}>Simulador Político</div>
        <h1 style={{ fontSize: 42, color: "#f0e6d3", margin: "0 0 8px", fontWeight: 400, lineHeight: 1.1 }}>Nos Bastidores</h1>
        <p style={{ color: "#6b6b7a", fontSize: 13, marginBottom: 32, lineHeight: 1.7 }}>
          Poder é o jogo mais perigoso.<br />Cada aliado tem um preço. Cada segredo, uma data de validade.
        </p>

        {hasSave && (
          <div style={{ marginBottom: 24, background: "#0d0d18", border: "1px solid #2a2a4a", borderRadius: 6, padding: 18, textAlign: "left" }}>
            <div style={{ fontSize: 10, letterSpacing: "0.3em", color: "#555", marginBottom: 8, textTransform: "uppercase" }}>Partida salva</div>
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
            placeholder="Seu nome, Presidente"
            style={{ width: "100%", background: "#111118", border: "1px solid #2a2a3a", borderRadius: 4, padding: "12px 16px", color: "#f0e6d3", fontSize: 15, outline: "none", fontFamily: "Georgia, serif" }} />
        </div>

        <button onClick={startGame} disabled={loading}
          style={{ width: "100%", padding: "14px", background: loading ? "#1a1a2a" : "#c0392b", color: "#fff", border: "none", borderRadius: 4, fontSize: 13, letterSpacing: "0.2em", textTransform: "uppercase", cursor: loading ? "not-allowed" : "pointer", fontFamily: "Georgia, serif" }}>
          {loading ? "Conectando..." : "Assumir o Poder"}
        </button>

        {startError && (
          <div style={{ marginTop: 12, padding: "10px 14px", background: "#1a0808", border: "1px solid #c0392b", borderRadius: 4, fontSize: 12, color: "#e74c3c", textAlign: "left" }}>
            {startError}
          </div>
        )}

        <div style={{ marginTop: 28, paddingTop: 20, borderTop: "1px solid #16162a" }}>
          <div style={{ fontSize: 10, letterSpacing: "0.3em", color: "#444", marginBottom: 10, textTransform: "uppercase" }}>Nova campanha</div>
          <a href="/v2" style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "14px", background: "transparent", color: "#c8bfb0", border: "1px solid #2a2a3a", borderRadius: 4, fontSize: 13, letterSpacing: "0.15em", textTransform: "uppercase", textDecoration: "none", fontFamily: "Georgia, serif", textAlign: "center", marginBottom: 10 }}>
            Jogar V2 · Linha de Sucessão
          </a>
          <a href="/governo" style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "14px", background: "transparent", color: "#c8bfb0", border: "1px solid #2a2a3a", borderRadius: 4, fontSize: 13, letterSpacing: "0.15em", textTransform: "uppercase", textDecoration: "none", fontFamily: "Georgia, serif", textAlign: "center" }}>
            Continuação do Governo
          </a>
        </div>
      </div>
    </div>
  );

  if (phase === "gameover") return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ maxWidth: 480, textAlign: "center" }}>
        <div style={{ fontSize: 11, letterSpacing: "0.4em", color: "#888", marginBottom: 20 }}>FIM DE JOGO</div>
        <h2 style={{ color: "#c0392b", fontSize: 32, fontWeight: 400, marginBottom: 20 }}>O poder tem um fim</h2>
        <p style={{ color: "#aaa", lineHeight: 1.8, marginBottom: 32 }}>{gameoverReason}</p>
        <div style={{ marginBottom: 32, background: "#111118", border: "1px solid #2a2a3a", borderRadius: 6, padding: 20 }}>
          <div style={{ fontSize: 11, color: "#555", marginBottom: 12 }}>TRAJETÓRIA</div>
          {history.map((h, i) => (
            <div key={i} style={{ fontSize: 12, color: "#555", marginBottom: 4, textAlign: "left" }}>
              <span style={{ color: "#333" }}>T{h.turn}:</span> {h.text}
            </div>
          ))}
        </div>
        <button onClick={() => { setPhase("intro"); setMessages([]); setHistory([]); setTurn(0); setMetrics(INITIAL_METRICS); setPlayerName(""); }}
          style={{ padding: "12px 32px", background: "#c0392b", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer", fontSize: 13, fontFamily: "Georgia, serif" }}>
          Novo Mandato
        </button>
      </div>
    </div>
  );

  // MAIN GAME
  return (
    <div style={{ minHeight: "100vh", display: "grid", gridTemplateColumns: "250px 1fr", gridTemplateRows: "50px 1fr auto" }}>

      {/* Header */}
      <div style={{ gridColumn: "1/-1", borderBottom: "1px solid #1a1a2e", padding: "0 20px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#07070f" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 11, letterSpacing: "0.3em", color: "#c0392b", textTransform: "uppercase" }}>Nos Bastidores</span>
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
        <div style={{ fontSize: 10, letterSpacing: "0.3em", color: "#555", marginBottom: 16, textTransform: "uppercase" }}>Situação</div>
        {METRIC_CONFIG.map((m) => <MetricBar key={m.key} {...m} value={metrics[m.key]} />)}
        <div style={{ marginTop: 24, borderTop: "1px solid #1a1a2e", paddingTop: 20 }}>
          <div style={{ fontSize: 10, letterSpacing: "0.3em", color: "#555", marginBottom: 12, textTransform: "uppercase" }}>Atores</div>
          {ACTORS.map(([name, role]) => (
            <div key={name} style={{ marginBottom: 7, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 12, color: activeChar === name ? "#f0e6d3" : "#555" }}>{name}</span>
              <span style={{ fontSize: 10, color: "#333" }}>{role}</span>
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
          <div style={{ fontSize: 15, lineHeight: 1.9, color: "#ccc", maxWidth: 680 }}>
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
                    <span style={{ color: "#c0392b", marginRight: 10, fontSize: 11 }}>{["I", "II", "III"][i]}</span>{opt}
                  </button>
                ))}
              </div>
            </>
          )}
          {(loading || typing) && (
            <div style={{ fontSize: 12, color: "#333" }}>{loading ? "Aguardando o destino..." : ""}</div>
          )}
        </div>
      </div>
    </div>
  );
}
