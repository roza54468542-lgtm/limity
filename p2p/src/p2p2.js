
/* ================= P2P, этап 2: ордер + чат, светофор, квитанции, клиенты, апелляции ================= */
var P2SET = function(){ return Object.assign({autoOn:false, sellTpl:'Здравствуйте! Карта для оплаты: {card} ({bank}, {name}). После оплаты пришлите, пожалуйста, квитанцию.', buyTpl:'Здравствуйте! Сейчас оплачу, квитанцию пришлю сюда.', phrases:['Здравствуйте!','Оплатил, квитанция в чате','Пришлите, пожалуйста, квитанцию','Деньги пришли, отпускаю','Спасибо за сделку! 🤝']}, (S.set || {}).p2p || {}); };
function clientOf(nick){ return ((S.set || {}).clients || {})[String(nick || '').toLowerCase()] || null; }
function saveClient(nick, d){
  var all = Object.assign({}, (S.set || {}).clients || {}), k = String(nick || '').toLowerCase(); if (!k) return;
  all[k] = Object.assign({name:nick}, all[k] || {}, d);
  S.set = Object.assign({}, S.set, {clients:all}); return store.setSettings({clients:all}).catch(dbErr);
}
/* ---------- таймер ордера ---------- */
function ordDeadline(o){
  if (!o || o.status !== 'new') return 0;
  if (o.expAt > 0) return o.expAt;   // сервер посчитал точный срок (секунды до конца + время, когда спросил биржу)
  if (!o.expSec) return 0;
  var a = (o.created || 0) + o.expSec * 1000, u = o.upd || o.updatedAt || 0;
  return a > u ? a : (o.updatedAt || Date.now()) + o.expSec * 1000;
}
function timerTxt(dl){ var s = Math.round((dl - Date.now()) / 1000); if (s <= 0) return 'время вышло'; var m = Math.floor(s / 60); return m + ':' + String(s % 60).padStart(2, '0'); }
setInterval(function(){
  document.querySelectorAll('[data-dl]').forEach(function(el){ var dl = +el.getAttribute('data-dl'); el.textContent = '⏱ ' + timerTxt(dl); el.classList.toggle('late', dl - Date.now() < 180000); });
}, 1000);
/* ---------- звук и вибрация на новый ордер ---------- */
var SEEN = null;
function beep(){
  try {
    var A = window.AudioContext || window.webkitAudioContext; if (!A) return; var ac = beep.ac || (beep.ac = new A());
    [0, .18].forEach(function(t, i){ var o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = i ? 1175 : 880; o.type = 'sine'; g.gain.setValueAtTime(.0001, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(.25, ac.currentTime + t + .02); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + t + .16); o.connect(g); g.connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + .18); });
  } catch(e){}
}
document.addEventListener('pointerdown', function(){ try { if (beep.ac && beep.ac.state === 'suspended') beep.ac.resume(); else if (!beep.ac){ var A = window.AudioContext || window.webkitAudioContext; if (A) beep.ac = new A(); } } catch(e){} }, {once:false, passive:true});
setInterval(function(){
  if (!S.ready || !S.ready.o) return;
  var open = S.orders.filter(function(o){ return o.status === 'new'; });
  if (SEEN === null){ SEEN = {}; open.forEach(function(o){ SEEN[o.id] = 1; }); return; }
  var fresh = open.filter(function(o){ return !SEEN[o.id]; });
  fresh.forEach(function(o){ SEEN[o.id] = 1; });
  if (fresh.length && PR.sound !== false){
    beep(); vib([200, 100, 200]);
    var o = fresh[0], cl = clientOf(o.counterparty);
    toast((cl && cl.black ? '⛔ ЧЁРНЫЙ СПИСОК · ' : '🔔 ') + (o.side === 'buy' ? 'Покупка ' : 'Продажа ') + money(o.fiat || 0, true) + (o.counterparty ? ' · ' + o.counterparty : ''), 4000);
    if (S.view === 'home' || S.view === 'orders' || S.view === 'chats') render();
  }
}, 2000);

/* ---------- светофор: ФИО на квитанции ↔ ФИО на бирже ---------- */
var TRL = {'а':'a','б':'b','в':'v','г':'h','ґ':'g','д':'d','е':'e','є':'e','ж':'zh','з':'z','и':'i','і':'i','ї':'i','й':'i','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'h','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ь':'','ю':'u','я':'a','ы':'i','э':'e','ё':'e','ъ':''};
function nameKey(s){
  s = String(s || '').toLowerCase().replace(/[’'`ʼ]/g, '');
  s = s.split('').map(function(ch){ return TRL[ch] !== undefined ? TRL[ch] : ch; }).join('');
  s = s.replace(/kh/g, 'h').replace(/g/g, 'h').replace(/y/g, 'i').replace(/ie|ye/g, 'e').replace(/iu|yu/g, 'u').replace(/ia|ya/g, 'a').replace(/j/g, 'i').replace(/(.)\1+/g, '$1');
  return s.split(/[^a-z]+/).filter(function(t){ return t.length; });
}
function lev(a, b){ var m = a.length, n = b.length, d = []; for (var i = 0; i <= m; i++){ d[i] = [i]; } for (var j = 1; j <= n; j++) d[0][j] = j; for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1)); return d[m][n]; }
function nameMatch(rcName, exName){
  var A = nameKey(rcName), B = nameKey(exName); if (!A.length || !B.length) return {lvl:'none'};
  var full = 0, init = 0, used = {};
  A.forEach(function(a){
    for (var j = 0; j < B.length; j++){ if (used[j]) continue; var b = B[j];
      if (a.length >= 3 && b.length >= 3 && (a === b || (Math.min(a.length, b.length) >= 5 && lev(a, b) <= 1) || (a.length >= 4 && b.indexOf(a) === 0) || (b.length >= 4 && a.indexOf(b) === 0))){ full++; used[j] = 1; return; }
    }
    if (a.length === 1) for (j = 0; j < B.length; j++){ if (!used[j] && B[j][0] === a){ init++; used[j] = 1; return; } }
  });
  return {lvl: full >= 2 || (full >= 1 && init >= 1) ? 'ok' : full === 1 ? 'part' : 'bad', full:full, init:init};
}

/* ---------- экран ордера ---------- */
var OX = null, OXT = null;
function openOx(o){
  OX = {id:o.id, o:o, info:null, chat:null, payer:null, sending:false, rel:0};
  $('#oxIn').value = '';
  openSheet('sOx'); renderOx(); loadOx(true);
  clearInterval(OXT); OXT = setInterval(function(){ if (!OX || !document.getElementById('sOx').classList.contains('on')){ clearInterval(OXT); return; } loadOx(false); }, 6000);
}
function loadOx(first){
  var id = OX.id;
  if (first && !window.P2TOPICS) okxReq('/topics').then(function(j){ window.P2TOPICS = j.topics || {}; if (OX) renderOx(); }).catch(function(){});
  if (first) okxReq('/payrc?id=' + encodeURIComponent(id)).then(function(j){ if (OX && OX.id === id){ OX.payRc = j.list || []; renderOx(); } }).catch(function(){});
  okxReq('/chat?id=' + encodeURIComponent(id)).then(function(j){ if (OX && OX.id === id){ var was = OX.chat ? OX.chat.length : -1; OX.chat = j.msgs || []; renderOxChat(was !== OX.chat.length); } }).catch(function(e){ if (OX && OX.id === id && first){ OX.chatErr = e.message; renderOxChat(true); } });
  if (first || !OX.info || Date.now() - (OX.infoAt || 0) > 15000)
    okxReq('/orderinfo?id=' + encodeURIComponent(id)).then(function(j){ if (!OX || OX.id !== id) return; if (!j || !j.side || !j.cp){ OX.infoErr = 'биржа не отдала данные ордера'; return renderOx(); } OX.info = j; OX.infoAt = Date.now();
      if (j.side === 'sell' && j.status === 'new' && /^(paid|confirmed)$/.test(String(j.paymentStatus).toLowerCase()) && !OX.payerBusy && (!OX.payer || Date.now() - (OX.payerAt || 0) > 30000)){
        OX.payerBusy = true; okxReq('/payer?id=' + encodeURIComponent(id)).then(function(p){ if (OX && OX.id === id){ OX.payer = p; OX.payerAt = Date.now(); renderOx(); } }).catch(function(e){ if (OX && OX.id === id){ OX.payer = {found:true, read:false, why:e.message}; OX.payerAt = Date.now(); renderOx(); } }).then(function(){ if (OX) OX.payerBusy = false; });
      }
      renderOx(); }).catch(function(e){ if (OX && OX.id === id){ OX.infoErr = e.message; renderOx(); } });
}
function oxLight(i){
  var paid = /^(paid|confirmed)$/.test(String(i.paymentStatus).toLowerCase());
  if (!paid) return {c:'wait', t:'Покупатель ещё не отметил оплату', taps:0};
  var p = OX.payer;
  if (!p) return {c:'wait', t:'Читаю квитанцию покупателя…', taps:3};
  if (!p.found) return {c:'red', t:'Квитанции в чате нет — проверь деньги на карте сам', taps:3};
  if (p.pdf) return {c:'yellow', t:'Квитанция в PDF — проверь ФИО сам', taps:3};
  if (!p.read || !p.name) return {c:'yellow', t:'Не прочитал ФИО на квитанции' + (p.why ? ' (' + esc(p.why) + ')' : '') + ' — проверь сам' + (p.amount ? '<br>Сумма на квитанции: <b>' + money(p.amount) + '</b>' : ''), taps:3};
  var m = nameMatch(p.name, i.cp.realName), amtOk = !p.amount || Math.abs(p.amount - i.fiat) <= 100;
  var line = 'На квитанции: <b>' + esc(p.name) + '</b>' + (p.amount ? ', ' + money(p.amount) : '') + '<br>На бирже: <b>' + esc(i.cp.realName || '—') + '</b>';
  if (m.lvl === 'ok' && amtOk) return {c:'green', t:'ФИО совпало' + (p.amount ? ', сумма тоже' : '') + '<br>' + line, taps:2};
  if (m.lvl === 'ok') return {c:'yellow', t:'ФИО совпало, но сумма другая<br>' + line, taps:3};
  if (m.lvl === 'part') return {c:'yellow', t:'ФИО совпало частично<br>' + line, taps:3};
  return {c:'red', t:'ФИО НЕ совпало<br>' + line, taps:3};
}
function renderOx(){
  if (!OX) return;
  var o = OX.o, i = OX.info, buy = (i ? i.side : o.side) === 'buy', st = i ? i.status : o.status;
  var fiat = i ? i.fiat : o.fiat || 0, cp = i ? i.cp : {nick:o.counterparty, realName:o.realName, card:o.counterCard};
  var dl = ordDeadline(Object.assign({}, o, i ? {expSec:i.expSec, expAt:i.expAt || 0, created:i.created, upd:i.updated, status:i.status} : {}));
  var payDl = buy && dl && !(i && /^(paid|confirmed)$/.test(String(i.paymentStatus).toLowerCase()));
  $('#oxTitle').innerHTML = (buy ? 'Покупка' : 'Продажа') + ' ' + money(fiat, true);
  var h = '<div class="oxh">' + exBadge(o.ex) + ordStatus({status:st, paymentStatus:i ? i.paymentStatus : o.paymentStatus}) + (dl && !payDl ? '<span class="tmr" data-dl="' + dl + '">⏱ ' + timerTxt(dl) + '</span>' : '') +
    (i && i.dispute && i.dispute !== '0' ? '<span class="ostat cancel">апелляция</span>' : '') + (i && i.frozen ? '<span class="ostat cancel">заморожен</span>' : '') + '</div>';
  if (payDl) h += '<div class="paytmr"><span>На оплату осталось</span><b class="tmr" data-dl="' + dl + '" data-big="1">⏱ ' + timerTxt(dl) + '</b></div>';
  h += '<div class="kv"><span>' + (i ? sp(NF.format(i.crypto)) : esc(o.crypto || '')) + ' USDT по ' + esc(i ? i.price : o.unitPrice || '') + '</span><b>' + money(fiat) + '</b></div>';
  var cl = clientOf(cp.nick);
  h += '<div class="oxcp"><div><b>' + esc(cp.nick || '—') + '</b>' + (cl && cl.black ? ' <span class="ostat cancel">чёрный список</span>' : '') + '<small>' + esc(cp.realName || '') + (i && i.cp.orders ? ' · ' + i.cp.orders + ' сделок' : '') + (i && i.cp.rate ? ' · ' + Math.round(i.cp.rate * (i.cp.rate <= 1 ? 100 : 1)) + '%' : '') + (i && i.cp.traded ? ' · уже торговали' : '') + '</small>' + (cl && cl.note ? '<small>📝 ' + esc(cl.note) + '</small>' : '') + '</div><button type="button" class="btn ghost sm" data-oxcl style="width:auto;padding:0 12px">Заметка</button></div>';
  if (cp.card) h += '<button type="button" class="oxcard" data-oxcopy="' + esc(cp.card) + '"><span><small>' + (buy ? 'Карта продавца' : 'Карта покупателя') + (i && i.cp.bank ? ' · ' + esc(i.cp.bank) : '') + '</small><b class="mono">' + esc(/^UA/.test(cp.card) ? cp.card : cp.card.replace(/(\d{4})(?=\d)/g, '$1 ')) + '</b></span><span class="cl">Копировать</span></button>';
  if (st === 'new'){
    if (buy){
      var paid = i && /^(paid|confirmed)$/.test(String(i.paymentStatus).toLowerCase());
      if (!paid && i) h += payCards(i);
      var fset = (S.set && S.set.fork) || {}, fst = OX.o && OX.o.forkSt;
      if (!paid && (fset.okxAd || fset.bbAd)) h += fst ? '<p class="note" style="margin:0;color:var(--accent)">🍴 Вилка ' + (fst === 'taken' ? 'взята — жду квитанцию покупателя' : fst === 'done' ? 'закрыта' : 'стоит') + '</p>' : '<button type="button" class="btn sm" data-oxfork style="width:100%">🍴 Вилка</button>';
      h += paid ? '<p class="note" style="margin:0;color:var(--ok)">✅ Отмечено «Я оплатил». Ждём, когда продавец отпустит USDT.</p>' :
        '<div class="row2"><button type="button" class="btn sm" data-oxrc>📎 Квитанция → оплачено</button><button type="button" class="btn sm ghost" data-oxpaid>Я оплатил</button></div>' +
        '<p class="note" style="margin:0">Квитанция: сервер проверит карту и сумму, отправит её в чат, запишет списание с твоей карты и нажмёт «Я оплатил».</p>';
    } else if (i){
      h += giveCards(i);
      var L = oxLight(i);
      h += '<div class="light ' + L.c + '"><i></i><div>' + L.t + '</div></div>';
      if (L.taps){
        var left = L.taps - OX.rel;
        h += '<button type="button" class="btn rel ' + L.c + '" data-oxrel>' + (OX.rel ? 'Точно отпустить ' + (i.crypto ? sp(NF.format(i.crypto)) + ' USDT' : '') + '? Ещё ' + left + ' ' + plural(left, 'нажатие', 'нажатия', 'нажатий') : '🔓 Отпустить ' + (i.crypto ? sp(NF.format(i.crypto)) + ' USDT' : 'USDT') + ' · ' + money(fiat, true)) + '</button>';
      }
    } else h += '<p class="note" style="margin:0">Загружаю ордер…</p>';
  }
  if (OX.relErr && st === 'new') h += '<p class="note" style="color:var(--danger);margin:0">⚠️ ' + esc(OX.relErr) + '</p>';
  if (OX.infoErr) h += '<p class="note" style="color:var(--danger);margin:0">Биржа: ' + esc(OX.infoErr) + '</p>';
  if (OX.payRc && OX.payRc.length) h += '<div class="give"><div class="fl" style="margin:0">Квитанции оплаты</div>' + OX.payRc.map(function(x, k){ var c = byId(S.cards, x.card); return '<div class="gv"><span class="gv-t"><span><b>' + (x.pdf ? '📄 PDF' : '🖼 Скрин') + ' · ' + money(x.amt || 0) + '</b><small>' + esc((x.who ? 'от ' + x.who : '') + (c ? ' · ' + (c.bank || '') + ' ••' + String(c.number || '').replace(/\D/g, '').slice(-4) : '')) + '</small></span></span><span class="gv-b"><button type="button" data-prc="' + k + '">Открыть</button></span></div>'; }).join('') + '</div>';
  h += '<button type="button" class="btn ghost sm" data-oxold>Карты и квитанции по ордеру</button>';
  $('#oxBody').innerHTML = h;
  var ph = P2SET().phrases || [];
  $('#oxPh').innerHTML = ph.map(function(t, k){ return '<button type="button" data-oxph="' + k + '">' + esc(t) + '</button>'; }).join('') + (cp.card && !buy ? '' : '');
  if (!OX.sending) $('#oxSend').disabled = false; // писать можно и после завершения ордера
  if (!OX.chat) renderOxChat(false);
}
function renderOxChat(scroll){
  if (!OX) return;
  var el = $('#oxChat'), atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40, keep = el.scrollTop;
  var sig = OX.chat ? OX.chat.map(function(m){ return (m.ts || 0) + (m.me ? 'm' : 't') + (m.url || '') + (m.text || '').length + (m.pending ? 'p' : ''); }).join('|') : (OX.chatErr || 'load');
  if (sig === OX.chatSig && !scroll) return;
  OX.chatSig = sig;
  if (!OX.chat) el.innerHTML = '<div class="empty" style="padding:10px">' + (OX.chatErr ? 'Чат не загрузился: ' + esc(OX.chatErr) : 'Загружаю чат…') + '</div>';
  else if (!OX.chat.length) el.innerHTML = '<div class="empty" style="padding:10px">Сообщений пока нет.</div>';
  else el.innerHTML = OX.chat.map(function(m){
    var t = m.ts ? new Date(m.ts).toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit'}) : '';
    return '<div class="msg ' + (m.me ? 'me' : 'them') + '">' + (m.url ? '<a href="' + esc(okxFileUrl(m.url)) + '" target="_blank" rel="noopener"><img src="' + esc(okxFileUrl(m.url)) + '" alt="картинка"></a>' : '') + (m.text ? '<span>' + esc(m.text) + '</span>' + (!m.me ? chatCards(m.text) : '') : '') + '<small>' + t + '</small></div>';
  }).join('');
  var stick = scroll || atBottom || OX.firstChat !== false;
  OX.firstChat = false;
  if (stick) el.scrollTop = el.scrollHeight; else el.scrollTop = keep;
  // картинки догружаются и меняют высоту — держим низ, если были внизу
  el.querySelectorAll('img').forEach(function(im){ if (!im.complete) im.addEventListener('load', function(){ if (stick) el.scrollTop = el.scrollHeight; }, {once:true}); });
}
function oxSend(text){
  text = String(text || '').trim(); if (!text || !OX || OX.sending) return;
  OX.sending = true; $('#oxSend').disabled = true;
  OX.chat = (OX.chat || []).concat([{ts:Date.now(), me:true, text:text, pending:true}]); renderOxChat(true);
  okxReq('/chatsend', {id:OX.id, text:text}).then(function(){ $('#oxIn').value = ''; loadOx(false); })
    .catch(function(e){ toast('Не отправилось: ' + e.message, 4000); OX.chat = OX.chat.filter(function(m){ return !m.pending; }); renderOxChat(true); })
    .then(function(){ if (OX){ OX.sending = false; $('#oxSend').disabled = false; } });
}
function fileToJpeg(file, max){
  return new Promise(function(res, rej){
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function(){ var k = Math.min(1, (max || 1600) / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .86)); };
    img.onerror = function(){ URL.revokeObjectURL(url); rej(new Error('Не картинка')); };
    img.src = url;
  });
}
$('#oxSend').addEventListener('click', function(){ oxSend($('#oxIn').value); });
$('#oxIn').addEventListener('keydown', function(e){ if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); oxSend($('#oxIn').value); } });
$('#oxImg').addEventListener('click', function(){ OX && (OX.fileMode = 'chat'); $('#oxFile').click(); });
$('#oxFile').addEventListener('change', function(e){
  var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !OX) return;
  var mode = OX.fileMode || 'chat';
  if (/pdf/.test(f.type)) return toast('PDF пока не отправляю — сделай скрин квитанции', 4000);
  fileToJpeg(f, 1600).then(function(uri){
    if (mode === 'rc'){
      toast('Проверяю квитанцию…', 6000);
      return okxRaw('/buyrc', {img:uri, orderId:OX.id}).then(function(r){ if (!r || !r.ok) return toast('Квитанция: ' + ((r && r.error) || 'не получилось'), 5000); toast(r.full ? (r.paid ? '✅ Оплачено, квитанция в чате' : 'Сумма сошлась, но «Я оплатил» не нажалось') : 'Часть ' + money(r.amount) + ' записана, жду остальное', 4500); loadOx(true); });
    }
    toast('Отправляю фото…', 5000);
    return okxReq('/chatimg', {id:OX.id, img:uri}).then(function(){ toast('Фото отправлено'); loadOx(false); });
  }).catch(function(err){ toast('Ошибка: ' + err.message, 5000); });
});
document.addEventListener('click', function(e){
  var t = e.target.closest('#sOx [data-oxph],#sOx [data-oxcopy],#sOx [data-oxpaid],#sOx [data-oxrc],#sOx [data-oxrel],#sOx [data-oxold],#sOx [data-oxcl],#sOx [data-oxfork]'); if (!t || !OX) return;
  if (t.hasAttribute('data-oxph')){ var ph = P2SET().phrases || []; return oxSend(ph[+t.getAttribute('data-oxph')]); }
  if (t.hasAttribute('data-oxcopy')){ copyText(t.getAttribute('data-oxcopy')).then(function(){ vib(12); toast('Номер скопирован'); }); return; }
  if (t.hasAttribute('data-oxold')){ closeSheet(); return setTimeout(function(){ openOrder(OX.o); }, 250); }
  if (t.hasAttribute('data-oxcl')) return openClient(OX.info ? OX.info.cp.nick : OX.o.counterparty);
  if (t.hasAttribute('data-oxrc')){ OX.fileMode = 'rc'; return $('#oxFile').click(); }
  if (t.hasAttribute('data-oxfork')){
    t.disabled = true; t.textContent = 'Ставлю вилку…';
    okxReq('/fork', {id:OX.id}).then(function(r){ vib(15); toast(r.queued ? '🍴 Вилка в очереди (' + r.queued + ')' : r.already ? 'Вилка уже стоит' : '🍴 Вилка на ' + (r.ex === 'bybit' ? 'Bybit' : 'OKX') + ' по ' + (+r.price).toFixed(2), 4000); t.textContent = '🍴 Вилка поставлена'; }).catch(function(err){ toast(err.message, 7000); t.disabled = false; t.textContent = '🍴 Вилка'; });
    return;
  }
  if (t.hasAttribute('data-oxpaid')){
    if (!arm(t, 'Нажми ещё раз: отметить «Я оплатил» без квитанции')) return;
    t.disabled = true; okxReq('/markpaid', {id:OX.id}).then(function(){ vib(15); toast('✅ Отмечено «Я оплатил»'); loadOx(true); }).catch(function(err){ toast('OKX: ' + err.message, 5000); t.disabled = false; });
    return;
  }
  if (t.hasAttribute('data-oxrel')){
    var L = oxLight(OX.info); OX.rel++; vib(10);
    if (OX.rel < L.taps) return renderOx();
    t.disabled = true; t.textContent = 'Отпускаю…';
    okxReq('/release', {id:OX.id, confirm:true, fiat:OX.info.fiat}).then(function(){ vib([30, 60, 30]); toast('✅ USDT отпущены'); OX.rel = 0; loadOx(true); })
      .catch(function(err){ toast(err.message, 6000); OX.rel = 0; OX.relErr = err.message; renderOx(); });
  }
});

/* ---------- квитанции через «Поделиться»: сначала — к открытой покупке ---------- */
var _startReceipts = startReceipts;
startReceipts = function(files){
  var openBuys = S.orders.filter(function(o){ return o.status === 'new' && o.side === 'buy'; });
  if (!okxOn() || !openBuys.length) return _startReceipts(files);
  var rest = [];
  (function next(k){
    if (k >= files.length){ if (rest.length) _startReceipts(rest); return; }
    var f = files[k];
    if (!/^image\//.test(f.type)){ rest.push(f); return next(k + 1); }
    toast('Ищу ордер для квитанции…', 8000);
    fileToJpeg(f, 1600).then(function(uri){
      return okxRaw('/buyrc', {img:uri}).then(function(r){
        if (r && r.ok){ toast(r.full ? (r.paid ? '✅ Ордер оплачен, квитанция в чате' : 'Сумма сошлась, проверь «Я оплатил»') : '🧾 Часть ' + money(r.amount) + ' записана, жду остальное', 5000); return next(k + 1); }
        if (r && r.ask && r.cands && r.cands.length) return askBuyOrder(uri, r).then(function(){ next(k + 1); });
        rest.push(f); next(k + 1);      // не квитанция или нет подходящих покупок — обычный разбор «Лимитов»
      });
    }).catch(function(){ rest.push(f); next(k + 1); });
  })(0);
};
function okxRaw(path, body){ var t = S.set || {}; return fetch(String(t.okxUrl).replace(/\/+$/, '') + path, {method:'POST', headers:{'x-app-key':t.okxKey, 'content-type':'application/json'}, body:JSON.stringify(body)}).then(function(r){ return r.json(); }); }
function askBuyOrder(uri, r){
  return new Promise(function(done){
    $('#brTitle').textContent = 'Квитанция ' + money(r.amount || 0) + ' — к какому ордеру?';
    $('#brList').innerHTML = r.cands.map(function(c){ return '<button type="button" class="btn ghost" data-br="' + esc(c.id) + '">' + money(c.fiat) + (c.nick ? ' · ' + esc(c.nick) : '') + (c.card ? ' · ••' + esc(c.card) : '') + '</button>'; }).join('') + '<button type="button" class="btn ghost sm" data-br="-">Не к ордеру — записать как обычный перевод</button>';
    openSheet('sBr');
    var h = function(e){ var b = e.target.closest('#sBr [data-br]'); if (!b) return; document.removeEventListener('click', h); var id = b.getAttribute('data-br'); closeSheet();
      if (id === '-'){ return fetch(uri).then(function(x){ return x.blob(); }).then(function(bl){ _startReceipts([new File([bl], 'receipt.jpg', {type:'image/jpeg'})]); done(); }); }
      okxReq('/buyrc', {img:uri, orderId:id}).then(function(x){ toast(x.full ? '✅ Ордер оплачен' : 'Часть записана', 4000); }).catch(function(err){ toast('OKX: ' + err.message, 5000); }).then(done); };
    document.addEventListener('click', h);
  });
}

/* ---------- клиенты ---------- */
var CLE = null;
function openClient(nick){
  if (!nick) return toast('У ордера нет ника');
  var c = clientOf(nick) || {}; CLE = {nick:nick, black:!!c.black};
  $('#clTitle').textContent = nick; $('#clNote').value = c.note || ''; $('#clTags').value = (c.tags || []).join(', ');
  $('#clBlackSw').setAttribute('aria-checked', String(CLE.black));
  var hist = S.orders.filter(function(o){ return String(o.counterparty || '').toLowerCase() === String(nick).toLowerCase(); });
  $('#clHist').innerHTML = hist.length ? hist.slice(0, 20).map(ordRow).join('') : '<div class="empty" style="padding:8px">За 7 дней сделок нет.</div>';
  openSheet('sCl');
}
$('#clBlack').addEventListener('click', function(){ if (!CLE) return; CLE.black = !CLE.black; $('#clBlackSw').setAttribute('aria-checked', String(CLE.black)); });
$('#clSave').addEventListener('click', function(){
  if (!CLE) return;
  saveClient(CLE.nick, {note:$('#clNote').value.trim().slice(0, 200), tags:$('#clTags').value.split(',').map(function(x){ return x.trim(); }).filter(Boolean).slice(0, 8), black:CLE.black});
  toast(CLE.black ? '⛔ В чёрном списке — при новом ордере будет красное предупреждение' : 'Сохранено', 3000); closeSheet(); render(); if (OX) setTimeout(renderOx, 300);
});
function vClients(){
  var map = {}, all = (S.set || {}).clients || {};
  S.orders.forEach(function(o){ var n = String(o.counterparty || '').trim(); if (!n) return; var k = n.toLowerCase(); var x = map[k] || (map[k] = {nick:n, n:0, sum:0, last:0}); x.n++; if (o.status === 'completed') x.sum += o.fiat || 0; x.last = Math.max(x.last, o.created || 0); });
  Object.keys(all).forEach(function(k){ if (!map[k]) map[k] = {nick:all[k].name || k, n:0, sum:0, last:0}; });
  var q = String(P2.clq || '').toLowerCase(), list = Object.keys(map).map(function(k){ var x = map[k]; x.c = all[k] || {}; return x; })
    .filter(function(x){ return !q || x.nick.toLowerCase().indexOf(q) > -1 || String(x.c.note || '').toLowerCase().indexOf(q) > -1; })
    .sort(function(a, b){ return (b.c.black ? 1 : 0) - (a.c.black ? 1 : 0) || b.last - a.last; });
  var h = '<div class="filters"><div class="frow" style="grid-template-columns:minmax(0,1fr)"><label class="field"><input id="clq" type="search" placeholder="Ник или заметка" value="' + esc(P2.clq || '') + '" autocomplete="off"></label></div></div>';
  h += '<section class="card">' + (list.length ? '<div class="more">' + list.map(function(x){
    return '<button type="button" data-p2cl="' + esc(x.nick) + '"><span class="ic">' + (x.c.black ? '⛔' : '👤') + '</span><span><b>' + esc(x.nick) + '</b><small>' + (x.n ? x.n + ' ' + plural(x.n, 'ордер', 'ордера', 'ордеров') + ' за 7 дней' + (x.sum ? ' · ' + moneyS(x.sum) : '') : 'нет ордеров за 7 дней') + (x.c.note ? ' · 📝 ' + esc(x.c.note) : '') + ((x.c.tags || []).length ? ' · ' + esc(x.c.tags.join(', ')) : '') + '</small></span><span></span></button>';
  }).join('') + '</div>' : '<div class="empty">Клиенты появятся, когда будут ордера.</div>') + '</section>';
  return h + '<p class="note">⛔ — чёрный список: при новом ордере от такого клиента придёт красное предупреждение в Telegram и в приложении.</p>';
}
document.addEventListener('input', function(e){ if (e.target && e.target.id === 'clq'){ P2.clq = e.target.value; var pos = e.target.selectionStart; render(); var q = $('#clq'); if (q){ q.focus(); try { q.setSelectionRange(pos, pos); } catch(x){} } } });

/* ---------- апелляции ---------- */
function vAppeals(){
  var list = S.orders.filter(function(o){ return (o.dispute && o.dispute !== '0') || o.frozen || o.appeal; }).sort(function(a, b){ return (b.created || 0) - (a.created || 0); });
  var stName = {'1':'я подал', '2':'клиент подал', '3':'отменена', '4':'завершена'};
  var h = '<section class="card"><h2>Спорные ордера<span class="cnt">' + list.length + '</span></h2>' + (list.length ? list.map(function(o){
    return '<div class="apl">' + ordRow(o) + '<div class="apl-m"><span class="ostat ' + (o.dispute === '4' || o.dispute === '3' ? 'done' : 'cancel') + '">' + (stName[o.dispute] ? 'апелляция: ' + stName[o.dispute] : o.frozen ? 'заморожен' + (o.frozenType ? ' (' + esc(o.frozenType) + ')' : '') : 'отмечен вручную') + '</span>' +
      '<textarea data-apn="' + esc(o.id) + '" placeholder="Заметка: что случилось, что обещала поддержка…">' + esc(o.appealNote || '') + '</textarea><button type="button" class="btn ghost sm" data-aps="' + esc(o.id) + '">Сохранить заметку</button></div></div>';
  }).join('') : '<div class="empty">Спорных ордеров нет 👍</div>') + '</section>';
  return h + '<p class="note">Сюда попадают ордера с апелляцией или заморозкой на бирже. Ордер можно добавить и вручную: в экране ордера → «Заметка».</p>';
}
document.addEventListener('click', function(e){
  var b = e.target.closest('[data-aps]'); if (b){ var id = b.getAttribute('data-aps'), ta = document.querySelector('[data-apn="' + id + '"]'); store.patch('lorders', id, {appealNote:ta.value.trim().slice(0, 500), appeal:true}).catch(dbErr); toast('Заметка сохранена'); return; }
  var c = e.target.closest('[data-p2cl]'); if (c && !c.closest('.sheet')) openClient(c.getAttribute('data-p2cl'));
});

/* ---------- чаты: открытые и свежие ордера ---------- */
vChats = function(){
  var day = Date.now() - 86400000;
  var open = S.orders.filter(function(o){ return o.status === 'new'; }).sort(function(a, b){ return (b.created || 0) - (a.created || 0); });
  var rec = S.orders.filter(function(o){ return o.status !== 'new' && (o.created || 0) > day; }).sort(function(a, b){ return (b.created || 0) - (a.created || 0); });
  return '<section class="card"><h2>Открытые<span class="cnt">' + open.length + '</span></h2>' + (open.length ? '<div class="ordl">' + open.map(ordRow).join('') + '</div>' : '<div class="empty" style="padding:8px">Открытых ордеров нет.</div>') + '</section>' +
    (rec.length ? '<section class="card"><h2>За сутки<span class="cnt">' + rec.length + '</span></h2><div class="ordl">' + rec.slice(0, 30).map(ordRow).join('') + '</div></section>' : '') +
    '<p class="note">Нажми на ордер — откроется чат с клиентом, карта, таймер и кнопки. У закрытых ордеров OKX чат больше не отдаёт.</p>';
};

/* ---------- настройки P2P: автоответ, фразы, помощники, звук ---------- */
var _p2pSettingsCard = p2pSettingsCard;
p2pSettingsCard = function(){
  var p = P2SET(), al = (S.set || {}).tgAllow || [];
  return _p2pSettingsCard() +
    '<section class="card"><h2>Чат с клиентами</h2>' +
    '<button class="togrow" type="button" data-p2auto><span>Автоответ при новом ордере<span class="cnt" style="display:block;font-weight:500;margin-top:2px">Продажа — карта из подсказки, покупка — приветствие</span></span><span class="switch" role="switch" aria-checked="' + !!p.autoOn + '"></span></button>' +
    '<div class="col"><div class="fl">Продажа: текст</div><label class="field"><textarea id="p2sell" rows="3">' + esc(p.sellTpl) + '</textarea></label></div>' +
    '<p class="note" style="margin:0">{card} — номер, {bank} — банк, {name} — ФИО владельца, {amount} — сумма.</p>' +
    '<div class="col"><div class="fl">Покупка: текст</div><label class="field"><textarea id="p2buy" rows="2">' + esc(p.buyTpl) + '</textarea></label></div>' +
    '<div class="col"><div class="fl">Быстрые фразы (по одной в строке)</div><label class="field"><textarea id="p2ph" rows="5">' + esc((p.phrases || []).join('\n')) + '</textarea></label></div>' +
    '<button class="togrow" type="button" data-p2snd><span>Звук и вибрация на новый ордер</span><span class="switch" role="switch" aria-checked="' + (PR.sound !== false) + '"></span></button>' +
    '<button class="btn sm" type="button" data-p2save>Сохранить</button></section>' +
    '<section class="card"><h2>Помощники в Telegram</h2><p class="note" style="margin-top:0">Настя, папа и другие пересылают квитанции оплаты нашему боту — он сам найдёт ордер и нажмёт «Я оплатил». Пусть напишут боту /id и пришлют тебе цифры.</p>' +
    (al.length ? '<div class="more">' + al.map(function(a, k){ return '<button type="button" data-p2alrm="' + k + '"><span class="ic">🙋</span><span><b>' + esc(a.name || 'Помощник') + '</b><small>ID ' + esc(a.id) + '</small></span><span class="soon">убрать</span></button>'; }).join('') + '</div>' : '') +
    '<div class="frow" style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;margin-top:8px"><label class="field"><input id="p2alName" placeholder="Имя" maxlength="20"></label><label class="field"><input id="p2alId" placeholder="Telegram ID" inputmode="numeric" maxlength="16"></label><button class="btn ghost sm" type="button" data-p2aladd style="width:auto;padding:0 14px">Добавить</button></div></section>';
};
document.addEventListener('click', function(e){
  var t = e.target.closest('[data-p2auto],[data-p2save],[data-p2snd],[data-p2aladd],[data-p2alrm]'); if (!t) return;
  if (t.hasAttribute('data-p2snd')){ PR.sound = PR.sound === false; savePrefs(); if (PR.sound) beep(); return render(); }
  if (t.hasAttribute('data-p2auto')){ var p0 = Object.assign({}, P2SET(), {autoOn:!P2SET().autoOn}); S.set = Object.assign({}, S.set, {p2p:p0}); store.setSettings({p2p:p0}).catch(dbErr); toast(p0.autoOn ? 'Автоответ включён' : 'Автоответ выключен'); return render(); }
  if (t.hasAttribute('data-p2save')){
    var p = Object.assign({}, P2SET(), {sellTpl:$('#p2sell').value.trim().slice(0, 500), buyTpl:$('#p2buy').value.trim().slice(0, 300), phrases:$('#p2ph').value.split('\n').map(function(x){ return x.trim(); }).filter(Boolean).slice(0, 12)});
    S.set = Object.assign({}, S.set, {p2p:p}); store.setSettings({p2p:p}).catch(dbErr); toast('Сохранено'); return;
  }
  var al = ((S.set || {}).tgAllow || []).slice();
  if (t.hasAttribute('data-p2aladd')){
    var id = String($('#p2alId').value).replace(/[^\d-]/g, ''), nm = $('#p2alName').value.trim().slice(0, 20);
    if (!id || id.length < 5){ shake($('#p2alId').parentNode); return toast('Впиши Telegram ID — цифры, которые бот покажет на /id'); }
    al.push({id:id, name:nm || 'Помощник'});
  } else if (t.hasAttribute('data-p2alrm')){ if (!arm(t, 'Нажми ещё раз — убрать')) return; al.splice(+t.getAttribute('data-p2alrm'), 1); }
  S.set = Object.assign({}, S.set, {tgAllow:al}); store.setSettings({tgAllow:al}).catch(dbErr); toast('Сохранено'); render();
});

/* ---------- продажа: какую карту дать — копировать или отправить в чат одним нажатием ---------- */
function giveList(i){
  var need = i.fiat || 0, list = S.cards.filter(function(c){ return !c.off && c.number; }).map(function(c){ var st = stat(c); return {c:c, free:st.limIn ? st.leftIn : null}; });
  list = list.filter(function(x){ return x.free === null || x.free >= need; });
  list.sort(function(a, b){ return (b.free === null ? 0 : b.free) - (a.free === null ? 0 : a.free); });
  var rec = list.filter(function(x){ return x.c.id === i.rec; })[0];
  if (!rec && i.rec){ var rc = byId(S.cards, i.rec); if (rc) rec = {c:rc, free:null}; }
  list = sameBank(mixPeople(list.filter(function(x){ return !rec || x.c.id !== rec.c.id; }), rec ? rec.c : null), i.cp && i.cp.bank);
  if (rec) list.unshift(rec);
  return list;
}
function gvRow(c, i, note){
  var n = String(c.number).replace(/\s/g, '');
  return '<div class="gv' + (c.id === i.rec ? ' rec' : '') + '"><span class="gv-t"><span><b class="mono">' + esc(/^UA/.test(n) ? n.slice(0, 6) + '…' + n.slice(-4) : n.replace(/(\d{4})(?=\d)/g, '$1 ')) + '</b><small>' + esc((c.bank || '') + (c.holder ? ' · ' + c.holder : '')) + (c.id === i.rec ? ' · советует бот' : '') + (note ? ' · ' + note : '') + '</small></span></span>' +
    '<span class="gv-b"><button type="button" data-gvc="' + esc(c.id) + '" aria-label="Копировать">📋 Копировать</button></span></div>';
}
function giveCards(i){
  var list = giveList(i); if (!list.length && !S.cards.length) return '';
  var need = i.fiat || 0, show = list.slice(0, 3), shown = {};
  show.forEach(function(x){ shown[x.c.id] = 1; });
  var h = '<div class="give"><div class="fl" style="margin:0">Дать карту</div>' + show.map(function(x){
    return gvRow(x.c, i, [x.same ? 'тот же банк, что у клиента' : '', x.free !== null && x.free !== undefined ? 'можно принять ' + moneyS(x.free) : ''].filter(Boolean).join(' · '));
  }).join('');
  // все мои карты по людям: нажал на человека — открылись все его карты
  var all = S.cards.filter(function(c){ return !c.off && c.number; }), by = {}, order = [];
  all.forEach(function(c){ var p = c.holder || 'Без имени'; if (!by[p]){ by[p] = []; order.push(p); } by[p].push(c); });
  if (order.length){
    var cur = OX.givePerson && by[OX.givePerson] ? OX.givePerson : '';
    h += '<div class="fl" style="margin:10px 0 0">Все карты по людям</div><div class="gvp">' + order.map(function(p){
      return '<button type="button" data-gvp="' + esc(p) + '"' + (p === cur ? ' aria-pressed="true"' : '') + '>' + esc(p) + ' <small>' + by[p].length + '</small></button>'; }).join('') + '</div>';
    if (cur) h += by[cur].map(function(c){
      var st = stat(c), free = st.limIn ? st.leftIn : null, note = free === null ? '' : free >= need ? 'можно принять ' + moneyS(free) : '⚠️ не хватит лимита (' + moneyS(free) + ')';
      return gvRow(c, i, note);
    }).join('');
  }
  return h + '</div>';
}
document.addEventListener('click', function(e){
  var t = e.target.closest('#sOx [data-gvp]'); if (!t || !OX) return;
  var p = t.getAttribute('data-gvp'); OX.givePerson = OX.givePerson === p ? '' : p; vib(8); renderOx();
});
document.addEventListener('click', function(e){
  var t = e.target.closest('#sOx [data-gvc],#sOx [data-gvs],#sOx [data-gvall]'); if (!t || !OX) return;
  if (t.hasAttribute('data-gvall')){ OX.giveAll = true; return renderOx(); }
  var c = byId(S.cards, t.getAttribute('data-gvc') || t.getAttribute('data-gvs')); if (!c) return;
  var n = String(c.number).replace(/\s/g, '');
  if (t.hasAttribute('data-gvc')) return copyText(n).then(function(){ vib(12); toast('Скопировано: ••' + n.slice(-4)); });
  var tpl = P2SET().sellTpl || '{card}';
  var txt = tpl.replace(/\{card\}/g, /^UA/.test(n) ? n : n.replace(/(\d{4})(?=\d)/g, '$1 ')).replace(/\{bank\}/g, c.bank || '').replace(/\{name\}/g, c.holderFull || c.holder || '').replace(/\{amount\}/g, OX.info ? money(OX.info.fiat) : '');
  if (!t.classList.contains('armed')){ t.classList.add('armed'); t.textContent = '✓'; toast('Нажми ✓ — отправлю ••' + n.slice(-4) + ' в чат'); setTimeout(function(){ t.classList.remove('armed'); t.textContent = '➤'; }, 3500); return; }
  oxSend(txt);
});

/* перемешать «человек за человеком, банк за банком»: Я → Настя → Папа…, не подряд один банк */
function mixPeople(list, after){
  var by = {}, order = [];
  list.forEach(function(x){ var h = holderOf(x.c); if (!by[h]){ by[h] = []; order.push(h); } by[h].push(x); });
  if (after){ var ah = holderOf(after); order.sort(function(a, b){ return (a === ah) - (b === ah); }); }
  var out = [], lastBank = after ? String(after.bank || '') : '', more = true;
  while (more){
    more = false;
    order.forEach(function(h){
      var q = by[h]; if (!q.length) return; more = true;
      var k = q.findIndex(function(x){ return String(x.c.bank || '') !== lastBank; }); if (k < 0) k = 0;
      var x = q.splice(k, 1)[0]; out.push(x); lastBank = String(x.c.bank || '');
    });
  }
  return out;
}
/* ---------- покупка: с каких моих карт заплатить (баланс, но не больше остатка лимита отправки) ---------- */
function payList(amt){
  var rows = S.cards.filter(function(c){ return !c.off && !isFop(c); }).map(function(c){
    var st = stat(c), bal = cardBal(c); if (bal === null) return null;
    var cap = st.lim ? Math.min(bal, st.left) : bal; return {c:c, cap:Math.max(0, Math.floor(cap / 10000) * 10000), bal:bal};
  }).filter(function(x){ return x && x.cap > 0; });
  var singles = rows.filter(function(x){ return x.cap >= amt; }).sort(function(a, b){ return a.cap - b.cap; });
  var parts = null;
  if (!singles.length){ var left = amt, p = []; rows.slice().sort(function(a, b){ return b.cap - a.cap; }).forEach(function(x){ if (left <= 0) return; var v = Math.min(x.cap, left); p.push({c:x.c, amt:v}); left -= v; }); if (left <= 0) parts = p; }
  return {singles:sameBank(mixPeople(singles), payList.bank), parts:parts, total:rows.reduce(function(a, x){ return a + x.cap; }, 0), unknown:S.cards.filter(function(c){ return !c.off && !isFop(c) && cardBal(c) === null; }).length};
}
function payCards(i){
  payList.bank = i.cp && i.cp.bank;
  var r = payList(i.fiat || 0), nm = function(c){ return esc((c.bank || '') + ' · ' + holderOf(c)) + ' <span class="mono">••' + esc(String(c.number || '').replace(/\D/g, '').slice(-4)) + '</span>'; };
  var h = '<div class="give"><div class="fl" style="margin:0">Заплатить с карты</div>';
  var tb = function(c, amt){ var tp = (window.P2TOPICS || {})[holderOf(c)]; return holderOf(c) !== ME && tp ? '<span class="gv-b"><button type="button" data-paytp="' + esc(c.id) + '" data-amt="' + amt + '">📤 В тему</button></span>' : ''; };
  if (r.singles.length) h += r.singles.slice(0, OX.payAll ? 12 : 3).map(function(x){ return '<div class="gv"><span class="gv-t"><span><b>' + nm(x.c) + '</b><small>' + (x.same ? 'тот же банк, что у продавца · ' : '') + 'можно отправить ' + moneyS(x.cap) + ' · баланс ' + moneyS(x.bal) + '</small></span></span>' + tb(x.c, i.fiat || 0) + '</div>'; }).join('') +
    (r.singles.length > 3 && !OX.payAll ? '<button type="button" class="link" data-payall>Ещё ' + (r.singles.length - 3) + '</button>' : '');
  else if (r.parts) h += '<p class="note" style="margin:0">Одной картой не хватает — частями:</p>' + r.parts.map(function(x){ return '<div class="gv"><span class="gv-t"><span><b>' + nm(x.c) + '</b><small>отправить ' + money(x.amt) + '</small></span></span>' + tb(x.c, x.amt) + '</div>'; }).join('');
  else h += '<p class="note" style="margin:0;color:var(--warn)">Не хватает: со всех карт вместе можно отправить ' + moneyS(r.total) + '.</p>';
  if (r.unknown) h += '<p class="note" style="margin:0">У ' + r.unknown + ' ' + plural(r.unknown, 'карты', 'карт', 'карт') + ' баланс неизвестен — их здесь нет.</p>';
  return h + '</div>';
}
document.addEventListener('click', function(e){ if (e.target.closest('#sOx [data-payall]') && OX){ OX.payAll = true; renderOx(); } });

/* «📤 В тему»: карта продавца и сумма уходят в тему владельца карты в группе Telegram */
document.addEventListener('click', function(e){
  var t = e.target.closest('#sOx [data-paytp]'); if (!t || !OX) return;
  var c = byId(S.cards, t.getAttribute('data-paytp')); if (!c) return;
  if (!t.classList.contains('armed')){ t.classList.add('armed'); t.textContent = 'Точно?'; setTimeout(function(){ t.classList.remove('armed'); t.textContent = '📤 В тему'; }, 3500); return; }
  t.disabled = true; t.textContent = '…';
  var cp = (OX.info && OX.info.cp) || {};
  okxReq('/paytopic', {orderId:OX.id, cardId:c.id, amount:+t.getAttribute('data-amt'), card:cp.card || OX.o.counterCard || '', name:cp.realName || '', bank:cp.bank || ''})
    .then(function(r){ vib(15); toast('📤 Отправил в тему «' + r.topic + '»', 3500); t.textContent = '✓ Отправлено'; })
    .catch(function(err){ toast(err.message, 6000); t.disabled = false; t.textContent = '📤 В тему'; });
});

/* номер карты / IBAN, который клиент прислал в чат: банк и копирование */
var BINS = {}, MFO = {'305299':'ПриватБанк','322001':'Монобанк','334851':'ПУМБ','300465':'Ощадбанк','380805':'Райффайзен','351005':'УкрСиббанк','300528':'ОТП Банк','300346':'Sense Bank','307770':'А-Банк','320478':'Укргазбанк'};
function chatCards(t){
  var out = [], seen = {};
  (String(t).match(/UA\s?\d(?:\s?\d){26}|\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/gi) || []).forEach(function(raw){
    var n = raw.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (seen[n]) return; seen[n] = 1;
    var iban = /^UA/.test(n), bank = iban ? (MFO[n.slice(4, 10)] || '') : (BINS[n.slice(0, 6)] || '');
    if (!iban && BINS[n.slice(0, 6)] === undefined){ BINS[n.slice(0, 6)] = ''; okxReq('/bin?n=' + n.slice(0, 6)).then(function(j){ BINS[n.slice(0, 6)] = j.bank ? bankFromBin(j.bank) : '—'; if (OX){ OX.chatSig = ''; renderOxChat(false); } }).catch(function(){ BINS[n.slice(0, 6)] = '—'; }); }
    var mine = S.cards.filter(function(c){ return String(c.number || '').replace(/\s/g, '').toUpperCase() === n; })[0];
    out.push('<button type="button" class="ccard" data-ccopy="' + esc(n) + '"><b>' + (bank && bank !== '—' ? esc(bank) : iban ? 'IBAN' : '…') + '</b> ' + esc(iban ? n.slice(0, 6) + '…' + n.slice(-4) : n.replace(/(\d{4})(?=\d)/g, '$1 ')) + (mine ? ' · моя карта' : '') + ' <i>📋</i></button>');
  });
  return out.join('');
}
document.addEventListener('click', function(e){
  var c = e.target.closest('#sOx [data-ccopy]'); if (c){ copyText(c.getAttribute('data-ccopy')).then(function(){ vib(12); toast('Скопировано'); }); return; }
  var p = e.target.closest('#sOx [data-prc]'); if (!p || !OX || !OX.payRc) return;
  var x = OX.payRc[+p.getAttribute('data-prc')]; if (!x) return;
  var t = S.set || {}; p.textContent = '…';
  fetch(String(t.okxUrl).replace(/\/+$/, '') + '/tgfile?id=' + encodeURIComponent(x.fileId), {headers:{'x-app-key':t.okxKey}}).then(function(r){ if (!r.ok) throw new Error('не скачался'); return r.blob(); })
    .then(function(b){ p.textContent = 'Открыть'; window.open(URL.createObjectURL(b), '_blank'); }).catch(function(err){ p.textContent = 'Открыть'; toast('Файл: ' + err.message); });
});

/* банк клиента = банк моей карты → она первой (Приват → Приват, Моно → Моно) */
function bnorm(s){
  s = String(s || '').toLowerCase();
  var m = [[/приват|privat/, 'privat'], [/моно|mono|універсал|universal/, 'mono'], [/пумб|pumb|fuib/, 'pumb'], [/ощад|oschad/, 'oschad'], [/а-банк|a-bank|абанк|abank/, 'abank'], [/sense|сенс|альфа/, 'sense'], [/отп|otp/, 'otp'], [/izi|ізі|изи/, 'izi'], [/райф|raif/, 'raif'], [/укрсиб|ukrsib/, 'ukrsib'], [/novapay|новапей|нова пей/, 'novapay'], [/укргаз|ukrgas/, 'ukrgas']];
  for (var k = 0; k < m.length; k++) if (m[k][0].test(s)) return m[k][1];
  return '';
}
function sameBank(list, bank){
  var k = bnorm(bank); if (!k) return list;
  var a = list.filter(function(x){ return bnorm(x.c.bank) === k; }); a.forEach(function(x){ x.same = true; });
  return a.concat(list.filter(function(x){ return bnorm(x.c.bank) !== k; }));
}
