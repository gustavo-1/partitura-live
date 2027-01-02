#!/usr/bin/env node
/**
 * Impede publicar o site sem login e sincronização: confere se a configuração do Firebase
 * (VITE_FIREBASE_CONFIG) existe, está completa e entrou no build. Nunca mostra os valores.
 * Uso: node scripts/conferir-config.mjs PASTA
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const parar = (motivo) => {
  console.error(`ERRO: ${motivo} Confira o segredo FIREBASE_CONFIG (veja DEPLOY.md, "Trocar a chave do Firebase").`);
  process.exit(1);
};

const pasta = join(process.argv[2] ?? 'dist', 'assets');
const texto = (process.env.VITE_FIREBASE_CONFIG ?? '').trim();
if (!texto) parar('a configuração do Firebase está vazia.');
let config;
try {
  config = JSON.parse(texto);
} catch {
  parar('a configuração do Firebase não é um JSON válido.');
}
for (const campo of ['apiKey', 'authDomain', 'projectId', 'appId']) {
  if (!config?.[campo]) parar(`falta "${campo}" na configuração do Firebase.`);
}
const projeto = JSON.parse(readFileSync('.firebaserc', 'utf8')).projects.default;
if (config.projectId !== projeto) parar(`a configuração é de outro projeto (esperado: ${projeto}).`);
const js = readdirSync(pasta).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(pasta, f), 'utf8'));
if (!js.some((t) => t.includes(config.apiKey))) parar('a configuração do Firebase não entrou no site montado.');
console.log('Configuração do Firebase presente no site montado.');
