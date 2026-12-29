package ua.p2p.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;

/** window.AndroidP2P — мост между приложением P2P (сайт) и телефоном */
final class Bridge {
    private final Activity a;
    private final WebView w;
    Bridge(Activity a, WebView w) { this.a = a; this.w = w; }

    @JavascriptInterface public boolean isApk() { return true; }
    @JavascriptInterface public int versionCode() { try { android.content.pm.PackageInfo pi = a.getPackageManager().getPackageInfo(a.getPackageName(), 0); return Build.VERSION.SDK_INT >= 28 ? (int) pi.getLongVersionCode() : pi.versionCode; } catch (Exception e) { return 0; } }
    @JavascriptInterface public String model() { return Build.MANUFACTURER + " " + Build.MODEL; }

    @JavascriptInterface public String status() {
        try {
            PowerManager pm = (PowerManager) a.getSystemService(Activity.POWER_SERVICE);
            return new JSONObject()
                .put("paired", Store.paired(a)).put("who", Store.who(a)).put("access", Store.access(a))
                .put("battery", pm != null && pm.isIgnoringBatteryOptimizations(a.getPackageName()))
                .put("banks", Store.banks(a)).put("log", new org.json.JSONArray(Store.logJson(a)))
                .put("sms", Store.smsOn(a)).put("people", Store.people(a)).put("wBal", Store.p(a).getBoolean("w_bal", true)).put("wOrd", Store.p(a).getBoolean("w_ord", true)).put("wDay", Store.p(a).getBoolean("w_day", true)).put("widget", P2PWidget.has(a)).put("version", versionCode()).put("model", model()).toString();
        } catch (Exception e) { return "{}"; }
    }
    @JavascriptInterface public void pair(String token, String who, String url) { Store.pair(a, token, who, url); }
    @JavascriptInterface public void unpair() { Store.unpair(a); }
    @JavascriptInterface public void setWidget(String k, boolean on) { Store.p(a).edit().putBoolean(k, on).apply(); P2PWidget.draw(a); P2PWidget.refresh(a); }
    @JavascriptInterface public void addWidget() {
        a.runOnUiThread(() -> { try { android.appwidget.AppWidgetManager m = a.getSystemService(android.appwidget.AppWidgetManager.class); if (m != null && m.isRequestPinAppWidgetSupported()) m.requestPinAppWidget(new android.content.ComponentName(a, P2PWidget.class), null, null); } catch (Exception ignored) {} });
    }
    @JavascriptInterface public void setOwner(String key, String who) { Store.setOwner(a, key, who); }
    @JavascriptInterface public void setPeople(String json) { Store.setPeople(a, json); }
    @JavascriptInterface public void setSms(boolean on) { Store.setSms(a, on); }
    @JavascriptInterface public void setBank(String pkg, boolean on) { Store.setBank(a, pkg, on); }
    @JavascriptInterface public void openSetup() { a.runOnUiThread(() -> a.startActivity(new Intent(a, SetupActivity.class))); }
    @JavascriptInterface public void openP2P() { a.runOnUiThread(() -> { a.startActivity(new Intent(a, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)); if (a instanceof SetupActivity) a.finish(); }); }
    @JavascriptInterface public void openAccess() {
        a.runOnUiThread(() -> {
            try { a.startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); }
            catch (Exception e) { a.startActivity(new Intent(Settings.ACTION_SETTINGS)); }
        });
    }
    @JavascriptInterface public void openAppInfo() {
        a.runOnUiThread(() -> a.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + a.getPackageName()))));
    }
    @JavascriptInterface public void askBattery() {
        a.runOnUiThread(() -> {
            try { a.startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + a.getPackageName()))); }
            catch (Exception e) { a.startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); }
        });
    }
    @JavascriptInterface public void openUrl(String url) { a.runOnUiThread(() -> { try { a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {} }); }

    /** подключить по коду (для телефона помощника); ответ — в window.__apkClaim(json) */
    @JavascriptInterface public void claim(String code) {
        new Thread(() -> {
            String res;
            try {
                String body = new JSONObject().put("code", code).put("model", model()).toString();
                res = Store.post(Store.DEF_URL + "/dev/claim", body, null);
                JSONObject j = new JSONObject(res);
                if (j.optBoolean("ok")) { Store.pair(a, j.getString("token"), j.optString("who"), Store.DEF_URL); if (j.has("people")) Store.setPeople(a, j.getJSONArray("people").toString()); }
            } catch (Exception e) { res = "{\"ok\":false,\"error\":" + JSONObject.quote("Нет связи: " + e.getMessage()) + "}"; }
            final String out = res;
            a.runOnUiThread(() -> w.evaluateJavascript("window.__apkClaim && window.__apkClaim(" + out + ")", null));
        }).start();
    }
    /** проверка связи: шлём тестовое «уведомление», которое сервер пропустит как «не покупка» */
    @JavascriptInterface public void test() {
        new Thread(() -> {
            String res;
            try { res = Store.post(Store.url(a) + "/hook", new JSONObject().put("app", "ua.p2p.app").put("title", "Проверка связи").put("text", "тест").toString(), Store.token(a)); }
            catch (SecurityException e) { res = "{\"ok\":false,\"error\":\"Телефон отключён на сервере — подключи заново\"}"; }
            catch (Exception e) { res = "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}"; }
            final String out = res;
            a.runOnUiThread(() -> w.evaluateJavascript("window.__apkTest && window.__apkTest(" + out + ")", null));
        }).start();
    }
}
