package ua.p2p.app;

import android.app.Notification;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.text.TextUtils;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Set;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/** Читает уведомления включённых банков и шлёт в бот только те, где есть сумма в гривнах.
 *  Остальные уведомления телефона никуда не уходят. Сервер сам решает: покупка → прогрев, перевод — ждёт ордер. */
public class BankListener extends NotificationListenerService {
    private static final Pattern MONEY = Pattern.compile("(?iu)\\d[\\d\\s\\u00a0.,]*\\s?(₴|грн|uah|hrn)|(₴|uah)\\s?\\d");
    /** SMS-приложения: многие банки (ОТП, Укрсиб, Ощад) шлют операции СМС-ками — берём только СМС от банков */
    static final Set<String> SMS = new HashSet<>(Arrays.asList("com.google.android.apps.messaging", "com.samsung.android.messaging", "com.android.mms", "com.android.messaging", "com.motorola.messaging", "com.miui.mms", "com.oneplus.mms", "com.huawei.message", "com.coloros.mms"));
    private final ExecutorService ex = Executors.newSingleThreadExecutor();
    private final Map<String, Long> seen = new LinkedHashMap<String, Long>() { protected boolean removeEldestEntry(Map.Entry<String, Long> e) { return size() > 200; } };
    private BroadcastReceiver bat;
    private int lastLvl = -1; private boolean lastChg; private long lastBatAt;

    // пока слушатель жив — обновляем виджет каждые 3 минуты
    private final android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable tick = new Runnable() { public void run() { P2PWidget.refresh(BankListener.this); h.postDelayed(this, 3 * 60000); } };
    // уведомления P2P (ордера и прочее) — каждые 30 секунд, пока слушатель жив
    private final Runnable evTick = new Runnable() { public void run() { Events.poll(BankListener.this); h.postDelayed(this, 30000); } };
    @Override public void onListenerConnected() {
        super.onListenerConnected();
        h.removeCallbacks(tick); h.postDelayed(tick, 5000);
        h.removeCallbacks(evTick); h.postDelayed(evTick, 8000);
        if (bat == null) {
            bat = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { battery(i); } };
            Intent i = registerReceiver(bat, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (i != null) battery(i);
        }
        ex.execute(this::flush);
    }
    @Override public void onListenerDisconnected() {
        h.removeCallbacks(tick); h.removeCallbacks(evTick);
        if (bat != null) { try { unregisterReceiver(bat); } catch (Exception ignored) {} bat = null; }
        super.onListenerDisconnected();
    }

    @Override public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            if (!Store.paired(this)) return;
            String pkg = sbn.getPackageName();
            if (pkg.equals(getPackageName())) return;
            Notification n = sbn.getNotification();
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            Bundle x = n.extras;
            String title = str(x.getCharSequence(Notification.EXTRA_TITLE));
            String text = str(x.getCharSequence(Notification.EXTRA_TEXT));
            String big = str(x.getCharSequence(Notification.EXTRA_BIG_TEXT));
            String sub = str(x.getCharSequence(Notification.EXTRA_SUB_TEXT));
            CharSequence[] lines = x.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
            if (lines != null && lines.length > 0 && TextUtils.isEmpty(big)) { StringBuilder sb = new StringBuilder(); for (CharSequence l : lines) sb.append(l).append('\n'); big = sb.toString().trim(); }
            String all = title + " " + text + " " + big + " " + sub;
            String label = Store.label(this, pkg);
            String key = pkg + "@" + sbn.getUser().hashCode();   // клон банка (второе приложение) — другой пользователь
            if (SMS.contains(pkg)) {   // СМС: отправитель — банк?
                if (!Store.smsOn(this) || !Store.BANK.matcher(title).find()) return;
                label = title; key = "sms:" + title;
            } else if (!Store.bankOn(this, pkg, label)) return;
            if (!key.endsWith("@0")) Store.seen(this, key, label);
            final String owner = Store.owner(this, key);
            if (!MONEY.matcher(all).find()) { Store.log(this, label, title + " " + text, "без суммы — пропущено"); return; }
            // одно и то же уведомление Android может показать несколько раз (обновление) — шлём один раз за 15 минут
            String dkey = pkg + "|" + title + "|" + (TextUtils.isEmpty(big) ? text : big);
            long now = System.currentTimeMillis();
            synchronized (seen) { Long t = seen.get(dkey); if (t != null && now - t < 15 * 60000) return; seen.put(dkey, now); }
            JSONObject j = new JSONObject().put("app", pkg).put("label", label).put("title", title).put("text", text)
                .put("bigtext", big.equals(text) ? "" : big).put("sub", sub).put("ts", sbn.getPostTime()).put("owner", owner);
            ex.execute(() -> send(j, true));
        } catch (Exception ignored) {}
    }

    private static String str(CharSequence c) { return c == null ? "" : c.toString().trim(); }

    private void send(JSONObject j, boolean queueOnFail) {
        String what = (j.optString("owner").isEmpty() || j.optString("owner").equals(Store.who(this)) ? "" : "[" + j.optString("owner") + "] ") + j.optString("label") + ": " + j.optString("title") + " " + j.optString("text");
        try {
            String r = Store.post(Store.url(this) + "/hook", j.toString(), Store.token(this));
            JSONObject o = new JSONObject(r);
            String res = !o.optBoolean("ok", true) ? "ошибка: " + o.optString("error") : o.optBoolean("duplicate") ? "дубль" : o.has("skipped") ? "пропущено: " + o.optString("skipped")
                : o.optBoolean("pending") ? "ждёт 10 мин (вдруг это перевод по ордеру): " + o.optString("card") : o.optBoolean("matched") ? "✅ прогрев: " + o.optString("card") : "отправлено";
            if (!"battery".equals(j.optString("type"))) Store.log(this, j.optString("label"), what, res);
            flush();
        } catch (SecurityException e) {
            Store.log(this, j.optString("label"), what, "телефон отключён на сервере — подключи заново");
        } catch (Exception e) {
            if (queueOnFail && !"battery".equals(j.optString("type"))) { queue(j); Store.log(this, j.optString("label"), what, "нет связи — отправлю позже"); }
        }
    }
    // очередь на случай без интернета
    private synchronized void queue(JSONObject j) {
        try { JSONArray a = new JSONArray(Store.p(this).getString("queue", "[]")); a.put(j); while (a.length() > 50) a.remove(0); Store.p(this).edit().putString("queue", a.toString()).apply(); } catch (Exception ignored) {}
    }
    private void flush() {
        JSONArray a;
        synchronized (this) { try { a = new JSONArray(Store.p(this).getString("queue", "[]")); } catch (Exception e) { return; } if (a.length() == 0) return; Store.p(this).edit().putString("queue", "[]").apply(); }
        for (int i = 0; i < a.length(); i++) {
            JSONObject j = a.optJSONObject(i); if (j == null) continue;
            if (System.currentTimeMillis() - j.optLong("ts") > 2 * 86400000L) continue;
            try { Store.post(Store.url(this) + "/hook", j.toString(), Store.token(this)); } catch (SecurityException e) { return; } catch (Exception e) { queue(j); }
        }
    }

    // заряд: бот предупредит, если телефон с банками садится (≤20%)
    private void battery(Intent i) {
        if (!Store.paired(this)) return;
        int lvl = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), sc = i.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
        if (lvl < 0 || sc <= 0) return;
        int pct = Math.round(lvl * 100f / sc);
        int st = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
        boolean chg = st == BatteryManager.BATTERY_STATUS_CHARGING || st == BatteryManager.BATTERY_STATUS_FULL;
        long now = System.currentTimeMillis();
        boolean important = chg != lastChg || (pct <= 20 && lastLvl > 20) || Math.abs(pct - lastLvl) >= 10;
        if (!important && now - lastBatAt < 30 * 60000) return;
        lastLvl = pct; lastChg = chg; lastBatAt = now;
        try {
            JSONObject j = new JSONObject().put("type", "battery").put("level", pct).put("charging", chg ? "1" : "0").put("name", Store.who(this));
            ex.execute(() -> send(j, false));
        } catch (Exception ignored) {}
    }
}
