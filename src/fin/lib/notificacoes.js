// NOTIFICAÇÕES NO CELULAR: regras puras (testadas em tests/notificacoes.mjs).
// O caminho com o navegador e o banco fica em dados.js.

// Em que pé está este aparelho:
//   'instalar'    iPhone/iPad fora da Tela de Início: lá a Apple só deixa avisar o app instalado.
//   'sem-suporte' navegador que não recebe aviso.
//   'bloqueado'   a pessoa negou; só volta pelos ajustes do aparelho.
//   'ativo'       já recebe.
//   'desligado'   dá para ligar com um toque.
export function situacaoAviso({ suporta, ehIOS, instalado, permissao, inscrito }) {
  if (ehIOS && !instalado) return 'instalar'
  if (!suporta) return 'sem-suporte'
  if (permissao === 'denied') return 'bloqueado'
  if (permissao === 'granted' && inscrito) return 'ativo'
  return 'desligado'
}

// A chave pública vem do banco em base64 "de URL"; o navegador quer os bytes.
export function chaveEmBytes(base64url) {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

// "Agora não" esconde a faixa por 7 dias neste aparelho. Guarda-se o instante em que ela volta.
export const DIAS_ADIADO = 7
export const voltaEm = (agora) => agora + DIAS_ADIADO * 24 * 3600 * 1000
export const estaAdiado = (guardado, agora) => Number(guardado || 0) > agora
