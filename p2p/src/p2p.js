
/* ================= P2P: новые экраны поверх «Лимитов» ================= */
var EXCH = [['okx','OKX'],['bybit','Bybit'],['binance','Binance']];
function exOn(k){ return k === 'okx' ? okxOn() : k === 'bybit' ? okxOn() && !!(PR.bbOn || (P2.bal && (P2.bal.bybit || P2.bal.bybitErr))) : false; }   // Bybit — если на сервере есть ключ (видно по /balances)
function exBadge(k){ k = k || 'okx'; var n = (EXCH.filter(function(x){ return x[0] === k; })[0] || [k, k])[1]; return '<span class="exb ' + esc(k) + '"><i></i>' + esc(n) + '</span>'; }
var KYF = null, KYC = {};
function kyivDay(ts){
  ts = ts || Date.now(); var k = Math.floor(ts / 60000); if (KYC[k]) return KYC[k];
  KYF = KYF || new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Kiev', year:'numeric', month:'2-digit', day:'2-digit'});
  var p = {}; KYF.formatToParts(new Date(ts)).forEach(function(x){ p[x.type] = x.value; });
  var v = p.year + '-' + p.month + '-' + p.day; if (Object.keys(KYC).length > 5000) KYC = {}; KYC[k] = v; return v;
}
var P2 = {ex:'all', ordF:'open', bal:null, balAt:0, balBusy:false};

/* ---------- балансы бирж ---------- */
function loadBalances(force){
  if (!okxOn() || P2.balBusy || (!force && Date.now() - P2.balAt < 60000)) return;
  P2.balBusy = true;
  okxReq('/balances').then(function(j){ P2.bal = j; P2.balAt = Date.now(); var bb = !!(j && (j.bybit || j.bybitErr)); if (bb !== !!PR.bbOn){ PR.bbOn = bb; savePrefs(); } }).catch(function(e){ P2.bal = {err:e.message}; P2.balAt = Date.now(); })
    .then(function(){ P2.balBusy = false; if (S.view === 'home') render(); });
}
setInterval(function(){ if (S.view === 'home' && !document.hidden) loadBalances(); }, 30000);

/* ---------- Главная: сводка дня ---------- */
function vSummary(){
  loadBalances();
  var td = kyivDay(), C = PROF.calc ? PROF.calc() : null, g = C && C.byDay ? C.byDay[td] : null, m = td.slice(0, 7), mp = 0, md = 0;
  if (C && C.days) C.days.forEach(function(d){ if (d.day.slice(0, 7) === m){ mp += d.profit || 0; md++; } });
  var prof = g ? g.profit || 0 : 0;
  var today = S.orders.filter(function(o){ return o.created && kyivDay(o.created) === td && o.status === 'completed'; });
  var turn = 0; today.forEach(function(o){ turn += o.fiat || 0; });
  var est = '';
  var h = '<div class="hm-top"><section class="sum-hero"><div><div class="l">Профит сегодня</div><div class="v">' + (prof < 0 ? '−' : '') + money(Math.abs(prof), true) + '</div>' + est + '</div>' +
    '<div class="row"><div><small>За месяц</small><b>' + money(mp, true) + '</b></div><div><small>Сделок сегодня</small><b>' + today.length + '</b></div><div><small>Оборот</small><b>' + moneyS(turn) + '</b></div></div></section>';


  // онлайн: все биржи + по каждой
  if (okxOn()){
    var LV = (P2.bal && P2.bal.live) || {}, exl = EXCH.filter(function(x){ return exOn(x[0]) && LV[x[0]] && typeof LV[x[0]].on === 'boolean'; });
    var allOff = exl.length && exl.every(function(x){ return !LV[x[0]].on; }), someOff = exl.some(function(x){ return !LV[x[0]].on; });
    var off = isOffline() || allOff;
    h += '<section class="card"><div class="onl2' + (off ? ' off' : '') + '"><div class="st"><span class="dot"></span><div><b>' + (off ? 'Не в онлайне' : 'В онлайне') + '</b><div class="note" style="margin:0">' + (off ? (isOffline() ? 'Объявления скрыты, бот на паузе' : 'Так показывает биржа — объявления не видны клиентам') : 'Объявления ведёт ' + (tradeCfg().on ? 'автоторговля' : 'ты сам')) + '</div></div></div>' +
      (off ? '<button class="btn sm" data-act="goonline" style="width:auto;padding:0 16px">▶️ В онлайн</button>' : '<button class="btn sm danger" data-act="gooffline" style="width:auto;padding:0 16px">⛔ Выйти</button>') + '</div>' +
      '<div class="onl2" style="margin-top:10px"><div class="ex">' + EXCH.map(function(x){ var on = exOn(x[0]), l = LV[x[0]], t;
        if (!on) t = 'не подключена';
        else if (l && typeof l.on === 'boolean') t = l.on ? 'онлайн' + (l.ads ? ' · ' + l.ads + ' объявл.' : '') : (l.accept === 'stop' ? 'приём выключен' : l.online === false ? 'не в онлайне' : 'объявления скрыты');
        else t = isOffline() ? 'скрыта' : 'онлайн?';
        return '<button type="button" class="' + (l && l.on === false ? 'exoff' : '') + '" ' + (on ? 'data-p2go="ads"' : 'disabled') + '>' + exBadge(x[0]) + t + '</button>'; }).join('') + '</div>' +
      (!isOffline() && someOff ? '<p class="note" style="margin:8px 0 0;color:var(--warn)">⚠️ На ' + exl.filter(function(x){ return !LV[x[0]].on; }).map(function(x){ return x[1]; }).join(' и ') + ' ты сейчас не в онлайне — статус взят с биржи' + '.</p>' + (LV.okx && LV.okx.accept === 'stop' ? '<button class="btn sm" data-act="goonline" style="margin-top:8px">▶️ Включить приём на OKX</button>' : '') : '') +
      '</div></section>';
  }

  // балансы
  var B = P2.bal || {}, ok = B.okx, cardsBal = 0, hasBal = false, freeOut = 0, freeIn = 0;
  S.cards.forEach(function(c){ if (c.off) return; var b = cardBal(c); if (b !== null){ cardsBal += b; hasBal = true; } var s = stat(c); if (s.lim) freeOut += s.left; if (s.limIn) freeIn += s.leftIn; });
  var usdtAll = (ok ? ok.avail : 0) + (B.bybit ? B.bybit.avail : 0);
  h += '</div><div class="sum-grid">' +
    '<div class="sum-tile' + (ok ? '' : ' off') + '"><small>' + exBadge('okx') + ' USDT</small><b>' + (ok ? sp(NF.format(ok.avail)) : (B.okxErr ? 'ошибка' : okxOn() ? '…' : 'не подключена')) + '</b><span>' + (ok && ok.frozen ? 'в ордерах ' + sp(NF.format(ok.frozen)) : B.okxErr ? esc(B.okxErr).slice(0, 40) : 'свободно на P2P') + '</span></div>' +
    (function(){ var bb = B.bybit; if (!exOn('bybit')) return '<div class="sum-tile off"><small>' + exBadge('bybit') + ' USDT</small><b>не подключена</b><span>нет ключа</span></div>'; return '<div class="sum-tile' + (bb ? '' : ' off') + '"><small>' + exBadge('bybit') + ' USDT</small><b>' + (bb ? sp(NF.format(Math.round(bb.avail * 100) / 100)) : B.bybitErr ? 'ошибка' : '…') + '</b><span>' + (bb ? (bb.fromAds ? 'в объявлениях на продажу' : 'на финансовом счёте') : esc(B.bybitErr || '').slice(0, 40)) + '</span></div>'; })() +
    '<div class="sum-tile"><small>💳 На картах</small><b>' + (hasBal ? money(cardsBal, true) : '—') + '</b><span>' + (hasBal ? 'по последнему подсчёту' : 'сделай подсчёт') + '</span></div>' +
    '<div class="sum-tile"><small>Всего USDT</small><b>' + sp(NF.format(usdtAll)) + '</b><span>на всех биржах</span></div>' +
    '<div class="sum-tile"><small>↗️ Можно отправить</small><b>' + moneyS(freeOut) + '</b><span>остаток лимитов</span></div>' +
    '<div class="sum-tile"><small>↘️ Можно принять</small><b>' + moneyS(freeIn) + '</b><span>остаток лимитов</span></div></div>';

  // открытые ордера
  var open = S.orders.filter(function(o){ return o.status === 'new'; }).sort(function(a, b){ return (b.created || 0) - (a.created || 0); });
  h += '<div class="hm-bot"><div class="hm-col">';
  h += '<section class="card"><h2>Открытые ордера<button class="link" data-p2go="orders">Все</button></h2>' +
    (open.length ? '<div class="ordl">' + open.slice(0, 5).map(ordRow).join('') + '</div>' : '<div class="empty" style="padding:8px">Открытых ордеров нет.</div>') + '</section>';

  h += '</div><div class="hm-col">';
  if (okxOn()) h += autoBtnHtml();
  h += sellRecHtml();
  return h + '</div></div>';
}

/* ---------- Ордера ---------- */
function ordStatus(o){ return o.status === 'new' ? '<span class="ostat new">' + (/^(paid|confirmed)$/.test(String(o.paymentStatus || '').toLowerCase()) ? 'оплачен' : 'идёт') + '</span>' : o.status === 'completed' ? '<span class="ostat done">завершён</span>' : '<span class="ostat cancel">отменён</span>'; }
function ordTime(o){ if (!o.created) return ''; var d = new Date(o.created), t = d.toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit'}); return kyivDay(o.created) === kyivDay() ? t : d.toLocaleDateString('ru-RU', {day:'numeric', month:'short'}) + ' ' + t; }
function ordRow(o){
  var buy = o.side === 'buy';
  return '<button class="ordr" type="button" data-p2ord="' + esc(o.id) + '"><span class="sd ' + (buy ? 'buy' : 'sell') + '">' + (buy ? 'BUY' : 'SELL') + '</span>' +
    '<span class="md"><b>' + money(o.fiat || 0, true) + '</b><span>' + exBadge(o.ex) + esc(o.counterparty || '—') + (o.crypto ? ' · ' + sp(NF.format(+o.crypto)) + ' USDT' : '') + (o.unitPrice ? ' · ' + esc(o.unitPrice) : '') + '</span></span>' +
    '<span class="rt">' + ordStatus(o) + (ordDeadline(o) ? '<span class="tmr" data-dl="' + ordDeadline(o) + '">⏱ ' + timerTxt(ordDeadline(o)) + '</span>' : '<span>' + ordTime(o) + '</span>') + '</span></button>';
}
function vOrders(){
  var f = P2.ordF, ex = P2.ex;
  var list = S.orders.filter(function(o){ return (ex === 'all' || (o.ex || 'okx') === ex) && (f === 'all' || (f === 'open' ? o.status === 'new' : f === 'buy' ? o.side === 'buy' : f === 'sell' ? o.side === 'sell' : true)); })
    .sort(function(a, b){ return (a.status === 'new' ? 0 : 1) - (b.status === 'new' ? 0 : 1) || (b.created || 0) - (a.created || 0); });
  var h = '<div class="chips-ex">' + [['all','Все биржи']].concat(EXCH).map(function(x){ var dis = x[0] !== 'all' && !exOn(x[0]); return '<button type="button" data-p2ex="' + x[0] + '" aria-pressed="' + (ex === x[0]) + '"' + (dis ? ' disabled' : '') + '>' + (x[0] === 'all' ? x[1] : exBadge(x[0])) + '</button>'; }).join('') + '</div>';
  var subs = [['open','Открытые'],['all','Все'],['buy','Покупки'],['sell','Продажи']], ix = 0; subs.forEach(function(x, i){ if (x[0] === f) ix = i; });
  h += '<div class="seg" style="--n:4"><span class="ind" style="--idx:' + ix + '"></span>' + subs.map(function(x){ return '<button data-p2of="' + x[0] + '" aria-pressed="' + (x[0] === f) + '">' + x[1] + '</button>'; }).join('') + '</div>';
  h += '<section class="card">' + (list.length ? '<div class="ordl">' + list.slice(0, 120).map(ordRow).join('') + '</div>' : '<div class="empty">' + (f === 'open' ? 'Открытых ордеров нет.' : 'Ордеров за последние 7 дней нет.') + '</div>') + '</section>';
  h += '<p class="note">Здесь ордера за последние 7 дней. Нажми на ордер, чтобы увидеть детали, карты и квитанции. Внутри — чат с клиентом, карта, таймер, «Я оплатил» и отпуск USDT.</p>';
  return h;
}

/* ---------- Объявления: страница (тот же код, что был в шторке) ---------- */
function vAdsPage(){
  if (!okxOn()) return '<section class="card"><div class="empty">Подключи биржу в настройках, и здесь появятся твои объявления и стакан.</div><button class="btn ghost sm" data-act="okx">Подключить OKX</button></section>';
  var aex = (AD && AD.ex) || PR.adEx || 'okx'; if (!exOn(aex)) aex = 'okx';
  return '<div class="chips-ex" id="adEx">' + EXCH.map(function(x){ var on = exOn(x[0]); return '<button type="button" data-adex="' + x[0] + '" aria-pressed="' + (x[0] === aex) + '"' + (on ? '' : ' disabled') + '>' + exBadge(x[0]) + (on ? '' : ' скоро') + '</button>'; }).join('') + '</div>' +
    '<div class="seg" id="adSide" style="--n:2"><span class="ind"></span><button type="button" data-ads="sell">Продажа USDT</button><button type="button" data-ads="buy">Покупка USDT</button></div>' +
    '<p class="note" id="adWarn" style="margin:0;color:var(--warn)" hidden>Включена автоторговля: в смену она сама двигает цену и перезапишет твою. Чтобы вести цену руками, выключи её в «Автоторговле».</p>' +
    '<div class="ads2"><div class="ads-l"><div id="adCash"></div>' +
    '<div class="adb" id="adMine"></div></div><div class="ads-r">' +
    '<section class="card"><h2>Стакан<span id="adCnt" class="cnt"></span></h2>' +
    '<div class="frow" style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><div class="fl" style="margin:0;white-space:nowrap">Сумма, ₴</div><label class="field" style="flex:1"><input id="adQuota" type="text" inputmode="numeric" placeholder="все" value="' + (AD && AD.uah ? AD.uah : '') + '"></label><button class="btn ghost sm" id="adRef" type="button" style="width:auto;padding:0 14px">Обновить</button></div>' +
    '<div class="adbook" id="adBook"></div></section>' +
    '<p class="note">Сверху лучшие цены для клиента: в продаже — дешевле, в покупке — дороже. ⭐ — реклама биржи, в места не считается.</p></div></div>';
}
function enterAds(){
  AD = AD || {side:'sell', mine:null, book:null, uah:PR.bookUah !== undefined ? PR.bookUah : 4000};
  if (!AD.ex) AD.ex = exOn(PR.adEx) ? PR.adEx : 'okx';
  var qi = document.getElementById('adQuota'); if (qi && document.activeElement !== qi) qi.value = AD.uah ? String(AD.uah) : '';
  renderAds(); loadAds();
}

document.addEventListener('click', function(e){
  var b = e.target.closest('#adEx [data-adex]'); if (!b || b.disabled || !AD) return;
  var k = b.getAttribute('data-adex'); if (k === AD.ex) return;
  AD.ex = k; PR.adEx = k; savePrefs(); AD.mine = null; AD.book = null; AD.draft = {};
  document.querySelectorAll('#adEx [data-adex]').forEach(function(x){ x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
  renderAds(); loadAds();
});
/* ---------- Чаты (этап 2) ---------- */
function vChats(){
  var open = S.orders.filter(function(o){ return o.status === 'new'; });
  return '<section class="card"><h2>Чаты с клиентами</h2><p class="note" style="margin-top:0">Переписка прямо из приложения, готовые фразы, фото квитанций и автоответ при новом ордере — следующий этап. Сейчас здесь открытые ордера: нажми, чтобы открыть детали.</p>' +
    (open.length ? '<div class="ordl">' + open.map(ordRow).join('') + '</div>' : '<div class="empty" style="padding:8px">Открытых ордеров нет.</div>') + '</section>';
}

/* ---------- Ещё ---------- */
function vMore(){
  var it = function(go, ic, t, s, soon){ return '<button type="button" ' + (soon ? 'disabled' : 'data-p2go="' + go + '"') + '><span class="ic">' + ic + '</span><span><b>' + t + '</b><small>' + s + '</small></span>' + (soon ? '<span class="soon">скоро</span>' : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--muted)"><path d="m9 5 7 7-7 7"/></svg>') + '</button>'; };
  return '<section class="card"><div class="more">' +
    it('hist', '🧾', 'История', 'Все переводы и записи по картам') +
    it('warm', '🔥', 'Прогрев карт', 'Покупки для прогрева, в том числе из уведомлений') +
    it('debts', '🤝', 'Долги и ручные сделки', 'Кто кому должен USDT, сделки вне бирж') +
    it('fop', '🏢', 'Счета ФОП и КВЭДы', 'Реквизиты с назначениями — копировать в одно нажатие') +
    it('auto', '🤖', 'Автоторговля', 'Место в стакане, суммы, смена') +
    it('clients', '👥', 'Клиенты', 'История, заметки, чёрный список') +
    it('appeals', '⚖️', 'Апелляции', 'Спорные ордера со статусом и заметками') +
    it('phones', '📱', 'Телефоны с банками', 'Приложение для Android: покупки из уведомлений → прогрев') +
    it('settings', '⚙️', 'Настройки', 'Стиль, плотность, биржи, Telegram, карты') +
    '</div></section>';
}

/* ---------- настройки P2P: стиль и плотность ---------- */
function p2pSettingsCard(){
  return '<section class="card"><div class="more"><button type="button" data-p2go="phones"><span class="ic">📱</span><span><b>Телефоны с банками</b><small>Приложение для Android: покупки из уведомлений → прогрев</small></span></button></div></section>' +
    '<section class="card"><h2>P2P</h2>' +
    '<button class="togrow" type="button" data-p2dense><span>Плотный режим<span class="cnt" style="display:block;font-weight:500;margin-top:2px">Меньше отступов, больше цифр на экране</span></span><span class="switch" role="switch" aria-checked="' + !!PR.dense + '"></span></button>' +
    '<p class="note">Новые стили — «Терминал», «Банк», «Аккуратный» и «Старк» — в списке тем ниже, рядом со старыми.</p></section>';
}
function applyDense(){ document.documentElement.classList.toggle('dense', !!PR.dense); }
applyDense();

/* ---------- клики P2P ---------- */
document.addEventListener('click', function(e){
  var t = e.target.closest('[data-p2go],[data-p2ord],[data-p2ex],[data-p2of],[data-p2dense]'); if (!t || t.closest('.sheet')) return;
  if (t.hasAttribute('data-p2dense')){ PR.dense = !PR.dense; savePrefs(); applyDense(); return render(); }
  if (t.hasAttribute('data-p2ord')){ var o = byId(S.orders, t.getAttribute('data-p2ord')); if (o) openOx(o); return; }
  if (t.hasAttribute('data-p2ex')){ P2.ex = t.getAttribute('data-p2ex'); return render(); }
  if (t.hasAttribute('data-p2of')){ P2.ordF = t.getAttribute('data-p2of'); return render(); }
  var g = t.getAttribute('data-p2go');
  if (g === 'debts'){ PROF.state.view = 'debts'; return go('profit'); }
  if (g === 'auto') return openAutoPanel();
  if (g === 'phones') return openPhones();
  if (g === 'fop'){ var f = fops()[0]; if (f) return openFop(f); return openFopEd(null); }
  if (g) return go(g);
});

/* ---------- деньги на картах — во вкладке «Покупка USDT» ---------- */
var CASHOPEN = false;
function cashBox(){
  var list = S.cards.filter(function(c){ return !c.off; }).map(function(c){ return {c:c, b:cardBal(c)}; });
  var known = list.filter(function(x){ return x.b !== null; }), none = list.length - known.length, sum = 0;
  known.forEach(function(x){ sum += x.b; });
  known.sort(function(a, b){ return b.b - a.b; });
  var mine = AD && AD.mine && AD.mine.buy && AD.mine.buy[0], pr = mine && mine.price;
  var h = '<section class="card cashb"><button type="button" class="cash-h" data-cash><span><small>На картах сейчас</small><b>' + money(sum, true) + '</b>' +
    (pr ? '<small>≈ ' + sp(NF.format(Math.floor(sum / 100 / pr))) + ' USDT по ' + pr.toFixed(2) + '</small>' : '') + '</span><span class="cash-n">' + known.length + ' ' + plural(known.length, 'карта', 'карты', 'карт') + (none ? '<br><small>' + none + ' без баланса</small>' : '') + '<i>' + (CASHOPEN ? '▲' : '▼') + '</i></span></button>';
  if (CASHOPEN) h += '<div class="cash-l">' + known.map(function(x){ return '<div><span>' + cardBadge(x.c, 'sm') + esc(x.c.holder || 'Без имени') + ' ••' + esc(last4(x.c)) + '</span><b' + (x.b < 0 ? ' style="color:var(--danger)"' : '') + '>' + money(x.b, true) + '</b></div>'; }).join('') +
    (none ? '<p class="note" style="margin:4px 0 0">Без баланса: ' + list.filter(function(x){ return x.b === null; }).map(function(x){ return esc(x.c.holder || x.c.bank) + ' ••' + esc(last4(x.c)); }).join(', ') + '. Укажи баланс во вкладке «Карты».</p>' : '') + '</div>';
  return h + '</section>';
}
var _renderAds = renderAds;
renderAds = function(){
  _renderAds();
  var el = document.getElementById('adCash'); if (!el || !AD) return;
  el.innerHTML = AD.side === 'buy' ? cashBox() : '';
};
document.addEventListener('click', function(e){ if (e.target.closest('[data-cash]')){ CASHOPEN = !CASHOPEN; renderAds(); } });

/* ---------- кола как стаканы: продажа = объём стакана, покупки его наливают ---------- */
var GLC = 0;
function glassSvg(fill, done){
  var id = 'gl' + (++GLC), H = 66, top = 6, y = top + H * (1 - Math.max(0, Math.min(1, fill)));
  var path = 'M8 6H56L50 70Q49 73 46 73H18Q15 73 14 70Z';
  return '<svg viewBox="0 0 64 78" class="gls' + (done ? ' done' : '') + '" aria-hidden="true"><defs><clipPath id="' + id + '"><path d="' + path + '"/></clipPath></defs>' +
    '<g clip-path="url(#' + id + ')"><rect class="lq" x="0" y="' + y.toFixed(1) + '" width="64" height="80"/>' + (fill > 0.02 && fill < 0.99 ? '<path class="wv" d="M0 ' + y.toFixed(1) + ' q8 -3 16 0 t16 0 t16 0 t16 0 v4 H0z"/>' : '') + '</g>' +
    '<path class="gl" d="' + path + '"/><path class="hl" d="M13 12L17 64"/></svg>';
}
function glassesCard(C, td){
  if (!C || !C.circles || !C.circles.length) return '';
  var m = td.slice(0, 7);
  var list = C.circles.filter(function(c){ return c.day.slice(0, 7) === m && (!c.done || c.day === td); });
  if (!list.length) return '';
  list = list.slice(-6);
  var dl = function(d){ var x = new Date(d + 'T12:00:00'); return d === td ? 'Сегодня' : x.toLocaleDateString('ru-RU', {day:'numeric', month:'short'}); };
  var needU = 0; list.forEach(function(c){ if (!c.done) needU += (c.need || 0) * (c.avgSell || 0); });
  return '<section class="card glc"><h2>Кола<span class="cnt">' + (needU > 0 ? 'докупить ≈ ' + moneyS(needU) : 'всё налито') + '</span></h2><div class="glr">' +
    list.map(function(c){
      var f = c.fill || 0, pct = Math.round(f * 100);
      return '<button type="button" class="glw" data-p2go="profit"><span class="gd">' + dl(c.day) + '</span>' + glassSvg(f, c.done) +
        '<b>' + (c.done ? '✓' : pct + '%') + '</b><small>продано ' + moneyS(c.sU) + '</small>' +
        (c.done ? '<small class="gp' + ((c.profit || 0) < 0 ? ' neg' : '') + '">' + ((c.profit || 0) < 0 ? '−' : '+') + moneyS(Math.abs(c.profit || 0)).replace('−', '') + '</small>' : '<small>ещё ≈ ' + moneyS((c.need || 0) * (c.avgSell || 0)) + '</small>') + '</button>';
    }).join('') + '</div><p class="note" style="margin:6px 0 0">Каждая продажа — стакан. Покупки наливают сначала самый старый. Полный стакан — профит записан.</p></section>';
}
