# Reproduzir o layout da referência com a identidade CSS

## O que será alterado
- Refazer a tela de entrada no formato centralizado da referência, incluindo a transição após o login, sempre com a logo e as cores da CSS.
- Aplicar o mesmo comportamento do menu lateral: iniciar recolhido, expandir, agrupar seções e manter somente os itens já permitidos no projeto atual.
- Reorganizar o atendimento em cartões com espaçamento, lista de conversas com busca, filtros, indicadores e atalhos, além do painel de contato recolhível pelo cabeçalho.
- Trazer as funções reais da conversa presentes na referência, sem restaurar botões decorativos, páginas CBMaq ou acessos fixos.
- Manter fotos, vídeos e documentos no armazenamento privado e acrescentar gravação de voz compatível com o WhatsApp, convertendo o áudio do navegador para OGG/Opus.

## O que não será alterado
- Banco de dados, tabelas, registros, autenticação, funções de conexão, número do WhatsApp, tokens e demais segredos.
- Campanhas, regras de permissão, páginas removidas e desativação da Evolution API.

## Verificação
- Conferir entrada, menu e atendimento em computador e celular.
- Testar seleção de foto e documento, gravação e conversão de áudio, falha de envio com possibilidade de tentar novamente e ausência de erros no navegador.
- Não enviar mensagens reais sem uma ação explícita do usuário.

## Detalhes técnicos
- As alterações ficam em React, CSS e utilitários de mídia no navegador.
- A referência será adaptada aos hooks atuais; seus arquivos de ambiente, migrações e integrações não serão copiados.
