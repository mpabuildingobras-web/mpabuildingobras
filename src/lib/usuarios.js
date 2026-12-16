// Cadastro de quem entra no app e o que cada um acessa. Só sócios.
// Acesso novo nasce com nome, CPF e senha provisória (28/11/2026): a pessoa entra com o CPF.
import { cpfDoEmail, cpfValido, soDigitos } from './cpf.js'
export const ROLES = ['socio', 'auxiliar', 'cliente', 'arquiteta']
export const ROTULO_ROLE = { socio: 'Sócio', auxiliar: 'Equipe', cliente: 'Cliente', arquiteta: 'Arquiteta', pendente: 'Aguardando liberação' }

export const SENHA_MINIMA = 8

// O perfil é o teto de acesso; as telas só restringem dentro dele (ver lib/menus.js).
export function conferirUsuario(dados, existentes) {
  const erros = {}
  if (!dados.nome || dados.nome.trim().length < 3) erros.nome = 'Digite o nome.'
  if (!dados.id) {
    if (!cpfValido(dados.cpf)) erros.cpf = 'Confira o CPF: os números não batem.'
    else if (existentes.some((u) => cpfDoEmail(u.email) === soDigitos(dados.cpf))) erros.cpf = 'Já existe um acesso com este CPF.'
    if (!dados.senha || dados.senha.length < SENHA_MINIMA) erros.senha = `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`
  }
  if (!ROLES.includes(dados.role)) erros.role = 'Escolha o perfil.'
  if (dados.role !== 'socio' && (dados.obras ?? []).length === 0) erros.obras = 'Escolha pelo menos uma obra.'
  // Equipe (16/12/2026): sem módulo a pessoa entraria e não veria nada.
  if (dados.role === 'auxiliar' && (dados.modulos ?? []).length === 0) erros.modulos = 'Marque pelo menos um módulo.'
  const outroSocio = existentes.some((u) => u.id !== dados.id && u.role === 'socio')
  const eraSocio = existentes.some((u) => u.id === dados.id && u.role === 'socio')
  if (eraSocio && dados.role !== 'socio' && !outroSocio) erros.role = 'O app precisa de pelo menos um sócio.'
  return { ok: Object.keys(erros).length === 0, erros }
}
