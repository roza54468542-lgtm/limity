package ua.traty.fin;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;

/** Экран «Уведомления банков»: подключение телефона, доступ к уведомлениям, какие банки читать, журнал */
public class SetupActivity extends Activity {
    private WebView w;
    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        w = new WebView(this);
        w.setBackgroundColor(Color.parseColor("#0D1017"));
        setContentView(w);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setTextZoom(100);
        w.setWebChromeClient(new WebChromeClient());
        w.addJavascriptInterface(new Bridge(this, w), "AndroidFin");
        w.loadUrl("file:///android_asset/setup.html");
    }
    @Override protected void onResume() { super.onResume(); if (w != null) w.evaluateJavascript("window.refresh && window.refresh()", null); }
}
