package ua.p2p.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;

/** Уведомления для браслета: Mi Fitness пересылает их на Xiaomi Band.
 *  Раз в час (8:00–23:59) — профит и заряд телефонов; сразу — если телефон сел до 20%. На телефоне без звука. */
public class Band {
    static final String CH = "band";
    static boolean on(Context c) { return Store.p(c).getBoolean("band_on", true); }

    static void check(Context c, JSONObject d) {
        try {
            if (!on(c) || d == null || !d.optBoolean("ok")) return;
            long now = System.currentTimeMillis();
            JSONArray ph = d.optJSONArray("phones");
            StringBuilder bat = new StringBuilder(), low = new StringBuilder();
            java.util.Set<String> lowNow = new java.util.HashSet<>();
            for (int i = 0; ph != null && i < ph.length(); i++) {
                JSONObject x = ph.optJSONObject(i); if (x == null) continue;
                String n = x.optString("name"); int lv = x.optInt("level"); boolean ch = x.optBoolean("charging");
                boolean fresh = now - x.optLong("at") < 40 * 60000L;
                if (bat.length() > 0) bat.append(" · ");
                bat.append(n).append(' ').append(ch ? "⚡" : "").append(lv).append('%');
                if (fresh && !ch && lv <= 20) { lowNow.add(n); if (!Store.p(c).getBoolean("band_low_" + n, false)) { if (low.length() > 0) low.append(", "); low.append(n).append(' ').append(lv).append('%'); } }
                if (ch || lv > 30) Store.p(c).edit().remove("band_low_" + n).apply();
            }
            for (String n : lowNow) Store.p(c).edit().putBoolean("band_low_" + n, true).apply();
            JSONObject day = d.optJSONObject("day");
            String prof = day == null || day.isNull("profit") ? "—" : WSmall.money(day.optLong("profit"), true);
            String text = bat.length() > 0 ? "🔋 " + bat : "🔋 заряд пока не пришёл";
            if (low.length() > 0) { post(c, 2, "🪫 Сел телефон: " + low, "Поставь на зарядку · " + text); return; }
            int hr = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
            long last = Store.p(c).getLong("band_last", 0);
            if (hr >= 8 && now - last >= 59 * 60000L) {
                Store.p(c).edit().putLong("band_last", now).apply();
                post(c, 1, "💰 Профит " + prof + (day != null && day.optInt("deals") > 0 ? " · " + day.optInt("deals") + " сд." : ""), text);
            }
        } catch (Exception ignored) {}
    }

    static void post(Context c, int id, String title, String text) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "Для браслета (профит и заряд)", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setSound(null, null); ch.enableVibration(false); ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_band).setContentTitle(title).setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text)).setContentIntent(open).setAutoCancel(true)
            .setTimeoutAfter(65 * 60000L).build();
        nm.notify(id, n);
    }
}
