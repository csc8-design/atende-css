import { useEffect, useRef, useState } from "react";
import { CheckCheck, Clock, MessagesSquare, MessageSquarePlus, PauseCircle, Search, UserX } from "lucide-react";
import { ConversationWithContact } from "@/hooks/useConversations";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { getConversationWait, type WaitLevel } from "@/lib/conversationWait";
import { stripAgentSignature } from "@/lib/agentSignature";
import ChannelBadge from "@/components/shared/ChannelBadge";

interface ConversationListProps {
  conversations: ConversationWithContact[];
  loading: boolean;
  selectedId?: string;
  onSelect: (conversation: ConversationWithContact) => void;
  onNewConversation?: () => void;
  isMobile?: boolean;
}

type Filter = "all" | "open" | "pending" | "closed";

const FILTER_LABELS: Record<Filter, string> = {
  open: "Abertos",
  pending: "Pendentes",
  closed: "Encerrados",
  all: "Todos",
};

const matchesFilter = (c: ConversationWithContact, filter: Filter) =>
  filter === "all" ||
  (filter === "open" && c.status === "open") ||
  (filter === "pending" && c.status !== "resolved" && c.status !== "closed" && !c.assigned_agent_id && !c.department_id) ||
  (filter === "closed" && (c.status === "resolved" || c.status === "closed"));

const WAIT_BORDER: Record<WaitLevel, string> = {
  ok: "",
  warning: "shadow-[inset_3px_0_0_#d97706]",
  critical: "shadow-[inset_3px_0_0_hsl(var(--destructive))]",
};

const WAIT_PILL: Record<WaitLevel, string> = {
  ok: "bg-success/10 text-green-700",
  warning: "bg-warning/15 text-amber-700",
  critical: "bg-destructive/10 text-red-700",
};

const initialsOf = (name: string) => name
  .split(" ")
  .filter(Boolean)
  .map((part) => part[0])
  .join("")
  .slice(0, 2)
  .toUpperCase();

const avatarColorOf = (name: string, saturation = 50, lightness = 36) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return `hsl(${Math.abs(hash % 360)}, ${saturation}%, ${lightness}%)`;
};

const ConversationListSkeleton = () => (
  <div aria-hidden="true">
    {Array.from({ length: 7 }).map((_, index) => (
      <div key={index} className="flex items-center gap-2.5 px-3 py-2.5 border-b border-border/30">
        <Skeleton className="w-9 h-9 rounded-full shrink-0" />
        <div className="flex-1 space-y-1.5">
          <div className="flex justify-between gap-4">
            <Skeleton className="h-3" style={{ width: `${45 + ((index * 13) % 30)}%` }} />
            <Skeleton className="h-2.5 w-8" />
          </div>
          <Skeleton className="h-2.5" style={{ width: `${60 + ((index * 17) % 35)}%` }} />
          <Skeleton className="h-2.5 w-16" />
        </div>
      </div>
    ))}
  </div>
);

const ConversationList = ({ conversations, loading, selectedId, onSelect, onNewConversation, isMobile }: ConversationListProps) => {
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<Filter>("open");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const uniqueByContact = conversations.reduce((acc, conversation) => {
    if (!conversation.contacts) return acc;
    const existing = acc.get(conversation.contact_id);
    if (!existing || new Date(conversation.last_message_at || conversation.created_at) > new Date(existing.last_message_at || existing.created_at)) {
      acc.set(conversation.contact_id, conversation);
    }
    return acc;
  }, new Map<string, ConversationWithContact>());

  const query = search.trim().toLowerCase();
  const searched = Array.from(uniqueByContact.values()).filter((conversation) =>
    !query ||
    conversation.contacts.name?.toLowerCase().includes(query) ||
    conversation.contacts.phone?.toLowerCase().includes(query) ||
    conversation.assigned_profile?.full_name?.toLowerCase().includes(query) ||
    conversation.departments?.name?.toLowerCase().includes(query)
  );

  const filterCounts = (Object.keys(FILTER_LABELS) as Filter[]).reduce(
    (acc, current) => ({ ...acc, [current]: searched.filter((conversation) => matchesFilter(conversation, current)).length }),
    {} as Record<Filter, number>,
  );

  const filtered = searched
    .filter((conversation) => matchesFilter(conversation, filter))
    .sort((a, b) => new Date(b.last_message_at || b.created_at).getTime() - new Date(a.last_message_at || a.created_at).getTime());

  const filteredRef = useRef(filtered);
  filteredRef.current = filtered;
  useEffect(() => {
    if (isMobile) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (event.key === "/" && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (event.altKey && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        const list = filteredRef.current;
        if (!list.length) return;
        event.preventDefault();
        const index = list.findIndex((conversation) => conversation.id === selectedId);
        const next = event.key === "ArrowDown"
          ? list[Math.min(index + 1, list.length - 1)]
          : list[Math.max(index - 1, 0)];
        if (next && next.id !== selectedId) {
          onSelect(next);
          requestAnimationFrame(() => listRef.current?.querySelector(`[data-conv-id="${next.id}"]`)?.scrollIntoView({ block: "nearest" }));
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isMobile, selectedId, onSelect]);

  const openCount = Array.from(uniqueByContact.values()).filter((conversation) => conversation.status === "open").length;

  return (
    <div className={`${isMobile ? "w-full border-r border-border" : "w-[300px] xl:w-[340px] shrink-0 rounded-xl border border-border overflow-hidden"} flex flex-col bg-card h-full panel-enter-left`}>
      <div className="px-3.5 pt-3 border-b border-border">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-[17px] tracking-tight text-foreground">Conversas</h2>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold bg-accent text-accent-foreground px-2.5 py-0.5 rounded-full tabular-nums">
              {openCount} abertas
            </span>
            <button
              onClick={onNewConversation}
              className="w-[34px] h-[34px] grid place-items-center rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              title="Nova conversa"
              aria-label="Nova conversa"
            >
              <MessageSquarePlus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative mt-2.5">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            ref={searchRef}
            placeholder="Buscar cliente, agente ou departamento"
            title="Atalho: Ctrl+K · Alt+↑/↓ troca de conversa"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") { setSearch(""); event.currentTarget.blur(); }
              if (event.key === "Enter" && filtered[0]) { onSelect(filtered[0]); event.currentTarget.blur(); }
            }}
            className="w-full pl-8 pr-3 py-2 text-sm bg-background rounded-lg border border-border outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/15 text-foreground placeholder:text-muted-foreground"
          />
        </div>

        <div className="flex justify-between gap-1.5 mt-2.5 text-xs" role="tablist" aria-label="Filtrar conversas">
          {(["open", "pending", "closed", "all"] as const).map((current) => {
            const active = filter === current;
            const count = filterCounts[current];
            return (
              <button
                key={current}
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(current)}
                className={`inline-flex items-center gap-1 pb-2 border-b-2 whitespace-nowrap transition-colors ${
                  active ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {FILTER_LABELS[current]}
                {!loading && (
                  <span className={`tabular-nums text-[11px] font-medium rounded-full px-1.5 ${
                    current === "closed" || current === "all" ? "hidden 2xl:inline " : ""
                  }${current === "pending" && count > 0 ? "bg-destructive/10 text-destructive" : active ? "bg-accent text-accent-foreground" : "bg-secondary text-muted-foreground"}`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto scrollbar-thin p-1.5">
        {loading ? (
          <ConversationListSkeleton />
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center px-6 py-12 gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <MessagesSquare className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                {query ? "Nenhuma conversa encontrada" : `Nenhuma conversa em ${FILTER_LABELS[filter].toLowerCase()}`}
              </p>
              <p className="text-xs text-muted-foreground">
                {query ? "Tente outro nome, telefone, agente ou departamento." : "Quando chegar uma mensagem, ela aparece aqui."}
              </p>
            </div>
            {query ? (
              <button onClick={() => setSearch("")} className="text-xs font-medium text-primary hover:underline">Limpar busca</button>
            ) : onNewConversation && (
              <button onClick={onNewConversation} className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-3 py-1.5 text-xs font-medium hover:bg-primary/90 transition-colors">
                <MessageSquarePlus className="w-3.5 h-3.5" /> Nova conversa
              </button>
            )}
          </div>
        ) : (
          (() => {
            let lastDateLabel: string | null = null;
            return filtered.map((conversation, index) => {
              const wait = getConversationWait(conversation, now);
              const isSelected = selectedId === conversation.id;
              const agentName = conversation.assigned_profile?.full_name || "";
              const lastDate = conversation.last_message_at ? new Date(conversation.last_message_at) : null;
              const timeAgo = lastDate ? lastDate.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";
              let dateLabel = "";
              if (lastDate) {
                const today = new Date();
                const yesterday = new Date();
                yesterday.setDate(today.getDate() - 1);
                const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
                if (sameDay(lastDate, today)) dateLabel = "Hoje";
                else if (sameDay(lastDate, yesterday)) dateLabel = "Ontem";
                else dateLabel = lastDate.toLocaleDateString("pt-BR");
              }

              const lastMessage = conversation.last_message;
              let preview = "Sem mensagens";
              if (lastMessage) {
                const prefix = lastMessage.sender_type === "contact" || lastMessage.sender_type === "system" ? "" : "Você: ";
                if (lastMessage.message_type === "image") preview = `${prefix}Imagem`;
                else if (lastMessage.message_type === "video") preview = `${prefix}Vídeo`;
                else if (lastMessage.message_type === "audio") preview = `${prefix}Áudio`;
                else if (lastMessage.message_type === "document") preview = `${prefix}Documento`;
                else preview = `${prefix}${stripAgentSignature(lastMessage.content || "").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{20E3}]/gu, "").replace(/\*/g, "").trim()}`;
              }

              const showDateDivider = dateLabel && dateLabel !== lastDateLabel;
              if (dateLabel) lastDateLabel = dateLabel;
              const statusColor = conversation.status === "open" ? "bg-success" : conversation.status === "pending" ? "bg-warning" : conversation.status === "resolved" ? "bg-info" : "bg-muted-foreground";

              return (
                <div
                key={conversation.id}
                // Entrada em cascata: as primeiras conversas aparecem uma após a outra
                className="list-item-enter"
                style={{ animationDelay: `${Math.min(index, 16) * 28}ms` }}
              >
                  {showDateDivider && (
                    <div className="sticky -top-1.5 z-10 px-2 pt-2.5 pb-1 bg-card">
                      <span className="text-[11px] font-semibold text-muted-foreground">{dateLabel}</span>
                    </div>
                  )}
                  <button
                    data-conv-id={conversation.id}
                    onClick={() => onSelect(conversation)}
                    className={`group w-full flex items-start gap-3 px-3 py-3 rounded-[12px] text-left transition-colors ${
                      wait?.state === "waiting" ? WAIT_BORDER[wait.level] : ""
                    } ${isSelected ? "bg-orange-100" : "hover:bg-secondary"}`}
                  >
                    <div className="relative flex-shrink-0">
                      <Avatar className="w-11 h-11">
                        <AvatarImage src={conversation.contacts.avatar_url || undefined} alt={conversation.contacts.name} />
                        <AvatarFallback
                          className="text-sm font-semibold text-white"
                          style={{ backgroundColor: avatarColorOf(conversation.contacts.name || "") }}
                        >
                          {initialsOf(conversation.contacts.name || "?")}
                        </AvatarFallback>
                      </Avatar>
                      <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-card ${statusColor}`} />
                      {conversation.channel !== "whatsapp" && (
                        <div className="absolute -top-1 -right-1"><ChannelBadge channel={conversation.channel as any} /></div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-semibold text-foreground truncate">{conversation.contacts.name}</span>
                        <span className={`text-xs tabular-nums flex-shrink-0 ${conversation.unread_count > 0 ? "text-primary font-semibold" : "text-muted-foreground"}`}>{timeAgo}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <p className={`text-sm truncate ${conversation.unread_count > 0 ? "text-foreground font-medium" : "text-muted-foreground"}`}>{preview}</p>
                        {conversation.unread_count > 0 && (
                          <span className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold flex items-center justify-center tabular-nums">{conversation.unread_count}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-2 min-w-0">
                        {wait && (
                          <span
                            className={`min-w-0 truncate inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md ${
                              wait.state === "waiting" ? WAIT_PILL[wait.level] : wait.state === "standby" ? "bg-secondary text-slate-600" : "bg-success/10 text-green-700"
                            }`}
                            title={wait.state === "waiting" ? "Tempo desde a última mensagem do cliente" : wait.state === "standby" ? "Em stand-by: o tempo de espera está pausado" : "A última mensagem foi da equipe"}
                          >
                            {wait.state === "waiting" ? <Clock className="w-3 h-3 shrink-0" /> : wait.state === "standby" ? <PauseCircle className="w-3 h-3" /> : <CheckCheck className="w-3 h-3" />}
                            <span className="truncate">{wait.label}</span>
                          </span>
                        )}
                        <span className={`text-xs px-2 py-0.5 rounded-md font-semibold whitespace-nowrap shrink-0 ${conversation.departments?.name ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground"}`}>
                          {conversation.departments?.name || "Sem setor"}
                        </span>
                        <span className="ml-auto shrink-0 inline-flex items-center" title={agentName ? `Atendente: ${agentName}` : "Sem atendente"}>
                          {agentName ? (
                            <span className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0" style={{ backgroundColor: avatarColorOf(agentName, 45, 32) }}>{initialsOf(agentName)}</span>
                          ) : (
                            <span className="w-6 h-6 rounded-full flex items-center justify-center bg-destructive text-destructive-foreground shrink-0"><UserX className="w-3 h-3" /></span>
                          )}
                        </span>
                      </div>
                    </div>
                  </button>
                </div>
              );
            });
          })()
        )}
      </div>
    </div>
  );
};

export default ConversationList;
