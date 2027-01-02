package ua.p2p.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import org.json.JSONArray;
import org.json.JSONObject;

/** Уведомления P2P на телефоне владельца: то же, что бот пишет в Telegram.
 *  Новые ордера и «оплати» — канал «Ордера» (со звуком, поверх экрана), остальное — «P2P» (тихо). */
public class Events {
    static final String CH_ORD = "orders", CH_INFO = "p2p_info";
    static volatile boolean busy = false;

    static boolean on(Context c) { return Store.p(c).getBoolean("ev_on", true); }

    static void poll(Context c) {
        if (busy || !on(c) || !Store.paired(c)) return;
        busy = true;
        new Thread(() -> {
            try {
                long since = Store.p(c).getLong("ev_since", 0);
                if (since == 0) since = System.currentTimeMillis() - 60000;   // первый запуск — без старых
                JSONObject j = new JSONObject(Store.post(Store.url(c) + "/dev/events?since=" + since, "{}", Store.token(c)));
                if (!j.optBoolean("ok")) return;
                JSONArray ev = j.optJSONArray("ev");
                long max = since;
                for (int i = 0; ev != null && i < ev.length(); i++) {
                    JSONObject e = ev.optJSONObject(i); if (e == null) continue;
                    long at = e.optLong("at"); if (at <= since) continue;
                    max = Math.max(max, at);
                    show(c, e.optString("t"), "order".equals(e.optString("k")), (int) (at % 100000));
                }
                Store.p(c).edit().putLong("ev_since", max).apply();
            } catch (SecurityException e) {
                Store.p(c).edit().putBoolean("ev_on", false).apply();   // не телефон владельца — больше не спрашиваем
            } catch (Exception ignored) {
            } finally { busy = false; }
        }).start();
    }

    static void channels(NotificationManager nm) {
        if (nm.getNotificationChannel(CH_ORD) == null) {
            NotificationChannel ch = new NotificationChannel(CH_ORD, "Ордера (новые и оплата)", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
            ch.enableVibration(true); ch.setVibrationPattern(new long[]{0, 250, 120, 250});
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(CH_INFO) == null) {
            NotificationChannel ch = new NotificationChannel(CH_INFO, "P2P: остальное", NotificationManager.IMPORTANCE_LOW);
            nm.createNotificationChannel(ch);
        }
    }

    static void show(Context c, String text, boolean order, int id) {
        if (text == null || text.isEmpty()) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        channels(nm);
        int nl = text.indexOf('\n');
        String title = nl > 0 ? text.substring(0, nl) : text, body = nl > 0 ? text.substring(nl + 1).trim() : "";
        PendingIntent open = PendingIntent.getActivity(c, 7, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(c, order ? CH_ORD : CH_INFO).setSmallIcon(R.drawable.ic_band)
            .setContentTitle(title).setContentText(body).setStyle(new Notification.BigTextStyle().bigText(body.isEmpty() ? title : body))
            .setContentIntent(open).setAutoCancel(true).setGroup(order ? "p2p_ord" : "p2p_info");
        if (order) b.setCategory(Notification.CATEGORY_MESSAGE).setTimeoutAfter(40 * 60000L);
        nm.notify(1000 + id, b.build());
    }
}
