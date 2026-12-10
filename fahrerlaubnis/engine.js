/*
 * Fahrerlaubnis-Prüfung nach FeV (Stand: Klassen seit 19.01.2013)
 * Rechtsgrundlagen: § 6 FeV (Klassen, Einschlüsse), § 10 FeV (Mindestalter),
 * § 23 FeV (Befristung C/D), Anlage 9 FeV (Schlüsselzahlen 78, 79, 95, 96, 196),
 * Anlage 8e FeV (Umtauschfristen).
 *
 * Reine Funktionen, ohne DOM. Im Browser als window.FE, in Node per require().
 */
(function (root) {
  'use strict';

  const CLASSES = ['AM', 'A1', 'A2', 'A', 'B', 'BE', 'C1', 'C1E', 'C', 'CE', 'D1', 'D1E', 'D', 'DE', 'L', 'T'];

  // Mindestalter zum Erwerb (§ 10 FeV)
  const MIN_AGE = {
    AM: 15, A1: 16, A2: 18, A: 24, B: 18, B96: 18, BE: 18, C1: 18, C1E: 18,
    C: 21, CE: 21, D1: 21, D1E: 21, D: 24, DE: 24, L: 16, T: 16
  };
  const AGE_NOTE = {
    A: 'A: 20 Jahre bei 2 Jahren Vorbesitz A2; Trikes ab 21.',
    B: 'Begleitetes Fahren (BF17) ab 17 Jahren möglich.',
    C: 'C/CE ab 18 nach beschleunigter Grundqualifikation bzw. Berufsausbildung (BKrFQG).',
    CE: 'C/CE ab 18 nach beschleunigter Grundqualifikation bzw. Berufsausbildung (BKrFQG).',
    D: 'D ab 21 bzw. 23 mit Grundqualifikation, Linienverkehr ≤ 50 km ggf. früher (BKrFQG).',
    DE: 'DE ab 21 bzw. 23 mit Grundqualifikation (BKrFQG).',
    T: 'T: 18 Jahre für Zugmaschinen über 40 km/h.'
  };

  // ---------- Datum ----------
  function parseDate(s) {
    if (!s) return null;
    if (s instanceof Date) return new Date(s.getFullYear(), s.getMonth(), s.getDate());
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s).trim());
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    const d = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(s).trim());
    if (d) return new Date(+d[3], +d[2] - 1, +d[1]);
    return null;
  }
  function ageAt(birth, date) {
    let a = date.getFullYear() - birth.getFullYear();
    if (date.getMonth() < birth.getMonth() || (date.getMonth() === birth.getMonth() && date.getDate() < birth.getDate())) a--;
    return a;
  }
  function addYears(d, y) { return new Date(d.getFullYear() + y, d.getMonth(), d.getDate()); }
  function fmt(d) {
    return d ? String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear() : '–';
  }
  const kg = n => Math.round(n).toLocaleString('de-DE') + ' kg';
  const num = v => (v === '' || v === null || v === undefined || isNaN(+v)) ? null : +v;

  // ---------- Fahrzeug einordnen ----------
  // J-Codes der Zulassungsbescheinigung Teil I
  const KRAD = ['L1e', 'L2e', 'L3e', 'L4e', 'L5e', 'L6e', 'L7e'];

  /**
   * Liefert die Grundklasse des Zugfahrzeugs (ohne Anhänger) und Kennwerte.
   */
  function classifyVehicle(v) {
    const J = v.J || 'M1';
    const F2 = num(v.F2) || 0;
    const seats = num(v.S1);
    const passengers = seats === null ? null : Math.max(0, seats - 1);
    const vmax = num(v.T);
    const kw = num(v.P2);
    const ccm = num(v.P1);
    const mass = num(v.G);
    const len = num(v.len);
    const r = { J, F2, passengers, vmax, kw, ccm, mass, len, base: null, family: null, notes: [] };

    if (KRAD.includes(J)) {
      r.family = 'krad';
      if (J === 'L1e' || J === 'L2e' || (J === 'L6e')) { r.base = 'AM'; return r; }
      if (J === 'L7e') { r.base = 'B'; r.family = 'quad'; return r; }
      if (J === 'L5e') {
        r.trike = true;
        r.base = (kw !== null && kw <= 15) ? 'A1' : 'A';
        return r;
      }
      // L3e / L4e
      const ratio = (kw !== null && mass) ? kw / mass : null;
      if (ccm !== null && ccm <= 125 && kw !== null && kw <= 11 && (ratio === null || ratio <= 0.1)) r.base = 'A1';
      else if (kw !== null && kw <= 35 && (ratio === null || ratio <= 0.2)) r.base = 'A2';
      else r.base = 'A';
      if (kw === null) r.notes.push('Leistung (P.2) fehlt – Krad wird vorsorglich Klasse A zugeordnet.');
      return r;
    }

    if (J === 'T' && v.lof) {
      r.family = 'lof';
      if (vmax !== null && vmax <= 40) { r.base = 'L'; return r; }
      if (vmax !== null && vmax <= 60) { r.base = 'T'; return r; }
      if (vmax === null) { r.base = 'T'; r.notes.push('Höchstgeschwindigkeit (T) fehlt – angenommen ≤ 60 km/h.'); return r; }
      r.notes.push('Land-/forstwirtschaftliche Zugmaschine über 60 km/h: Einordnung nach zulässiger Gesamtmasse.');
    }
    if (J === 'SAM' && vmax !== null && vmax <= 25) { r.family = 'lof'; r.base = 'L'; return r; }

    r.family = 'kfz';
    if (passengers !== null && passengers > 8) {
      if (passengers <= 16 && (len === null || len <= 8)) {
        r.base = 'D1';
        if (len === null) r.notes.push('Länge fehlt – D1 setzt höchstens 8 m Länge voraus.');
      } else r.base = 'D';
      return r;
    }
    if (F2 <= 3500) r.base = 'B';
    else if (F2 <= 7500) r.base = 'C1';
    else r.base = 'C';
    return r;
  }

  /**
   * Was verlangt diese Kombination? Gibt die nach FeV vorgesehene Klasse zurück
   * (eine "Anforderung"), plus die Rechenschritte.
   */
  function requirement(v, t) {
    const veh = classifyVehicle(v);
    const hasTrailer = !!(t && t.present);
    const tm = hasTrailer ? (num(t.F2) || 0) : 0;
    const combined = veh.F2 + tm;
    const light = tm <= 750;
    const axles = (num(v.L) || 0) + (hasTrailer ? (num(t.L) || 0) : 0);
    const steps = [];
    const req = { veh, hasTrailer, tm, combined, light, axles, steps, cls: null, also: [] };

    if (veh.family === 'krad' || veh.family === 'quad') {
      req.cls = veh.base;
      steps.push('Fahrzeugklasse ' + veh.J + ' → Kraftrad/Leichtkraftfahrzeug, Klasse ' + veh.base + '.');
      if (veh.trike) steps.push('Dreirädriges Kfz: im Inland auch mit Klasse B ab 21 Jahren.');
      if (hasTrailer) steps.push('Anhänger hinter Krafträdern ist von der Klasse mit umfasst (technische Zulassung beachten).');
      return req;
    }
    if (veh.family === 'lof') {
      req.cls = veh.base;
      steps.push(veh.J === 'SAM' ? 'Selbstfahrende Arbeitsmaschine ≤ 25 km/h → Klasse L.'
        : 'Land-/forstwirtschaftliche Zugmaschine, ' + (veh.vmax ?? '?') + ' km/h → Klasse ' + veh.base +
          (veh.base === 'L' ? ' (bis 40 km/h)' : ' (bis 60 km/h)') + '.');
      if (hasTrailer) steps.push('Anhänger sind bei Klasse ' + veh.base + ' eingeschlossen (Kombination im lof-Einsatz).');
      return req;
    }

    const b = veh.base;
    if (b === 'D1' || b === 'D') steps.push('Mehr als 8 Fahrgastplätze (' + veh.passengers + ') → Kraftomnibus, Klasse ' + b + '.');
    else steps.push('Zugfahrzeug zGM (F.2) ' + kg(veh.F2) + (b === 'B' ? ' ≤ 3.500 kg' : b === 'C1' ? ' ≤ 7.500 kg' : ' > 7.500 kg') + ' → Grundklasse ' + b + '.');

    if (!hasTrailer) { req.cls = b; return req; }

    steps.push('Anhänger zGM (F.2) ' + kg(tm) + (light ? ' ≤ 750 kg (leichter Anhänger).' : ' > 750 kg.'));
    if (light) { req.cls = b; steps.push('Leichter Anhänger ist in Klasse ' + b + ' eingeschlossen.'); return req; }

    steps.push('Summe der zGM: ' + kg(veh.F2) + ' + ' + kg(tm) + ' = ' + kg(combined) + '.');
    if (b === 'B') {
      if (combined <= 3500) { req.cls = 'B'; steps.push('Kombination ≤ 3.500 kg → Klasse B genügt.'); }
      else if (combined <= 4250) { req.cls = 'B96'; req.also = ['BE']; steps.push('Kombination über 3.500 bis 4.250 kg → Klasse B mit Schlüsselzahl 96 oder BE.'); }
      else if (tm <= 3500) { req.cls = 'BE'; steps.push('Kombination > 4.250 kg, Anhänger ≤ 3.500 kg → Klasse BE.'); }
      else if (combined <= 12000) { req.cls = 'C1E'; steps.push('Anhänger > 3.500 kg, Kombination ≤ 12.000 kg → Klasse C1E.'); }
      else { req.cls = 'CE'; steps.push('Anhänger > 3.500 kg, Kombination > 12.000 kg → Klasse CE.'); }
    } else if (b === 'C1') {
      if (combined <= 12000) { req.cls = 'C1E'; steps.push('Kombination ≤ 12.000 kg → Klasse C1E.'); }
      else { req.cls = 'CE'; steps.push('Kombination > 12.000 kg → Klasse CE.'); }
    } else if (b === 'C') { req.cls = 'CE'; steps.push('Zugfahrzeug Klasse C mit Anhänger > 750 kg → Klasse CE.'); }
    else if (b === 'D1') { req.cls = 'D1E'; steps.push('Zugfahrzeug Klasse D1 mit Anhänger > 750 kg → Klasse D1E.'); }
    else if (b === 'D') { req.cls = 'DE'; steps.push('Zugfahrzeug Klasse D mit Anhänger > 750 kg → Klasse DE.'); }
    return req;
  }

  // ---------- Was deckt eine Berechtigung ab? ----------
  // grant = { cls, codes:[...], src }
  function grantCovers(g, req, age) {
    const has = c => g.codes.includes(c);
    const v = req.veh;
    const fam = v.family;
    const cls = g.cls;

    // Krafträder
    if (fam === 'krad' || fam === 'quad') {
      if (fam === 'quad') return ['B'].includes(cls);
      const trikeOnly = cls === 'A' && (has('79.03') || has('79.04'));
      if (v.trike) {
        if (cls === 'A') return !trikeOnly || has('79.04') || !req.hasTrailer;
        if (cls === 'A1') return req.cls === 'A1';
        if (cls === 'B') return age >= 21; // nationale Regel (§ 6 Abs. 3 FeV)
        return false;
      }
      if (trikeOnly) return false;
      if (req.cls === 'AM') return ['AM', 'A1', 'A2', 'A', 'B', 'T'].includes(cls);
      if (cls === 'A') return true;
      if (cls === 'A2') return req.cls === 'A1' || req.cls === 'A2';
      if (cls === 'A1') return req.cls === 'A1';
      if (cls === 'B' && has('196')) return req.cls === 'A1' && (v.J === 'L3e');
      return false;
    }
    if (fam === 'lof') {
      if (req.cls === 'L') return cls === 'L' || cls === 'T';
      if (req.cls === 'T') return cls === 'T';
      return false;
    }

    const b = v.base;
    const tm = req.tm, comb = req.combined, light = req.light;
    // Besitzstand-Schlüsselzahlen zur Klasse L (Umstellung alter Klassen)
    if (cls === 'L' && has('174') && v.J === 'T' && v.vmax !== null && v.vmax <= 40) return true;
    if (cls === 'L' && has('175') && v.vmax !== null && v.vmax <= 25) return true;
    switch (cls) {
      case 'B':
        if (b !== 'B') return false;
        if (light || comb <= 3500) return true;
        return has('96') && comb <= 4250;
      case 'BE':
        if (has('79.06')) return b === 'B'; // Besitzstand: auch Anhänger > 3.500 kg
        return b === 'B' && (light || tm <= 3500);
      case 'C1':
        return b === 'C1' && light;
      case 'C1E':
        if (has('79.06')) return b === 'B'; // Altbestand: 79.06 gehört eigentlich zu BE
        return (b === 'B' || b === 'C1') && !light && comb <= 12000;
      case 'C':
        return (b === 'C1' || b === 'C') && light;
      case 'CE':
        if (has('79')) { // Besitzstand alte Klasse 3: C1E > 12 t, höchstens 3 Achsen
          return (b === 'B' || b === 'C1') && !light && comb > 12000 && req.axles > 0 && req.axles <= 3;
        }
        return (b === 'B' || b === 'C1' || b === 'C') && !light;
      case 'D1':
        return b === 'D1' && light;
      case 'D':
        return (b === 'D1' || b === 'D') && light;
      case 'D1E':
        return b === 'D1' && !light;
      case 'DE':
        return (b === 'D1' || b === 'D') && !light;
      default:
        return false;
    }
  }

  // Einschlüsse nach § 6 Abs. 3 FeV
  function expand(held) {
    const names = new Set(held.map(h => h.cls));
    const out = [];
    const push = (cls, codes, src) => out.push({ cls, codes, src });
    for (const h of held) {
      push(h.cls, h.codes, h.cls);
      if (h.cls === 'A' && (h.codes.includes('79.03') || h.codes.includes('79.04'))) continue; // nur Trikes
      const inc = {
        A: ['A2', 'A1', 'AM'], A2: ['A1', 'AM'], A1: ['AM'], B: ['AM', 'L'], T: ['AM', 'L'],
        C: ['C1'], CE: ['C1E', 'BE', 'T'], C1E: ['BE'], D: ['D1'], D1E: ['BE'], DE: ['D1E', 'BE']
      }[h.cls] || [];
      for (const c of inc) push(c, h.codes.filter(x => x === '78'), h.cls);
      if (h.cls === 'CE' && names.has('D1')) push('D1E', [], 'CE');
      if (h.cls === 'CE' && names.has('D')) push('DE', [], 'CE');
      if (h.cls === 'C1E' && names.has('D1')) push('D1E', [], 'C1E');
      if ((h.cls === 'D1E' || h.cls === 'DE') && names.has('C1')) push('C1E', [], h.cls);
    }
    return out;
  }

  // Umtauschfristen alter Führerscheine (Anlage 8e FeV)
  function exchangeDeadline(lic, birth) {
    if (lic.doc === 'papier') {
      if (!birth) return null;
      const y = birth.getFullYear();
      if (y < 1953) return new Date(2033, 0, 19);
      if (y <= 1958) return new Date(2022, 0, 19);
      if (y <= 1964) return new Date(2023, 0, 19);
      if (y <= 1970) return new Date(2024, 0, 19);
      return new Date(2025, 0, 19);
    }
    const iss = parseDate(lic.docIssued);
    if (!iss) return null;
    if (iss >= new Date(2013, 0, 19)) return addYears(iss, 15);
    const y = iss.getFullYear();
    if (y <= 2001) return new Date(2026, 0, 19);
    if (y <= 2004) return new Date(2027, 0, 19);
    if (y <= 2007) return new Date(2028, 0, 19);
    if (y <= 2012) return new Date({ 2008: 2029, 2009: 2030, 2010: 2031, 2011: 2032, 2012: 2033 }[y], 0, 19);
    return new Date(2033, 0, 19);
  }

  // ---------- Hauptfunktion ----------
  function check(input) {
    const lic = input.license || {};
    const v = input.vehicle || {};
    const t = input.trailer || {};
    const trip = input.trip || {};
    const date = parseDate(trip.date) || parseDate(new Date());
    const birth = parseDate(lic.birth);
    const age = birth ? ageAt(birth, date) : null;
    const warnings = [];
    const infos = [];

    const req = requirement(v, t);
    req.veh.notes.forEach(n => infos.push(n));

    // gehaltene, am Fahrtdatum gültige Klassen
    const held = [];
    const expired = [];
    for (const cls of CLASSES) {
      const e = (lic.classes || {})[cls];
      if (!e || !e.on) continue;
      const from = parseDate(e.from);
      const until = parseDate(e.until);
      const codes = String(e.codes || '').split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
      if (from && from > date) { expired.push(cls + ' (erst ab ' + fmt(from) + ')'); continue; }
      if (until && until < date) { expired.push(cls + ' (abgelaufen ' + fmt(until) + ')'); continue; }
      held.push({ cls, codes, from, until });
      if (['C1', 'C1E', 'C', 'CE', 'D1', 'D1E', 'D', 'DE'].includes(cls) && !until)
        warnings.push('Klasse ' + cls + ': kein Ablaufdatum (Feld 11) eingetragen – C- und D-Klassen sind befristet (§ 23 FeV).');
    }

    const grants = expand(held);
    const covering = grants.filter(g => grantCovers(g, req, age ?? 99));
    const ok = covering.length > 0;

    // Vorbehalte
    const conditions = [];
    if (ok) {
      const g = covering[0];
      const srcCodes = (held.find(h => h.cls === g.src) || {}).codes || [];
      if (srcCodes.includes('78') && v.manual) {
        // Prüfen, ob eine andere Berechtigung ohne 78 deckt
        const alt = covering.find(c => !((held.find(h => h.cls === c.src) || {}).codes || []).includes('78'));
        if (!alt) conditions.push({ hard: true, text: 'Schlüsselzahl 78: nur Fahrzeuge mit Automatikgetriebe – das Fahrzeug hat ein Schaltgetriebe.' });
      }
      if (srcCodes.includes('01') || held.some(h => h.codes.some(c => /^01/.test(c))))
        conditions.push({ hard: false, text: 'Schlüsselzahl 01: Sehhilfe muss getragen werden.' });
      if (g.cls === 'B' && lic.bf17 && age !== null && age < 18)
        conditions.push({ hard: false, text: 'BF17: nur mit eingetragener Begleitperson bis zum 18. Geburtstag.' });
      if (req.veh.trike && g.cls === 'B') infos.push('Trike mit Klasse B: nur im Inland gültig.');
      if (g.cls === 'B' && (held.find(h => h.cls === 'B') || {}).codes?.includes('196') && req.veh.family === 'krad')
        infos.push('Schlüsselzahl 196: nur im Inland gültig.');
      if (trip.commercial && ['C1', 'C1E', 'C', 'CE', 'D1', 'D1E', 'D', 'DE'].includes(req.cls === 'B96' ? 'B' : req.cls)) {
        if (!held.some(h => h.codes.includes('95')))
          conditions.push({ hard: true, text: 'Gewerbliche Fahrt: Schlüsselzahl 95 (Berufskraftfahrerqualifikation) fehlt.' });
      }
    }
    const hard = conditions.some(c => c.hard);
    const verdict = !ok ? 'nein' : hard ? 'nein' : conditions.length ? 'bedingt' : 'ja';

    // Hinweise zur fehlenden Klasse
    if (!ok) {
      const be = held.find(h => h.cls === 'BE');
      if (req.cls === 'C1E' && be && !be.codes.includes('79.06') && req.veh.base === 'B' && be.from && be.from < new Date(2013, 0, 19))
        infos.push('BE wurde vor dem 19.01.2013 erteilt: Steht bei BE die Schlüsselzahl 79.06 im Führerschein (Anhänger über 3.500 kg), bitte bei BE eintragen.');
      if (req.cls === 'B96' && held.some(h => h.cls === 'B'))
        infos.push('Für Schlüsselzahl 96 genügt eine Fahrerschulung (mind. 7 Stunden) ohne Prüfung.');
      const min = MIN_AGE[req.cls];
      if (age !== null && min && age < min) infos.push('Mindestalter für Klasse ' + req.cls + ' ist ' + min + ' Jahre – die Person ist ' + age + '.');
    }
    if (expired.length) warnings.push('Nicht berücksichtigt: ' + expired.join(', ') + '.');
    if (!ok && expired.some(x => /^(C1E|C1|CE|C|D1E|D1|DE|D) \(abgelaufen/.test(x)))
      infos.push('Abgelaufene C-/D-Klassen können bei der Führerscheinstelle verlängert werden (ärztliche Untersuchung, Sehtest; bei C1/C1E aus alter Klasse 3 auch nachträglich). Bis dahin besteht keine Berechtigung.');

    // Technische Prüfung (keine Fahrerlaubnisfrage, aber Voraussetzung für die Fahrt)
    const tech = [];
    if (req.hasTrailer && req.veh.family !== 'krad') {
      const actual = num(t.actual) || req.tm;
      const O1 = num(v.O1), O2 = num(v.O2);
      if (t.braked === false) {
        if (actual > 750) tech.push({ ok: false, text: 'Ungebremster Anhänger mit mehr als 750 kg ist unzulässig.' });
        if (O2 !== null) tech.push({ ok: actual <= O2, text: 'Anhängelast ungebremst (O.2) ' + kg(O2) + (actual <= O2 ? ' – eingehalten (' + kg(actual) + ').' : ' – überschritten (' + kg(actual) + ').') });
      } else if (O1 !== null) {
        tech.push({ ok: actual <= O1, text: 'Anhängelast gebremst (O.1) ' + kg(O1) + (actual <= O1 ? ' – eingehalten (' + kg(actual) + ').' : ' – überschritten (' + kg(actual) + ').') });
      }
      if (!num(t.actual)) infos.push('Anhängelast verglichen mit der zGM des Anhängers; maßgeblich ist die tatsächliche Masse.');
    }

    // Dokument
    if (birth && lic.doc) {
      const dl = exchangeDeadline(lic, birth);
      if (dl && dl < date) warnings.push(lic.doc === 'papier'
        ? 'Papierführerschein: Umtauschfrist endete am ' + fmt(dl) + '. Die Fahrerlaubnis gilt weiter, Fahren ohne gültiges Dokument kostet aber ein Verwarnungsgeld.'
        : 'Führerscheindokument abgelaufen (' + fmt(dl) + '). Die Fahrerlaubnis gilt weiter, das Dokument muss erneuert werden.');
    }
    if (!birth) warnings.push('Geburtsdatum fehlt – Altersprüfung nicht möglich.');

    const reqLabel = req.cls === 'B96' ? 'B + 96' : req.cls;
    return {
      verdict, ok, age, date,
      required: req.cls, requiredLabel: reqLabel,
      alternatives: req.also,
      minAge: MIN_AGE[req.cls], ageNote: AGE_NOTE[req.cls] || null,
      steps: req.steps, combined: req.combined, trailerMass: req.tm, vehicleMass: req.veh.F2,
      base: req.veh.base, hasTrailer: req.hasTrailer,
      coveredBy: covering.map(g => g.cls === g.src ? g.cls : g.cls + ' (über ' + g.src + ')').filter((x, i, a) => a.indexOf(x) === i),
      conditions, warnings, infos, tech, held: held.map(h => h.cls)
    };
  }

  /*
   * Umstellung alter westdeutscher Klassen (erteilt bis 31.12.1998), nach Anlage 3 FeV.
   * Stichtage: 1.4.1980 und 1.1.1989. C-Klassen aus 2 und 3 befristet bis zum 50. Lebensjahr.
   * Liefert { Klasse: {on, from, until, codes} }.
   */
  const OLD_CLASSES = {
    '1': 'Klasse 1 – Krafträder',
    '2': 'Klasse 2 – Lkw über 7,5 t, Züge',
    '3': 'Klasse 3 – Pkw/Lkw bis 7,5 t',
    '4': 'Klasse 4 – Kleinkrafträder',
    '5': 'Klasse 5 – Zugmaschinen, Arbeitsmaschinen'
  };
  function oldClass(cls, birth, issued) {
    const b = parseDate(birth);
    const d = parseDate(issued);
    const iso = x => x ? x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0') : '';
    const u50 = iso(b ? addYears(b, 50) : null);
    const from = issued || '';
    const before80 = d ? d < new Date(1980, 3, 1) : false;
    const before89 = d ? d < new Date(1989, 0, 1) : false;
    const e = (codes, until) => ({ on: true, from, until: until || '', codes: codes || '' });
    const out = {};
    if (cls === '1') {
      Object.assign(out, { A: e(), A2: e(), A1: e(), AM: e(), L: e(before89 ? '174, 175' : '174') });
    } else if (cls === '2') {
      Object.assign(out, {
        A: e('79.03, 79.04'), AM: e(), B: e(), BE: e('79.06'),
        C1: e('', u50), C1E: e('', u50), C: e('', u50), CE: e('', u50), L: e('174, 175'), T: e()
      });
      if (before80) out.A1 = e('79.05');
    } else if (cls === '3') {
      Object.assign(out, {
        AM: e(), B: e(), BE: e(), C1: e('', u50), C1E: e('', u50), CE: e('79', u50), L: e('174, 175')
      });
      if (before80) out.A1 = e();
    } else if (cls === '4') {
      Object.assign(out, { AM: e(), L: e('174, 175') });
      if (before80) out.A1 = e();
    } else if (cls === '5') {
      Object.assign(out, before89 ? { AM: e(), L: e('174, 175') } : { L: e('174') });
    }
    return out;
  }
  const oldClass3 = (birth, issued) => oldClass('3', birth, issued);

  // Mehrere alte Klassen zusammenführen: die weitergehende Berechtigung bleibt
  function mergeClasses(a, b) {
    const out = Object.assign({}, a);
    for (const [k, v] of Object.entries(b)) {
      const cur = out[k];
      if (!cur || !cur.on) { out[k] = v; continue; }
      const cc = String(cur.codes || '').trim(), vc = String(v.codes || '').trim();
      // ohne Beschränkung schlägt mit Beschränkung; frühere Erteilung bleibt
      const pick = (cc && !vc) ? v : cur;
      const from = [cur.from, v.from].filter(Boolean).sort()[0] || '';
      const until = (!cur.until || !v.until) ? (pick.until || '') : [cur.until, v.until].sort().pop();
      out[k] = { on: true, from, until, codes: pick.codes || '' };
    }
    return out;
  }

  const api = { CLASSES, MIN_AGE, check, requirement, classifyVehicle, oldClass, oldClass3, mergeClasses, OLD_CLASSES, parseDate, fmt, ageAt, exchangeDeadline };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FE = api;
})(typeof window !== 'undefined' ? window : this);
