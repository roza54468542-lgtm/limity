package ua.traty.fin;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;



/** «Финансы» внутри приложения: тот же сайт (обновляется сам) + запись трат из уведомлений через window.AndroidFin */
public class MainActivity extends Activity {
    private static final int FILES = 7;
    private WebView w;
    private ValueCallback<Uri[]> fileCb;
    private boolean wantAdd;   // нажали «+» на виджете

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        w = new WebView(this);
        w.setBackgroundColor(Color.parseColor("#0D1017"));
        setContentView(w);
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);
        w.setHapticFeedbackEnabled(true);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setSupportMultipleWindows(false);
        s.setTextZoom(100);
        s.setSupportZoom(false); s.setBuiltInZoomControls(false); s.setDisplayZoomControls(false);
        s.setUserAgentString(s.getUserAgentString() + " FinApk/" + new Bridge(this, w).versionCode());
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
        w.addJavascriptInterface(new Bridge(this, w), "AndroidFin");
        wantAdd = b == null && isAdd(getIntent());
        w.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String u) { tryAdd(); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("roza54468542-lgtm.github.io".equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/traty/")) return false;
                if (u.getHost() != null && (u.getHost().endsWith("firebaseapp.com") || u.getHost().endsWith("googleapis.com") || u.getHost().endsWith("gstatic.com"))) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) {}
                return true;   // остальные ссылки (Telegram, OKX, Bybit…) — во внешнем приложении/браузере
            }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = p.createIntent();
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(Intent.createChooser(i, "Выбери файл"), FILES); } catch (Exception e) { fileCb = null; return false; }
                return true;
            }
        });
        if (b != null) w.restoreState(b); else w.loadUrl(Store.URL);
    }

    private static boolean isAdd(Intent i) { return i != null && "ua.traty.fin.ADD".equals(i.getAction()) && (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0; }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); if (isAdd(i)) { wantAdd = true; tryAdd(); } }
    private void tryAdd() { if (wantAdd) w.evaluateJavascript("(function(){if(!window.__apkAdd)return false;window.__apkAdd();return true})()", v -> { if ("true".equals(v)) wantAdd = false; }); }

    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); w.saveState(b); }
    @Override protected void onResume() { super.onResume(); w.onResume(); w.evaluateJavascript("window.__apkResume && window.__apkResume()", null); FinListener.flushNow(this); }
    @Override protected void onPause() { w.onPause(); super.onPause(); FinWidget.refreshLater(this, 1500); }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req != FILES || fileCb == null) { super.onActivityResult(req, res, data); return; }
        Uri[] out = null;
        if (res == RESULT_OK && data != null) {
            ClipData cd = data.getClipData();
            if (cd != null) { out = new Uri[cd.getItemCount()]; for (int k = 0; k < cd.getItemCount(); k++) out[k] = cd.getItemAt(k).getUri(); }
            else if (data.getData() != null) out = new Uri[]{data.getData()};
        }
        fileCb.onReceiveValue(out); fileCb = null;
    }

    // «Назад»: сначала приложение (закрыть окно, выйти из раздела), потом — свернуть
    @Override public void onBackPressed() {
        w.evaluateJavascript("(function(){try{return window.__apkBack?window.__apkBack():false}catch(e){return false}})()", v -> {
            if ("true".equals(v)) return;
            if (w.canGoBack()) w.goBack(); else moveTaskToBack(true);
        });
    }

}
