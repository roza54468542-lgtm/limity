package ua.traty.fin;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.Build;
import android.os.Bundle;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** Виджет «Финансы» на рабочем столе: набор блоков, порядок и вид у каждого виджета свои (WidgetActivity) */
public class FinWidget extends AppWidgetProvider {
    static final String REFRESH = "ua.traty.fin.WIDGET_REFRESH";
    static final String[] BLOCKS = {"head", "balance", "days", "recent", "add", "week", "limit", "cats", "who", "compare", "pace", "income", "plans", "crypto", "capital"};
    static final Set<String> DEF = new HashSet<>(Arrays.asList("head", "balance", "days", "recent", "add"));

    /* ---------- настройки ---------- */
    static JSONObject cfg(Context c, int id) {
        JSONObject j; try { j = new JSONObject(Store.p(c).getString("wcfg:" + id, Store.p(c).getString("wcfg:0", "{}"))); } catch (Exception e) { j = new JSONObject(); }
        try {
            JSONArray in = j.optJSONArray("blocks"), out = new JSONArray(); Set<String> known = new HashSet<>(Arrays.asList(BLOCKS)), seen = new HashSet<>();
            if (in != null) for (int i = 0; i < in.length(); i++) { JSONObject b = in.optJSONObject(i); if (b != null && known.contains(b.optString("id")) && seen.add(b.optString("id"))) out.put(b); }
            for (String b : BLOCKS) if (seen.add(b)) out.put(new JSONObject().put("id", b).put("on", in == null && DEF.contains(b)));
            j.put("blocks", out);
            if (!j.has("theme")) j.put("theme", "auto");
            if (!j.has("alpha")) j.put("alpha", 100);
            if (!j.has("rows")) j.put("rows", 3);
        } catch (Exception ignored) {}
        return j;
    }
    static int[] ids(Context c) { return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, FinWidget.class)); }

    /* ---------- события ---------- */
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { renderAll(c); load(c, 25); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { render(c, id); }
    @Override public void onDeleted(Context c, int[] ids) { for (int id : ids) Store.p(c).edit().remove("wcfg:" + id).apply(); }
    @Override public void onReceive(Context c, Intent i) {
        if (REFRESH.equals(i.getAction())) { renderAll(c, "обновляю…"); load(c, 8); } else super.onReceive(c, i);
    }
    private void load(Context c, int maxSec) {
        final PendingResult r = goAsync(); final CountDownLatch l = new CountDownLatch(1); final Context a = c.getApplicationContext();
        new Thread(() -> { refreshNow(a); l.countDown(); }).start();
        new Thread(() -> { try { l.await(maxSec, TimeUnit.SECONDS); } catch (Exception ignored) {} if (r != null) r.finish(); }).start();
    }
    /** взять свежее из базы и перерисовать (в фоновом потоке) */
    static void refreshNow(Context c) {
        try { if (ids(c).length == 0) return; } catch (Exception e) { return; }
        String st = null;
        try { WidgetData.fetch(c); } catch (SecurityException e) { st = "открой «Финансы»"; } catch (Exception e) { st = "нет связи"; }
        renderAll(c, st);
    }
    static void refreshLater(Context c, long ms) { final Context a = c.getApplicationContext(); new Thread(() -> { try { Thread.sleep(ms); } catch (Exception ignored) {} refreshNow(a); }).start(); }
    static void renderAll(Context c) { renderAll(c, null); }
    static void renderAll(Context c, String status) { try { for (int id : ids(c)) render(c, id, status); } catch (Exception ignored) {} }
    static void render(Context c, int id) { render(c, id, null); }
    static void render(Context c, int id, String status) {
        AppWidgetManager m = AppWidgetManager.getInstance(c); Bundle o = m.getAppWidgetOptions(id);
        boolean land = c.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        int w = o.getInt(land ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0), h = o.getInt(land ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        try { m.updateAppWidget(id, views(c, cfg(c, id), WidgetData.load(c), w > 0 ? w : 300, h > 0 ? h : 200, status)); } catch (Exception ignored) {}
    }

    /* ---------- рисование ---------- */
    private static final int INK = 0, MUT = 1, BG = 2;
    private static final int[] LIGHT = {0xFF131925, 0xFF667085, 0xFFFFFFFF}, DARK = {0xFFEDF0F6, 0xFF98A2B3, 0xFF161B26};
    private static final int BLUE = 0xFF2F67F0, PA = 0xFF6A93FF, PN = 0xFFFF7099, PS = 0xFF35C793, RED = 0xFFE5484D, GREEN = 0xFF22A06B;

    private static final class P {
        Context c; JSONObject cfg; String theme; boolean night; RemoteViews root; int left, w;
        void tint(RemoteViews v, int id, String m, int k) {
            if ("auto".equals(theme) && Build.VERSION.SDK_INT >= 31) v.setColorInt(id, m, LIGHT[k], DARK[k]);
            else v.setInt(id, m, ("dark".equals(theme) || ("auto".equals(theme) && night) ? DARK : LIGHT)[k]);
        }
        void txt(RemoteViews v, int id, String s, int k) { v.setTextViewText(id, s); tint(v, id, "setTextColor", k); }
        RemoteViews lay(int l) { return new RemoteViews(c.getPackageName(), l); }
        void add(RemoteViews v, int h) { root.addView(R.id.w_col, v); left -= h; }
    }
    static PendingIntent open(Context c, boolean add) {
        Intent i = new Intent(c, MainActivity.class).setAction(add ? "ua.traty.fin.ADD" : Intent.ACTION_MAIN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, add ? 2 : 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static PendingIntent refresh(Context c) {
        return PendingIntent.getBroadcast(c, 3, new Intent(c, FinWidget.class).setAction(REFRESH).addFlags(Intent.FLAG_RECEIVER_FOREGROUND), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** w, h — размер виджета в dp. Блоки идут по порядку; что не влезло по высоте — пропускается, списки укорачиваются */
    static RemoteViews views(Context c, JSONObject cfg, WidgetData d, int w, int h, String status) {
        P p = new P(); p.c = c; p.cfg = cfg; p.theme = cfg.optString("theme", "auto"); p.w = w - 28; p.left = h - 20;
        p.night = (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        p.root = p.lay(R.layout.w_root);
        p.tint(p.root, R.id.w_bg, "setColorFilter", BG);
        p.root.setInt(R.id.w_bg, "setImageAlpha", Math.max(0, Math.min(255, cfg.optInt("alpha", 100) * 255 / 100)));
        p.root.setOnClickPendingIntent(android.R.id.background, open(c, false));
        p.root.removeAllViews(R.id.w_col);
        if (d == null) { RemoteViews v = p.lay(R.layout.w_msg); p.txt(v, R.id.t1, "Открой «Финансы» и войди — виджет заполнится сам", MUT); p.root.addView(R.id.w_col, v); return p.root; }
        JSONArray bl = cfg.optJSONArray("blocks"); int shown = 0;
        boolean low = h < 84;     // виджет в одну строку: шапка съела бы всё место
        for (int i = 0; bl != null && i < bl.length(); i++) {
            JSONObject b = bl.optJSONObject(i); if (b == null || !b.optBoolean("on")) continue;
            if (low && "head".equals(b.optString("id"))) continue;
            int was = p.left; block(p, b.optString("id"), d, status); if (p.left != was) shown++;
        }
        if (shown == 0) { RemoteViews v = p.lay(R.layout.w_msg); p.txt(v, R.id.t1, "Растяни виджет или включи блоки: Финансы → Настройки → Виджет", MUT); p.root.addView(R.id.w_col, v); }
        return p.root;
    }
    private static void block(P p, String id, WidgetData d, String status) {
        int rows = Math.max(1, p.cfg.optInt("rows", 3));
        switch (id) {
            case "head": {
                if (p.left < 30) return;
                RemoteViews v = p.lay(R.layout.w_head); p.txt(v, R.id.t1, "Финансы", INK);
                p.txt(v, R.id.t2, status != null ? status : d.at > 0 ? new SimpleDateFormat("HH:mm", Locale.US).format(new Date(d.at)) : "", MUT);
                p.tint(v, R.id.b1, "setColorFilter", MUT); v.setInt(R.id.b2, "setColorFilter", BLUE);
                v.setOnClickPendingIntent(R.id.b1, refresh(p.c)); v.setOnClickPendingIntent(R.id.b2, open(p.c, true));
                p.add(v, 30); return;
            }
            case "balance": {
                if (p.left < 54) { if (p.left >= 40) two(p, "Баланс", money(d.balance), "Сегодня", money(d.today), 40); return; }
                RemoteViews v = p.lay(R.layout.w_big); p.txt(v, R.id.t1, "Общий баланс", MUT); p.txt(v, R.id.t2, money(d.balance), INK); p.add(v, 54); return;
            }
            case "days": two(p, "Сегодня", money(d.today), "За месяц", money(d.month), 44); return;
            case "income": two(p, "Заработали за месяц", money(d.income), "Осталось от дохода", money(d.income - d.month), 44); return;
            case "pace": two(p, "В среднем в день", money(d.month / Math.max(1, d.day)), "К концу месяца", "≈ " + money(d.month / Math.max(1, d.day) * d.daysInMonth), 44); return;
            case "crypto": two(p, "Крипта", usdt(d.usdt), d.frozen > 0 ? "Заморожено" : "В гривнах", d.frozen > 0 ? usdt(d.frozen) : d.rate > 0 ? "≈ " + money(Math.round(d.usdt * (double) d.rate / 100)) : "укажи курс", 44); return;
            case "capital": two(p, "Всего с криптой и долгами", money(d.capital), null, null, 44); return;
            case "compare": {
                long df = d.month - d.prevSame;
                two(p, "Прошлый месяц к " + d.day + "-му", money(d.prevSame), df > 0 ? "Сейчас больше на" : "Сейчас меньше на", money(Math.abs(df)), 44); return;
            }
            case "limit": {
                if (p.left < 40) return;
                if (d.budget <= 0) { bar(p, "Лимит на месяц", "не задан", new long[]{0}, new int[]{BLUE}, 1); return; }
                long lf = d.budget - d.month;
                bar(p, "Лимит " + money(d.budget), lf >= 0 ? "осталось " + money(lf) : "перебор " + money(-lf), new long[]{Math.min(d.month, d.budget)}, new int[]{lf < 0 ? RED : lf < d.budget / 5 ? 0xFFF0A020 : BLUE}, d.budget); return;
            }
            case "who": {
                if (p.left < 40) return;
                long a = g(d, "a"), n = g(d, "n"), s = g(d, "s"); String an = d.people.optString("a", "Артём"), nn = d.people.optString("n", "Настя"), sn = d.people.optString("s", "Общие");
                bar(p, an + " " + rnd(a) + " · " + nn + " " + rnd(n) + " · " + sn + " " + rnd(s), "", new long[]{a, n, s}, new int[]{PA, PN, PS}, Math.max(1, a + n + s)); return;
            }
            case "week": {
                if (p.left < 76) return;
                RemoteViews v = p.lay(R.layout.w_chart); long sm = 0; for (long x : d.week) sm += x;
                p.txt(v, R.id.t1, "Траты за 7 дней: " + money(sm), MUT); v.setImageViewBitmap(R.id.img, chart(d.week, p.w)); p.add(v, 76); return;
            }
            case "cats": {
                int n = fit(p, Math.min(rows, d.cats.size())); if (n < 1) return; title(p, "Куда ушло за месяц");
                for (int i = 0; i < n; i++) { Object[] o = d.cats.get(i); long v = (Long) o[2]; row(p, color((String) o[1]), (String) o[0], d.month > 0 ? Math.round(v * 100.0 / d.month) + "%" : "", money(v), INK); }
                return;
            }
            case "recent": {
                int n = fit(p, Math.min(rows, d.recent.size())); if (n < 1) return; title(p, "Последние");
                for (int i = 0; i < n; i++) {
                    WidgetData.Tx t = d.recent.get(i); String[] ci = d.catInfo.get(t.cat);
                    row(p, t.inc ? GREEN : color(ci == null ? "" : ci[1]), !t.note.isEmpty() ? t.note : ci != null ? ci[0] : t.inc ? "Пополнение" : "Трата", d.people.optString(t.who, "") + " · " + dm(t.date), (t.inc ? "+" : "−") + money(t.amount), t.inc ? -1 : INK);
                }
                return;
            }
            case "plans": {
                int n = fit(p, Math.min(rows, d.plans.length())); if (n < 1) return; title(p, "Ближайшие платежи");
                for (int i = 0; i < n; i++) { JSONObject o = d.plans.optJSONObject(i); if (o == null) continue; row(p, color(o.optString("color")), o.optString("name"), dm(o.optString("due")), money(o.optLong("amount")), INK); }
                return;
            }
            case "add": {
                if (p.left < 44) return;
                RemoteViews v = p.lay(R.layout.w_btn); v.setOnClickPendingIntent(R.id.b2, open(p.c, true)); p.add(v, 44);
            }
        }
    }
    private static int fit(P p, int want) { return Math.min(want, (p.left - 20) / 28); }
    private static long g(WidgetData d, String k) { Long v = d.who.get(k); return v == null ? 0 : v; }
    private static void title(P p, String s) { RemoteViews v = p.lay(R.layout.w_title); p.txt(v, R.id.t1, s, MUT); p.add(v, 20); }
    private static void two(P p, String a, String b, String c, String e, int h) {
        if (p.left < h) return;
        RemoteViews v = p.lay(R.layout.w_two); p.txt(v, R.id.t1, a, MUT); p.txt(v, R.id.t2, b, INK); p.txt(v, R.id.t3, c == null ? "" : c, MUT); p.txt(v, R.id.t4, e == null ? "" : e, INK); p.add(v, 44);
    }
    private static void bar(P p, String a, String b, long[] v, int[] cl, long total) {
        RemoteViews r = p.lay(R.layout.w_bar); p.txt(r, R.id.t1, a, MUT); p.txt(r, R.id.t2, b, INK);
        int w = 600, h = 14; Bitmap bm = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); Canvas c = new Canvas(bm); Paint q = new Paint(Paint.ANTI_ALIAS_FLAG);
        android.graphics.Path clip = new android.graphics.Path(); clip.addRoundRect(new RectF(0, 0, w, h), 7, 7, android.graphics.Path.Direction.CW); c.clipPath(clip);
        q.setColor(0x40808A9C); c.drawRect(0, 0, w, h, q);
        float x = 0; for (int i = 0; i < v.length; i++) { float n = x + w * (float) v[i] / Math.max(1, total); q.setColor(cl[i]); c.drawRect(x, 0, n, h, q); x = n; }
        r.setImageViewBitmap(R.id.img, bm); p.add(r, 40);
    }
    /** m: цвет суммы (INK/MUT) или -1 — зелёный */
    private static void row(P p, int cl, String a, String sub, String sum, int m) {
        RemoteViews v = p.lay(R.layout.w_row); v.setInt(R.id.img, "setColorFilter", cl);
        p.txt(v, R.id.t1, a, INK); p.txt(v, R.id.t2, p.w < 200 ? "" : sub, MUT);
        if (m < 0) { v.setTextViewText(R.id.t3, sum); v.setTextColor(R.id.t3, GREEN); } else p.txt(v, R.id.t3, sum, m);
        p.add(v, 28);
    }
    private static Bitmap chart(long[] v, int wdp) {
        int w = Math.max(200, wdp) * 2, h = 100; Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); Canvas c = new Canvas(b); Paint q = new Paint(Paint.ANTI_ALIAS_FLAG);
        long mx = 1; for (long x : v) mx = Math.max(mx, x);
        String[] dn = {"вс", "пн", "вт", "ср", "чт", "пт", "сб"}; float sl = w / 7f; Calendar k = Calendar.getInstance(); k.add(Calendar.DAY_OF_MONTH, -6);
        for (int i = 0; i < 7; i++) {
            float bh = v[i] > 0 ? Math.max(6, 72f * v[i] / mx) : 3, x = sl * i + sl * .22f;
            q.setColor(i == 6 ? BLUE : 0x992F67F0); c.drawRoundRect(new RectF(x, 74 - bh, sl * (i + 1) - sl * .22f, 74), 6, 6, q);
            q.setColor(0xFF8A94A6); q.setTextSize(20); q.setTextAlign(Paint.Align.CENTER); c.drawText(dn[k.get(Calendar.DAY_OF_WEEK) - 1], sl * i + sl / 2, 96, q); k.add(Calendar.DAY_OF_MONTH, 1);
        }
        return b;
    }
    static int color(String s) { try { return Color.parseColor(s); } catch (Exception e) { return 0xFF64748B; } }
    static String dm(String d) { return d != null && d.length() == 10 ? d.substring(8) + "." + d.substring(5, 7) : ""; }
    static String grp(long v) { return String.format(Locale.US, "%,d", v).replace(',', '\u00a0'); }
    static String money(long k) { long a = Math.abs(k); return (k < 0 ? "−" : "") + grp(a / 100) + (a % 100 != 0 && a < 1000000 ? String.format(Locale.US, ",%02d", a % 100) : "") + "\u00a0₴"; }
    static String rnd(long k) { return grp(Math.round(k / 100.0)); }
    static String usdt(long k) { return grp(k / 100) + (k % 100 != 0 ? String.format(Locale.US, ",%02d", Math.abs(k % 100)) : "") + "\u00a0USDT"; }
}
