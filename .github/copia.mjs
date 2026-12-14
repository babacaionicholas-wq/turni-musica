// turni-musica — copia delle tracce dell'app di famiglia (Firestore turni-famiglia, sola lettura) in musica/ per GitHub
// Pages. Nessuna chiave: le tracce si leggono come le legge l'app. Si copia solo ciò che manca o è cambiato (stessa
// dimensione = già copiata); si toglie ciò che non è più nel catalogo SOLO se il catalogo è stato letto bene.
import fs from 'node:fs';
const FAM = 'https://firestore.googleapis.com/v1/projects/turni-famiglia-fe009/databases/(default)/documents/', S = 'MBWVthPWX5sXHmKtXBVVZLXV64LW';
const est = (t) => { t = String(t || ''); return /mpeg|mp3/i.test(t) ? 'mp3' : /mp4|m4a/i.test(t) ? 'm4a' : /aac/i.test(t) ? 'aac' : /ogg|opus/i.test(t) ? 'ogg' : /wav/i.test(t) ? 'wav' : /flac/i.test(t) ? 'flac' : 'bin'; };
const prendi = async (u) => { for (let t = 1; ; t++) { try { const r = await fetch(u); if (r.ok) return r.json(); throw new Error('HTTP ' + r.status); } catch (e) { if (t >= 4) throw e; await new Promise(r => setTimeout(r, 2000 * t)); } } };
fs.mkdirSync('musica', { recursive: true });
const j = await prendi(FAM + 'tracce_' + S + '?pageSize=300');
const docs = Array.isArray(j.documents) ? j.documents : [];
const voluti = new Set(); let cambi = 0;
for (const d of docs) {
  const id = d.name.split('/').pop(), f = d.fields || {}, byte = +(f.byte && f.byte.integerValue), n = +(f.pezzi && f.pezzi.integerValue);
  if (!/^t\d+$/.test(id) || !(byte > 0) || !(n > 0)) continue;
  const nome = id + '.' + est(f.tipo && f.tipo.stringValue), p = 'musica/' + nome; voluti.add(nome);
  if (fs.existsSync(p) && fs.statSync(p).size === byte) continue;
  const parti = [];
  try { for (let i = 0; i < n; i++) { const x = await prendi(FAM + 'pezzi_' + S + '/' + id + '_' + i); parti.push(Buffer.from(x.fields.b.bytesValue, 'base64')); } }
  catch (e) { console.log('non ancora completa', id, e.message); continue; }
  const buf = Buffer.concat(parti); if (buf.length !== byte) { console.log('dimensione diversa, salto', id, buf.length, byte); continue; }
  fs.writeFileSync(p, buf); cambi++; console.log('copiata', nome, byte);
}
if (j.documents !== undefined || Object.keys(j).length === 0) for (const f of fs.readdirSync('musica')) if (!voluti.has(f)) { fs.unlinkSync('musica/' + f); cambi++; console.log('tolta', f); }
fs.appendFileSync(process.env.GITHUB_OUTPUT || '/dev/null', `cambi=${cambi}\n`);
console.log('tracce nel catalogo', docs.length, 'cambi', cambi);
