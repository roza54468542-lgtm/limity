package ua.traty.fin;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

/** window.AndroidFin — «Финансы» (сайт) ↔ телефон */
final class Bridge {
    private final Activity a; private final WebView w;
    Bridge(Activity a, WebView w) { this.a = a; this.w = w; }

    @JavascriptInterface public boolean isApk() { return true; }
    @JavascriptInterface public int versionCode() { try { android.content.pm.PackageInfo pi = a.getPackageManager().getPackageInfo(a.getPackageName(), 0); return Build.VERSION.SDK_INT >= 28 ? (int) pi.getLongVersionCode() : pi.versionCode; } catch (Exception e) { return 0; } }
    /** вход из «Финансов»: refresh-токен, почта, кто (a/n) — чтобы писать траты, когда приложение закрыто */
    @JavascriptInterface public void setAuth(String json) { Store.setAuth(a, json); FinListener.flushNow(a); if (!Store.signed(a)) FinWidget.renderAll(a); }
    @JavascriptInterface public void setCats(String json) { Store.setCats(a, json); }
    @JavascriptInterface public void setBar(String hex) { a.runOnUiThread(() -> { try { int c = Color.parseColor(hex); a.getWindow().setStatusBarColor(c); a.getWindow().setNavigationBarColor(c); boolean light = (0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c)) > 160; android.view.View d = a.getWindow().getDecorView(); int f = d.getSystemUiVisibility(); f = light ? (f | android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR) : (f & ~android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR & ~android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR); d.setSystemUiVisibility(f); } catch (Exception ignored) {} }); }
    @JavascriptInterface public String status() {
        try {
            PowerManager pm = (PowerManager) a.getSystemService(Activity.POWER_SERVICE);
            return new JSONObject().put("signed", Store.signed(a)).put("name", Store.p(a).getString("name", "")).put("email", Store.p(a).getString("email", ""))
                .put("on", Store.on(a)).put("access", Store.access(a)).put("battery", pm != null && pm.isIgnoringBatteryOptimizations(a.getPackageName()))
                .put("banks", Store.banks(a)).put("log", new JSONArray(Store.p(a).getString("log", "[]"))).put("queue", new JSONArray(Store.p(a).getString("queue", "[]")).length())
                .put("sms", Store.smsOn(a)).put("version", versionCode()).toString();
        } catch (Exception e) { return "{}"; }
    }
    @JavascriptInterface public void setOn(boolean on) { Store.p(a).edit().putBoolean("on", on).apply(); }
    @JavascriptInterface public void setSms(boolean on) { Store.setSms(a, on); }
    @JavascriptInterface public void setBank(String pkg, boolean on) { Store.setBank(a, pkg, on); }
    /** основа для виджета: сумма до месяца from, категории, платежи, капитал */
    @JavascriptInterface public void setWidget(String json) { if (!Store.signed(a) || json.equals(Store.p(a).getString("wbase", ""))) return; Store.p(a).edit().putString("wbase", json).apply(); FinWidget.refreshLater(a, 0); }
    @JavascriptInterface public void openWidget() { a.runOnUiThread(() -> a.startActivity(new Intent(a, WidgetActivity.class))); }
    @JavascriptInterface public void openSetup() { a.runOnUiThread(() -> a.startActivity(new Intent(a, SetupActivity.class))); }
    @JavascriptInterface public void openApp() { a.runOnUiThread(() -> { a.startActivity(new Intent(a, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)); if (a instanceof SetupActivity) a.finish(); }); }
    @JavascriptInterface public void openAccess() { a.runOnUiThread(() -> { try { a.startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); } catch (Exception e) { a.startActivity(new Intent(Settings.ACTION_SETTINGS)); } }); }
    @JavascriptInterface public void openAppInfo() { a.runOnUiThread(() -> a.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + a.getPackageName())))); }
    @JavascriptInterface public void askBattery() { a.runOnUiThread(() -> { try { a.startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + a.getPackageName()))); } catch (Exception e) { a.startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); } }); }
    /** убрать ошибочно записанную трату (из журнала) */
    @JavascriptInterface public void undo(String id) {
        new Thread(() -> {
            String r = "true";
            try { Store.delTx(a, id); Store.logMark(a, id, "↩️ удалено"); } catch (Exception e) { r = "false"; }
            final String out = r; a.runOnUiThread(() -> w.evaluateJavascript("window.__finUndo && window.__finUndo(" + out + ")", null));
        }).start();
    }
}
