package ua.traty.fin;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Цифры для виджета. Приложение («Финансы» в WebView) отдаёт основу: сумму всех операций до месяца from, категории, платежи, капитал.
 *  Операции начиная с from виджет сам берёт из базы — так видно и траты второго человека, даже если приложение закрыто. */
final class WidgetData {
    static final class Tx { String id, date, who, cat, note, app; long amount, ts; boolean inc, notif, bank; }

    long balance, today, month, prevSame, income, budget, rate;
    long usdt, frozen, capital;
    final long[] week = new long[7];
    final Map<String, Long> who = new HashMap<>();
    final List<Object[]> cats = new ArrayList<>();      // {название, цвет, сумма}
    final List<Tx> recent = new ArrayList<>();
    JSONArray plans = new JSONArray();
    final Map<String, String[]> catInfo = new HashMap<>();
    JSONObject people = new JSONObject();
    int day, daysInMonth;
    long at;

    static String d(Calendar c) { return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH)); }

    static WidgetData load(Context c) {
        SharedPreferences s = Store.p(c);
        if (!Store.signed(c) || s.getString("wbase", "").isEmpty()) return null;
        try {
            WidgetData w = build(new JSONObject(s.getString("wbase", "{}")), new JSONArray(s.getString("wtx", "[]")), new JSONObject(s.getString("wset", "{}")), Calendar.getInstance());
            w.at = s.getLong("wat", 0);
            return w;
        } catch (Exception e) { return null; }
    }

    static WidgetData build(JSONObject base, JSONArray arr, JSONObject set, Calendar now) throws Exception {
        WidgetData w = new WidgetData();
        String from = base.optString("from"), td = d(now), mon = td.substring(0, 7);
        w.day = now.get(Calendar.DAY_OF_MONTH); w.daysInMonth = now.getActualMaximum(Calendar.DAY_OF_MONTH);
        w.budget = set.has("budget") ? set.optLong("budget") : base.optLong("budget");
        w.rate = set.has("usdtRate") ? set.optLong("usdtRate") : base.optLong("rate");
        w.people = base.optJSONObject("people") == null ? new JSONObject() : base.getJSONObject("people");
        JSONArray cs = base.optJSONArray("cats");
        if (cs != null) for (int i = 0; i < cs.length(); i++) { JSONObject o = cs.getJSONObject(i); w.catInfo.put(o.optString("id"), new String[]{o.optString("name"), o.optString("color")}); }

        List<Tx> l = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.getJSONObject(i); Tx t = new Tx();
            t.id = o.optString("id"); t.date = o.optString("date"); t.who = o.optString("who", "s"); t.cat = o.isNull("cat") ? "" : o.optString("cat"); t.note = o.isNull("note") ? "" : o.optString("note");
            t.app = o.optString("app"); t.amount = o.optLong("amount"); t.ts = o.optLong("ts"); t.inc = "income".equals(o.optString("type")); t.notif = "notif".equals(o.optString("src")); t.bank = !o.optString("bank").isEmpty();
            if (t.date.length() == 10 && t.date.compareTo(from) >= 0) l.add(t);
        }
        dropPairs(l);

        w.balance = (set.has("startBalance") ? set.optLong("startBalance") : base.optLong("start")) + base.optLong("base");
        Calendar pm = (Calendar) now.clone(); pm.set(Calendar.DAY_OF_MONTH, 1); pm.add(Calendar.MONTH, -1);
        String pmon = d(pm).substring(0, 7);
        Map<String, Integer> wk = new HashMap<>();
        for (int i = 0; i < 7; i++) { Calendar x = (Calendar) now.clone(); x.add(Calendar.DAY_OF_MONTH, i - 6); wk.put(d(x), i); }
        Map<String, Long> bc = new HashMap<>();
        for (Tx t : l) {
            w.balance += t.inc ? t.amount : -t.amount;
            boolean cur = t.date.startsWith(mon);
            if (t.inc) { if (cur) w.income += t.amount; continue; }
            if (t.date.equals(td)) w.today += t.amount;
            if (cur) {
                w.month += t.amount;
                w.who.put(t.who, (w.who.containsKey(t.who) ? w.who.get(t.who) : 0L) + t.amount);
                bc.put(t.cat, (bc.containsKey(t.cat) ? bc.get(t.cat) : 0L) + t.amount);
            }
            if (t.date.startsWith(pmon) && Integer.parseInt(t.date.substring(8)) <= w.day) w.prevSame += t.amount;
            Integer k = wk.get(t.date); if (k != null) w.week[k] += t.amount;
        }
        for (Map.Entry<String, Long> e : bc.entrySet()) { String[] ci = w.catInfo.get(e.getKey()); w.cats.add(new Object[]{ci == null ? "Без категории" : ci[0], ci == null ? "" : ci[1], e.getValue()}); }
        Collections.sort(w.cats, (a, b) -> Long.compare((Long) b[2], (Long) a[2]));
        Collections.sort(l, (a, b) -> { int x = b.date.compareTo(a.date); return x != 0 ? x : Long.compare(b.ts, a.ts); });
        for (Tx t : l) { if (w.recent.size() >= 12) break; if (t.date.compareTo(td) <= 0) w.recent.add(t); }
        if (base.optJSONArray("plans") != null) w.plans = base.getJSONArray("plans");
        w.usdt = base.optLong("usdt"); w.frozen = base.optLong("frozen"); w.capital = w.balance + base.optLong("other");
        return w;
    }

    /** Apple Pay с iPhone + пуш банка об одной покупке — одна трата (то же правило, что в приложении) */
    static void dropPairs(List<Tx> l) {
        List<Tx> ip = new ArrayList<>(); Set<Tx> drop = new HashSet<>();
        for (Tx t : l) if (t.notif && !t.inc && t.id.startsWith("ip-") && !t.bank) ip.add(t);
        Collections.sort(ip, (a, b) -> Long.compare(a.ts, b.ts));
        for (Tx t : ip) {
            Tx best = null;
            for (Tx n : l) {
                if (!n.notif || n.inc || n.id.startsWith("ip-") || drop.contains(n) || n.amount != t.amount) continue;
                String ap = n.app.toLowerCase(); if (ap.contains("google") || ap.contains("gpay") || ap.contains("wallet") || ap.contains("кошел") || ap.contains("гаман")) continue;
                long df = Math.abs(n.ts - t.ts); if (df > 300000) continue;
                if (best == null || df < Math.abs(best.ts - t.ts)) best = n;
            }
            if (best != null) drop.add(best);
        }
        l.removeAll(drop);
    }

    /** свежие операции и настройки из базы → в память телефона */
    static void fetch(Context c) throws Exception {
        SharedPreferences s = Store.p(c);
        if (!Store.signed(c) || s.getString("wbase", "").isEmpty()) return;
        String from = new JSONObject(s.getString("wbase", "{}")).optString("from"), tok = Store.idToken(c);
        String root = "https://firestore.googleapis.com/v1/projects/" + s.getString("project", "") + "/databases/(default)/documents";
        JSONObject q = new JSONObject().put("structuredQuery", new JSONObject()
            .put("from", new JSONArray().put(new JSONObject().put("collectionId", "tx")))
            .put("where", new JSONObject().put("fieldFilter", new JSONObject().put("field", new JSONObject().put("fieldPath", "date")).put("op", "GREATER_THAN_OR_EQUAL").put("value", new JSONObject().put("stringValue", from)))));
        JSONArray rows = new JSONArray(Store.http("POST", root + ":runQuery", "application/json", q.toString(), tok)), out = new JSONArray();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject dc = rows.getJSONObject(i).optJSONObject("document"); if (dc == null) continue;
            JSONObject o = plain(dc.optJSONObject("fields")); String n = dc.getString("name");
            out.put(o.put("id", n.substring(n.lastIndexOf('/') + 1)));
        }
        JSONObject st = plain(new JSONObject(Store.http("GET", root + "/settings/main", null, null, tok)).optJSONObject("fields"));
        if (!Store.signed(c)) return;   // вышли, пока грузили
        s.edit().putString("wtx", out.toString()).putString("wset", st.toString()).putLong("wat", System.currentTimeMillis()).apply();
    }
    static JSONObject plain(JSONObject f) throws Exception {
        JSONObject o = new JSONObject(); if (f == null) return o;
        for (java.util.Iterator<String> it = f.keys(); it.hasNext(); ) {
            String k = it.next(); JSONObject v = f.getJSONObject(k);
            if (v.has("integerValue")) o.put(k, Long.parseLong(v.getString("integerValue")));
            else if (v.has("doubleValue")) o.put(k, Math.round(v.getDouble("doubleValue")));
            else if (v.has("stringValue")) o.put(k, v.getString("stringValue"));
        }
        return o;
    }
}
