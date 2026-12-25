#!/usr/bin/env node
/**
 * Testar login e regras de verdade, sem tocar em nada real: emuladores do Firebase (Auth e
 * Firestore) num projeto "demo-" e o app em modo de desenvolvimento ligado a eles.
 * Precisa de Java (21 ou mais novo) para os emuladores.
 */
import { spawn } from 'node:child_process';

const demo = JSON.stringify({ apiKey: 'demo', authDomain: 'demo-partitura.firebaseapp.com', projectId: 'demo-partitura', appId: 'demo' });
const run = (cmd, args, env = {}) => spawn(cmd, args, { stdio: 'inherit', env: { ...process.env, ...env } });

const emu = run('npx', ['-y', 'firebase-tools@15.40.0', 'emulators:start', '--only', 'auth,firestore', '--project', 'demo-partitura']);
const app = run('npx', ['vite', '--port', '5173'], { VITE_FIREBASE_EMULATOR: '1', VITE_FIREBASE_CONFIG: demo });
const stop = () => {
  emu.kill();
  app.kill();
};
process.on('SIGINT', stop);
emu.on('exit', stop);
app.on('exit', stop);
