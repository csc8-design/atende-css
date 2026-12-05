// Cabeçalho com o nome do atendente que vai no topo das mensagens do WhatsApp:
// "*Josevan Duarte - Tecnologia:*". Usa o nome como está no cadastro (igual ao balão);
// se o cadastro não tiver o setor, completa com o setor da conversa.
export function agentSignature(fullName?: string | null, department?: string | null) {
  const name = (fullName || "").trim().replace(/\s+/g, " ");
  if (!name) return "";
  const hasSector = /\s[-–|]\s/.test(name);
  const header = !hasSector && department ? `${name} - ${department}` : name;
  return `*${header}:*`;
}

const SIGNATURE_RE = /^\*[^*\n]{2,80}:\*(?:\n+|$)/;

// No sistema o balão já mostra quem enviou: tira o cabeçalho do texto para não repetir
export function stripAgentSignature<T extends string | null | undefined>(text: T): T {
  if (!text) return text;
  return text.replace(SIGNATURE_RE, "") as T;
}

export function hasAgentSignature(text?: string | null) {
  return !!text && SIGNATURE_RE.test(text);
}
