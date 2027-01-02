package ua.p2p.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;

/** P2P внутри приложения: тот же сайт, что и раньше (обновляется сам), плюс доступ к телефону через window.AndroidP2P */
public class MainActivity extends Activity {
    private static final int FILES = 7;
    private WebView w;
    private ValueCallback<Uri[]> fileCb;
    private String pendingShare;   // квитанции из «Поделиться», ждут загрузки страницы
    private boolean loaded;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 7);
        w = new WebView(this);
        w.setBackgroundColor(Color.parseColor("#0b0d10"));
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
        s.setUserAgentString(s.getUserAgentString() + " P2PApk/" + new Bridge(this, w).versionCode());
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
        w.addJavascriptInterface(new Bridge(this, w), "AndroidP2P");
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("roza54468542-lgtm.github.io".equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/limity/")) return false;
                if (u.getHost() != null && (u.getHost().endsWith("firebaseapp.com") || u.getHost().endsWith("googleapis.com") || u.getHost().endsWith("gstatic.com"))) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) {}
                return true;   // остальные ссылки (Telegram, OKX, Bybit…) — во внешнем приложении/браузере
            }
            @Override public void onPageFinished(WebView v, String url) { loaded = true; deliverShare(); }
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
        if (b != null) w.restoreState(b); else w.loadUrl(Store.P2P_URL);
        takeShare(getIntent());
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); takeShare(i); }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); w.saveState(b); }
    @Override protected void onResume() { super.onResume(); w.onResume(); w.evaluateJavascript("window.__apkResume && window.__apkResume()", null); P2PWidget.refresh(this); Events.poll(this); }
    @Override protected void onPause() { w.onPause(); super.onPause(); }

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

    // квитанции через «Поделиться» → в тот же ящик, что и у сайта (caches 'share-inbox'), и открыть ?shared=1
    private void takeShare(Intent i) {
        if (i == null) return;
        String act = i.getAction();
        if (!Intent.ACTION_SEND.equals(act) && !Intent.ACTION_SEND_MULTIPLE.equals(act)) return;
        ArrayList<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(act)) { Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM); if (u != null) uris.add(u); }
        else { ArrayList<Uri> l = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM); if (l != null) uris.addAll(l); }
        if (uris.isEmpty()) return;
        try {
            JSONArray items = new JSONArray();
            for (Uri u : uris) {
                String type = getContentResolver().getType(u); if (type == null) type = "image/jpeg";
                try (InputStream in = getContentResolver().openInputStream(u)) {
                    if (in == null) continue;
                    ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n;
                    while ((n = in.read(buf)) > 0) { bo.write(buf, 0, n); if (bo.size() > 15 * 1024 * 1024) break; }
                    items.put(new JSONObject().put("type", type).put("name", String.valueOf(u.getLastPathSegment())).put("b64", Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP)));
                }
            }
            if (items.length() == 0) return;
            pendingShare = items.toString();
            i.setAction(Intent.ACTION_MAIN);
            deliverShare();
        } catch (Exception ignored) {}
    }
    private void deliverShare() {
        if (pendingShare == null || !loaded) return;
        String js = "(async function(items){try{var c=await caches.open('share-inbox');for(var i=0;i<items.length;i++){var it=items[i],s=atob(it.b64),b=new Uint8Array(s.length);for(var k=0;k<s.length;k++)b[k]=s.charCodeAt(k);" +
            "await c.put(new Request('./shared/'+Date.now()+'-'+i),new Response(b,{headers:{'content-type':it.type,'x-name':encodeURIComponent(it.name||'')}}));}location.href=location.pathname+'?shared=1';}catch(e){alert('Не получилось открыть квитанцию: '+e.message)}})(" + pendingShare + ")";
        pendingShare = null;
        w.evaluateJavascript(js, null);
    }
}
