package ua.traty.fin;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.text.TextUtils;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Покупки из уведомлений банков и Google Pay → трата в «Финансы» от имени того, кто вошёл в приложение.
 *  Уведомления не-банков и всё, что не покупка (переводы, пополнения, коды), не трогаются. */
public class FinListener extends NotificationListenerService {
    private final ExecutorService ex = Executors.newSingleThreadExecutor();
    private final Map<String, Long> seen = new LinkedHashMap<String, Long>() { protected boolean removeEldestEntry(Map.Entry<String, Long> e) { return size() > 300; } };

    @Override public void onListenerConnected() { super.onListenerConnected(); ex.execute(this::flush); }

    @Override public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            if (!Store.signed(this) || !Store.on(this)) return;
            String pkg = sbn.getPackageName();
            if (pkg.equals(getPackageName())) return;
            Notification n = sbn.getNotification();
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            String label = Store.label(this, pkg);
            if (!Store.bankOn(this, pkg, label)) return;
            Bundle x = n.extras;
            String title = s(x.getCharSequence(Notification.EXTRA_TITLE)), text = s(x.getCharSequence(Notification.EXTRA_TEXT)), big = s(x.getCharSequence(Notification.EXTRA_BIG_TEXT));
            if (!TextUtils.isEmpty(big) && big.length() > text.length()) text = big;
            boolean gpay = pkg.equals(Store.GPAY);
            Parse.Buy b = Parse.parse(title, text, gpay);
            if (b == null) return;
            long ts = sbn.getPostTime(), now = System.currentTimeMillis();
            // одно уведомление может прийти несколько раз; Google Pay и банк об одной покупке — тоже: та же сумма за 3 минуты = дубль
            String k1 = pkg + "|" + title + "|" + text, k2 = "amt|" + b.kop;
            synchronized (seen) {
                Long t1 = seen.get(k1), t2 = seen.get(k2);
                if ((t1 != null && now - t1 < 30 * 60000) || (t2 != null && Math.abs(ts - t2) < 3 * 60000)) return;
                seen.put(k1, now); seen.put(k2, ts);
            }
            String cat = Parse.category(b.merchant, Store.p(this).getString("cats", "[]"));
            String date = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(ts));
            String id = "n" + Long.toString(ts, 36) + Long.toString((long) (Math.random() * 1e6), 36);
            JSONObject j = new JSONObject().put("id", id).put("kop", b.kop).put("cat", cat).put("date", date)
                .put("note", TextUtils.isEmpty(b.merchant) ? label : b.merchant).put("ts", ts).put("app", label);
            ex.execute(() -> send(j, true));
        } catch (Exception ignored) {}
    }
    private static String s(CharSequence c) { return c == null ? "" : c.toString().trim(); }

    private boolean send(JSONObject j, boolean log) {
        try {
            Store.putTx(this, j.getString("id"), j.getLong("kop"), j.optString("cat", null), j.getString("date"), j.getString("note"), j.getLong("ts"), j.getString("app"));
            if (log) Store.log(this, new JSONObject(j.toString()).put("res", "✅ записано"));
            return true;
        } catch (SecurityException e) {
            queue(j); if (log) Store.log(this, safe(j).put("res", "⚠️ вход устарел — открой «Финансы», запишу потом"));
        } catch (Exception e) {
            String m = String.valueOf(e.getMessage());
            if (m.contains("ALREADY_EXISTS") || m.contains("409")) return true;
            queue(j); if (log) Store.log(this, safe(j).put("res", "нет связи — запишу позже"));
        }
        return false;
    }
    private static JSONObject safe(JSONObject j) { try { return new JSONObject(j.toString()); } catch (Exception e) { return new JSONObject(); } }
    private synchronized void queue(JSONObject j) {
        try { JSONArray a = new JSONArray(Store.p(this).getString("queue", "[]")); a.put(j); while (a.length() > 100) a.remove(0); Store.p(this).edit().putString("queue", a.toString()).apply(); } catch (Exception ignored) {}
    }
    /** дописать то, что не ушло (нет интернета / вход устарел) */
    void flush() {
        JSONArray a;
        synchronized (this) { try { a = new JSONArray(Store.p(this).getString("queue", "[]")); } catch (Exception e) { return; } if (a.length() == 0) return; Store.p(this).edit().putString("queue", "[]").apply(); }
        for (int i = 0; i < a.length(); i++) {
            JSONObject j = a.optJSONObject(i); if (j == null) continue;
            if (send(j, false)) Store.logMark(this, j.optString("id"), "✅ записано (позже)");
        }
    }
    static void flushNow(android.content.Context c) {
        new Thread(() -> {
            try {
                JSONArray a = new JSONArray(Store.p(c).getString("queue", "[]")); if (a.length() == 0) return;
                Store.p(c).edit().putString("queue", "[]").apply();
                JSONArray left = new JSONArray();
                for (int i = 0; i < a.length(); i++) {
                    JSONObject j = a.getJSONObject(i);
                    try { Store.putTx(c, j.getString("id"), j.getLong("kop"), j.optString("cat", null), j.getString("date"), j.getString("note"), j.getLong("ts"), j.getString("app")); Store.logMark(c, j.optString("id"), "✅ записано (позже)"); }
                    catch (Exception e) { if (!String.valueOf(e.getMessage()).contains("ALREADY_EXISTS")) left.put(j); }
                }
                if (left.length() > 0) { JSONArray cur = new JSONArray(Store.p(c).getString("queue", "[]")); for (int i = 0; i < left.length(); i++) cur.put(left.get(i)); Store.p(c).edit().putString("queue", cur.toString()).apply(); }
            } catch (Exception ignored) {}
        }).start();
    }
}
