package ua.traty.fin;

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
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.regex.Pattern;

/** Вход (refresh-токен того, кто вошёл в «Финансы»), категории, банки, журнал — всё только на телефоне. */
final class Store {
    static final String URL = "https://roza54468542-lgtm.github.io/traty/";
    static final String GPAY = "com.google.android.apps.walletnfcrel";
    static final Pattern BANK = Pattern.compile("(?i)walletnfcrel|google wallet|google pay|кошел|ftband|mono|privat|ap24|приват|oschad|ощад|fuib|pumb|пумб|sense|alfabank|abank|а-банк|otp|отп|izi|изи|raif|aval|райф|ukrsib|укрсиб|alliance|альянс|taskom|таском|globus|глобус|radabank|радабанк|novapay|ideabank|idea bank|ua\\.idea|profi|sportbank|bank|банк");

    static SharedPreferences p(Context c) { return c.getSharedPreferences("fin", Context.MODE_PRIVATE); }
    static boolean signed(Context c) { return !TextUtils.isEmpty(p(c).getString("refresh", "")); }
    static boolean on(Context c) { return p(c).getBoolean("on", true); }

    static void setAuth(Context c, String json) {
        try {
            JSONObject j = new JSONObject(json);
            SharedPreferences.Editor e = p(c).edit();
            if (TextUtils.isEmpty(j.optString("refresh"))) { e.remove("refresh").remove("idTok").remove("idExp").remove("wbase").remove("wtx").remove("wset").remove("wat"); }
            else {
                if (!j.optString("refresh").equals(p(c).getString("refresh", ""))) e.remove("idTok").remove("idExp");
                e.putString("refresh", j.optString("refresh")).putString("apiKey", j.optString("apiKey")).putString("project", j.optString("project"))
                 .putString("email", j.optString("email")).putString("me", j.optString("me")).putString("name", j.optString("name"));
            }
            e.apply();
        } catch (Exception ignored) {}
    }
    static void setCats(Context c, String json) { p(c).edit().putString("cats", json).apply(); }

    static boolean access(Context c) {
        String s = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
        return s != null && s.contains(new ComponentName(c, FinListener.class).flattenToString());
    }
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
    static JSONArray banks(Context c) {
        JSONArray out = new JSONArray();
        try {
            PackageManager pm = c.getPackageManager();
            List<ResolveInfo> l = pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0);
            java.util.TreeMap<String, String> seen = new java.util.TreeMap<>();
            for (ResolveInfo r : l) {
                String pkg = r.activityInfo.packageName, lb = r.loadLabel(pm).toString();
                if (pkg.equals(c.getPackageName())) continue;
                if (BANK.matcher(pkg + " " + lb).find() || "1".equals(p(c).getString("bank:" + pkg, "")))
                    seen.put((pkg.equals(GPAY) ? "0" : "1") + lb.toLowerCase() + "|" + pkg, pkg + "|" + lb);
            }
            for (String v : seen.values()) { String[] a = v.split("\\|", 2); out.put(new JSONObject().put("pkg", a[0]).put("label", a[1]).put("on", bankOn(c, a[0], a[1]))); }
        } catch (Exception ignored) {}
        return out;
    }

    static synchronized void log(Context c, JSONObject e) {
        try {
            JSONArray a = new JSONArray(p(c).getString("log", "[]")), b = new JSONArray();
            e.put("t", System.currentTimeMillis()); b.put(e);
            for (int i = 0; i < a.length() && i < 39; i++) b.put(a.get(i));
            p(c).edit().putString("log", b.toString()).apply();
        } catch (Exception ignored) {}
    }
    static synchronized void logMark(Context c, String id, String res) {
        try {
            JSONArray a = new JSONArray(p(c).getString("log", "[]"));
            for (int i = 0; i < a.length(); i++) { JSONObject o = a.getJSONObject(i); if (id.equals(o.optString("id"))) { o.put("res", res); o.put("del", true); } }
            p(c).edit().putString("log", a.toString()).apply();
        } catch (Exception ignored) {}
    }

    // ---- Firebase: токен входа и запись траты ----
    static String http(String method, String url, String ctype, String body, String bearer) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(15000); h.setReadTimeout(25000); h.setRequestMethod(method);
        if (bearer != null) h.setRequestProperty("Authorization", "Bearer " + bearer);
        if (body != null) { h.setDoOutput(true); h.setRequestProperty("content-type", ctype); try (OutputStream o = h.getOutputStream()) { o.write(body.getBytes(StandardCharsets.UTF_8)); } }
        int code = h.getResponseCode();
        InputStream in = code >= 400 ? h.getErrorStream() : h.getInputStream();
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        if (in != null) { byte[] buf = new byte[4096]; int n; while ((n = in.read(buf)) > 0) bo.write(buf, 0, n); in.close(); }
        String r = bo.toString("UTF-8");
        if (code == 400 && r.contains("TOKEN")) throw new SecurityException(r);
        if (code == 401 || code == 403) throw new SecurityException(r);
        if (code >= 400) throw new Exception("HTTP " + code + ": " + (r.length() > 200 ? r.substring(0, 200) : r));
        return r;
    }
    static synchronized String idToken(Context c) throws Exception {
        SharedPreferences s = p(c);
        if (s.getLong("idExp", 0) > System.currentTimeMillis() + 60000) return s.getString("idTok", "");
        String r = http("POST", "https://securetoken.googleapis.com/v1/token?key=" + s.getString("apiKey", ""), "application/x-www-form-urlencoded",
            "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(s.getString("refresh", ""), "UTF-8"), null);
        JSONObject j = new JSONObject(r);
        String tok = j.getString("id_token");
        s.edit().putString("idTok", tok).putLong("idExp", System.currentTimeMillis() + j.optLong("expires_in", 3600) * 1000L)
            .putString("refresh", j.optString("refresh_token", s.getString("refresh", ""))).apply();
        return tok;
    }
    static String docUrl(Context c, String col, String id) {
        return "https://firestore.googleapis.com/v1/projects/" + p(c).getString("project", "") + "/databases/(default)/documents/" + col + "/" + id;
    }
    static JSONObject sv(String v) throws Exception { return new JSONObject().put("stringValue", v); }
    static JSONObject iv(long v) throws Exception { return new JSONObject().put("integerValue", String.valueOf(v)); }
    /** трата в «Финансы» — как будто внёс сам: тип, сумма в копейках, кто, категория, дата, заметка */
    static void putTx(Context c, String id, long kop, String cat, String date, String note, long ts, String app) throws Exception {
        SharedPreferences s = p(c);
        JSONObject f = new JSONObject()
            .put("type", sv("expense")).put("amount", iv(kop)).put("who", sv(s.getString("me", "a")))
            .put("cat", cat == null ? new JSONObject().put("nullValue", JSONObject.NULL) : sv(cat))
            .put("date", sv(date)).put("note", sv(note)).put("by", sv(s.getString("email", ""))).put("ts", iv(ts))
            .put("src", sv("notif")).put("app", sv(app));
        http("PATCH", docUrl(c, "tx", id) + "?currentDocument.exists=false", "application/json", new JSONObject().put("fields", f).toString(), idToken(c));
    }
    static void delTx(Context c, String id) throws Exception { http("DELETE", docUrl(c, "tx", id), null, null, idToken(c)); }
}
