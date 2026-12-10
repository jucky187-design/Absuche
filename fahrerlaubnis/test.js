// node fahrerlaubnis/test.js
const FE = require('./engine.js');
let fail = 0;
function t(name, input, exp) {
  const r = FE.check(input);
  const bad = Object.entries(exp).filter(([k, v]) => JSON.stringify(r[k]) !== JSON.stringify(v));
  if (bad.length) { fail++; console.log('✗ ' + name, bad.map(([k, v]) => `${k}: erwartet ${JSON.stringify(v)}, ist ${JSON.stringify(r[k])}`).join('; ')); }
  else console.log('✓ ' + name);
}
const lic = (classes, extra = {}) => ({ birth: '1985-04-12', doc: 'karte', docIssued: '2015-03-01', classes, ...extra });
const B = { B: { on: true, from: '2003-05-01' } };
const pkw = (F2, more = {}) => ({ J: 'M1', F2, S1: 5, O1: 2500, O2: 750, ...more });
const anh = (F2, more = {}) => ({ present: true, F2, L: 1, braked: true, ...more });
const trip = { date: '2026-12-10' };

t('Pkw ohne Anhänger, B', { license: lic(B), vehicle: pkw(2000), trailer: {}, trip }, { required: 'B', verdict: 'ja' });
t('Pkw + 750 kg', { license: lic(B), vehicle: pkw(2200), trailer: anh(750), trip }, { required: 'B', verdict: 'ja' });
t('Pkw 1800 + 1500 = 3300', { license: lic(B), vehicle: pkw(1800), trailer: anh(1500), trip }, { required: 'B', verdict: 'ja' });
t('Pkw 2210 + 2000 = 4210 nur B', { license: lic(B), vehicle: pkw(2210), trailer: anh(2000), trip }, { required: 'B96', verdict: 'nein' });
t('Pkw 2210 + 2000 mit B96', { license: lic({ B: { on: true, from: '2003-05-01', codes: '96' } }), vehicle: pkw(2210), trailer: anh(2000), trip }, { required: 'B96', verdict: 'ja' });
t('Pkw 2210 + 2000 mit BE', { license: lic({ ...B, BE: { on: true, from: '2010-01-01' } }), vehicle: pkw(2210), trailer: anh(2000), trip }, { verdict: 'ja' });
t('Pkw 2500 + 3500 = 6000 → BE', { license: lic({ ...B, BE: { on: true, from: '2015-01-01' } }), vehicle: pkw(2500, { O1: 3500 }), trailer: anh(3500), trip }, { required: 'BE', verdict: 'ja' });
t('Pkw 3500 + 3500 B96 reicht nicht', { license: lic({ B: { on: true, from: '2003-05-01', codes: '96' } }), vehicle: pkw(3500, { O1: 3500 }), trailer: anh(3500), trip }, { required: 'BE', verdict: 'nein' });
t('Pkw 3000 + 3800 → C1E, nur BE', { license: lic({ ...B, BE: { on: true, from: '2015-01-01' } }), vehicle: pkw(3000), trailer: anh(3800), trip }, { required: 'C1E', verdict: 'nein' });
t('Pkw 3000 + 3800 → C1E 79.06', { license: lic({ ...B, BE: { on: true, from: '2005-01-01' }, C1E: { on: true, from: '2005-01-01', until: '2050-01-01', codes: '79.06' } }), vehicle: pkw(3000, { O1: 3800 }), trailer: anh(3800), trip }, { required: 'C1E', verdict: 'ja' });
t('Wohnmobil 4000 nur B', { license: lic(B), vehicle: pkw(4000), trailer: {}, trip }, { required: 'C1', verdict: 'nein' });
t('Lkw 7490 + 4000 alte Kl. 3', { license: lic(FE.oldClass3('1965-01-01', '1984-01-01'), { birth: '1965-01-01' }), vehicle: { J: 'N2', F2: 7490, S1: 3, L: 2, O1: 5000 }, trailer: anh(4000, { L: 2 }), trip }, { required: 'C1E', verdict: 'nein' });
t('Lkw 7490 + 4000 alte Kl. 3, jung', { license: lic(FE.oldClass3('1980-01-01', '1998-01-01'), { birth: '1980-01-01' }), vehicle: { J: 'N2', F2: 7490, S1: 3, L: 2, O1: 5000 }, trailer: anh(4000, { L: 1 }), trip }, { required: 'C1E', verdict: 'ja' });
t('Lkw 7490 + 6000 (13,5 t, 3 Achsen) Kl.3 CE79', { license: lic(FE.oldClass3('1980-01-01', '1998-01-01'), { birth: '1980-01-01' }), vehicle: { J: 'N2', F2: 7490, S1: 3, L: 2, O1: 7000 }, trailer: anh(6000, { L: 1 }), trip }, { required: 'CE', verdict: 'ja' });
t('dasselbe mit 4 Achsen', { license: lic(FE.oldClass3('1980-01-01', '1998-01-01'), { birth: '1980-01-01' }), vehicle: { J: 'N2', F2: 7490, S1: 3, L: 2, O1: 7000 }, trailer: anh(6000, { L: 2 }), trip }, { required: 'CE', verdict: 'nein' });
t('Sattelzug CE', { license: lic({ ...B, C: { on: true, from: '2010-01-01', until: '2028-01-01' }, CE: { on: true, from: '2010-01-01', until: '2028-01-01' } }), vehicle: { J: 'N3', F2: 18000, S1: 2, O1: 30000 }, trailer: anh(24000), trip }, { required: 'CE', verdict: 'ja' });
t('CE abgelaufen', { license: lic({ ...B, C: { on: true, from: '2010-01-01', until: '2025-01-01' }, CE: { on: true, from: '2010-01-01', until: '2025-01-01' } }), vehicle: { J: 'N3', F2: 18000, S1: 2 }, trailer: anh(24000), trip }, { verdict: 'nein' });
t('Kleinbus 9 Sitze → D1', { license: lic(B), vehicle: { J: 'M2', F2: 3500, S1: 10, len: 6 }, trailer: {}, trip }, { required: 'D1', verdict: 'nein' });
t('Traktor 40 km/h mit B (L)', { license: lic(B), vehicle: { J: 'T', lof: true, T: 40, F2: 6000 }, trailer: anh(8000), trip }, { required: 'L', verdict: 'ja' });
t('Traktor 50 km/h mit B', { license: lic(B), vehicle: { J: 'T', lof: true, T: 50, F2: 6000 }, trailer: anh(8000), trip }, { required: 'T', verdict: 'nein' });
t('Traktor 50 km/h mit CE', { license: lic({ ...B, CE: { on: true, from: '2010-01-01', until: '2030-01-01' } }), vehicle: { J: 'T', lof: true, T: 50, F2: 6000 }, trailer: anh(8000), trip }, { required: 'T', verdict: 'ja' });
t('125er mit B196', { license: lic({ B: { on: true, from: '2003-05-01', codes: '196' } }), vehicle: { J: 'L3e', P1: 125, P2: 11, G: 140 }, trailer: {}, trip }, { required: 'A1', verdict: 'ja' });
t('A2-Krad mit A1', { license: lic({ A1: { on: true, from: '2003-05-01' } }), vehicle: { J: 'L3e', P1: 500, P2: 35, G: 190 }, trailer: {}, trip }, { required: 'A2', verdict: 'nein' });
t('Automatik 78 + Schalter', { license: lic({ B: { on: true, from: '2003-05-01', codes: '78' } }), vehicle: pkw(1500, { manual: true }), trailer: {}, trip }, { verdict: 'nein' });
t('Gewerblich C1 ohne 95', { license: lic({ ...B, C1: { on: true, from: '2010-01-01', until: '2030-01-01' } }), vehicle: { J: 'N2', F2: 7000, S1: 3 }, trailer: {}, trip: { ...trip, commercial: true } }, { verdict: 'nein' });
t('Anhängelast überschritten', { license: lic({ ...B, BE: { on: true, from: '2010-01-01' } }), vehicle: pkw(2000, { O1: 1500 }), trailer: anh(2000), trip }, { verdict: 'ja', tech: [{ ok: false, text: 'Anhängelast gebremst (O.1) 1.500 kg – überschritten (2.000 kg).' }] });
console.log(fail ? `\n${fail} Fehler` : '\nAlle Tests bestanden');
process.exit(fail ? 1 : 0);
