package kr.sketchrun.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

/** 앱 안에 든 게임(assets/race)을 화면 가득 띄운다. 바깥으로는 아무 요청도 보내지 않는다. */
public class MainActivity extends Activity {
    // 실제로 접속하는 주소가 아니라, 앱 안의 파일에 붙인 이름이다. https여야 기울기 센서와 모듈이 동작한다
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        open();
    }

    private void open() {
        web = new WebView(this);
        web.setBackgroundColor(0xFFF8F5EA);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setWebViewClient(new Client());
        setContentView(web);
        web.loadUrl("https://" + HOST + "/race/index.html");
        immersive();
    }

    private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    /** 달리는 중이면 멈추고(제로의 영역에서는 아무 일도 하지 않는다), 아니면 앱을 뒤로 보낸다. */
    private void back() {
        web.evaluateJavascript("window.appBack ? appBack() : false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    // 안드로이드 12 이하용. 13부터는 위에서 등록한 콜백이 대신 불린다
    @SuppressLint("GestureBackNavigation") @SuppressWarnings("deprecation") @Override public void onBackPressed() { back(); }
    @Override public void onWindowFocusChanged(boolean on) { super.onWindowFocusChanged(on); if (on) immersive(); }
    @Override protected void onPause() { web.evaluateJavascript("window.appPause && appPause()", null); web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); web.evaluateJavascript("window.appResume && appResume()", null); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    private class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            String path = r.getUrl().getPath();
            if (HOST.equals(r.getUrl().getHost()) && path != null && path.startsWith("/race/") && !path.contains("..")) {
                try { return new WebResourceResponse(mime(path), text(path) ? "utf-8" : null, getAssets().open(path.substring(1))); } catch (IOException ignored) { }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
        // 메모리가 모자라 화면 그리는 쪽이 죽어도 앱은 살려 다시 연다
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == web) { v.destroy(); open(); } return true; }
    }

    private static boolean text(String p) { return p.endsWith(".html") || p.endsWith(".js"); }
    private static String mime(String p) { return p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".woff2") ? "font/woff2" : "application/octet-stream"; }
}
