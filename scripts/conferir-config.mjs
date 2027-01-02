#!/usr/bin/env node
/**
 * Impede publicar o site sem login e sincronização: confere se a configuração do Firebase
 * (VITE_FIREBASE_CONFIG) existe, está completa, tem uma chave deste projeto e entrou no build. Nunca mostra os valores.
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
// A chave precisa ser deste projeto: com a de outro, o site abre, mas o login falha.
// O número do projeto é o meio do appId (1:NÚMERO:web:...).
const numero = String(config.appId).split(':')[1];
const site = (process.env.SITE ?? `https://${config.authDomain}`).replace(/\/?$/, '/');
let resposta;
try {
  resposta = await fetch('https://identitytoolkit.googleapis.com/v1/projects', {
    headers: { 'x-goog-api-key': config.apiKey, referer: site },
    signal: AbortSignal.timeout(20000),
  });
} catch {
  parar('não consegui falar com o Google para conferir a chave; reexecute a publicação.');
}
if (!resposta.ok) parar(`o Google recusou a chave para ${site} (HTTP ${resposta.status}).`);
if ((await resposta.json()).projectId !== numero) parar('a chave é de outro projeto do Google.');
const js = readdirSync(pasta).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(pasta, f), 'utf8'));
if (!js.some((t) => t.includes(config.apiKey))) parar('a configuração do Firebase não entrou no site montado.');
console.log('Configuração do Firebase presente no site montado.');
