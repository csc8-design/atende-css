import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import AppLayout from "@/components/layout/AppLayout";
import { useAuth } from "@/contexts/AuthContext";
import { useConversations, type ConversationWithContact } from "@/hooks/useConversations";
import { getConversationWait, formatWait, type WaitInfo, type WaitLevel } from "@/lib/conversationWait";
import { stripAgentSignature } from "@/lib/agentSignature";
import {
  responseSamples,
  summarize,
  previousBusinessDayStart,
  formatDuration,
  type MsgLite,
} from "@/lib/teamMetrics";
import { fetchAllRows } from "@/lib/paginatedFetch";
import { supabase } from "@/integrations/supabase/client";

// Prévia da mensagem sem emojis e sem os * do negrito do WhatsApp
const cleanPreview = (text: string) =>
  text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{20E3}]/gu, "")
    .replace(/[*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const MEDIA_LABEL: Record<string, string> = { image: "Imagem", audio: "Áudio", video: "Vídeo", document: "Documento", sticker: "Figurinha" };

const nameColor = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return `hsl(${Math.abs(hash % 360)}, 50%, 36%)`;
};
const initialsOf = (name: string) =>
  name.split(/\s+[-–|]\s+/)[0].split(" ").filter(Boolean).map((n) => n[0]).join("").slice(0, 2).toUpperCase() || "?";
const firstName = (full?: string | null) => (full || "").split(/\s+[-–|]\s+/)[0].split(/\s+/)[0] || "";
const splitName = (full: string) => {
  const [name, sector] = full.split(/\s+[-–|]\s+/);
  return { name: name || full, sector: sector || "" };
};

const WAIT_PILL: Record<WaitLevel, string> = {
  ok: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
  warning: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
  critical: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300",
};
const WAIT_BAR: Record<WaitLevel, string> = { ok: "bg-emerald-500", warning: "bg-amber-500", critical: "bg-red-500" };
const levelOf = (minutes: number): WaitLevel => (minutes > 60 ? "critical" : minutes > 10 ? "warning" : "ok");

type Waiting = { conv: ConversationWithContact; wait: WaitInfo };
type Tab = "mine" | "unassigned" | "all";
type Scope = "team" | "me";

// Quem espera há mais de 7 dias provavelmente abandonou a conversa: fica separado
const OLD_MINUTES = 7 * 24 * 60;

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
};

interface Profile { user_id: string; full_name: string; avatar_url: string | null }
interface ClosedRow { assigned_agent_id: string | null; closed_at: string }

/** Variação em relação ao último dia útil, já dizendo se é boa ou ruim */
function Delta({ diff, better, format, label }: { diff: number | null; better: "up" | "down"; format: (n: number) => string; label: string }) {
  if (diff == null || !Number.isFinite(diff)) return null;
  if (Math.abs(diff) < 0.0001) {
    return <span className="text-[11px] font-medium text-muted-foreground">= {label}</span>;
  }
  const up = diff > 0;
  const good = better === "up" ? up : !up;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold px-1.5 py-0.5 rounded-md ${
        good ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"
      }`}
      title={`Comparado com ${label.replace("vs ", "")} até este horário`}
    >
      {up ? "+" : "−"}{format(Math.abs(diff))} {label}
    </span>
  );
}

function Ring({ value, size = 44 }: { value: number | null; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const v = value ?? 0;
  const color = v >= 0.8 ? "hsl(152 60% 40%)" : v >= 0.5 ? "hsl(38 92% 50%)" : "hsl(0 72% 51%)";
  return (
    <svg width={size} height={size} className="-rotate-90 shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="hsl(var(--secondary))" strokeWidth={5} />
      {value != null && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`}
          className="transition-all duration-700"
        />
      )}
    </svg>
  );
}

function KpiCard({
  label, value, delta, footer, side, loading,
}: {
  label: string; value: ReactNode; delta?: ReactNode; footer?: ReactNode; side?: ReactNode; loading?: boolean;
}) {
  return (
    <div className="bg-card rounded-xl border border-border p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex items-end justify-between gap-3 mt-2.5">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap">
            <p className="text-[28px] leading-none font-semibold tracking-tight text-foreground tabular-nums">
              {loading ? <span className="inline-block w-16 h-7 rounded bg-secondary animate-pulse align-middle" /> : value}
            </p>
            {!loading && delta}
          </div>
        </div>
        {!loading && side}
      </div>
      <div className="mt-3 text-xs text-muted-foreground min-h-[16px]">{loading ? "" : footer}</div>
    </div>
  );
}

const Dashboard = () => {
  const { user, profile, isAdmin, isManager } = useAuth();
  const showTeam = isAdmin || isManager;
  const { conversations, loading } = useConversations();
  const [now, setNow] = useState(Date.now());
  const [tab, setTab] = useState<Tab>("mine");
  const [scope, setScope] = useState<Scope>(showTeam ? "team" : "me");
  const [showOld, setShowOld] = useState(false);
  const [msgs, setMsgs] = useState<MsgLite[] | null>(null);
  const [closed, setClosed] = useState<ClosedRow[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);

  // Mensagens e encerramentos desde o último dia útil (para comparar com hoje)
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const load = async () => {
      const since = previousBusinessDayStart().toISOString();
      const [m, c, p] = await Promise.all([
        fetchAllRows<MsgLite>((from, to) =>
          supabase.from("messages")
            .select("conversation_id, sender_type, sender_id, created_at, metadata")
            .gte("created_at", since)
            .order("created_at", { ascending: true })
            .range(from, to),
        ),
        fetchAllRows<ClosedRow>((from, to) =>
          supabase.from("conversations")
            .select("assigned_agent_id, closed_at")
            .eq("status", "closed")
            .gte("closed_at", since)
            .range(from, to),
        ),
        supabase.from("profiles").select("user_id, full_name, avatar_url"),
      ]);
      if (cancelled) return;
      setMsgs(m.rows);
      setClosed(c.rows);
      const map: Record<string, Profile> = {};
      ((p.data as Profile[]) || []).forEach((x) => { map[x.user_id] = x; });
      setProfiles(map);
    };
    load();
    const t = setInterval(load, 2 * 60000);
    return () => { cancelled = true; clearInterval(t); };
  }, [user]);

  // ---------- Fila: quem está esperando resposta agora ----------
  const queue = useMemo(() => {
    const byContact = new Map<string, ConversationWithContact>();
    for (const c of conversations) {
      if (!c.contacts) continue;
      const ex = byContact.get(c.contact_id);
      if (!ex || new Date(c.last_message_at || c.created_at) > new Date(ex.last_message_at || ex.created_at)) {
        byContact.set(c.contact_id, c);
      }
    }
    const open = [...byContact.values()].filter((c) => c.status === "open" || c.status === "pending");
    const withWait = open.map((conv) => ({ conv, wait: getConversationWait(conv, now) }));
    const allWaiting: Waiting[] = withWait
      .filter((w): w is Waiting => w.wait?.state === "waiting")
      .sort((a, b) => b.wait.minutes - a.wait.minutes);
    const oldCount = allWaiting.filter((w) => w.wait.minutes > OLD_MINUTES).length;
    const waiting = showOld ? allWaiting : allWaiting.filter((w) => w.wait.minutes <= OLD_MINUTES);
    const mine = waiting.filter((w) => w.conv.assigned_agent_id === user?.id);
    const unassigned = waiting.filter((w) => !w.conv.assigned_agent_id);

    const depts = new Map<string, { name: string; count: number; oldest: number }>();
    for (const w of waiting) {
      const name = w.conv.departments?.name || "Sem setor";
      const d = depts.get(name) || { name, count: 0, oldest: 0 };
      d.count++;
      d.oldest = Math.max(d.oldest, w.wait.minutes);
      depts.set(name, d);
    }
    return { open, waiting, mine, unassigned, oldCount, depts: [...depts.values()].sort((a, b) => b.count - a.count) };
  }, [conversations, now, user?.id, showOld]);

  // ---------- Desempenho: hoje x último dia útil até este horário ----------
  const perf = useMemo(() => {
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const prevStart = previousBusinessDayStart(new Date(now));
    const prevCutoff = prevStart.getTime() + (now - todayStart.getTime());
    const prevLabel = prevStart.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "");
    const mineOnly = scope === "me";
    const inScope = (agentId: string | null) => !mineOnly || agentId === user?.id;

    const samples = responseSamples(msgs || []);
    const today = samples.filter((s) => s.at >= todayStart.getTime() && inScope(s.agentId));
    const prev = samples.filter((s) => s.at >= prevStart.getTime() && s.at <= prevCutoff && inScope(s.agentId));
    const closedToday = closed.filter((c) => new Date(c.closed_at).getTime() >= todayStart.getTime() && inScope(c.assigned_agent_id));
    const closedPrev = closed.filter((c) => {
      const t = new Date(c.closed_at).getTime();
      return t >= prevStart.getTime() && t <= prevCutoff && inScope(c.assigned_agent_id);
    });

    // Movimento por hora (hoje)
    const assigned = new Map(conversations.map((c) => [c.id, c.assigned_agent_id]));
    const hours = Array.from({ length: 13 }, (_, i) => ({ hour: `${i + 7}h`, clientes: 0, respostas: 0 }));
    for (const m of msgs || []) {
      const d = new Date(m.created_at);
      if (d.getTime() < todayStart.getTime()) continue;
      const idx = d.getHours() - 7;
      if (idx < 0 || idx >= hours.length) continue;
      if (m.sender_type === "contact" && (!mineOnly || assigned.get(m.conversation_id) === user?.id)) hours[idx].clientes++;
      if (m.sender_type === "agent" && inScope(m.sender_id)) hours[idx].respostas++;
    }

    // Por atendente
    const ids = new Set<string>();
    today.forEach((s) => s.agentId && ids.add(s.agentId));
    queue.open.forEach((c) => c.assigned_agent_id && ids.add(c.assigned_agent_id));
    const agents = [...ids].filter((id) => profiles[id]).map((id) => {
      const s = summarize(today.filter((x) => x.agentId === id));
      const w = queue.waiting.filter((x) => x.conv.assigned_agent_id === id);
      return {
        id,
        name: profiles[id].full_name,
        avatar: profiles[id].avatar_url,
        open: queue.open.filter((c) => c.assigned_agent_id === id).length,
        waiting: w.length,
        oldest: w.length ? Math.max(...w.map((x) => x.wait.minutes)) : 0,
        ...s,
        closed: closedToday.filter((c) => c.assigned_agent_id === id).length,
      };
    }).sort((a, b) => b.waiting - a.waiting || b.oldest - a.oldest || b.responses - a.responses);

    return {
      today: summarize(today),
      prev: summarize(prev),
      closedToday: closedToday.length,
      closedPrev: closedPrev.length,
      prevLabel,
      hours,
      agents,
    };
  }, [msgs, closed, profiles, now, scope, user?.id, queue, conversations]);

  const metricsLoading = msgs === null;
  const list = tab === "mine" ? queue.mine : tab === "unassigned" ? queue.unassigned : queue.waiting;
  const scopeWaiting = scope === "me" ? queue.mine : queue.waiting;
  const count = (lvl: WaitLevel) => scopeWaiting.filter((w) => w.wait.level === lvl).length;
  const levels = { ok: count("ok"), warning: count("warning"), critical: count("critical") };
  const maxDept = Math.max(1, ...queue.depts.map((d) => d.count));
  const dateLabel = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const pct = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)}%`);
  const sameDayLabel = `vs ${perf.prevLabel}`;

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "mine", label: "Minhas", count: queue.mine.length },
    { key: "unassigned", label: "Sem atendente", count: queue.unassigned.length },
    { key: "all", label: showTeam ? "Todas" : "Meus setores", count: queue.waiting.length },
  ];

  return (
    <AppLayout>
      <div className="p-5 lg:p-7 max-w-[1400px] mx-auto space-y-5">
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-foreground">
              {greeting()}{firstName(profile?.full_name) ? `, ${firstName(profile?.full_name)}` : ""}
            </h1>
            <p className="text-muted-foreground text-sm mt-0.5 first-letter:uppercase">
              {dateLabel}
              {!loading && (
                <>
                  {" · "}
                  {queue.mine.length === 0
                    ? "nenhum cliente esperando sua resposta"
                    : queue.mine.length === 1
                    ? "1 cliente esperando sua resposta"
                    : `${queue.mine.length} clientes esperando sua resposta`}
                </>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {showTeam && (
              <div className="inline-flex p-0.5 rounded-lg bg-secondary text-xs font-semibold">
                {(["team", "me"] as Scope[]).map((s) => (
                  <button
                    key={s}
                    onClick={() => setScope(s)}
                    className={`h-8 px-3 rounded-md transition-colors ${scope === s ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {s === "team" ? "Equipe" : "Só eu"}
                  </button>
                ))}
              </div>
            )}
            <Link
              to={queue.mine[0] ? `/inbox?conversation=${queue.mine[0].conv.id}` : "/inbox"}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
            >
              {queue.mine[0] ? "Atender o mais antigo" : "Ir para o Atendimento"}
            </Link>
          </div>
        </div>

        {/* Indicadores */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <KpiCard
            label={scope === "me" ? "Esperando sua resposta" : "Clientes esperando resposta"}
            loading={loading}
            value={scopeWaiting.length}
            side={
              scopeWaiting.length > 0 ? (
                <div className="w-28">
                  <div className="flex h-2 rounded-full overflow-hidden bg-secondary">
                    {(["ok", "warning", "critical"] as WaitLevel[]).map((l) =>
                      levels[l] ? <div key={l} className={WAIT_BAR[l]} style={{ width: `${(levels[l] / scopeWaiting.length) * 100}%` }} /> : null,
                    )}
                  </div>
                  <div className="flex justify-between text-[10px] text-muted-foreground mt-1 tabular-nums">
                    <span>{levels.ok} ok</span>
                    <span>{levels.warning} atenção</span>
                    <span>{levels.critical} crít.</span>
                  </div>
                </div>
              ) : undefined
            }
            footer={
              scopeWaiting.length === 0
                ? "Tudo respondido"
                : `Mais antigo: ${formatWait(scopeWaiting[0].wait.minutes)} · ${queue.unassigned.length} sem atendente`
            }
          />
          <KpiCard
            label="Tempo médio de resposta"
            loading={metricsLoading}
            value={formatDuration(perf.today.avgSeconds)}
            delta={
              perf.today.avgSeconds != null && perf.prev.avgSeconds != null ? (
                <Delta diff={perf.today.avgSeconds - perf.prev.avgSeconds} better="down" format={(n) => formatDuration(n)} label={sameDayLabel} />
              ) : undefined
            }
            footer={perf.today.responses ? `${perf.today.responses} respostas hoje · horário comercial` : "Nenhuma resposta hoje ainda"}
          />
          <KpiCard
            label="Respondidas em até 10 min"
            loading={metricsLoading}
            value={pct(perf.today.withinTarget)}
            side={<Ring value={perf.today.withinTarget} />}
            delta={
              perf.today.withinTarget != null && perf.prev.withinTarget != null ? (
                <Delta
                  diff={(perf.today.withinTarget - perf.prev.withinTarget) * 100}
                  better="up"
                  format={(n) => `${Math.round(n)} p.p.`}
                  label={sameDayLabel}
                />
              ) : undefined
            }
            footer="Meta do SLA: responder em até 10 minutos"
          />
          <KpiCard
            label="Atendimentos encerrados hoje"
            loading={metricsLoading}
            value={perf.closedToday}
            delta={<Delta diff={perf.closedToday - perf.closedPrev} better="up" format={(n) => String(n)} label={sameDayLabel} />}
            footer={`${scope === "me" ? queue.open.filter((c) => c.assigned_agent_id === user?.id).length : queue.open.length} conversas abertas agora`}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* Quem está esperando */}
          <div className="lg:col-span-2 bg-card rounded-xl border border-border overflow-hidden">
            <div className="px-5 pt-4 pb-3 border-b border-border">
              <h3 className="font-semibold text-foreground">Esperando atendimento</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Clientes cuja última mensagem ainda não foi respondida, do mais antigo para o mais novo</p>
              <div className="flex flex-wrap items-center gap-1 mt-3">
                {tabs.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => setTab(t.key)}
                    className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      tab === t.key ? "bg-accent text-accent-foreground dark:text-blue-300" : "text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    {t.label}
                    <span className={`tabular-nums px-1.5 rounded-full text-[11px] ${tab === t.key ? "bg-card" : "bg-secondary"}`}>{loading ? "…" : t.count}</span>
                  </button>
                ))}
                {!loading && queue.oldCount > 0 && (
                  <label className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
                    <input type="checkbox" checked={showOld} onChange={(e) => setShowOld(e.target.checked)} className="accent-[hsl(var(--primary))]" />
                    Mostrar paradas há mais de 7 dias ({queue.oldCount})
                  </label>
                )}
              </div>
            </div>

            <div className="h-[440px] overflow-y-auto scrollbar-thin p-2">
              {loading ? (
                <div className="space-y-2 p-2">
                  {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-14 rounded-lg bg-secondary/60 animate-pulse" />)}
                </div>
              ) : list.length === 0 ? (
                <div className="h-full grid place-items-center text-center">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {tab === "mine" ? "Ninguém esperando sua resposta" : tab === "unassigned" ? "Nenhum cliente sem atendente" : "Nenhum cliente esperando"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">Quando um cliente mandar mensagem, ele aparece aqui.</p>
                  </div>
                </div>
              ) : (
                list.map(({ conv, wait }) => {
                  const lm = conv.last_message;
                  const preview = lm?.content ? cleanPreview(stripAgentSignature(lm.content)) : MEDIA_LABEL[lm?.message_type || ""] || "";
                  const name = conv.contacts?.name || "Sem nome";
                  return (
                    <Link
                      key={conv.id}
                      to={`/inbox?conversation=${conv.id}`}
                      className="group flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-secondary transition-colors"
                    >
                      <div className="relative shrink-0">
                        {conv.contacts?.avatar_url ? (
                          <img src={conv.contacts.avatar_url} alt="" className="w-10 h-10 rounded-full object-cover" />
                        ) : (
                          <div className="w-10 h-10 rounded-full grid place-items-center text-xs font-semibold text-white" style={{ backgroundColor: nameColor(name) }}>
                            {initialsOf(name)}
                          </div>
                        )}
                        <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-card ${WAIT_BAR[wait.level]}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-foreground truncate">{name}</p>
                          {conv.unread_count > 0 && (
                            <span className="bg-primary text-primary-foreground text-[10px] font-bold min-w-[18px] h-[18px] px-1 rounded-full grid place-items-center shrink-0">
                              {conv.unread_count}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground truncate">{preview || "—"}</p>
                        <div className="flex items-center gap-1.5 mt-1 text-[11px] text-muted-foreground">
                          {conv.departments?.name && <span className="px-1.5 py-px rounded bg-secondary font-medium">{conv.departments.name}</span>}
                          {tab !== "mine" && (
                            <span className="truncate">
                              {conv.assigned_profile?.full_name ? `com ${firstName(conv.assigned_profile.full_name)}` : "sem atendente"}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${WAIT_PILL[wait.level]}`}>
                          {formatWait(wait.minutes)}
                        </span>
                        <span className="text-[11px] font-semibold text-primary dark:text-blue-300 opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-0.5">
                          Responder
                        </span>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>

          <div className="space-y-4">
            {/* Movimento de hoje */}
            <div className="bg-card rounded-xl border border-border p-5">
              <h3 className="font-semibold text-foreground">
                Movimento de hoje
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">Mensagens de clientes x respostas, por hora</p>
              <div className="h-[150px] mt-3 -ml-3">
                {metricsLoading ? (
                  <div className="h-full ml-3 rounded-lg bg-secondary/60 animate-pulse" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={perf.hours} barGap={1} barCategoryGap="22%">
                      <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                      <XAxis dataKey="hour" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" tickLine={false} axisLine={false} interval={1} />
                      <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" tickLine={false} axisLine={false} width={30} allowDecimals={false} />
                      <Tooltip
                        cursor={{ fill: "hsl(var(--secondary))" }}
                        contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                      />
                      <Bar dataKey="clientes" name="Clientes" fill="hsl(215 20% 75%)" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="respostas" name="Respostas" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-1">
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-[hsl(215_20%_75%)]" />Clientes</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-primary" />Respostas</span>
              </div>
            </div>

            {/* Fila por setor */}
            <div className="bg-card rounded-xl border border-border p-5">
              <h3 className="font-semibold text-foreground">
                Fila por setor
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">Clientes esperando resposta</p>
              <div className="space-y-2.5 mt-3">
                {loading ? (
                  <div className="h-16 rounded-lg bg-secondary/60 animate-pulse" />
                ) : queue.depts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum cliente esperando</p>
                ) : (
                  queue.depts.map((d) => (
                    <div key={d.name}>
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-foreground truncate">{d.name}</span>
                        <span className="text-muted-foreground tabular-nums shrink-0">
                          <span className="font-semibold text-foreground">{d.count}</span> · até {formatWait(d.oldest)}
                        </span>
                      </div>
                      <div className="h-1.5 mt-1 rounded-full bg-secondary overflow-hidden">
                        <div className={`h-full rounded-full ${WAIT_BAR[levelOf(d.oldest)]}`} style={{ width: `${(d.count / maxDept) * 100}%` }} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Desempenho da equipe (gestores) */}
        {showTeam && scope === "team" && (
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="font-semibold text-foreground">
                  Desempenho da equipe hoje
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">Quem tem cliente esperando aparece primeiro. Tempos em horário comercial.</p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" />até 10 min</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500" />até 30 min</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" />mais de 30 min</span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground bg-secondary/50">
                    <th className="font-semibold px-5 py-2.5">Atendente</th>
                    <th className="font-semibold px-3 py-2.5">Esperando</th>
                    <th className="font-semibold px-3 py-2.5 text-right">Abertas</th>
                    <th className="font-semibold px-3 py-2.5 text-right">Respostas</th>
                    <th className="font-semibold px-3 py-2.5">Tempo médio</th>
                    <th className="font-semibold px-3 py-2.5">Em até 10 min</th>
                    <th className="font-semibold px-5 py-2.5 text-right">Encerrados</th>
                  </tr>
                </thead>
                <tbody>
                  {metricsLoading || loading ? (
                    <tr><td colSpan={7} className="px-5 py-6"><div className="h-20 rounded-lg bg-secondary/60 animate-pulse" /></td></tr>
                  ) : perf.agents.length === 0 ? (
                    <tr><td colSpan={7} className="px-5 py-8 text-center text-muted-foreground">Nenhum atendimento hoje ainda</td></tr>
                  ) : (
                    perf.agents.map((a) => {
                      const { name, sector } = splitName(a.name);
                      const avgTone = a.avgSeconds == null ? "bg-secondary" : a.avgSeconds <= 600 ? "bg-emerald-500" : a.avgSeconds <= 1800 ? "bg-amber-500" : "bg-red-500";
                      return (
                        <tr key={a.id} className="border-t border-border hover:bg-secondary/40 transition-colors">
                          <td className="px-5 py-2.5">
                            <div className="flex items-center gap-2.5">
                              {a.avatar ? (
                                <img src={a.avatar} alt="" className="w-8 h-8 rounded-full object-cover" />
                              ) : (
                                <div className="w-8 h-8 rounded-full grid place-items-center text-[11px] font-semibold text-white" style={{ backgroundColor: nameColor(a.name) }}>
                                  {initialsOf(a.name)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-semibold text-foreground truncate">{name}</p>
                                {sector && <p className="text-[11px] text-muted-foreground truncate">{sector}</p>}
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            {a.waiting ? (
                              <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${WAIT_PILL[levelOf(a.oldest)]}`}>
                                {a.waiting} · {formatWait(a.oldest)}
                              </span>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">em dia</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{a.open}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{a.responses}</td>
                          <td className="px-3 py-2.5">
                            <span className="inline-flex items-center gap-1.5 tabular-nums">
                              <span className={`w-2 h-2 rounded-full ${avgTone}`} />
                              {formatDuration(a.avgSeconds)}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            {a.withinTarget == null ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <div className="flex items-center gap-2">
                                <div className="w-20 h-1.5 rounded-full bg-secondary overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${a.withinTarget >= 0.8 ? "bg-emerald-500" : a.withinTarget >= 0.5 ? "bg-amber-500" : "bg-red-500"}`}
                                    style={{ width: `${a.withinTarget * 100}%` }}
                                  />
                                </div>
                                <span className="tabular-nums text-muted-foreground">{pct(a.withinTarget)}</span>
                              </div>
                            )}
                          </td>
                          <td className="px-5 py-2.5 text-right tabular-nums">{a.closed}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default Dashboard;
