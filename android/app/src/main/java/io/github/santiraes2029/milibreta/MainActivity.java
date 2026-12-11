package io.github.santiraes2029.milibreta;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * Abre la web de Mi Libreta dentro de la app. Así los cambios de la web llegan solos,
 * sin reinstalar el APK. La app solo añade el puente para los widgets y para guardar copias.
 */
public class MainActivity extends Activity {

    static final String URL_BASE = "https://santiraes2029.github.io/mi-libreta/";
    private static final String HOST = "santiraes2029.github.io";
    private static final int PEDIR_ARCHIVO = 1;

    private WebView web;
    private ValueCallback<Uri[]> callbackArchivo;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        web = new WebView(this);
        WebSettings ajustes = web.getSettings();
        ajustes.setJavaScriptEnabled(true);
        ajustes.setDomStorageEnabled(true); // aquí viven tus datos (localStorage)
        ajustes.setSupportZoom(false);
        web.addJavascriptInterface(new Puente(this), "MiLibretaAndroid");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView vista, WebResourceRequest peticion) {
                Uri url = peticion.getUrl();
                if (HOST.equals(url.getHost())) return false;
                // Enlaces de fuera (SEPE, bancos…) se abren en el navegador.
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (ActivityNotFoundException ignorada) { /* sin navegador */ }
                return true;
            }

            @Override
            public void onReceivedError(WebView vista, WebResourceRequest peticion, WebResourceError error) {
                if (!peticion.isForMainFrame()) return;
                String html = "<html><body style='font-family:sans-serif;text-align:center;padding:3em 1.5em;color:#1c2321'>"
                        + "<p style='font-size:3em;margin:0'>📶</p><h2>Sin conexión</h2>"
                        + "<p>La primera vez, Mi Libreta necesita internet para descargarse. Después funciona sin conexión.</p>"
                        + "<p><a href='" + URL_BASE + "'>Reintentar</a></p></body></html>";
                vista.loadDataWithBaseURL(URL_BASE, html, "text/html", "utf-8", null);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView vista, ValueCallback<Uri[]> callback, FileChooserParams params) {
                // Para "Importar copia": elegir el .json.
                if (callbackArchivo != null) callbackArchivo.onReceiveValue(null);
                callbackArchivo = callback;
                Intent elegir = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(elegir, "Elige tu copia de Mi Libreta"), PEDIR_ARCHIVO);
                    return true;
                } catch (ActivityNotFoundException e) {
                    callbackArchivo = null;
                    return false;
                }
            }
        });

        setContentView(web);
        if (estado != null) web.restoreState(estado);
        else web.loadUrl(URL_BASE + ruta(getIntent()));
    }

    /** Los widgets abren la app en una pantalla concreta (#nuevo-gasto, #gastos, #metas). */
    private static String ruta(Intent intent) {
        String r = intent == null ? null : intent.getStringExtra("ruta");
        return r == null ? "" : "#" + r;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String r = ruta(intent);
        if (!r.isEmpty()) web.evaluateJavascript("location.hash = '" + r + "'", null);
    }

    @Override
    protected void onActivityResult(int peticion, int resultado, Intent datos) {
        super.onActivityResult(peticion, resultado, datos);
        if (peticion == PEDIR_ARCHIVO && callbackArchivo != null) {
            callbackArchivo.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultado, datos));
            callbackArchivo = null;
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle estado) {
        super.onSaveInstanceState(estado);
        web.saveState(estado);
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
