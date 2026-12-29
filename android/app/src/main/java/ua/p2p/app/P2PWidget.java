package ua.p2p.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Виджет P2P на главном экране: баланс и онлайн, открытые ордера, итог дня + кнопка «В онлайн / Выйти». */
public class P2PWidget extends AppWidgetProvider {
    static final String TOGGLE = "ua.p2p.app.WIDGET_TOGGLE", REFRESH = "ua.p2p.app.WIDGET_REFRESH";

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { draw(c); refresh(c); }
    @Override public void onEnabled(Context c) { refresh(c); }

    @Override public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        String a = i.getAction();
        if (REFRESH.equals(a)) refresh(c);
        else if (TOGGLE.equals(a)) {
            final PendingResult pr = goAsync();
            boolean off = cached(c).optBoolean("offline");
            Store.p(c).edit().putString("w_busy", off ? "Включаю онлайн…" : "Выхожу из онлайна…").apply(); draw(c);
            new Thread(() -> {
                try { Store.post(Store.url(c) + "/dev/online", new JSONObject().put("on", off).toString(), Store.token(c)); } catch (Exception ignored) {}
                Store.p(c).edit().remove("w_busy").apply();
                load(c); pr.finish();
            }).start();
        }
    }

    static boolean big(Context c) { int[] ids = AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, P2PWidget.class)); return ids != null && ids.length > 0; }
    static boolean has(Context c) { return big(c) || WSmall.any(c); }
    static JSONObject cached(Context c) { try { return new JSONObject(Store.p(c).getString("w_data", "{}")); } catch (Exception e) { return new JSONObject(); } }

    /** загрузить свежие данные с сервера и перерисовать (в фоне) */
    static void refresh(Context c) { if (!has(c) && !Band.on(c)) return; new Thread(() -> load(c)).start(); }
    private static void load(Context c) {
        try {
            if (Store.paired(c)) {
                String r = Store.post(Store.url(c) + "/dev/widget", "{}", Store.token(c));
                JSONObject j = new JSONObject(r);
                if (j.optBoolean("ok")) { Store.p(c).edit().putString("w_data", r).remove("w_err").apply(); Band.check(c, j); }
                else Store.p(c).edit().putString("w_err", j.optString("error", "ошибка")).apply();
            }
        } catch (SecurityException e) { Store.p(c).edit().putString("w_err", "нет доступа — подключи этот телефон в P2P").apply(); }
        catch (Exception e) { Store.p(c).edit().putString("w_err", "нет связи").apply(); }
        draw(c);
    }

    static String money(long kop) { return String.format(Locale.US, "%,d", Math.round(kop / 100.0)).replace(',', ' ') + " ₴"; }
    static String num(double v) { return (v == Math.floor(v) ? String.format(Locale.US, "%,.0f", v) : String.format(Locale.US, "%,.2f", v)).replace(',', ' '); }

    static void draw(Context c) {
        WSmall.drawAll(c);
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, P2PWidget.class));
        if (ids == null || ids.length == 0) return;
        JSONObject d = cached(c);
        boolean wb = Store.p(c).getBoolean("w_bal", true), wo = Store.p(c).getBoolean("w_ord", true), wd = Store.p(c).getBoolean("w_day", true);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        boolean off = d.optBoolean("offline");
        String busy = Store.p(c).getString("w_busy", "");
        if (!Store.paired(c)) {
            v.setTextViewText(R.id.st, "P2P");
            v.setTextViewText(R.id.bal, "Подключи этот телефон: P2P → Ещё → Телефоны с банками");
            v.setViewVisibility(R.id.ord, View.GONE); v.setViewVisibility(R.id.day, View.GONE); v.setViewVisibility(R.id.btn, View.GONE);
        } else {
            // статус: онлайн по биржам
            StringBuilder st = new StringBuilder(off ? "⚪ Не в онлайне" : "🟢 В онлайне");
            if (!off) {
                if (d.has("okxOn") && !d.isNull("okxOn") && !d.optBoolean("okxOn")) st.append(" · OKX офлайн");
                if (d.has("bybitOn") && !d.isNull("bybitOn") && !d.optBoolean("bybitOn")) st.append(" · Bybit офлайн");
            }
            v.setTextViewText(R.id.st, busy.isEmpty() ? st.toString() : busy);
            v.setViewVisibility(R.id.btn, View.VISIBLE);
            v.setTextViewText(R.id.btn, off ? "▶️ В онлайн" : "⛔ Выйти");
            // баланс
            if (wb) {
                String b = "";
                if (!d.isNull("okx") && d.has("okx")) b += "OKX " + num(d.optDouble("okx")) + " USDT";
                if (!d.isNull("bybit") && d.has("bybit")) b += (b.isEmpty() ? "" : "   ") + "Bybit " + num(d.optDouble("bybit"));
                v.setTextViewText(R.id.bal, b.isEmpty() ? "Баланс: —" : b);
                v.setViewVisibility(R.id.bal, View.VISIBLE);
            } else v.setViewVisibility(R.id.bal, View.GONE);
            // ордера
            if (wo) {
                JSONArray o = d.optJSONArray("open"); int n = d.optInt("openN");
                StringBuilder t = new StringBuilder(n == 0 ? "Открытых ордеров нет" : "Ордера: " + n);
                for (int i = 0; o != null && i < o.length() && i < 3; i++) {
                    JSONObject x = o.optJSONObject(i);
                    t.append("\n").append("buy".equals(x.optString("side")) ? "🛒 Покупка " : "💰 Продажа ").append(money(x.optLong("fiat")))
                     .append("bybit".equals(x.optString("ex")) ? " · Bybit" : "").append(" — ").append(x.optString("todo"));
                }
                v.setTextViewText(R.id.ord, t.toString()); v.setViewVisibility(R.id.ord, View.VISIBLE);
            } else v.setViewVisibility(R.id.ord, View.GONE);
            // итог дня
            if (wd) {
                JSONObject y = d.optJSONObject("day");
                String t = y == null ? "Сегодня: —" : "Сегодня: " + y.optInt("deals") + " сдел. · оборот " + money(y.optLong("turnover") * 100)
                    + (y.isNull("profit") || !y.has("profit") ? "" : "\nПрофит ≈ " + money(y.optLong("profit") * 100)) + (y.optInt("forks") > 0 ? " · 🍴 " + y.optInt("forks") : "");
                v.setTextViewText(R.id.day, t); v.setViewVisibility(R.id.day, View.VISIBLE);
            } else v.setViewVisibility(R.id.day, View.GONE);
        }
        String err = Store.p(c).getString("w_err", "");
        long at = d.optLong("at");
        v.setTextViewText(R.id.upd, (at > 0 ? "обновлено " + new SimpleDateFormat("HH:mm", Locale.US).format(new Date(at)) : "") + (err.isEmpty() ? "" : " · " + err) + " · нажми, чтобы открыть");
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 1, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), fl));
        v.setOnClickPendingIntent(R.id.btn, PendingIntent.getBroadcast(c, 2, new Intent(c, P2PWidget.class).setAction(TOGGLE), fl));
        v.setOnClickPendingIntent(R.id.upd, PendingIntent.getBroadcast(c, 3, new Intent(c, P2PWidget.class).setAction(REFRESH), fl));
        m.updateAppWidget(ids, v);
    }
}
