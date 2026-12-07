import cssCompanyLogo from "@/assets/atendecss_logo.png.asset.json";
import cbmaqCompanyLogo from "@/assets/atendecbmaq_logo.png.asset.json";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Bookmark,
  Brain,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquare,
  Moon,
  Settings,
  Star,
  Sun,
  Timer,
  TrendingUp,
  User,
  Users,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import NotificationBell from "./NotificationBell";
import { useBranding } from "@/hooks/useBranding";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { EVOLUTION_ENABLED } from "@/lib/features";
import { supabase } from "@/integrations/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type NavItem = {
  icon: LucideIcon;
  label: string;
  path: string;
  roles: string[];
  section: "GERAL" | "COMERCIAL" | "SISTEMA";
  exact?: boolean;
  requiresComercial?: boolean;
  requiresQualEmail?: boolean;
  requiresEvolution?: boolean;
  children?: NavItem[];
};

const SECTION_ORDER = ["GERAL", "COMERCIAL", "SISTEMA"] as const;

const COMPANY_LINKS = [
  {
    name: "AtendeCSS",
    description: "Bicicletas elétricas e patinetes",
    url: "https://atendecss.appcbmaq.com.br/",
    short: "CSS",
    logo: cssCompanyLogo.url,
    current: true,
  },
  {
    name: "AtendeCBMaq",
    description: "Máquinas pesadas e equipamentos",
    url: "https://atendimento.appcbmaq.com.br/",
    short: "CB",
    logo: cbmaqCompanyLogo.url,
    current: false,
  },
];

const OTHER_SYSTEMS = [
  { name: "ComprasCBMaq", url: "https://compras.appcbmaq.com.br/" },
  { name: "WMS CBMaq", url: "http://wms.cbmaq.com.br/inicio/" },
  { name: "Vendas Online CBMaq", url: "http://vendasonline.cbmaq.com.br/ecommerce" },
  { name: "SISGov", url: "https://sisgov.cbmaq.com.br/" },
  { name: "Serviços CBMaq", url: "https://servicos.cbmaq.com.br/" },
].map((system) => ({ ...system, host: new URL(system.url).hostname }));

const allNavItems: NavItem[] = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/", roles: ["admin", "manager"], section: "GERAL", exact: true },
  { icon: MessageSquare, label: "Atendimento", path: "/inbox", roles: ["admin", "manager", "agent"], section: "GERAL" },
  {
    icon: BriefcaseBusiness,
    label: "Carteira de Clientes",
    path: "/carteira",
    roles: ["admin", "manager", "agent"],
    section: "COMERCIAL",
    children: [
      { icon: Bookmark, label: "Minha Carteira", path: "/minha-carteira", roles: ["admin", "manager", "agent"], section: "COMERCIAL" },
      { icon: BarChart3, label: "Análise de Interações", path: "/carteira/analise", roles: ["admin", "manager"], section: "COMERCIAL" },
    ],
  },
  { icon: Brain, label: "Qualificação IA", path: "/qualificacao", roles: ["admin", "manager", "agent"], section: "COMERCIAL", requiresQualEmail: true, requiresEvolution: true },
  { icon: Timer, label: "SLA - Atendimento", path: "/sla", roles: ["admin", "manager"], section: "COMERCIAL" },
  { icon: Megaphone, label: "Campanhas", path: "/campaigns", roles: ["admin", "manager", "agent"], section: "COMERCIAL", requiresQualEmail: true },
  {
    icon: Wrench,
    label: "Utilitários",
    path: "/utilitarios",
    roles: ["admin", "manager", "agent"],
    section: "SISTEMA",
    children: [
      { icon: Activity, label: "Monitoramento", path: "/monitoring", roles: ["admin", "manager"], section: "SISTEMA" },
      { icon: Brain, label: "IA & Chatbot", path: "/chatbot", roles: ["admin", "manager"], section: "SISTEMA" },
      { icon: Users, label: "Contatos", path: "/contacts", roles: ["admin", "manager", "agent"], section: "SISTEMA" },
      { icon: BarChart3, label: "Relatórios", path: "/reports", roles: ["admin", "manager"], section: "SISTEMA" },
      { icon: Star, label: "Avaliações", path: "/satisfaction", roles: ["admin", "manager"], section: "SISTEMA" },
      { icon: TrendingUp, label: "CRM", path: "/crm", roles: ["admin", "manager", "agent"], section: "SISTEMA", requiresComercial: true },
    ],
  },
  { icon: Settings, label: "Configurações", path: "/settings", roles: ["admin", "manager", "agent"], section: "SISTEMA" },
];

const AppSidebar = () => {
  const [collapsed, setCollapsed] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isInComercial, setIsInComercial] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { profile, user, roles, signOut } = useAuth();
  const { branding } = useBranding();

  useEffect(() => {
    if (!user) return;
    if (roles.includes("admin") || roles.includes("manager")) {
      setIsInComercial(true);
      return;
    }
    (async () => {
      const { data: departments } = await supabase.from("departments").select("id").ilike("name", "Comercial%");
      const ids = (departments || []).map((department) => department.id);
      if (!ids.length) { setIsInComercial(false); return; }
      const { data } = await supabase
        .from("agent_departments")
        .select("id")
        .eq("agent_id", user.id)
        .in("department_id", ids)
        .limit(1);
      setIsInComercial(!!data?.length);
    })();
  }, [user, roles]);

  useEffect(() => {
    if (!user) return;
    const fetchUnread = async () => {
      const { count } = await supabase
        .from("conversations")
        .select("*", { count: "exact", head: true })
        .gt("unread_count", 0)
        .in("status", ["open", "pending"]);
      setUnreadCount(count || 0);
    };
    fetchUnread();
    const channel = supabase
      .channel("unread-conv-count")
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, fetchUnread)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user]);

  const isDark = theme === "dark" || (theme === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const isAgent = !roles.includes("admin") && !roles.includes("manager");
  const hasQualEmailAccess = roles.includes("admin") || roles.includes("manager");
  const displayName = (profile?.full_name || "Usuário").split(/\s+[-–|]\s+/)[0];
  const initials = displayName.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  const roleName = roles.includes("admin") ? "Administrador" : roles.includes("manager") ? "Gerente" : "Agente";
  const activeLogo = branding.logo_url || "/css-logo.png";

  const filterItem = (item: NavItem): NavItem | null => {
    if (!item.roles.some((role) => roles.includes(role as any))) return null;
    if (item.requiresComercial && !isInComercial) return null;
    if (item.requiresQualEmail && !hasQualEmailAccess) return null;
    if (item.requiresEvolution && !EVOLUTION_ENABLED) return null;
    if (!item.children) return item;
    const children = item.children.map(filterItem).filter(Boolean) as NavItem[];
    return children.length ? { ...item, children } : null;
  };

  const navItems = allNavItems.map(filterItem).filter(Boolean) as NavItem[];
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    allNavItems.forEach((item) => {
      if (item.children) initial[item.path] = item.children.some((child) => location.pathname.startsWith(child.path));
    });
    return initial;
  });

  const itemBase = "group relative flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors";
  const itemActive = "bg-sidebar-accent text-sidebar-accent-foreground font-semibold sidebar-item-active";
  const itemIdle = "text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-accent-foreground";

  const NavIcon = ({ icon: Icon, active, small }: { icon: LucideIcon; active: boolean; small?: boolean }) => (
    <Icon aria-hidden="true" className={`flex-shrink-0 transition-colors ${small ? "w-4 h-4" : "w-[18px] h-[18px]"} ${active ? "text-sidebar-accent-foreground" : "text-sidebar-foreground/70 group-hover:text-sidebar-accent-foreground"}`} />
  );

  const renderNavEntry = (item: NavItem) => {
    if (item.children) {
      const anyChildActive = item.children.some((child) => location.pathname.startsWith(child.path));
      const isOpen = openGroups[item.path] ?? anyChildActive;
      if (collapsed) {
        return (
          <Link key={item.path} to={item.children[0].path} title={item.label} className={`${itemBase} justify-center ${anyChildActive ? itemActive : itemIdle}`}>
            <item.icon className={`w-5 h-5 flex-shrink-0 ${anyChildActive ? "text-sidebar-accent-foreground" : "text-sidebar-foreground/70"}`} />
          </Link>
        );
      }
      return (
        <div key={item.path} className="flex flex-col">
          <button
            type="button"
            onClick={() => setOpenGroups((state) => ({ ...state, [item.path]: !isOpen }))}
            aria-expanded={isOpen}
            className={`${itemBase} w-full ${anyChildActive && !isOpen ? itemActive : anyChildActive ? "text-sidebar-accent-foreground hover:bg-sidebar-hover" : itemIdle}`}
          >
            <NavIcon icon={item.icon} active={anyChildActive} />
            <span className="animate-fade-in flex-1 min-w-0 truncate text-left">{item.label}</span>
            <ChevronDown className={`w-4 h-4 flex-shrink-0 transition-transform opacity-60 ${isOpen ? "rotate-180" : ""}`} />
          </button>
          {isOpen && (
            <div className="flex flex-col gap-0.5 mt-1 ml-[20px] pl-2 border-l border-sidebar-border">
              {item.children.map((child) => {
                const childActive = location.pathname.startsWith(child.path);
                return (
                  <Link key={child.path} to={child.path} aria-current={childActive ? "page" : undefined} className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-all ${childActive ? itemActive : "text-sidebar-foreground/80 hover:bg-sidebar-hover hover:text-sidebar-accent-foreground"}`}>
                    <NavIcon icon={child.icon} active={childActive} small />
                    <span className="animate-fade-in">{child.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    const isActive = item.exact ? location.pathname === item.path : location.pathname.startsWith(item.path);
    return (
      <Link key={item.path} to={item.path} aria-current={isActive ? "page" : undefined} title={collapsed ? item.label : undefined} className={`${itemBase} ${collapsed ? "justify-center" : ""} ${isActive ? itemActive : itemIdle}`}>
        {collapsed ? <item.icon className={`w-5 h-5 flex-shrink-0 ${isActive ? "text-sidebar-accent-foreground" : "text-sidebar-foreground/70"}`} /> : <NavIcon icon={item.icon} active={isActive} />}
        {!collapsed && <span className="animate-fade-in">{item.label}</span>}
        {item.path === "/inbox" && unreadCount > 0 && (
          <span className={`${collapsed ? "absolute -top-1 -right-1" : "ml-auto"} min-w-[20px] h-5 px-1.5 rounded-full bg-destructive text-destructive-foreground text-[11px] font-bold flex items-center justify-center`}>
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Link>
    );
  };

  const renderSections = () => SECTION_ORDER.map((section) => {
    const items = navItems.filter((item) => item.section === section);
    if (!items.length) return null;
    return (
      <div key={section} className="flex flex-col gap-1">
        {!collapsed && <p className="px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/70 select-none">{section}</p>}
        {collapsed && <div className="pt-3" />}
        {items.map(renderNavEntry)}
      </div>
    );
  });

  return (
    <aside className={`h-screen sticky top-0 flex flex-col border-r border-sidebar-border sidebar-shell transition-[width] duration-200 ${collapsed ? "w-[72px]" : isAgent ? "w-[220px]" : "w-[240px]"}`}>
      <div className={`flex items-center h-16 border-b border-sidebar-border ${collapsed ? "justify-center px-3" : "px-3"}`}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Selecionar empresa"
              title="Selecionar empresa"
              className={`flex items-center rounded-lg hover:bg-sidebar-hover transition-colors ${collapsed ? "justify-center w-10 h-11" : "w-full gap-2 px-2 py-1.5"}`}
            >
              <span className={`flex items-center justify-center rounded-lg bg-background shrink-0 ${collapsed ? "w-10 h-10 p-1" : "px-2 py-1"}`}>
                <img src={activeLogo} alt={branding.platform_name || "CSS"} className={collapsed ? "h-8 w-8 object-contain" : "h-8 w-auto max-w-[140px] object-contain animate-fade-in"} />
              </span>
              {!collapsed && <ChevronDown className="w-4 h-4 ml-auto shrink-0 text-sidebar-foreground/70" />}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="start" sideOffset={10} className="w-72 p-2">
            <div className="px-2 pb-2 pt-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Sistemas</p>
              <p className="text-xs text-muted-foreground mt-0.5">Selecione um atendimento para abrir</p>
            </div>
            <div className="space-y-1">
              {COMPANY_LINKS.map((company) => (
                <DropdownMenuItem key={company.url} asChild className="p-0 focus:bg-secondary">
                  <a
                    href={company.url}
                    className="flex items-center gap-3 rounded-lg border border-transparent p-2.5 cursor-pointer hover:border-border"
                  >
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        {company.name}
                        {company.current && <Check className="w-3.5 h-3.5 text-success" />}
                      </span>
                      <span className="block text-[11px] text-muted-foreground truncate">{company.description}</span>
                    </span>
                    <ExternalLink className="w-4 h-4 shrink-0 text-muted-foreground" />
                  </a>
                </DropdownMenuItem>
              ))}
            </div>
            <DropdownMenuSeparator className="my-2" />
            <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Outros sistemas</p>
            <div className="space-y-0.5">
              {OTHER_SYSTEMS.map((system) => (
                <DropdownMenuItem key={system.url} asChild className="p-0 focus:bg-secondary">
                  <a
                    href={system.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-lg px-2.5 py-2 cursor-pointer"
                  >
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium text-foreground truncate">{system.name}</span>
                      <span className="block text-[11px] text-muted-foreground truncate">{system.host}</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                  </a>
                </DropdownMenuItem>
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <nav className="flex-1 pt-1 pb-4 px-3 space-y-1 overflow-y-auto overflow-x-hidden scrollbar-thin">
        {renderSections()}
      </nav>

      <div className="px-3 pb-1"><NotificationBell collapsed={collapsed} /></div>

      <div className="px-3 pb-2 border-t border-sidebar-border pt-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium w-full text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-accent-foreground transition-colors">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="Avatar" className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-sidebar-accent flex items-center justify-center text-xs font-bold text-sidebar-accent-foreground flex-shrink-0">{initials}</div>
              )}
              {!collapsed && (
                <>
                  <div className="flex-1 text-left min-w-0 animate-fade-in">
                    <p className="text-sm font-medium truncate" title={profile?.full_name || undefined}>{displayName}</p>
                    <p className="text-[10px] text-sidebar-foreground/60 truncate">{roleName}</p>
                  </div>
                  <ChevronUp className="w-4 h-4 flex-shrink-0 opacity-60" />
                </>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-56 mb-1">
            <div className="px-3 py-2.5">
              <p className="text-sm font-semibold text-foreground">{profile?.full_name || "Usuário"}</p>
              <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate("/settings/profile")}><User className="w-4 h-4 mr-2" />Meu Perfil</DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate("/settings")}><Settings className="w-4 h-4 mr-2" />Configurações</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setTheme(isDark ? "light" : "dark")}>
              {isDark ? <Sun className="w-4 h-4 mr-2" /> : <Moon className="w-4 h-4 mr-2" />}
              {isDark ? "Modo Claro" : "Modo Escuro"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={signOut} className="text-destructive focus:text-destructive"><LogOut className="w-4 h-4 mr-2" />Sair</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="px-3 pb-4">
        <button
          onClick={() => setCollapsed(!collapsed)}
          title={collapsed ? "Expandir menu" : "Recolher menu"}
          aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
          className="flex items-center justify-center gap-2 w-full py-2 rounded-lg text-xs text-sidebar-foreground/70 hover:bg-sidebar-hover hover:text-sidebar-accent-foreground transition-colors"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <><ChevronLeft className="w-4 h-4" /><span>Recolher menu</span></>}
        </button>
      </div>
    </aside>
  );
};

export default AppSidebar;
