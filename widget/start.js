// Trainings-Widgets für Scriptable. Einmal einfügen, danach aktualisiert sich die Anzeige selbst.
// Klein: Kalender, mit Parameter „Einheit“ die nächste Einheit. Mittel: nächste Einheit. Groß: Überblick.
const K = 'trainingstracker-widget-';
const PARTS = ['js/store.js', 'js/kern.js', 'js/form.js', 'js/abgleich.js', 'widget/anzeige.js'];
const fm = FileManager.local();
const file = n => fm.joinPath(fm.documentsDirectory(), K + n);
const old = n => fm.fileExists(file(n)) ? fm.readString(file(n)) : null;
const key = n => Keychain.contains(K + n) ? Keychain.get(K + n) : '';

async function get(url, headers = {}) {
  const r = new Request(url);
  r.headers = headers;
  r.timeoutInterval = 15;
  const text = await r.loadString();
  const code = r.response.statusCode;
  if (code !== 200) throw Object.assign(Error('Fehler ' + code), { code });
  return text;
}

async function login() {
  const a = new Alert();
  a.title = 'Zugang';
  a.message = 'GitHub-Benutzername und ein Token nur für das Repository trainingstracker, nur mit dem Recht „Contents: Read-only“. Beides bleibt im Schlüsselbund dieses iPhones.';
  a.addTextField('Benutzername', key('user'));
  a.addSecureTextField('Token', '');
  a.addAction('Speichern');
  a.addCancelAction('Abbrechen');
  if (await a.presentAlert() !== 0) return;
  const user = a.textFieldValue(0).trim(), token = a.textFieldValue(1).trim();
  if (user) Keychain.set(K + 'user', user);
  if (token) Keychain.set(K + 'token', token);
}

// Neue Anzeige laden, höchstens alle sechs Stunden. Läuft sie nicht, bleibt die alte.
const build = code => new Function(code + '\nreturn widgetFor;')();
async function program() {
  const saved = old('code.js'), at = saved ? fm.modificationDate(file('code.js')) : 0;
  if (!saved || config.runsInApp || Date.now() - at > 216e5) {
    try {
      const base = `https://${key('user')}.github.io/training-app/`;
      const code = (await Promise.all(PARTS.map(p => get(base + p + '?' + Date.now())))).join('\n;\n');
      const run = build(code);
      fm.writeString(file('code.js'), code);
      return run;
    } catch (e) { if (!saved) throw e; }
  }
  return build(saved);
}

async function data(name) {
  try {
    const text = await get(`https://api.github.com/repos/${key('user')}/trainingstracker/contents/data/${name}`,
      { Authorization: 'Bearer ' + key('token'), Accept: 'application/vnd.github.raw+json' });
    fm.writeString(file(name), text);
    return text;
  } catch (e) {
    if (e.code === 401 || e.code === 403) throw Error('Das Token ist abgelaufen oder ungültig. Öffne Scriptable, starte das Skript und trag ein neues ein.');
    if (e.code === 404 && name === 'runs.json') return null;
    const last = old(name);
    if (last) return last;
    if (name === 'runs.json') return null;
    throw Error(e.code === 404 ? 'Keine Sicherung gefunden. Prüf Benutzername und Token und sichere in der App einmal.' : 'Keine Verbindung zu GitHub.');
  }
}

function message(text) {
  const w = new ListWidget();
  w.backgroundColor = new Color('#2b2d42');
  const t = w.addText(text);
  t.font = Font.systemFont(13);
  t.textColor = new Color('#edf2f4');
  t.minimumScaleFactor = 0.7;
  return w;
}

async function make(family, kind) {
  if (!key('user') || !key('token')) return message('Öffne Scriptable und starte dieses Skript einmal, um den Zugang einzutragen.');
  try {
    const [run, backup, runs] = await Promise.all([program(), data('backup.json'), data('runs.json')]);
    return run(family, backup, runs, kind);
  } catch (e) { return message(e.message || String(e)); }
}

// Plan in den Apple-Kalender „Training“ übertragen
async function calendar() {
  try {
    const [run, backup, runs] = await Promise.all([program(), data('backup.json'), data('runs.json')]);
    return await run('kalender', backup, runs);
  } catch (e) { return e.message || String(e); }
}
async function tell(text) {
  const a = new Alert();
  a.title = 'Kalender';
  a.message = text;
  a.addCancelAction('Fertig');
  await a.presentAlert();
}

if (config.runsInWidget) {
  const w = await make(config.widgetFamily, args.widgetParameter);
  w.refreshAfterDate = new Date(Date.now() + 30 * 6e4);
  Script.setWidget(w);
} else if (args.shortcutParameter) {
  Script.setShortcutOutput(await calendar());
} else {
  if (!key('user') || !key('token')) await login();
  const direct = args.queryParameters && args.queryParameters.kalender;
  if (direct) await tell(await calendar());
  const a = new Alert();
  a.title = 'Trainings-Widgets';
  for (const n of ['Groß: Überblick', 'Mittel: nächste Einheit', 'Klein: Kalender', 'Klein: nächste Einheit', 'Kalender abgleichen', 'Zugang ändern']) a.addAction(n);
  a.addCancelAction('Fertig');
  const i = direct ? -1 : await a.presentSheet();
  if (i === 0) await (await make('large')).presentLarge();
  if (i === 1) await (await make('medium')).presentMedium();
  if (i === 2) await (await make('small')).presentSmall();
  if (i === 3) await (await make('small', 'Einheit')).presentSmall();
  if (i === 4) await tell(await calendar());
  if (i === 5) await login();
}
Script.complete();
