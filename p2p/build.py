#!/usr/bin/env python3
"""Собирает P2P (p2p/index.html) из «Лимитов» (index.html) + p2p/src/*.
Запуск из корня репозитория: python3 p2p/build.py
Любое исправление в «Лимитах» попадает в P2P при следующей сборке."""
import os, re, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'p2p')
s = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
css = open(os.path.join(P, 'src', 'p2p.css'), encoding='utf-8').read()
js = open(os.path.join(P, 'src', 'p2p.js'), encoding='utf-8').read() + open(os.path.join(P, 'src', 'p2p2.js'), encoding='utf-8').read() + open(os.path.join(P, 'src', 'p2p3.js'), encoding='utf-8').read()
sheets = open(os.path.join(P, 'src', 'sheets.html'), encoding='utf-8').read()

def rep(old, new, count=1):
    global s
    n = s.count(old)
    if n != count:
        sys.exit('build: ожидалось %d, найдено %d: %r' % (count, n, old[:90]))
    s = s.replace(old, new)

def rx(pattern, new):
    global s
    s2, n = re.subn(pattern, new, s, count=1, flags=re.S)
    if n != 1: sys.exit('build: не найдено: %r' % pattern[:90])
    s = s2

ICON = lambda d: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'
TABS = [
    ('home', 'Главная', '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>'),
    ('trade', 'Торговля<span class="nbdg" id="navTradeBdg" hidden></span>', '<path d="M7 7h11l-3-3M17 17H6l3 3"/>'),
    ('cards', 'Карты', '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/>'),
    ('profit', 'Профит', '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
]

TTABS = [
    ('tback', 'Назад', '<path d="M15 5l-7 7 7 7"/>'),
    ('ads', 'Объявления', '<path d="M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1z"/><path d="M16 9a4 4 0 0 1 0 6"/>'),
    ('orders', 'Ордера<span class="nbdg" id="navOrdBdg" hidden></span>', '<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M9 8h6M9 12h6M9 16h4"/>'),
    ('chats', 'Чаты', '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5z"/>'),
]
nav = ('  <nav class="nav" aria-label="Разделы">\n    <div class="in">\n'
       '      <div class="brand desk"><span class="logo" style="font:800 13px/1 var(--f-display);display:grid;place-items:center">P2P</span>P2P</div>\n'
       + ''.join('      <button class="tab" data-tab="%s"%s>%s%s</button>\n' % (k, ' aria-current="page"' if k == 'home' else '', ICON(d), t) for k, t, d in TABS)
       + ''.join('      <button class="tab ttab" data-tab="%s">%s%s</button>\n' % (k, ICON(d), t) for k, t, d in TTABS)
       + '      <button class="tab desk" data-tab="settings" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>Настройки</button>\n'
       + '      <button class="tab desk fsl" id="fsBtn" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg><span id="fsTxt">На весь экран</span></button>\n'
       + '    </div>\n  </nav>\n'
       '  <div class="tsub" id="tsub" hidden role="tablist" aria-label="Торговля"><button type="button" data-tab="ads">Объявления</button><button type="button" data-tab="orders">Ордера<span class="bdg" id="tradeBadge" hidden></span></button><button type="button" data-tab="chats">Чаты</button></div>\n'
       '  <button class="fabx" id="fab" aria-label="Добавить"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg><span hidden id="fabTxt"></span></button>\n')

# --- шапка документа ---
rep('<title>Лимиты карт</title>', '<title>P2P</title>')
rep('<meta name="apple-mobile-web-app-title" content="Лимиты">', '<meta name="apple-mobile-web-app-title" content="P2P">')
rep('    <h1>Лимиты карт</h1>', '    <h1>P2P</h1>')
rep('<html lang="ru">', '<html lang="ru" class="p2p">')
# стили P2P — в конец основного <style>
rep('</style>', css + '\n</style>')

# --- навигация: 7 вкладок с прокруткой, «+» отдельно ---
rx(r'  <nav class="nav" aria-label="Разделы">.*?</nav>\n', nav)

# --- шторка объявлений не нужна: в P2P это вкладка ---
rx(r'<!-- Объявления OKX: цена своих и чужой стакан -->\n<section class="sheet" id="sAds".*?</section>\n', '')

# --- настройки и состояние ---
rep("var PREF_KEY = 'limity-prefs';", "var PREF_KEY = 'p2p-prefs';\ntry { if (!localStorage.getItem('p2p-prefs') && localStorage.getItem('limity-prefs')) localStorage.setItem('p2p-prefs', localStorage.getItem('limity-prefs')); } catch(e){}")
rep("  ['custom','Своя',", "  ['glass','Стекло','radial-gradient(circle at 30% 30%,#5B40D6,#0B1026 70%)','linear-gradient(135deg,rgba(255,255,255,.18),rgba(255,255,255,.06))','#34D399','rgba(255,255,255,.12)'],\n  ['glassl','Стекло светлое','radial-gradient(circle at 30% 30%,#A78BFA,#EEF0FB 70%)','linear-gradient(135deg,#fff,rgba(255,255,255,.6))','#0F7A4A','#FFFFFF'],\n  ['pro','Строгий','#0A0C10','#111419','#4C8DFF','#191D24'],\n  ['terminal','Терминал','#07090C','#0E1217','#2EBD85','#161C24'],\n  ['bank','Банк','#F3F1EC','linear-gradient(135deg,#1F4D3A,#0F2A20)','#1F4D3A','#FFFFFF'],\n  ['neat','Аккуратный','#F6F7F9','#0F172A','#4F46E5','#FFFFFF'],\n  ['stark','Старк','radial-gradient(circle at 70% 0,#5A2A0A,#05070D 70%)','linear-gradient(135deg,#FFB547,#FF7A28)','#FFB547','#0B1220'],\n  ['custom','Своя',")
rep("view:'cards', person:null", "view:'home', person:null")
rep("var TITLES = {cards:'Карты', hist:'История', settings:'Настройки', profit:'Профит', warm:'Прогрев'};",
    "var TITLES = {home:'P2P', orders:'Ордера', ads:'Объявления', chats:'Чаты', more:'Ещё', clients:'Клиенты', appeals:'Апелляции', cards:'Карты', hist:'История', settings:'Настройки', profit:'Профит', warm:'Прогрев'};")
rep('<div class="toast" id="toast"', sheets + '<div class="toast" id="toast"')

# --- рендер: новые экраны; «Объявления» не перерисовываем на каждое обновление базы (чтобы не стирать введённую цену) ---
rep("  if (!S.ready.c || !S.ready.o) return;\n  var v = $('#view')",
    "  if (!S.ready.c || !S.ready.o) return;\n  if (S.view === 'ads' && !enter && document.getElementById('adMine')) return;\n  var v = $('#view')")
rep("  var html = S.view === 'hist' ? vHist() : S.view === 'settings' ? vSettings() : S.view === 'profit' ? PROF.view() : S.view === 'warm' ? vWarm() : vCards();",
    "  var html = S.view === 'home' ? vSummary() : S.view === 'orders' ? vOrders() : S.view === 'ads' ? vAdsPage() : S.view === 'chats' ? vChats() : S.view === 'more' ? vMore() : S.view === 'clients' ? vClients() : S.view === 'appeals' ? vAppeals() : S.view === 'hist' ? vHist() : S.view === 'settings' ? p2pSettingsView() : S.view === 'profit' ? PROF.view() : S.view === 'warm' ? vWarm() : vCards();\n  if (S.view === 'ads' && okxOn()) setTimeout(enterAds, 0);")
rep("  $('#topSub').textContent = S.view === 'cards' && S.person ?",
    "  $('#fab').hidden = !(S.view === 'cards' || S.view === 'profit' || S.view === 'warm' || S.view === 'hist');\n  $('#topSub').textContent = S.view === 'home' ? cap(new Date().toLocaleDateString('ru-RU', {weekday:'long', day:'numeric', month:'long'})) : S.view === 'cards' && S.person ?")
# вкладка «Ещё» подсвечивается и для её подразделов
rep("  document.querySelectorAll('[data-tab]').forEach(function(b){ if (b.getAttribute('data-tab') === S.view)",
    "  var navV = {hist:'settings', warm:'settings', more:'settings', clients:'settings', appeals:'settings', ads:'trade', orders:'trade', chats:'trade'}[S.view] || S.view;\n  document.querySelectorAll('[data-tab]').forEach(function(b){ if (b.getAttribute('data-tab') === navV)")
rep("else b.removeAttribute('aria-current'); });\n}\nvar personPushed", "else b.removeAttribute('aria-current'); });\n  if (typeof p2pNav === 'function') p2pNav();\n}\nvar personPushed")
rep("{clients:'more', appeals:'more', settings:'more', hist:'more', warm:'more', auto:'more', debts:'more', fop:'more'}", "{clients:'settings', appeals:'settings', hist:'settings', warm:'settings', auto:'settings', more:'settings'}")
# кнопка «Объявления и стакан» ведёт на вкладку
rep("function openAds(){\n  if (!okxOn()) return toast('Сначала подключи OKX в настройках');",
    "function openAds(){\n  if (!okxOn()) return toast('Сначала подключи OKX в настройках');\n  if (document.querySelector('.sheet.on')) closeSheet();\n  return go('ads');")
# группа заявок убрана
rep("<button class=\"btn ghost sm\" data-pact=\"grpcfg\">Автоплюс в группе' + ((S.set && S.set.grp && S.set.grp.on) ? ' · вкл' : '') + '</button>", "")
# Telegram-тексты
s = s.replace('Открой «Лимиты»', 'Открой P2P')

# --- код P2P перед регистрацией service worker ---
rep("if ('serviceWorker' in navigator && location.protocol === 'https:'", js + "\nif ('serviceWorker' in navigator && location.protocol === 'https:'")

# один раз переводим на «Строгий» (просили серьёзнее); дальше стиль можно сменить в настройках
rep("applyTheme();\n\nvar S = {", "if (!PR.proV){ PR.proV = 1; PR.theme = 'pro'; PR.shape = 'std'; savePrefs(); }\napplyTheme();\n\nvar S = {")
# версия сборки (по содержимому): открытое приложение само замечает новую версию и перезагружается
import hashlib
BID = hashlib.md5(s.encode('utf-8')).hexdigest()[:10]
s = s.replace("var P2P_BUILD = 'dev',", "var P2P_BUILD = '" + BID + "',")
open(os.path.join(P, 'index.html'), 'w', encoding='utf-8').write(s)
# config и иконки берём у «Лимитов»; свой service worker и манифест — в p2p/
shutil.copyfile(os.path.join(ROOT, 'config.js'), os.path.join(P, 'config.js'))
print('P2P собран:', len(s), 'байт')
