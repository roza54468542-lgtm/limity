
/* ================= редактор объявления: цена, количество, лимиты, время, условия ================= */
var AE = null;
function cardsCash(){ var s = 0; S.cards.forEach(function(c){ if (c.off) return; var b = cardBal(c); if (b !== null && b > 0) s += b; }); return s / 100; }
function openAdEd(id){
  AE = {id:id, ad:null, usdt:null, err:null, busy:false, ex:(AD && AD.ex) || 'okx'};
  var side = AD && AD.side;
  $('#aeTitle').textContent = side === 'buy' ? 'Покупка USDT' : 'Продажа USDT';
  openSheet('sAdEd'); renderAe();
  okxReq((AE.ex === 'bybit' ? '/bybit' : '') + '/adget?id=' + encodeURIComponent(id)).then(function(j){ if (!AE || AE.id !== id) return; AE.ad = j.ad; AE.usdt = j.usdt; renderAe(); })
    .catch(function(e){ if (AE && AE.id === id){ AE.err = e.message; renderAe(); } });
}
function aeNum(id){ var v = String(($('#' + id) || {}).value || '').replace(/\s/g, '').replace(',', '.'); return v === '' ? NaN : +v; }
function aeCalc(){
  if (!AE || !AE.ad) return;
  var pr = aeNum('aePrice'), am = aeNum('aeAmt'), tot = pr > 0 && am > 0 ? Math.floor(pr * am) : 0;
  $('#aeTot').textContent = tot ? '= ' + money(tot * 100, true) + ' на всё объявление' : '';
  var mx = aeNum('aeMax'); $('#aeMaxWarn').hidden = !(tot && mx > tot);
}
function renderAe(){
  if (!AE) return;
  var el = $('#aeBody');
  if (AE.err){ el.innerHTML = '<div class="empty">Не получилось загрузить: ' + esc(AE.err) + '</div>'; return; }
  if (!AE.ad){ el.innerHTML = '<div class="empty">Загружаю объявление…</div>'; return; }
  var a = AE.ad, buy = a.side === 'buy' || (AD && AD.side === 'buy'), cash = cardsCash(), u = AE.usdt || {};
  var pay = [15, 30, 60, 120].indexOf(a.pay) > -1 ? a.pay : (a.pay || 15);
  var fld = function(lbl, id, val, suf, mode, hint){ return '<div class="col"><div class="fl">' + lbl + '</div><label class="field"><input id="' + id + '" type="text" inputmode="' + (mode || 'decimal') + '" value="' + esc(val) + '" autocomplete="off">' + (suf ? '<span class="suf">' + suf + '</span>' : '') + '</label>' + (hint || '') + '</div>'; };
  var h = '<div class="ae-st"><span class="adst' + (adHidden(a) ? ' off' : '') + '">' + (adHidden(a) ? 'СКРЫТО' : '● ПОКАЗАНО') + '</span><span class="note" style="margin:0">' + esc(a.methods || '') + (a.onHold ? ' · в ордерах ' + sp(NF.format(a.onHold)) + ' USDT' : '') + '</span></div>';
  h += fld('Цена за 1 USDT', 'aePrice', a.price.toFixed(2), '₴');
  h += '<div class="pr ae-pr"><button type="button" data-aest="-0.05">−5</button><button type="button" data-aest="-0.01">−1</button><button type="button" data-aest="0.01">+1</button><button type="button" data-aest="0.05">+5</button></div>';
  h += fld('Количество в объявлении', 'aeAmt', String(a.avail), 'USDT', 'decimal', '<div class="note" id="aeTot" style="margin:4px 0 0"></div>');
  h += '<div class="ae-q">' + (buy
      ? '<button type="button" data-aeq="cash"' + (cash > 0 ? '' : ' disabled') + '>💳 Все деньги с карт<small>' + (cash > 0 ? money(cash * 100, true) : 'нет балансов') + '</small></button>'
      : '<button type="button" data-aeq="all"' + (u.avail > 0 ? '' : ' disabled') + '>💰 Весь USDT<small>' + (u.avail > 0 ? sp(NF.format(u.avail)) + ' свободно' : u.err ? esc(u.err) : u.avail === null || u.avail === undefined ? 'баланс не узнал' : 'нет свободного') + '</small></button>') + '</div>';
  h += fld('…или сумма в гривнах', 'aeUah', '', '₴', 'numeric', '<div class="note" style="margin:4px 0 0">Впиши — посчитаю USDT по цене выше и поставлю такой же макс. ордер.</div>');
  h += '<div class="row2 ae-lim">' + fld('Мин. ордер', 'aeMin', String(Math.round(a.min)), '₴', 'numeric') + fld('Макс. ордер', 'aeMax', String(Math.round(a.max)), '₴', 'numeric') + '</div>';
  h += '<div class="ae-q"><button type="button" data-aeq="maxall">Макс = вся сумма</button></div><p class="note" id="aeMaxWarn" style="margin:0;color:var(--warn)" hidden>Макс. больше суммы объявления — сохраню как всю сумму.</p>';
  h += '<div class="col"><div class="fl">Время на оплату</div><div class="seg" id="aePay" style="--n:4"><span class="ind"></span>' + [15, 30, 60, 120].map(function(m){ return '<button type="button" data-aepay="' + m + '">' + m + ' мин</button>'; }).join('') + '</div></div>';
  h += '<details class="ae-more"><summary>Требования к клиенту и тексты</summary>' +
    '<div class="row2 ae-lim">' + fld('Мин. сделок у клиента', 'aeOrd', String(a.minOrders || 0), '', 'numeric') + fld('Мин. % завершения', 'aeRate', String(Math.round((a.minRate <= 1 ? a.minRate * 100 : a.minRate) || 0)), '%', 'numeric') + '</div>' +
    '<div class="col"><div class="fl">Условия (видят все)</div><label class="field"><textarea id="aeRem" rows="3" maxlength="1000">' + esc(a.remark) + '</textarea></label></div>' +
    (a.noAutoMsg ? '' : '<div class="col"><div class="fl">Автосообщение при новом ордере</div><label class="field"><textarea id="aeMsg" rows="2" maxlength="1000">' + esc(a.autoMsg) + '</textarea></label></div>') + '</details>';
  h += '<button type="button" class="btn" data-aesave>Сохранить объявление</button>';
  h += '<button type="button" class="btn ghost sm" data-aetog="' + (adHidden(a) ? 1 : 0) + '">' + (adHidden(a) ? '▶️ Показать объявление' : '⏸ Скрыть объявление') + '</button>';
  if (a.type && a.type !== 'limit') h += '<p class="note" style="margin:0;color:var(--warn)">Это плавающая цена (от курса). Сохранение поставит фиксированную цену из поля выше.</p>';
  el.innerHTML = h;
  AE.pay = pay; setSeg($('#aePay'), [15, 30, 60, 120].indexOf(pay)); pressSet($('#aePay'), 'data-aepay', String(pay));
  aeCalc();
}
document.addEventListener('input', function(e){
  if (!e.target) return;
  if (e.target.id === 'aeUah'){ var v = aeNum('aeUah'), pr = aeNum('aePrice'); if (v > 0 && pr > 0){ var am1 = Math.floor(v / pr * 100) / 100; $('#aeAmt').value = String(am1); $('#aeMax').value = String(Math.floor(am1 * pr)); } }
  if (/^ae(Price|Amt|Max|Min|Uah)$/.test(e.target.id)) aeCalc();
});
document.addEventListener('click', function(e){
  var ed = e.target.closest('[data-aded]'); if (ed){ openAdEd(ed.getAttribute('data-aded')); return; }
  var t = e.target.closest('#sAdEd [data-aest],#sAdEd [data-aeq],#sAdEd [data-aepay],#sAdEd [data-aesave],#sAdEd [data-aetog]'); if (!t || !AE || !AE.ad) return;
  var pr = aeNum('aePrice');
  if (t.hasAttribute('data-aest')){ $('#aePrice').value = (Math.round(((pr || AE.ad.price) + +t.getAttribute('data-aest')) * 100) / 100).toFixed(2); vib(8); return aeCalc(); }
  if (t.hasAttribute('data-aepay')){ AE.pay = +t.getAttribute('data-aepay'); setSeg($('#aePay'), [15, 30, 60, 120].indexOf(AE.pay)); pressSet($('#aePay'), 'data-aepay', String(AE.pay)); return; }
  if (t.hasAttribute('data-aeq')){
    var q = t.getAttribute('data-aeq');
    if (q === 'cash'){ if (!(pr > 0)) return toast('Сначала цена'); var am0 = Math.floor(cardsCash() / pr * 100) / 100; $('#aeAmt').value = String(am0); $('#aeMax').value = String(Math.floor(am0 * pr)); }
    if (q === 'all'){ $('#aeAmt').value = String(AE.usdt.avail); if (pr > 0) $('#aeMax').value = String(Math.floor(AE.usdt.avail * pr)); }
    if (q === 'maxall'){ var am = aeNum('aeAmt'); if (am > 0 && pr > 0) $('#aeMax').value = String(Math.floor(am * pr)); }
    vib(8); return aeCalc();
  }
  if (t.hasAttribute('data-aetog')){
    var on = t.getAttribute('data-aetog') === '1'; t.disabled = true;
    return okxReq((AE.ex === 'bybit' ? '/bybit' : '') + '/adstatus', {id:AE.id, on:on}).then(function(){ AE.ad.hidden = !on; AE.ad.status = on ? 'active' : 'hidden'; toast(on ? '🟢 Объявление показано' : '⏸ Объявление скрыто'); renderAe(); loadAds(); }).catch(function(err){ toast('OKX: ' + err.message, 5000); t.disabled = false; });
  }
  if (t.hasAttribute('data-aesave')){
    var body = {id:AE.id, price:pr, amount:aeNum('aeAmt'), min:aeNum('aeMin'), max:aeNum('aeMax'), pay:AE.pay};
    if ($('#aeOrd')){ body.minOrders = aeNum('aeOrd'); body.minRate = aeNum('aeRate'); body.remark = $('#aeRem').value; if ($('#aeMsg')) body.autoMsg = $('#aeMsg').value; }
    if (!(body.price > 10)) return toast('Проверь цену');
    if (!(body.amount > 0)) return toast('Проверь количество USDT');
    if (!(body.min > 0)) return toast('Проверь мин. ордер');
    if (!(body.max > 0)) body.max = Math.floor(body.amount * body.price);
    var exN = AE.ex === 'bybit' ? 'Bybit' : 'OKX';
    if (AE.busy) return; AE.busy = true; t.disabled = true; t.textContent = 'Сохраняю на ' + exN + '…';
    okxReq((AE.ex === 'bybit' ? '/bybit' : '') + '/adedit', body).then(function(r){
      vib([20, 40, 20]); toast('✅ Сохранено: ' + r.price.toFixed(2) + ' ₴, ' + sp(NF.format(r.amount)) + ' USDT, ' + moneyS(r.min * 100) + '–' + moneyS(r.max * 100), 4500);
      closeSheet(); setTimeout(loadAds, 600);
    }).catch(function(err){ toast(exN + ': ' + err.message, 6000); }).then(function(){ if (AE){ AE.busy = false; } t.disabled = false; t.textContent = 'Сохранить объявление'; });
  }
});
/* кнопка «Всё объявление» на каждой карточке во вкладке «Объявления» */
var _renderAds2 = renderAds;
renderAds = function(){
  _renderAds2();
  document.querySelectorAll('#adMine .adc[data-adid]').forEach(function(c){
    if (c.querySelector('[data-aded]')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'ae-open'; b.setAttribute('data-aded', c.getAttribute('data-adid'));
    b.innerHTML = '✏️ Изменить всё: количество, лимиты, время'; c.appendChild(b);
  });
};
if (/[?&]debug/.test(location.search)) window.__p2p = {S:S, render:render, PROF:PROF, go:function(v){ S.view = v; render(); }};

/* ================= покупка: зазор от продажи и подстройка второго объявления ================= */
var MAIN_RX = /mono|моно|пумб|pumb/i;
function mainOf(list){ list = list || []; return list.filter(function(a){ return MAIN_RX.test(a.methods || ''); })[0] || list[0] || null; }
function buyTools(a){
  var m = AD.mine || {}, buys = m.buy || [], sells = m.sell || [], first = mainOf(buys), sell = mainOf(sells);
  var gaps = [0.5, 0.6, 0.65, 0.7, 0.8], defG = PR.buyGap || 0.65;
  var h = '<div class="bt">';
  if (sell) h += '<div class="bt-r"><span class="bt-l">Зазор от продажи <b>' + sell.price.toFixed(2) + '</b></span><div class="bt-c">' +
    gaps.map(function(g){ return '<button type="button" data-btgap="' + g + '"' + (g === defG ? ' class="def"' : '') + '>' + g.toFixed(2).replace(/^0/, '') + '</button>'; }).join('') + '</div></div>';
  else h += '<div class="bt-r"><span class="bt-l">Зазор: нет объявления на продажу — не от чего считать</span></div>';
  if (first && first.id !== a.id){
    var defK = PR.buyOff !== undefined ? PR.buyOff : -0.03;
    h += '<div class="bt-r"><span class="bt-l">К первому <b>' + first.price.toFixed(2) + '</b> (' + esc(String(first.methods || '').split(/[,·]/)[0]) + ')</span><div class="bt-c">' +
      [-0.04, -0.03, -0.02, 0.02, 0.03, 0.04].map(function(k){ return '<button type="button" data-btoff="' + k + '"' + (k === defK ? ' class="def"' : '') + '>' + (k > 0 ? '+' : '−') + Math.round(Math.abs(k) * 100) + '</button>'; }).join('') + '</div></div>';
  }
  return h + '</div>';
}
var _renderAds3 = renderAds;
renderAds = function(){
  _renderAds3();
  if (!AD || AD.side !== 'buy') return;
  var buys = (AD.mine || {}).buy || [];
  document.querySelectorAll('#adMine .adc[data-adid]').forEach(function(c){
    if (c.querySelector('.bt')) return;
    var a = buys.filter(function(x){ return x.id === c.getAttribute('data-adid'); })[0]; if (!a) return;
    var pr = c.querySelector('.pr'); if (pr) pr.insertAdjacentHTML('afterend', buyTools(a));
  });
};
document.addEventListener('click', function(e){
  var t = e.target.closest('#adMine [data-btgap],#adMine [data-btoff]'); if (!t || !AD) return;
  var card = t.closest('[data-adid]'), id = card && card.getAttribute('data-adid'), inp = card && card.querySelector('[data-adp]'); if (!inp) return;
  var m = AD.mine || {}, v;
  if (t.hasAttribute('data-btgap')){ var g = +t.getAttribute('data-btgap'), sell = mainOf(m.sell); if (!sell) return; v = sell.price - g; PR.buyGap = g; }
  else { var k = +t.getAttribute('data-btoff'), first = mainOf(m.buy); if (!first) return; v = first.price + k; PR.buyOff = k; }
  savePrefs();
  v = (Math.round(v * 100) / 100).toFixed(2);
  AD.draft = AD.draft || {}; AD.draft[id] = v; renderAds(); vib(10);
  toast('Цена ' + v + ' — нажми «Поставить цену»', 3000);
});

/* 🔄 автообновление: при возврате в приложение и раз в 10 минут проверяем, не вышла ли новая версия.
   Окно открыто (вводишь сумму) — не мешаем, обновимся после закрытия */
var P2P_BUILD = 'dev', UPD_WAIT = false;
function updCheck(){
  if (P2P_BUILD === 'dev' || location.protocol !== 'https:') return;
  fetch('./?u=' + Date.now(), {cache:'no-store'}).then(function(r){ return r.ok ? r.text() : ''; }).then(function(t){
    var m = /var P2P_BUILD = '([0-9a-f]+)'/.exec(t || ''); if (!m || m[1] === P2P_BUILD) return;
    if (document.querySelector('.sheet.on')){ if (!UPD_WAIT){ UPD_WAIT = true; toast('Есть обновление — применю, когда закроешь окно', 3000); } return; }
    location.reload();
  }).catch(function(){});
}
document.addEventListener('visibilitychange', function(){ if (!document.hidden) updCheck(); });
window.addEventListener('focus', updCheck);
setInterval(function(){ if (UPD_WAIT && !document.querySelector('.sheet.on')) updCheck(); }, 3000);
setInterval(updCheck, 600000);

/* ---------- 📱 Телефоны с банками: APK «P2P» читает уведомления банков и пишет покупки в прогрев ---------- */
var APK = window.AndroidP2P || null, PH = {list:null, code:null};
function apkSt(){ try { return APK ? JSON.parse(APK.status()) : null; } catch(e){ return null; } }
function phHolders(){ var h = {}; (S.cards || []).forEach(function(c){ if (c.holder) h[c.holder] = 1; }); Object.keys(((S.set || {}).people) || {}).forEach(function(k){ h[k] = 1; }); return Object.keys(h); }
function phonesHtml2(){
  var st = apkSt(), L = PH.list, hs = phHolders(), me = (window.CFG && CFG.ownerName) || hs[0] || 'Артём';
  var ph = (S.phones || []).filter(function(x){ return x && typeof x.level === 'number'; }).sort(function(a, b){ return a.level - b.level; });
  var bat = '<section class="card" style="margin:0"><h2>🔋 Заряд телефонов</h2>' + (ph.length ? ph.map(function(x){
    var stale = Date.now() - (x.at || 0) > 40 * 60000, low = x.level <= 20 && !x.charging, col = stale ? 'var(--muted)' : low ? 'var(--danger)' : x.level <= 40 && !x.charging ? 'var(--warn)' : 'var(--ok)';
    var ago = x.at ? Math.round((Date.now() - x.at) / 60000) : null;
    return '<div class="ph-bat"><div class="ph-bt"><b>' + esc(x.name || x.id) + '</b><span style="color:' + col + '">' + (x.charging ? '⚡ ' : '') + x.level + '%</span></div><div class="ph-bar"><i style="width:' + Math.max(3, x.level) + '%;background:' + col + '"></i></div><small>' + (stale ? 'нет связи · ' : '') + (ago === null ? '' : ago < 1 ? 'только что' : ago < 60 ? ago + ' мин назад' : Math.round(ago / 60) + ' ч назад') + (x.charging ? ' · заряжается' : low ? ' · поставь на зарядку' : '') + '</small></div>';
  }).join('') : '<p class="note" style="margin:0">Пока ни один телефон не прислал заряд. Он приходит сам с телефонов, где стоит P2P.</p>') + '</section>';
  var h = bat + '<p class="note" style="margin:0">Приложение «P2P» для Android: тот же P2P, плюс читает уведомления банков. Покупки по картам сами записываются в прогрев и уменьшают баланс карты. Переводы по ордерам не трогаются.</p>';
  h += '<a class="btn ph-dl" href="https://github.com/roza54468542-lgtm/limity/releases/download/apk/p2p.apk" target="_blank" rel="noopener">⬇️ Скачать приложение (APK)</a>';
  if (st){
    h += '<section class="card" style="margin:0"><h2>Этот телефон</h2>' + (st.paired ? '<p class="note" style="margin:0">Подключён: <b>' + esc(st.who) + '</b> · доступ к уведомлениям ' + (st.access ? '✅' : '❌ выключен') + '</p>' : '<p class="note" style="margin:0">Не подключён.</p>') +
      (st.paired ? '' : '<div class="fl">Чей это телефон (чьи карты в банках)</div><div class="chips">' + hs.map(function(x){ return '<button type="button" class="chip" data-phhere="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>') +
      '<button type="button" class="btn sm ghost" data-phsetup style="margin-top:8px">Уведомления и виджет на этом телефоне</button></section>';
  }
  h += '<section class="card" style="margin:0"><h2>Другой телефон (Настя, папа…)</h2><p class="note" style="margin:0">Установи там APK, открой «Уведомления банков» (на экране входа или долгим нажатием на значок) и введи код.</p><div class="chips">' +
    hs.map(function(x){ return '<button type="button" class="chip" data-phcode="' + esc(x) + '">Код для: ' + esc(x) + '</button>'; }).join('') + '</div>' +
    (PH.code ? '<div class="ph-code"><b class="mono">' + esc(PH.code.code) + '</b><small>для «' + esc(PH.code.who) + '» · действует 30 минут, один раз</small></div>' : '') + '</section>';
  h += '<section class="card" style="margin:0"><h2>Подключённые</h2>' + (L === null ? '<p class="note">Загружаю…</p>' : L.error ? '<p class="note">Не получилось: ' + esc(L.error) + '</p>' :
    (L.devices.length ? L.devices.map(function(d){ return '<div class="ph-dev"><span><b>' + esc(d.kind === 'band' ? d.name : d.who) + '</b><small>' + (d.last ? 'на связи ' + new Date(d.last).toLocaleString('ru', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}) : 'ещё не присылал') + '</small></span><button type="button" class="btn sm ghost" data-phdel="' + esc(d.id) + '">Отключить</button></div>'; }).join('') : '<p class="note" style="margin:0">Пока ни одного.</p>') +
    (L.log && L.log.length ? '<div class="fl" style="margin-top:8px">Последние уведомления</div>' + L.log.slice(0, 10).map(function(r){ return '<div class="ph-log"><small>' + esc((r.at || '').slice(5, 16).replace('T', ' ')) + ' · ' + esc(r.who || '') + ' · ' + esc(r.app || '') + '</small>' + esc(((r.title || '') + ' ' + (r.text || '')).slice(0, 90)) + '<b>' + esc(r.res || '') + '</b></div>'; }).join('') : '')) + '</section>';
  return h;
}
function phRender(){ var b = $('#phBody'); if (b) b.innerHTML = phonesHtml2(); }
function openPhones(){ PH.list = null; openSheet('sPh'); phRender(); okxReq('/dev/list').then(function(r){ PH.list = r; phRender(); }).catch(function(e){ PH.list = {error:e.message}; phRender(); }); }
document.addEventListener('click', function(e){
  var t = e.target.closest('[data-phhere],[data-phcode],[data-phdel],[data-phsetup],[data-phband]'); if (!t) return;
  if (t.hasAttribute('data-phband')){
    var inp = $('#phBandCode'), code = String(inp && inp.value || '').replace(/\D/g, '');
    if (code.length !== 6){ toast('Код — 6 цифр с экрана браслета'); return; }
    t.disabled = true;
    okxReq('/band/link', {code:code, who:(window.CFG && CFG.ownerName) || 'Артём'}).then(function(){ toast('⌚ Браслет подключён — через пару секунд на нём появятся цифры', 5000); vib(15); openPhones(); }).catch(function(err){ toast(err.message, 6000); t.disabled = false; });
    return;
  }
  if (t.hasAttribute('data-phsetup')){ if (APK) APK.openSetup(); return; }
  if (t.hasAttribute('data-phhere')){
    var who = t.getAttribute('data-phhere'); t.disabled = true;
    okxReq('/dev/new', {who:who, name:APK.model()}).then(function(r){ APK.pair(r.token, r.who, String((S.set || {}).okxUrl || '').replace(/\/+$/, '')); try { APK.setPeople && APK.setPeople(JSON.stringify(r.people || phHolders())); } catch(x){} toast('📱 Телефон подключён: ' + r.who); vib(15); openPhones(); var st = apkSt(); if (st && !st.access) setTimeout(function(){ APK.openSetup(); }, 600); }).catch(function(err){ toast(err.message, 6000); t.disabled = false; });
    return;
  }
  if (t.hasAttribute('data-phcode')){
    okxReq('/dev/new', {who:t.getAttribute('data-phcode'), mode:'code'}).then(function(r){ PH.code = r; phRender(); copyText(r.code).then(function(){ toast('Код ' + r.code + ' скопирован'); }); }).catch(function(err){ toast(err.message, 6000); });
    return;
  }
  if (t.hasAttribute('data-phdel')){
    if (!arm(t, 'Нажми ещё раз — отключить телефон')) return;
    okxReq('/dev/del', {id:t.getAttribute('data-phdel')}).then(function(){ toast('Телефон отключён'); openPhones(); }).catch(function(err){ toast(err.message); });
  }
});
if (APK){
  document.documentElement.classList.add('apk');
  // как у обычного приложения: без масштабирования щипком, без синей вспышки при нажатии, без выделения текста кнопок
  (function(){ var m = document.querySelector('meta[name=viewport]'); if (m) m.setAttribute('content', 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover'); })();
  // «Назад» на Android: закрыть окно → выйти из раздела → на главную; на главной — свернуть приложение
  window.__apkBack = function(){
    if (document.querySelector('.sheet.on')){ closeSheet(); return true; }
    if (S.view && S.view !== 'home'){ var v0 = S.view, p0 = S.person; document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true})); if (S.view === v0 && S.person === p0) go('home'); return true; }
    return false;
  };
  setTimeout(function(){ try { var st = apkSt(); if (st && st.paired && APK.setPeople && (S.cards || []).length) APK.setPeople(JSON.stringify(phHolders())); } catch(x){} }, 4000);
  window.__apkResume = function(){ if ($('#sPh') && $('#sPh').classList.contains('on')) phRender(); };
  // экран входа: телефон помощника — только уведомления банков, без входа в P2P
  (function(){ var lg = document.getElementById('login'); if (!lg) return; var b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.style.marginTop = '14px'; b.textContent = '📱 Это телефон помощника — подключить уведомления банков'; b.onclick = function(){ APK.openSetup(); }; (lg.querySelector('form') || lg).appendChild(b); })();
  // новая версия APK
  setTimeout(function(){ fetch('../android/version.json', {cache:'no-store'}).then(function(r){ return r.json(); }).then(function(v){ if (v && v.code > APK.versionCode() && PR.apkSeen !== v.code){ PR.apkSeen = v.code; savePrefs(); toast('📱 Вышла версия ' + (v.name || '') + ' приложения P2P — скачать: ⚙️ → Разделы → Телефоны с банками. Больше не напомню', 9000); } }).catch(function(){}); }, 6000);
}

/* ================= навигация: «Торговля» = Объявления · Ордера · Чаты; «Ещё» убрано в Настройки ================= */
var TRADE_V = {ads:1, orders:1, chats:1}, NAV_LAST = 'home', NAV_PUSHED = false;
window.addEventListener('popstate', function(e){ if (e.state && e.state.trade) return; /* закрылось окошко — остаёмся в «Торговле» */ if (NAV_PUSHED && !openSh && TRADE_V[S.view]){ NAV_PUSHED = false; go(NAV_LAST || 'home'); } });
function p2pNav(){
  var tr = !!TRADE_V[S.view], ts = document.getElementById('tsub');
  if (tr && PR.tradeSub !== S.view){ PR.tradeSub = S.view; savePrefs(); }
  if (!tr && /^(home|cats|cards|profit)$/.test(S.view || '')) NAV_LAST = S.view;
  // системное «назад» (жест/кнопка телефона) из «Торговли» — туда, где был до неё
  if (tr && !NAV_PUSHED){ try { history.pushState({trade:1}, ''); NAV_PUSHED = true; } catch (e) {} }
  if (!tr && NAV_PUSHED){ NAV_PUSHED = false; try { ignorePop = true; history.back(); } catch (e) { ignorePop = false; } }
  document.querySelectorAll('.nav .ttab[data-tab]').forEach(function(b){ if (b.getAttribute('data-tab') === S.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  document.documentElement.classList.toggle('in-trade', tr);
  if (ts){ ts.hidden = !tr; ts.querySelectorAll('[data-tab]').forEach(function(b){ if (b.getAttribute('data-tab') === S.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); }
  var tb = document.querySelector('.nav [data-tab="trade"]'); if (tb){ if (tr) tb.setAttribute('aria-current', 'page'); else tb.removeAttribute('aria-current'); }
  var n = (typeof S.orders !== 'undefined' ? (S.orders || []).filter(function(o){ return o.status === 'new'; }).length : 0), bd = document.getElementById('tradeBadge');
  if (bd){ bd.textContent = n ? String(n) : ''; bd.hidden = !n; }
  var nb = document.getElementById('navTradeBdg'); if (nb){ nb.textContent = n ? String(n) : ''; nb.hidden = !n; }
  var ob = document.getElementById('navOrdBdg'); if (ob){ ob.textContent = n ? String(n) : ''; ob.hidden = !n; }
}
document.addEventListener('click', function(e){
  var bk = e.target.closest('.nav [data-tab="tback"]'); if (!bk) return;
  e.stopPropagation(); e.preventDefault(); vib(8); go(NAV_LAST || 'home');
}, true);
document.addEventListener('click', function(e){
  var tt = e.target.closest('.nav .ttab[data-tab]'); if (!tt || tt.getAttribute('data-tab') === 'tback') return;
  e.stopPropagation(); e.preventDefault(); go(tt.getAttribute('data-tab'));
}, true);
document.addEventListener('click', function(e){
  var t = e.target.closest('.nav [data-tab="trade"]'); if (!t) return;
  e.stopPropagation(); e.preventDefault();
  go(TRADE_V[PR.tradeSub] ? PR.tradeSub : 'ads');
}, true);

/* ================= настройки по разделам ================= */
var SET_GROUPS = [
  ['go', '🧭', 'Разделы', 'История, прогрев, клиенты, апелляции, телефоны'],
  ['look', '🎨', 'Внешний вид', 'Тема, форма, плотность, шкала, цвета банков', /^(Оформление|P2P|Шкала лимитов|Цвета банков)$/],
  ['chat', '💬', 'Чат и автоответчик', 'Автоответ, шаблоны, быстрые фразы, звук', /^Чат с клиентами$/],
  ['trade', '🤖', 'Торговля и автоматика', 'Автоторговля, автоматика, комиссии банков', /^(Автоторговля|Автоматика|Комиссии)/],
  ['tg', '🔔', 'Telegram и помощники', 'Кто может присылать квитанции', /Telegram/],
  ['prof', '📈', 'Профит', 'Стартовый остаток, цели, советы', /^(Профит|Как считаются советы)$/],
  ['rcpt', '🧾', 'Квитанции', 'Как читаются скрины оплат', /^Квитанции$/],
  ['base', '🗄', 'Аккаунт и база', 'Вход, выход, данные', /^База$/],
  ['etc', '⋯', 'Прочее', '', null]
];
function p2pGoList(){
  var it = function(go, ic, t, s){ return '<button type="button" data-p2go="' + go + '"><span class="ic">' + ic + '</span><span><b>' + t + '</b><small>' + s + '</small></span></button>'; };
  return '<div class="more">' +
    it('hist', '🧾', 'История', 'Все переводы и записи по картам') +
    it('warm', '🔥', 'Прогрев карт', 'Покупки для прогрева, в том числе из уведомлений') +
    it('auto', '🤖', 'Автоторговля', 'Место в стакане, суммы, смена') +
    it('clients', '👥', 'Клиенты', 'История, заметки, чёрный список') +
    it('appeals', '⚖️', 'Апелляции', 'Спорные ордера со статусом и заметками') +
    it('phones', '📱', 'Телефоны с банками', 'Подключить телефон, заряд, последние уведомления') +
    '</div>';
}
function p2pSettingsView(){
  var tmp = document.createElement('div'); tmp.innerHTML = p2pSettingsCard() + vSettings();
  var bins = {}; SET_GROUPS.forEach(function(g){ bins[g[0]] = []; });
  Array.prototype.slice.call(tmp.children).forEach(function(sec){
    var h = sec.querySelector('h2'), title = h ? h.childNodes[0] && h.childNodes[0].textContent.trim() || h.textContent.trim() : '';
    if (!h && sec.querySelector('[data-p2go]')) return;   // старая кнопка «Телефоны» — теперь в «Разделах»
    var g = SET_GROUPS.filter(function(x){ return x[4] && x[4].test(title); })[0];
    bins[g ? g[0] : 'etc'].push(sec.outerHTML);
  });
  bins.go = ['<section class="card">' + p2pGoList() + '</section>'];
  var open = PR.setOpen || {go:1};
  return SET_GROUPS.filter(function(g){ return bins[g[0]].length; }).map(function(g){
    return '<details class="setg" data-setg="' + g[0] + '"' + (open[g[0]] ? ' open' : '') + '><summary><span class="ic">' + g[1] + '</span><span><b>' + g[2] + '</b>' + (g[3] ? '<small>' + g[3] + '</small>' : '') + '</span><span class="chev">›</span></summary><div class="setb">' + bins[g[0]].join('') + '</div></details>';
  }).join('') + '<p class="note" style="text-align:center">Настройки всегда здесь — ⚙️ справа вверху.</p>';
}
document.addEventListener('toggle', function(e){
  var d = e.target; if (!d || !d.matches || !d.matches('details.setg')) return;
  PR.setOpen = PR.setOpen || {go:1}; if (d.open) PR.setOpen[d.getAttribute('data-setg')] = 1; else delete PR.setOpen[d.getAttribute('data-setg')]; savePrefs();
}, true);

/* ================= ⚡ Быстрая цена на главной: ±5 копеек одним нажатием ================= */
var QP = {at:0, busy:{}, data:{}};
function qpLoad(force){
  if (QP.loading || (!force && Date.now() - QP.at < 60000)) return;
  QP.loading = true;
  var exs = EXCH.map(function(x){ return x[0]; }).filter(function(x){ return exOn(x) && (x === 'okx' || x === 'bybit'); });
  okxReq('/autoprice').then(function(r){ var prev = QP.ap; QP.ap = r; if (prev && r && r.log && r.log[0] && (!prev.log || !prev.log[0] || prev.log[0].at !== r.log[0].at)) toast(r.log[0].t, 6000); }).catch(function(){});
  Promise.all(exs.map(function(ex){ return okxReq((ex === 'bybit' ? '/bybit' : '') + '/ads').then(function(r){ QP.data[ex] = r; }).catch(function(e){ QP.data[ex] = {err:e.message}; }); }))
    .then(function(){ QP.at = Date.now(); QP.loading = false; qpPaint(); });
}
function qpRows(){
  var rows = [];
  Object.keys(QP.data).forEach(function(ex){
    var r = QP.data[ex] || {};
    ['sell', 'buy'].forEach(function(sd){ (r[sd] || []).forEach(function(a){ if (a.hidden || (typeof isForkAd === 'function' && isForkAd(a.id))) return; rows.push({ex:ex, side:sd, a:a}); }); });
  });
  return rows;
}
function qpHtml(){
  if (!okxOn()) return '';
  var rows = qpRows();
  var errs = Object.keys(QP.data).filter(function(ex){ return QP.data[ex] && QP.data[ex].err; }).map(function(ex){ return (ex === 'bybit' ? 'Bybit' : 'OKX') + ': ' + QP.data[ex].err; });
  var body = !QP.at ? '<div class="note" style="margin:0">Загружаю объявления…</div>' : !rows.length ? '<div class="note" style="margin:0">' + (errs.length ? esc(errs.join(' · ')) : 'Нет показанных объявлений.') + '</div>' :
    rows.map(function(x){ var k = x.ex + ':' + x.a.id, b = QP.busy[k];
      return '<div class="qp-r"><span class="qp-n">' + exBadge(x.ex) + ' ' + (x.side === 'sell' ? 'Продажа' : 'Покупка') + (x.a.methods ? '<small>' + esc(String(x.a.methods).split(',')[0]) + '</small>' : '') + '</span>' +
        '<button type="button" data-qp="-0.05" data-qpk="' + esc(k) + '"' + (b ? ' disabled' : '') + '>−5</button><b class="qp-p">' + (b ? '…' : x.a.price.toFixed(2)) + '</b><button type="button" data-qp="0.05" data-qpk="' + esc(k) + '"' + (b ? ' disabled' : '') + '>+5</button></div>'; }).join('');
  var all = ['buy', 'sell'].map(function(sd){
    var n = rows.filter(function(x){ return x.side === sd; }).length, bz = QP.busy['all' + sd];
    return n ? '<div class="qp-all"><span>' + (sd === 'buy' ? 'Все покупки' : 'Все продажи') + (n > 1 ? ' · ' + n : '') + '</span>' + [-10, -5, -2, 2, 5, 10].map(function(c){ return '<button type="button" data-qpall="' + c + '" data-qps="' + sd + '"' + (bz ? ' disabled' : '') + (c < 0 ? ' class="m"' : '') + '>' + (c > 0 ? '+' : '−') + Math.abs(c) + '</button>'; }).join('') + '</div>' : '';
  }).join('');
  var ap = QP.ap, apOn = ap && ap.on;
  all += '<div class="qp-ap"><button type="button" data-apt class="' + (apOn ? 'on' : '') + '"' + (QP.apBusy ? ' disabled' : '') + '>🎚 Авто-курс: <b>' + (apOn ? 'вкл' : 'выкл') + '</b></button><small>' + (apOn ? esc(ap.status || '') + (ap.log && ap.log[0] ? ' · ' + esc(ap.log[0].t.replace(/^🎚 /, '')) : '') : 'час без ордеров: продажа −5, покупка +5 · спред ≥ 0.70') + '</small></div>';
  return '<section class="card qp" id="qpCard"><h2>⚡ Быстрая цена<button class="link" data-qpref>Обновить</button></h2>' + all + body + '</section>';
}
function qpPaint(){ var el = document.getElementById('qpCard'); if (el) el.outerHTML = qpHtml(); }
var _vSummaryQP = vSummary;
vSummary = function(){
  var h = _vSummaryQP(); qpLoad();
  var k = h.indexOf('</div><div class="sum-grid">');
  if (k < 0) k = h.lastIndexOf('</div>');
  return k > -1 ? h.slice(0, k) + qpHtml() + h.slice(k) : h + qpHtml();
};
document.addEventListener('click', function(e){
  if (e.target.closest('[data-qpref]')){ qpLoad(true); return; }
  if (e.target.closest('[data-apt]')){
    var on = !(QP.ap && QP.ap.on); QP.apBusy = 1; qpPaint(); vib(10);
    okxReq('/autoprice', {on:on}).then(function(){ QP.ap = Object.assign({}, QP.ap || {}, {on:on, status: on ? 'жду первую минуту' : 'выключен'}); toast(on ? '🎚 Авто-курс включён' : 'Авто-курс выключен'); })
      .catch(function(err){ toast('⚠️ ' + err.message, 6000); }).then(function(){ delete QP.apBusy; qpPaint(); });
    return;
  }
  var ta = e.target.closest('[data-qpall]');
  if (ta){
    var sd = ta.getAttribute('data-qps') || 'buy', bk = 'all' + sd, nm = sd === 'buy' ? 'покупки' : 'продажи';
    if (QP.busy[bk]) return;
    var dc = +ta.getAttribute('data-qpall') / 100, buys = qpRows().filter(function(x){ return x.side === sd; });
    if (!buys.length) return;
    QP.busy[bk] = 1; buys.forEach(function(x){ QP.busy[x.ex + ':' + x.a.id] = 1; }); qpPaint(); vib(10);
    var ok = 0, bad = [];
    Promise.all(buys.map(function(x){
      var np = Math.round((x.a.price + dc) * 100) / 100, k0 = x.ex + ':' + x.a.id;
      return okxReq((x.ex === 'bybit' ? '/bybit' : '') + '/adprice', {id:x.a.id, price:np}).then(function(r){ x.a.price = np; if (r && r.id && r.id !== x.a.id) x.a.id = String(r.id); ok++; })
        .catch(function(err){ bad.push((x.ex === 'bybit' ? 'Bybit' : 'OKX') + ': ' + err.message); }).then(function(){ delete QP.busy[k0]; });
    })).then(function(){
      delete QP.busy[bk]; qpPaint(); QP.at = Date.now() - 50000;
      var sg = (dc > 0 ? '+' : '−') + Math.round(Math.abs(dc) * 100) + ' коп';
      if (bad.length) toast('⚠️ ' + (sd === 'buy' ? 'Покупки' : 'Продажи') + ' ' + sg + ': ' + ok + ' из ' + buys.length + '. ' + bad.join(' · '), 7000);
      else toast('✅ Все ' + nm + ' ' + sg + ' (' + ok + ')');
    });
    return;
  }
  var t = e.target.closest('[data-qp]'); if (!t) return;
  var k = t.getAttribute('data-qpk'), ex = k.split(':')[0], id = k.slice(ex.length + 1), d = +t.getAttribute('data-qp');
  var row = qpRows().filter(function(x){ return x.ex === ex && x.a.id === id; })[0]; if (!row || QP.busy[k]) return;
  var np = Math.round((row.a.price + d) * 100) / 100;
  QP.busy[k] = 1; qpPaint(); vib(10);
  okxReq((ex === 'bybit' ? '/bybit' : '') + '/adprice', {id:id, price:np}).then(function(r){
    row.a.price = np; if (r && r.id && r.id !== id){ row.a.id = String(r.id); }
    toast('✅ ' + (ex === 'bybit' ? 'Bybit' : 'OKX') + ' ' + (row.side === 'sell' ? 'продажа' : 'покупка') + ': ' + np.toFixed(2));
  }).catch(function(err){ toast('⚠️ ' + err.message, 6000); }).then(function(){ delete QP.busy[k]; qpPaint(); QP.at = Date.now() - 50000; });
});

/* ---------- потянуть вниз — обновить (анимация «P2P», как на Bybit) ---------- */
(function(){
  var el = document.createElement('div'); el.id = 'ptr';
  el.innerHTML = '<div class="ptr-w"><span>P</span><span>2</span><span>P</span></div>';
  document.body.appendChild(el);
  var y0 = null, dy = 0, busy = false, TH = 70, MAX = 120;
  function set(h, anim){ el.style.transition = anim ? 'height .25s ease, opacity .25s' : 'none'; el.style.height = h + 'px'; el.style.opacity = Math.min(1, h / TH); el.classList.toggle('ready', h >= TH); }
  function doRefresh(){
    busy = true; el.classList.add('go'); set(TH, true); vib(12);
    var t0 = Date.now(), jobs = [];
    try { if (typeof PROF !== 'undefined' && PROF.sync) jobs.push(Promise.resolve(PROF.sync())); } catch (e) {}
    try { if (typeof loadBalances === 'function') jobs.push(Promise.resolve(loadBalances(true))); } catch (e) {}
    try { if (S.view === 'home' && typeof qpLoad === 'function') jobs.push(Promise.resolve(qpLoad(true))); } catch (e) {}
    try { if (S.view === 'ads' && typeof loadAds === 'function') jobs.push(Promise.resolve(loadAds(true))); } catch (e) {}
    Promise.all(jobs.map(function(p){ return p.catch(function(){}); })).then(function(){
      setTimeout(function(){ try { render(); } catch (e) {} el.classList.remove('go'); set(0, true); busy = false; }, Math.max(0, 1100 - (Date.now() - t0)));
    });
  }
  document.addEventListener('touchstart', function(e){
    if (busy || openSh || window.scrollY > 0 || e.touches.length > 1 || e.target.closest('input,textarea,select,.tsub,.sheet,#ptr,[data-noptr]')){ y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0;
  }, {passive:true});
  document.addEventListener('touchmove', function(e){
    if (y0 === null) return;
    var d = e.touches[0].clientY - y0;
    if (d <= 0 || window.scrollY > 0){ if (dy) set(0); dy = 0; return; }
    dy = Math.min(MAX, d * 0.5); set(dy);
    if (d > 8 && e.cancelable) e.preventDefault();
  }, {passive:false});
  document.addEventListener('touchend', function(){
    if (y0 === null) return; y0 = null;
    if (dy >= TH) doRefresh(); else set(0, true);
    dy = 0;
  });
})();

/* ================= 🧠 Советник курса: по стакану и сделкам за сегодня+вчера ================= */
var ADV = {at:0, book:{}, warn:{}};
var ADV_SPREAD = 0.70;
function advLoad(force){
  if (ADV.loading || (!force && Date.now() - ADV.at < 5 * 60000)) return;
  var exs = EXCH.map(function(x){ return x[0]; }).filter(function(x){ return exOn(x) && (x === 'okx' || x === 'bybit'); });
  if (!exs.length) return;
  ADV.loading = true;
  var jobs = [];
  exs.forEach(function(ex){ ['sell', 'buy'].forEach(function(sd){
    jobs.push(okxReq((ex === 'bybit' ? '/bybit' : '') + '/book?side=' + sd).then(function(r){ ADV.book[ex + ':' + sd] = r.ads || []; }).catch(function(e){ ADV.book[ex + ':' + sd] = {err:e.message}; }));
  }); });
  Promise.all(jobs).then(function(){ ADV.at = Date.now(); ADV.loading = false; advPaint(); advWarn(); });
}
function advDeals(){
  var out = [], from = Date.now() - 2 * 86400000, PS = (typeof PROF !== 'undefined' && PROF.state) || {};
  Object.keys(PS.months || {}).forEach(function(m){ var d = PS.months[m] || {}; Object.keys(d).forEach(function(id){ var x = d[id]; if (x && typeof x === 'object' && x.t >= from && x.q > 0 && x.u > 0 && !x.hid) out.push({t:x.t, s:x.s, q:+x.q, u:+x.u, ex:x.src === 'bybit' || /^okxbb_/.test(id) ? 'bybit' : 'okx'}); }); });
  return out;
}
function advCompute(){
  var res = [], deals = advDeals(), now = Date.now(), td = kyivDay();
  var bq = 0, bu = 0; deals.forEach(function(d){ if (d.s === 'b'){ bq += d.q; bu += d.u; } });
  var avgBuy = bq > 0 ? bu / bq / 100 : 0;   // u — в копейках
  var rate = function(x){ var r = +x.rate || 0; return r > 0 && r <= 1 ? r * 100 : r; };
  var clean = function(list, sd){ if (!Array.isArray(list)) return []; var pr = adPromo(list, sd); return list.filter(function(x, i){ return !x.mine && !pr[i] && !(x.avail > 0 && x.avail < 100) && !(rate(x) > 0 && rate(x) < 90) && x.price > 0; }).map(function(x){ return x.price; }); };
  Object.keys(QP.data).forEach(function(ex){
    var r = QP.data[ex] || {}; if (r.err) return;
    var mine = function(sd, fork){ return (r[sd] || []).filter(function(a){ var f = typeof isForkAd === 'function' && isForkAd(a.id); return !a.hidden && a.price > 0 && (fork ? f : !f); }); };
    var sells = mine('sell'), buys = mine('buy'), forks = mine('sell', true);
    var ps = clean(ADV.book[ex + ':sell'], 'sell'), pb = clean(ADV.book[ex + ':buy'], 'buy');
    var last = function(s){ var t = 0; deals.forEach(function(d){ if (d.ex === ex && d.s === s && kyivDay(d.t) === td && d.t > t) t = d.t; }); return t; };
    var idle = function(s){ var t = last(s); return t ? Math.round((now - t) / 60000) : null; };
    var mySell = sells.length ? Math.min.apply(null, sells.map(function(a){ return a.price; })) : 0;
    var myBuy = buys.length ? Math.max.apply(null, buys.map(function(a){ return a.price; })) : 0;
    var r2 = function(v){ return Math.round(v * 100) / 100; };
    var sellAdv = 0;
    if (ps.length){
      var iS = idle('s'), place = iS !== null && iS < 30 ? 5 : iS !== null && iS < 60 ? 3 : 1;
      var tgt = ps[Math.min(place, ps.length) - 1] - 0.01, floor = Math.max(avgBuy ? avgBuy + ADV_SPREAD : 0, myBuy ? myBuy + ADV_SPREAD : 0);
      sellAdv = r2(Math.max(tgt, floor));
      sells.forEach(function(a){ res.push({ex:ex, side:'sell', a:a, adv:sellAdv, why:'спред ' + (myBuy ? (sellAdv - myBuy).toFixed(2) : '—') + ' · без ордеров ' + (iS === null ? 'сегодня не было' : iS + ' мин') + (sellAdv === r2(floor) && floor > tgt ? ' · упёрся в спред 0.70' : ' · цель топ-' + place)}); });
    }
    if (pb.length && buys.length){
      var base = mySell || sellAdv, cap = base ? base - ADV_SPREAD : 99, tb = pb[0] + 0.01, iB = idle('b');
      var bAdv = r2(Math.min(cap, tb));
      buys.forEach(function(a){ res.push({ex:ex, side:'buy', a:a, adv:bAdv, why:'спред ' + (base ? (base - bAdv).toFixed(2) : '—') + ' · без ордеров ' + (iB === null ? 'сегодня не было' : iB + ' мин')}); });
    }
    if (ps.length && forks.length){
      var fa = r2(Math.max(ps[0] - 0.01, avgBuy ? avgBuy + ADV_SPREAD : 0));
      forks.forEach(function(a){ res.push({ex:ex, side:'sell', fork:true, a:a, adv:fa, why:'вилка: первое место' + (avgBuy ? ' · средняя закупка ' + avgBuy.toFixed(2) : '')}); });
    }
  });
  return res;
}
function advHtml(){
  if (!okxOn()) return '';
  advLoad();
  var rows = !ADV.at ? null : advCompute();
  var body = rows === null ? '<div class="note" style="margin:0">Смотрю стакан…</div>' : !rows.length ? '<div class="note" style="margin:0">Нет данных: нет показанных объявлений или стакан не загрузился.</div>' :
    rows.map(function(x){
      var d = Math.round((x.a.price - x.adv) * 100), bad = Math.abs(d) >= 10, same = Math.abs(d) < 1, k = x.ex + ':' + x.a.id;
      return '<div class="adv-r' + (bad ? ' bad' : '') + '"><div class="adv-t">' + exBadge(x.ex) + ' <b>' + (x.fork ? 'Вилка' : x.side === 'sell' ? 'Продажа' : 'Покупка') + '</b> <span>сейчас ' + x.a.price.toFixed(2) + '</span></div>' +
        '<div class="adv-v"><span>стань <b>' + x.adv.toFixed(2) + '</b>' + (same ? '' : ' <small>(' + (d > 0 ? '−' : '+') + Math.abs(d) + ' коп)</small>') + '</span>' +
        (same ? '<i>✓ уже так</i>' : '<button type="button" data-advset="' + esc(k) + '" data-advp="' + x.adv + '"' + (QP.busy[k] ? ' disabled' : '') + '>Поставить</button>') + '</div>' +
        '<small class="adv-w">' + esc(x.why) + '</small></div>';
    }).join('');
  return '<section class="card advc" id="advCard"><h2>🧠 Советник<button class="link" data-advref>Обновить</button></h2>' + body + '</section>';
}
function advPaint(){ var el = document.getElementById('advCard'); if (el) el.outerHTML = advHtml(); }
function advWarn(){
  if (S.view !== 'home') return;
  advCompute().forEach(function(x){
    var d = Math.round((x.a.price - x.adv) * 100), k = x.ex + ':' + x.side + (x.fork ? ':f' : '');
    if (Math.abs(d) < 10 || Date.now() - (ADV.warn[k] || 0) < 3600000) return;
    ADV.warn[k] = Date.now();
    toast('🧠 ' + (x.ex === 'bybit' ? 'Bybit' : 'OKX') + ' ' + (x.fork ? 'вилка' : x.side === 'sell' ? 'продажа' : 'покупка') + ': сейчас ' + x.a.price.toFixed(2) + ', советую ' + x.adv.toFixed(2), 7000);
  });
}
var _vSummaryADV = vSummary;
vSummary = function(){
  var h = _vSummaryADV(), k = h.indexOf('</section>');
  return k > -1 ? h.slice(0, k + 10) + advHtml() + h.slice(k + 10) : advHtml() + h;
};
var _qpPaintADV = qpPaint;
qpPaint = function(){ _qpPaintADV(); advPaint(); };
setInterval(function(){ if (typeof shown !== 'undefined' && shown && document.visibilityState === 'visible' && S.view === 'home'){ qpLoad(true); advLoad(true); } }, 5 * 60000);
document.addEventListener('click', function(e){
  if (e.target.closest('[data-advref]')){ ADV.at = 0; advLoad(true); qpLoad(true); advPaint(); return; }
  var b = e.target.closest('[data-advset]'); if (!b) return;
  var k = b.getAttribute('data-advset'), np = +b.getAttribute('data-advp'), ex = k.split(':')[0], id = k.slice(ex.length + 1);
  var row = qpRows().concat([]).find(function(x){ return x.ex + ':' + x.a.id === k; });
  var ad = row ? row.a : ((QP.data[ex] || {}).sell || []).concat((QP.data[ex] || {}).buy || []).find(function(a){ return a.id === id; });
  if (!ad || QP.busy[k]) return;
  QP.busy[k] = 1; advPaint(); vib(10);
  okxReq((ex === 'bybit' ? '/bybit' : '') + '/adprice', {id:id, price:np}).then(function(r){ ad.price = np; if (r && r.id && r.id !== id) ad.id = String(r.id); toast('✅ Поставил ' + np.toFixed(2)); })
    .catch(function(err){ toast('⚠️ ' + err.message, 6000); }).then(function(){ delete QP.busy[k]; qpPaint(); });
});

/* ---------- подробности чужого объявления в стакане ---------- */
(function(){
  var sh = document.createElement('section'); sh.className = 'sheet'; sh.id = 'sBk'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = '<div class="grab"></div><div class="sh-h"><h3 id="bkTitle">Объявление</h3><button type="button" class="x" data-close aria-label="Закрыть"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div id="bkBody"></div>';
  document.body.appendChild(sh);
  sh.addEventListener('click', function(e){ if (e.target.closest('[data-close]')) closeSheet(); });
})();
function bkDetail(x, pos){
  var ex = (AD && AD.ex) === 'bybit' ? 'Bybit' : 'OKX', r = +x.rate || 0; if (r > 0 && r <= 1) r = r * 100;
  var row = function(k, v){ return v === '' || v === null || v === undefined ? '' : '<div class="bk-r"><span>' + k + '</span><b>' + v + '</b></div>'; };
  var mins = function(v){ v = +v || 0; if (!v) return ''; if (v > 1000) v = Math.round(v / 60000 * 10) / 10; return v + ' мин'; };
  var meth = String(x.methods || '').split(/\s*[,·]\s*/).filter(Boolean);
  $('#bkTitle').textContent = (x.mine ? 'Твоё объявление' : (x.nick || 'Объявление')) + ' · ' + ex;
  $('#bkBody').innerHTML =
    '<div class="bk-top"><div><small>Курс</small><b>' + x.price.toFixed(2) + '</b></div><div><small>Место</small><b>' + (pos || '—') + '</b></div><div><small>Доступно</small><b>' + (x.avail ? sp(NF.format(Math.round(x.avail))) + ' USDT' : '—') + '</b></div></div>' +
    '<section class="card" style="margin:10px 0"><h2>Банки</h2>' + (meth.length ? '<div class="bk-m">' + meth.map(function(m){ return '<span>' + esc(m) + '</span>'; }).join('') + '</div>' : '<div class="note" style="margin:0">Биржа не сказала</div>') + '</section>' +
    '<section class="card" style="margin:10px 0"><h2>Условия</h2>' +
      row('Лимит', x.max ? moneyS(x.min * 100) + ' – ' + moneyS(x.max * 100) : '') +
      row('Время на оплату', x.payTime ? x.payTime + ' мин' : '') +
      row('Требования к клиенту', x.prefs ? esc(x.prefs) : '') +
      (x.remark ? '<div class="bk-rem">' + esc(x.remark).replace(/\n/g, '<br>') + '</div>' : '<div class="note" style="margin:6px 0 0">Текста условий нет</div>') + '</section>' +
    '<section class="card" style="margin:10px 0"><h2>Продавец</h2>' +
      row('Ник', esc(x.nick || '—')) +
      row('Сделок', x.orders ? sp(NF.format(x.orders)) + (x.total && x.total !== x.orders ? ' (всего ' + sp(NF.format(x.total)) + ')' : '') : '') +
      row('Завершает', r ? Math.round(r) + '%' : '') +
      row('Отпускает в среднем', mins(x.release)) + row('Платит в среднем', mins(x.pay)) +
      row('Статус', x.online === true ? '🟢 онлайн' : x.online === false ? '⚪ офлайн' : '') +
      row('Тип', x.merchant ? esc(x.merchant) : '') +
    '</section>';
  openSheet('sBk');
}
document.addEventListener('click', function(e){
  var r = e.target.closest('#adBook .bkr[data-bi]'); if (!r || !AD || !AD.book || !AD.book.ads) return;
  var i = +r.getAttribute('data-bi'), x = AD.book.ads[i]; if (!x) return;
  var pos = (r.querySelector('.bn') || {}).textContent || '';
  vib(8); bkDetail(x, pos === '⭐' ? 'реклама' : pos);
});
