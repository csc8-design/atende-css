import { useState, useCallback, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import ConversationList from "@/components/inbox/ConversationList";
import ChatArea from "@/components/inbox/ChatArea";
import ContactPanel from "@/components/inbox/ContactPanel";
import NewConversationModal from "@/components/inbox/NewConversationModal";
import { useConversations, ConversationWithContact } from "@/hooks/useConversations";
import { useAuth } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { supabase } from "@/integrations/supabase/client";

type ConversationPatch = Partial<ConversationWithContact> & { id: string };

const Inbox = () => {
  const { isAdmin } = useAuth();
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selected, setSelected] = useState<ConversationWithContact | null>(null);
  const [newConvOpen, setNewConvOpen] = useState(false);
  const [showContactPanel, setShowContactPanel] = useState(false);
  const [conversationPatches, setConversationPatches] = useState<Record<string, Partial<ConversationWithContact>>>({});
  const { conversations, loading, refetch } = useConversations();
  const [panelOpen, setPanelOpen] = useState<boolean>(() => (
    typeof window !== "undefined" && localStorage.getItem("inbox-panel-open") === "1"
  ));

  const mergedConversations = useMemo(() => conversations.map((conversation) => ({
    ...conversation,
    ...(conversationPatches[conversation.id] || {}),
  })), [conversations, conversationPatches]);

  const handleSelect = useCallback(async (conversation: ConversationWithContact) => {
    setSelected({ ...conversation, unread_count: isAdmin ? conversation.unread_count : 0 });
    if (!isAdmin) {
      setConversationPatches((prev) => ({
        ...prev,
        [conversation.id]: { ...(prev[conversation.id] || {}), unread_count: 0 },
      }));
    }
    if (!isAdmin && conversation.unread_count > 0) {
      await supabase.from("conversations").update({ unread_count: 0 }).eq("id", conversation.id);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!selected) return;
    const fresh = mergedConversations.find((c) => c.id === selected.id);
    if (fresh && fresh !== selected) setSelected(fresh);
  }, [mergedConversations, selected]);

  useEffect(() => {
    const convId = searchParams.get("conversation");
    if (!convId || loading) return;
    const conv = mergedConversations.find((c) => c.id === convId);
    if (conv && (!selected || selected.id !== convId)) {
      handleSelect(conv);
      searchParams.delete("conversation");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, mergedConversations, loading, selected, handleSelect, setSearchParams]);

  const handleConversationUpdate = async () => {
    const fresh = await refetch();
    setConversationPatches((prev) => {
      const next = { ...prev };
      fresh.forEach((conversation) => { delete next[conversation.id]; });
      return next;
    });
    setSelected((prev) => prev ? fresh.find((c) => c.id === prev.id) || null : null);
  };

  const handleConversationPatch = useCallback((patch: ConversationPatch) => {
    setConversationPatches((prev) => ({
      ...prev,
      [patch.id]: { ...(prev[patch.id] || {}), ...patch },
    }));
    setSelected((prev) => prev?.id === patch.id ? { ...prev, ...patch } : prev);
  }, []);

  const handleBack = () => {
    setSelected(null);
    setShowContactPanel(false);
  };

  const togglePanel = () => {
    setPanelOpen((current) => {
      localStorage.setItem("inbox-panel-open", current ? "0" : "1");
      return !current;
    });
  };

  useEffect(() => {
    const onResize = () => { if (window.innerWidth < 1280) setPanelOpen(false); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const hideBottomNav = isMobile && !!selected;

  if (isMobile) {
    return (
      <AppLayout hideBottomNav={hideBottomNav}>
        <div className={`flex flex-col ${hideBottomNav ? "h-[100dvh]" : "h-[calc(100dvh-56px)]"}`}>
          {!selected ? (
            <ConversationList
              conversations={mergedConversations}
              loading={loading}
              selectedId={selected?.id}
              onSelect={handleSelect}
              onNewConversation={() => setNewConvOpen(true)}
              isMobile
            />
          ) : showContactPanel ? (
            <ContactPanel
              conversation={selected}
              onConversationUpdate={handleConversationUpdate}
              onConversationPatch={handleConversationPatch}
              isMobile
              onBack={() => setShowContactPanel(false)}
            />
          ) : (
            <ChatArea
              conversation={selected}
              onConversationPatch={handleConversationPatch}
              isMobile
              onBack={handleBack}
              onShowContact={() => setShowContactPanel(true)}
            />
          )}
        </div>
        <NewConversationModal
          open={newConvOpen}
          onClose={() => setNewConvOpen(false)}
          onConversationCreated={async (id) => {
            const fresh = await refetch();
            const conv = fresh.find((c) => c.id === id);
            if (conv) setSelected(conv);
          }}
        />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="flex h-screen overflow-hidden gap-2.5 p-2.5 bg-background">
        <ConversationList
          conversations={mergedConversations}
          loading={loading}
          selectedId={selected?.id}
          onSelect={handleSelect}
          onNewConversation={() => setNewConvOpen(true)}
        />
        <div className="flex-1 min-w-0 flex panel-enter">
          <ChatArea
            conversation={selected}
            onConversationPatch={handleConversationPatch}
            onShowContact={togglePanel}
            contactPanelOpen={panelOpen}
          />
          <div className={`shrink-0 overflow-hidden transition-[width] duration-200 ${panelOpen && selected ? "w-[290px] ml-2.5 rounded-xl border border-border" : "w-0"}`}>
            <ContactPanel
              conversation={selected}
              onConversationUpdate={handleConversationUpdate}
              onConversationPatch={handleConversationPatch}
            />
          </div>
        </div>
      </div>
      <NewConversationModal
        open={newConvOpen}
        onClose={() => setNewConvOpen(false)}
        onConversationCreated={async (id) => {
          const fresh = await refetch();
          const conv = fresh.find((c) => c.id === id);
          if (conv) setSelected(conv);
        }}
      />
    </AppLayout>
  );
};

export default Inbox;
