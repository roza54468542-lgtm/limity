package ua.p2p.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Маленькие виджеты 2×1: профит за сегодня, баланс USDT, ордера, онлайн (кнопка). Данные — те же, что у большого виджета. */
public abstract class WSmall extends AppWidgetProvider {
    abstract String kind();
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { drawAll(c); P2PWidget.refresh(c); }
    @Override public void onEnabled(Context c) { P2PWidget.refresh(c); }
    @Override public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        if (P2PWidget.TOGGLE.equals(i.getAction())) { Intent t = new Intent(c, P2PWidget.class).setAction(P2PWidget.TOGGLE); c.sendBroadcast(t); }
    }

    static final Class<?>[] ALL = {WProfit.class, WBalance.class, WOrders.class, WOnline.class};
    static boolean any(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Class<?> k : ALL) { int[] ids = m.getAppWidgetIds(new ComponentName(c, k)); if (ids != null && ids.length > 0) return true; }
        return false;
    }
    static String money(long uah, boolean sign) { String s = String.format(Locale.US, "%,d", Math.abs(uah)).replace(',', ' ') + " ₴"; return sign ? (uah > 0 ? "+" : uah < 0 ? "−" : "") + s : s; }
    static String usdt(double v) { return String.format(Locale.US, v >= 1000 ? "%,.0f" : "%,.2f", v).replace(',', ' '); }

    static void drawAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        JSONObject d = P2PWidget.cached(c);
        long at = d.optLong("at");
        String time = at > 0 ? new SimpleDateFormat("HH:mm", Locale.US).format(new Date(at)) : "";
        boolean paired = Store.paired(c), off = d.optBoolean("offline");
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent open = PendingIntent.getActivity(c, 11, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), fl);
        PendingIntent tog = PendingIntent.getBroadcast(c, 12, new Intent(c, P2PWidget.class).setAction(P2PWidget.TOGGLE), fl);
        for (Class<?> k : ALL) {
            int[] ids = m.getAppWidgetIds(new ComponentName(c, k));
            if (ids == null || ids.length == 0) continue;
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.wsmall);
            String lbl, val, sub; int col = Color.parseColor("#EEF1F5");
            JSONObject day = d.optJSONObject("day");
            if (!paired) { lbl = "P2P"; val = "—"; sub = "подключи телефон в P2P"; }
            else if (k == WProfit.class) {
                lbl = "ПРОФИТ СЕГОДНЯ";
                if (day == null || day.isNull("profit") || !day.has("profit")) { val = "0 ₴"; sub = day != null && day.optInt("deals") > 0 ? day.optInt("deals") + " сдел. · нет пары купил/продал" : "сделок пока нет"; }
                else { long p = day.optLong("profit"); val = money(p, true); col = Color.parseColor(p > 0 ? "#2FBF71" : p < 0 ? "#EF4B4B" : "#EEF1F5"); sub = day.optInt("deals") + " сдел." + (day.optInt("forks") > 0 ? " · 🍴 " + day.optInt("forks") : "") + " · " + time; }
            } else if (k == WBalance.class) {
                lbl = "USDT";
                double o = d.isNull("okx") ? 0 : d.optDouble("okx", 0), b = d.isNull("bybit") ? 0 : d.optDouble("bybit", 0);
                val = usdt(o + b);
                sub = (d.isNull("okx") ? "" : "OKX " + usdt(o)) + (d.isNull("bybit") ? "" : " · Bybit " + usdt(b));
            } else if (k == WOrders.class) {
                int n = d.optInt("openN"); JSONArray a = d.optJSONArray("open");
                lbl = "ОРДЕРА"; val = n == 0 ? "нет" : String.valueOf(n);
                JSONObject f = a != null && a.length() > 0 ? a.optJSONObject(0) : null;
                sub = f == null ? "открытых нет · " + time : ("buy".equals(f.optString("side")) ? "🛒 " : "💰 ") + money(f.optLong("fiat") / 100, false) + " — " + f.optString("todo");
                if (n > 0) col = Color.parseColor("#F0B429");
            } else {
                lbl = "ОНЛАЙН";
                String busy = Store.p(c).getString("w_busy", "");
                val = !busy.isEmpty() ? "…" : off ? "⚪ Нет" : "🟢 Да";
                sub = !busy.isEmpty() ? busy : off ? "нажми — выйти в онлайн" : "нажми — выйти из онлайна";
            }
            v.setTextViewText(R.id.slbl, lbl); v.setTextViewText(R.id.sval, val); v.setTextColor(R.id.sval, col); v.setTextViewText(R.id.ssub, sub);
            v.setOnClickPendingIntent(R.id.sroot, k == WOnline.class && paired ? tog : open);
            m.updateAppWidget(ids, v);
        }
    }
}
