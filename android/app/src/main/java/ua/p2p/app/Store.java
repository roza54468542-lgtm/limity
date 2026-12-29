package ua.p2p.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.provider.Settings;
import android.text.TextUtils;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.regex.Pattern;

/** Настройки телефона: токен, чей телефон, какие банки слушать, журнал. Всё хранится только на телефоне. */
final class Store {
    static final String GPAY = "com.google.android.apps.walletnfcrel";
    static final String DEF_URL = "https://limity-okx.roza54468542.workers.dev";
    static final String P2P_URL = "https://roza54468542-lgtm.github.io/limity/p2p/";
    /** банки по имени пакета или названию приложения */
    static final Pattern BANK = Pattern.compile("(?iu)walletnfcrel|google wallet|google pay|кошел|ftband|mono|privat|ap24|приват|oschad|ощад|fuib|pumb|пумб|sense|alfabank|abank|а-банк|otp|отп|izi|изи|raif|aval|райф|ukrsib|укрсиб|alliance|альянс|taskom|таском|globus|глобус|radabank|радабанк|novapay|ideabank|idea bank|ua\\.idea|profi|sportbank|спорт|bank|банк");

    static SharedPreferences p(Context c) { return c.getSharedPreferences("p2p", Context.MODE_PRIVATE); }
    static String url(Context c) { String u = p(c).getString("url", ""); return TextUtils.isEmpty(u) ? DEF_URL : u; }
    static String token(Context c) { return p(c).getString("token", ""); }
    static String who(Context c) { return p(c).getString("who", ""); }
    static boolean paired(Context c) { return !TextUtils.isEmpty(token(c)); }

    static void pair(Context c, String token, String who, String url) {
        SharedPreferences.Editor e = p(c).edit().putString("token", token).putString("who", who);
        if (!TextUtils.isEmpty(url)) e.putString("url", url.replaceAll("/+$", ""));
        e.apply();
    }
    /** люди с картами (для выбора, чей банк на этом телефоне) */
    static void setPeople(Context c, String json) { if (json != null && json.startsWith("[")) p(c).edit().putString("people", json).apply(); }
    static JSONArray people(Context c) { try { JSONArray a = new JSONArray(p(c).getString("people", "[]")); String w = who(c); boolean has = false; for (int i = 0; i < a.length(); i++) if (w.equals(a.getString(i))) has = true; if (!has && !TextUtils.isEmpty(w)) { JSONArray b = new JSONArray(); b.put(w); for (int i = 0; i < a.length(); i++) b.put(a.get(i)); return b; } return a; } catch (Exception e) { return new JSONArray(); } }
    /** чьё приложение: ключ — пакет@пользователь (клоны одного банка различаются) или sms:отправитель */
    static String owner(Context c, String key) { String o = p(c).getString("owner:" + key, ""); return TextUtils.isEmpty(o) ? who(c) : o; }
    static void setOwner(Context c, String key, String o) { p(c).edit().putString("owner:" + key, o).apply(); }
    /** клоны и СМС-отправители, которые уже присылали уведомления — чтобы их можно было выбрать в списке */
    static synchronized void seen(Context c, String key, String label) {
        try { JSONObject o = new JSONObject(p(c).getString("seen", "{}")); if (!o.has(key)) { o.put(key, label); p(c).edit().putString("seen", o.toString()).apply(); } } catch (Exception ignored) {}
    }
    static void unpair(Context c) { p(c).edit().remove("token").remove("who").apply(); }

    static boolean access(Context c) {
        String s = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
        return s != null && s.contains(new ComponentName(c, BankListener.class).flattenToString());
    }

    /** банк включён? По умолчанию — да, если похоже на банк */
    static boolean bankOn(Context c, String pkg, String label) {
        String v = p(c).getString("bank:" + pkg, "");
        if ("1".equals(v)) return true;
        if ("0".equals(v)) return false;
        return BANK.matcher(pkg + " " + (label == null ? "" : label)).find();
    }
    static boolean smsOn(Context c) { return p(c).getBoolean("sms", true); }
    static void setSms(Context c, boolean on) { p(c).edit().putBoolean("sms", on).apply(); }
    static void setBank(Context c, String pkg, boolean on) { p(c).edit().putString("bank:" + pkg, on ? "1" : "0").apply(); }

    static String label(Context c, String pkg) {
        try { PackageManager pm = c.getPackageManager(); return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString(); } catch (Exception e) { return pkg; }
    }

    /** установленные приложения, похожие на банки (+ все, что включены вручную) */
    static JSONArray banks(Context c) {
        JSONArray out = new JSONArray();
        try {
            PackageManager pm = c.getPackageManager();
            Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> l = pm.queryIntentActivities(i, 0);
            java.util.TreeMap<String, String> seen = new java.util.TreeMap<>();
            for (ResolveInfo r : l) {
                String pkg = r.activityInfo.packageName, lb = r.loadLabel(pm).toString();
                if (pkg.equals(c.getPackageName())) continue;
                boolean like = BANK.matcher(pkg + " " + lb).find();
                if (like || "1".equals(p(c).getString("bank:" + pkg, ""))) seen.put((pkg.equals(GPAY) ? "0" : "1") + lb.toLowerCase() + "|" + pkg, pkg + "|" + lb);
            }
            for (String v : seen.values()) {
                String[] a = v.split("\\|", 2);
                String key = a[0] + "@0";
                out.put(new JSONObject().put("pkg", a[0]).put("key", key).put("label", a[1]).put("on", bankOn(c, a[0], a[1])).put("owner", owner(c, key)));
            }
            JSONObject sn = new JSONObject(p(c).getString("seen", "{}"));
            java.util.Iterator<String> it = sn.keys();
            while (it.hasNext()) {
                String key = it.next(); if (key.endsWith("@0")) continue;
                String pkg = key.startsWith("sms:") ? "" : key.substring(0, key.lastIndexOf('@'));
                out.put(new JSONObject().put("pkg", pkg).put("key", key).put("label", sn.optString(key) + (key.startsWith("sms:") ? " (СМС)" : " (2-е приложение)")).put("on", pkg.isEmpty() ? smsOn(c) : bankOn(c, pkg, "")).put("owner", owner(c, key)).put("sms", key.startsWith("sms:")));
            }
        } catch (Exception ignored) {}
        return out;
    }

    /** журнал: последние 30 событий */
    static synchronized void log(Context c, String app, String text, String res) {
        try {
            JSONArray a = new JSONArray(p(c).getString("log", "[]")), b = new JSONArray();
            b.put(new JSONObject().put("t", System.currentTimeMillis()).put("app", app).put("text", text.length() > 140 ? text.substring(0, 140) : text).put("res", res));
            for (int i = 0; i < a.length() && i < 29; i++) b.put(a.get(i));
            p(c).edit().putString("log", b.toString()).apply();
        } catch (Exception ignored) {}
    }
    static String logJson(Context c) { return p(c).getString("log", "[]"); }

    /** POST JSON на сервер; возвращает ответ или бросает ошибку */
    static String post(String url, String json, String devToken) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(15000); h.setReadTimeout(25000); h.setDoOutput(true); h.setRequestMethod("POST");
        h.setRequestProperty("content-type", "application/json; charset=utf-8");
        if (!TextUtils.isEmpty(devToken)) h.setRequestProperty("x-dev-token", devToken);
        try (OutputStream o = h.getOutputStream()) { o.write(json.getBytes(StandardCharsets.UTF_8)); }
        int code = h.getResponseCode();
        InputStream in = code >= 400 ? h.getErrorStream() : h.getInputStream();
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        if (in != null) { byte[] buf = new byte[4096]; int n; while ((n = in.read(buf)) > 0) bo.write(buf, 0, n); in.close(); }
        String body = bo.toString("UTF-8");
        if (code == 401) throw new SecurityException(body);
        if (code >= 400) throw new Exception("HTTP " + code + ": " + body);
        return body;
    }
}
