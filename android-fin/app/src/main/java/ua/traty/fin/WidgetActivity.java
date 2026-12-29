package ua.traty.fin;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

/** Настройка виджета: сверху — он сам, как будет на рабочем столе, ниже — блоки, порядок, вид */
public class WidgetActivity extends Activity {
    private WebView w; private FrameLayout prev; private int id; private boolean fromLauncher;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        id = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0); fromLauncher = id != 0;
        if (fromLauncher) setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
        if (id == 0) { int[] a = FinWidget.ids(this); if (a.length > 0) id = a[a.length - 1]; }
        float dp = getResources().getDisplayMetrics().density;
        LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setBackgroundColor(Color.parseColor("#2A3346"));
        ScrollView sc = new ScrollView(this); prev = new FrameLayout(this); prev.setPadding((int) (16 * dp), (int) (16 * dp), (int) (16 * dp), (int) (16 * dp)); sc.addView(prev);
        l.addView(sc, new LinearLayout.LayoutParams(-1, (int) (250 * dp)));
        w = new WebView(this); w.setBackgroundColor(Color.parseColor("#0D1017"));
        w.getSettings().setJavaScriptEnabled(true); w.getSettings().setTextZoom(100); w.setWebChromeClient(new WebChromeClient());
        w.addJavascriptInterface(new B(), "W"); w.loadUrl("file:///android_asset/widget.html");
        l.addView(w, new LinearLayout.LayoutParams(-1, 0, 1)); setContentView(l);
        draw();
    }
    @Override protected void onResume() { super.onResume(); if (id == 0) { int[] a = FinWidget.ids(this); if (a.length > 0) id = a[a.length - 1]; } if (w != null) w.evaluateJavascript("window.refresh && window.refresh()", null); draw(); }

    private void draw() {
        try {
            float dp = getResources().getDisplayMetrics().density; int pw = (int) (getResources().getDisplayMetrics().widthPixels / dp) - 32, ph = 218;
            if (id != 0) { int h = AppWidgetManager.getInstance(this).getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0); if (h > 0) ph = h; }
            View v = FinWidget.views(this, FinWidget.cfg(this, id), WidgetData.load(this), pw, ph, null).apply(getApplicationContext(), prev);
            prev.removeAllViews(); prev.addView(v, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, (int) (ph * dp)));
        } catch (Exception ignored) {}
    }
    private final class B {
        @JavascriptInterface public String state() {
            try { JSONArray a = new JSONArray(); for (int x : FinWidget.ids(WidgetActivity.this)) a.put(x); return new JSONObject().put("id", id).put("ids", a).put("cfg", FinWidget.cfg(WidgetActivity.this, id)).toString(); } catch (Exception e) { return "{}"; }
        }
        @JavascriptInterface public void save(String json) { Store.p(WidgetActivity.this).edit().putString("wcfg:" + id, json).commit(); if (id != 0) FinWidget.render(WidgetActivity.this, id); runOnUiThread(WidgetActivity.this::draw); }
        @JavascriptInterface public void pick(int x) { id = x; runOnUiThread(WidgetActivity.this::draw); }
        @JavascriptInterface public void pin() {
            runOnUiThread(() -> {
                AppWidgetManager m = AppWidgetManager.getInstance(WidgetActivity.this);
                if (!(m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new ComponentName(WidgetActivity.this, FinWidget.class), null, null)))
                    Toast.makeText(WidgetActivity.this, "Зажми пустое место на рабочем столе → Виджеты → Финансы", Toast.LENGTH_LONG).show();
            });
        }
        @JavascriptInterface public void done() { runOnUiThread(() -> { FinWidget.refreshLater(WidgetActivity.this, 0); finish(); }); }
    }
}
