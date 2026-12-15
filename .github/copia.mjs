// turni-musica — copia delle tracce dell'app di famiglia (Firestore turni-famiglia, sola lettura) in musica/ per GitHub
// Pages. Nessuna chiave: le tracce si leggono come le legge l'app. Si copia solo ciò che manca o è cambiato (stessa
// dimensione = già copiata); si toglie ciò che non è più nel catalogo SOLO se il catalogo è stato letto bene.
// 1.12.27: con ATTESA_MIN > 0 resta in ascolto (un controllo ogni 30 s) finché trova qualcosa da copiare o scade il tempo;
// scrive musica/stato.json con lo stato di ogni traccia (completed / failed, con motivo) che la rotella legge.
import fs from 'node:fs';
const FAM = 'https://firestore.googleapis.com/v1/projects/turni-famiglia-fe009/databases/(default)/documents/', S = 'MBWVthPWX5sXHmKtXBVVZLXV64LW';
const est = (t) => { t = String(t || ''); return /mpeg|mp3/i.test(t) ? 'mp3' : /mp4|m4a/i.test(t) ? 'm4a' : /aac/i.test(t) ? 'aac' : /ogg|opus/i.test(t) ? 'ogg' : /wav/i.test(t) ? 'wav' : /flac/i.test(t) ? 'flac' : 'bin'; };
const prendi = async (u) => { for (let t = 1; ; t++) { try { const r = await fetch(u); if (r.ok) return r.json(); throw new Error('HTTP ' + r.status); } catch (e) { if (t >= 4) throw e; await new Promise(r => setTimeout(r, 2000 * t)); } } };
const dorme = (ms) => new Promise(r => setTimeout(r, ms));
fs.mkdirSync('musica', { recursive: true });
const STATO = 'musica/stato.json';
const stato = (() => { try { return JSON.parse(fs.readFileSync(STATO, 'utf8')); } catch (_) { return {}; } })();
const fine = Date.now() + Number(process.env.ATTESA_MIN || 0) * 60000;
let cambi = 0;
for (let giro = 0; ; giro++) {
  let j; try { j = await prendi(FAM + 'tracce_' + S + '?pageSize=300'); } catch (e) { console.log('catalogo non letto', e.message); if (Date.now() < fine) { await dorme(30000); continue; } break; }
  const docs = Array.isArray(j.documents) ? j.documents : [];
  const voluti = new Set();
  for (const d of docs) {
    const id = d.name.split('/').pop(), f = d.fields || {}, byte = +(f.byte && f.byte.integerValue), n = +(f.pezzi && f.pezzi.integerValue);
    if (!/^t\d+$/.test(id) || !(byte > 0) || !(n > 0)) continue;
    const nome = id + '.' + est(f.tipo && f.tipo.stringValue), p = 'musica/' + nome; voluti.add(nome);
    if (fs.existsSync(p) && fs.statSync(p).size === byte) { if (!stato[id] || stato[id].stato !== 'completed') { stato[id] = { stato: 'completed', file: nome, byte }; cambi++; } continue; }
    const parti = [];
    try { for (let i = 0; i < n; i++) { const x = await prendi(FAM + 'pezzi_' + S + '/' + id + '_' + i); parti.push(Buffer.from(x.fields.b.bytesValue, 'base64')); } }
    catch (e) { console.log('non ancora completa', id, e.message); continue; }
    const buf = Buffer.concat(parti);
    if (buf.length !== byte) { stato[id] = { stato: 'failed', file: nome, byte, motivo: `dimensione ${buf.length} invece di ${byte}` }; cambi++; console.log('dimensione diversa', id); continue; }
    fs.writeFileSync(p, buf); stato[id] = { stato: 'completed', file: nome, byte }; cambi++; console.log('copiata', nome, byte);
  }
  if (j.documents !== undefined || Object.keys(j).length === 0) {
    for (const f of fs.readdirSync('musica')) if (f !== 'stato.json' && !voluti.has(f)) { fs.unlinkSync('musica/' + f); cambi++; console.log('tolta', f); }
    for (const id of Object.keys(stato)) if (!docs.some(d => d.name.endsWith('/' + id))) { delete stato[id]; cambi++; }
  }
  if (cambi || Date.now() >= fine) break;
  await dorme(30000);
}
if (cambi) fs.writeFileSync(STATO, JSON.stringify(stato, null, 1));
fs.appendFileSync(process.env.GITHUB_OUTPUT || '/dev/null', `cambi=${cambi}\n`);
console.log('cambi', cambi);
