#!/usr/bin/env node
/**
 * Versão de teste do app, com dados de exemplo e sem acesso ao Firebase de produção.
 *   node scripts/testar.mjs montar   gera .teste/ (site em .teste/public + firebase.json só com hosting)
 *   node scripts/testar.mjs abrir    monta e abre em http://localhost:4173
 * VERSAO="nome-da-branch abc1234" muda o texto da faixa de teste.
 */
import { execSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const modo = process.argv[2] ?? 'montar';
let versao = process.env.VERSAO;
if (!versao) {
  try {
    versao =
      execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim() +
      ' ' +
      execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    versao = 'local';
  }
}

rmSync('.teste', { recursive: true, force: true });
mkdirSync('.teste', { recursive: true });
// VITE_FIREBASE_CONFIG vazio sobrepõe o .env.production: o build de teste não leva a configuração real
execSync('npx vite build --outDir .teste/public --emptyOutDir', {
  stdio: 'inherit',
  env: { ...process.env, VITE_TESTE: versao, VITE_FIREBASE_CONFIG: '' },
});
const base = JSON.parse(readFileSync('firebase.json', 'utf8'));
writeFileSync('.teste/firebase.json', JSON.stringify({ hosting: { ...base.hosting, public: 'public' } }, null, 2));
const js = execSync('cat .teste/public/assets/*.js', { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const real = JSON.parse(readFileSync('.env.production', 'utf8').match(/VITE_FIREBASE_CONFIG=(.*)/)[1]);
if (js.includes(real.apiKey)) {
  console.error('ERRO: a versão de teste contém a configuração do Firebase de produção.');
  process.exit(1);
}
console.log(`Versão de teste montada em .teste/ (${versao}), sem a configuração de produção.`);

if (modo === 'abrir') spawn('npx', ['vite', 'preview', '--outDir', '.teste/public', '--port', '4173', '--open'], { stdio: 'inherit' });
