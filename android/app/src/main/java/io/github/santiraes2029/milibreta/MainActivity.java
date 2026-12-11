package io.github.santiraes2029.milibreta;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * Abre la web de Mi Libreta dentro de la app. Así los cambios de la web llegan solos,
 * sin reinstalar el APK. La app añade el puente para los widgets y para las copias de seguridad.
 */
public class MainActivity extends Activity {

    static final String URL_BASE = "https://santiraes2029.github.io/mi-libreta/";
    private static final String HOST = "santiraes2029.github.io";
    private static final int PEDIR_ARCHIVO = 1;
    private static final int PEDIR_COPIA = 2;
    private static final int MAX_COPIA = 20 * 1024 * 1024;

    private WebView web;
    private ValueCallback<Uri[]> callbackArchivo;
    private boolean paginaLista;
    private String copiaPendiente; // texto de una copia que espera a que la web esté cargada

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
            public void onPageFinished(WebView vista, String url) {
                paginaLista = url != null && url.startsWith(URL_BASE);
                entregarCopiaPendiente();
            }

            @Override
            public void onReceivedError(WebView vista, WebResourceRequest peticion, WebResourceError error) {
                if (!peticion.isForMainFrame()) return;
                String html = "<html><body style='font-family:sans-serif;text-align:center;padding:3em 1.5em;color:#1c2321'>"
                        + "<p style='font-size:3em;margin:0'>📶</p><h2>Sin conexión</h2>"
                        + "<p>La primera vez, Mi Libreta necesita internet para descargarse. Después funciona sin conexión.</p>"
                        + "<p><a href='" + URL_BASE + "'>Reintentar</a></p></body></html>";
                vista.loadDataWithBaseURL("about:blank", html, "text/html", "utf-8", null);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView vista, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (callbackArchivo != null) callbackArchivo.onReceiveValue(null);
                callbackArchivo = callback;
                Intent elegir = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try {
                    startActivityForResult(elegir, PEDIR_ARCHIVO);
                    return true;
                } catch (ActivityNotFoundException e) {
                    callbackArchivo = null;
                    return false;
                }
            }

            // Los avisos de la web (alert / confirm) los dibuja la app: no dependen del móvil.
            @Override
            public boolean onJsAlert(WebView vista, String url, String mensaje, JsResult resultado) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(mensaje)
                        .setPositiveButton("Vale", (d, w) -> resultado.confirm())
                        .setOnCancelListener(d -> resultado.confirm())
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView vista, String url, String mensaje, JsResult resultado) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(mensaje)
                        .setPositiveButton("Sí", (d, w) -> resultado.confirm())
                        .setNegativeButton("Cancelar", (d, w) -> resultado.cancel())
                        .setOnCancelListener(d -> resultado.cancel())
                        .show();
                return true;
            }
        });

        setContentView(web);
        if (estado != null) web.restoreState(estado);
        else web.loadUrl(URL_BASE + ruta(getIntent()));
        recibirArchivo(getIntent());
    }

    /** Los widgets abren la app en una pantalla concreta (#nuevo-gasto, #gastos, #metas). */
    private static String ruta(Intent intent) {
        String r = intent == null ? null : intent.getStringExtra("ruta");
        return r == null ? "" : "#" + r;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (recibirArchivo(intent)) return;
        String r = ruta(intent);
        if (!r.isEmpty()) web.evaluateJavascript("location.hash = '" + r + "'", null);
    }

    // ---------- Copias de seguridad ----------

    /** Botón "Importar copia" de la web: abre el selector de archivos de Android. */
    void abrirSelectorCopia() {
        Intent elegir = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*");
        try {
            startActivityForResult(elegir, PEDIR_COPIA);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "No hay ninguna app para elegir archivos", Toast.LENGTH_LONG).show();
        }
    }

    /** "Abrir con" / "Compartir" → Mi Libreta desde WhatsApp, Archivos, Drive… */
    @SuppressWarnings("deprecation")
    private boolean recibirArchivo(Intent intent) {
        if (intent == null) return false;
        Uri uri = null;
        if (Intent.ACTION_VIEW.equals(intent.getAction())) uri = intent.getData();
        else if (Intent.ACTION_SEND.equals(intent.getAction())) uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (uri == null) return false;
        intent.setAction(Intent.ACTION_MAIN); // que no se vuelva a importar al girar la pantalla
        leerCopia(uri);
        return true;
    }

    private void leerCopia(Uri uri) {
        try (InputStream entrada = getContentResolver().openInputStream(uri)) {
            if (entrada == null) throw new IllegalStateException();
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] trozo = new byte[16 * 1024];
            int n;
            while ((n = entrada.read(trozo)) != -1) {
                bytes.write(trozo, 0, n);
                if (bytes.size() > MAX_COPIA) throw new IllegalStateException("demasiado grande");
            }
            copiaPendiente = new String(bytes.toByteArray(), StandardCharsets.UTF_8);
            entregarCopiaPendiente();
        } catch (Exception e) {
            Toast.makeText(this, "No se ha podido leer el archivo", Toast.LENGTH_LONG).show();
        }
    }

    /** Pasa la copia a la web cuando esté cargada; la web enseña el resumen y pide confirmación. */
    private void entregarCopiaPendiente() {
        if (copiaPendiente == null || !paginaLista) return;
        String js = "window.miLibretaRecibirCopia ? window.miLibretaRecibirCopia(" + JSONObject.quote(copiaPendiente)
                + ") : alert('Actualiza la página e inténtalo de nuevo.')";
        copiaPendiente = null;
        web.evaluateJavascript(js, null);
    }

    @Override
    protected void onActivityResult(int peticion, int resultado, Intent datos) {
        super.onActivityResult(peticion, resultado, datos);
        if (peticion == PEDIR_ARCHIVO && callbackArchivo != null) {
            callbackArchivo.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultado, datos));
            callbackArchivo = null;
        } else if (peticion == PEDIR_COPIA && resultado == RESULT_OK && datos != null && datos.getData() != null) {
            leerCopia(datos.getData());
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
