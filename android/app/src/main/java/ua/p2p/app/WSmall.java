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

    static final Class<?>[] ALL = {WProfit.class, WBalance.class, WOrders.class, WOnline.class, WBattery.class};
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
            if (k == WBattery.class) { drawBattery(c, m, ids, d, open); continue; }
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.wsmall);
            String lbl, val, sub; int col = Color.parseColor("#FFFFFF");
            JSONObject day = d.optJSONObject("day");
            if (!paired) { lbl = "P2P"; val = "—"; sub = "подключи телефон в P2P"; }
            else if (k == WProfit.class) {
                lbl = "ПРОФИТ СЕГОДНЯ";
                if (day == null || day.isNull("profit") || !day.has("profit")) { val = "0 ₴"; sub = day != null && day.optInt("deals") > 0 ? day.optInt("deals") + " сдел." : "сделок нет"; }
                else { long p = day.optLong("profit"); val = money(p, true); col = Color.parseColor(p > 0 ? "#3DDC84" : p < 0 ? "#FF6B6B" : "#FFFFFF"); sub = day.optInt("deals") + " сдел." + (day.optInt("forks") > 0 ? " · 🍴" + day.optInt("forks") : ""); }
            } else if (k == WBalance.class) {
                lbl = "USDT";
                double o = d.isNull("okx") ? 0 : d.optDouble("okx", 0), b = d.isNull("bybit") ? 0 : d.optDouble("bybit", 0);
                val = usdt(o + b);
                sub = (d.isNull("okx") ? "" : "OKX " + usdt(o)) + (d.isNull("bybit") ? "" : " · Bybit " + usdt(b));
            } else if (k == WOrders.class) {
                int n = d.optInt("openN"); JSONArray a = d.optJSONArray("open");
                lbl = "ОРДЕРА"; val = n == 0 ? "нет" : String.valueOf(n);
                JSONObject f = a != null && a.length() > 0 ? a.optJSONObject(0) : null;
                sub = f == null ? "" : ("buy".equals(f.optString("side")) ? "🛒 " : "💰 ") + money(f.optLong("fiat") / 100, false) + " — " + f.optString("todo");
                if (n > 0) col = Color.parseColor("#F0B429");
            } else if (k == WBattery.class) {
                lbl = "ЗАРЯД ТЕЛЕФОНОВ";
                JSONArray ph = d.optJSONArray("phones");
                if (ph == null || ph.length() == 0) { val = "—"; sub = "нет данных"; }
                else {
                    JSONObject lo = ph.optJSONObject(0);   // самый разряженный — крупно
                    int lv = lo.optInt("level"); boolean ch = lo.optBoolean("charging");
                    val = (ch ? "⚡" : "") + lv + "%";
                    col = Color.parseColor(lv <= 20 && !ch ? "#FF6B6B" : lv <= 40 && !ch ? "#F0B429" : "#3DDC84");
                    StringBuilder sb = new StringBuilder(lo.optString("name"));
                    for (int i = 1; i < ph.length() && i < 4; i++) { JSONObject x = ph.optJSONObject(i); sb.append(" · ").append(x.optString("name")).append(" ").append(x.optBoolean("charging") ? "⚡" : "").append(x.optInt("level")).append("%"); }
                    sub = sb.toString();
                }
            } else {
                lbl = "ОНЛАЙН";
                String busy = Store.p(c).getString("w_busy", "");
                val = !busy.isEmpty() ? "…" : off ? "⚪ Нет" : "🟢 Да";
                sub = !busy.isEmpty() ? busy : off ? "нажми — в онлайн" : "нажми — выйти";
            }
            v.setTextViewText(R.id.slbl, lbl); v.setTextViewText(R.id.sval, val); v.setTextColor(R.id.sval, col); v.setTextViewText(R.id.ssub, sub);
            v.setOnClickPendingIntent(R.id.sroot, k == WOnline.class && paired ? tog : open);
            m.updateAppWidget(ids, v);
        }
    }

    private static final int[] BR = {R.id.br0, R.id.br1, R.id.br2, R.id.br3, R.id.br4, R.id.br5, R.id.br6, R.id.br7}, BN = {R.id.bn0, R.id.bn1, R.id.bn2, R.id.bn3, R.id.bn4, R.id.bn5, R.id.bn6, R.id.bn7}, BV = {R.id.bv0, R.id.bv1, R.id.bv2, R.id.bv3, R.id.bv4, R.id.bv5, R.id.bv6, R.id.bv7};
    /** «Артём 10% / Олег 15% / Настя 20%» — каждый телефон своей строкой, самый разряженный сверху */
    static void drawBattery(Context c, AppWidgetManager m, int[] ids, JSONObject d, PendingIntent open) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.wbat);
        JSONArray ph = d.optJSONArray("phones");
        int n = ph == null ? 0 : Math.min(ph.length(), BR.length);
        for (int i = 0; i < BR.length; i++) {
            if (i >= n) { v.setViewVisibility(BR[i], android.view.View.GONE); continue; }
            JSONObject x = ph.optJSONObject(i);
            int lv = x.optInt("level"); boolean ch = x.optBoolean("charging");
            boolean stale = System.currentTimeMillis() - x.optLong("at") > 40 * 60000L;
            v.setViewVisibility(BR[i], android.view.View.VISIBLE);
            v.setTextViewText(BN[i], x.optString("name"));
            v.setTextViewText(BV[i], (ch ? "⚡" : "") + lv + "%");
            v.setTextColor(BV[i], Color.parseColor(stale ? "#8B93A1" : lv <= 20 && !ch ? "#FF6B6B" : lv <= 40 && !ch ? "#F0B429" : "#3DDC84"));
        }
        int more = ph == null ? 0 : ph.length() - n;
        v.setViewVisibility(R.id.bmore, more > 0 ? android.view.View.VISIBLE : android.view.View.GONE);
        v.setTextViewText(R.id.bmore, "ещё " + more + " — растяни виджет или открой P2P");
        v.setViewVisibility(R.id.bempty, n == 0 ? android.view.View.VISIBLE : android.view.View.GONE);
        v.setTextViewText(R.id.bempty, Store.paired(c) ? "Телефоны ещё не прислали заряд" : "Подключи телефон в P2P");
        v.setOnClickPendingIntent(R.id.broot, PendingIntent.getBroadcast(c, 13, new Intent(c, P2PWidget.class).setAction(P2PWidget.REFRESH), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        m.updateAppWidget(ids, v);
    }
}
