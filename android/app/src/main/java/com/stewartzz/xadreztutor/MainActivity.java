package com.stewartzz.xadreztutor;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.app.PendingIntent;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Iterator;
import java.util.Locale;

/**
 * Xadrez com o Clawd: abre o app web (pasta dist/ copiada para dentro do APK) numa WebView.
 * Os arquivos são servidos em https://appassets.androidplatform.net/assets/ para que o motor
 * (Stockfish em WebAssembly, num Web Worker), o fetch dos puzzles e o localStorage funcionem.
 * Tudo roda offline (só o modo online, a conta e o tutor com IA usam a internet); o progresso fica salvo no aparelho.
 *
 * Atualização sem reinstalar: o app compara a lista de arquivos do site (version.json, com o hash de cada
 * arquivo) com a que veio no APK e baixa só o que mudou para files/web/bNNN. Os arquivos baixados têm
 * prioridade; o resto continua vindo de dentro do APK. Como o endereço não muda, o progresso continua.
 * Quando a parte Android muda (NATIVE), o jogo oferece baixar e instalar o APK novo.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/assets/index.html";
    private static final int LIGHT = Color.parseColor("#F5F0E8");
    private static final int DARK = Color.parseColor("#262624");
    private static final int REQ_SAVE = 41;
    private static final int REQ_OPEN = 42;
    private static final int REQ_MIC = 43;
    private PermissionRequest pendingMic; // chat de voz esperando a permissão do microfone
    private WebView web;
    private FrameLayout root;
    private long lastBack;
    private String pendingSave; // conteúdo esperando o usuário escolher onde salvar
    private ValueCallback<Uri[]> fileCallback; // <input type=file> esperando o arquivo escolhido

    // ---------- atualizações ----------
    private static final String SITE = "https://stewartzz.github.io/xadrez-clawd/";
    private static final String APK_URL = "https://github.com/stewartzz/xadrez-clawd/releases/latest/download/XadrezClawd.apk";
    private static final String ACTION_INSTALL = "com.stewartzz.xadreztutor.INSTALL";
    private static boolean freshStart; // aplicar a atualização: abre do zero, sem restaurar a página antiga
    private JSONObject bundled; // version.json que veio no APK
    private JSONObject activeManifest; // version.json da versão baixada em uso (null = a do APK)
    private File activeDir;
    private int webBuild;
    private volatile String webState = "idle"; // idle | checking | downloading | ready | latest | needApk | error
    private volatile String apkState = "idle"; // idle | permission | downloading | installing | error
    private volatile int remoteBuild, remoteNative, done, total;
    private volatile boolean busy;
    private long lastCheck;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        loadActiveVersion();
        final WebViewAssetLoader.AssetsPathHandler inApk = new WebViewAssetLoader.AssetsPathHandler(this);
        final File active = activeDir;
        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", path -> {
                    // arquivo que mudou numa atualização: vem da pasta baixada; o resto, de dentro do APK
                    if (active != null) {
                        try {
                            File f = new File(active, path);
                            if (f.isFile() && f.getCanonicalPath().startsWith(active.getCanonicalPath() + File.separator))
                                return new WebResourceResponse(mime(path), null, new FileInputStream(f));
                        } catch (Exception ignored) { }
                    }
                    return inApk.handle(path);
                })
                .build();

        // fundo inicial na cor do tema do celular (o app ajusta depois, conforme a escolha em Ajustes)
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        root = new FrameLayout(this);
        root.setBackgroundColor(night ? DARK : LIGHT);
        web = new WebView(this);
        web.setBackgroundColor(night ? DARK : LIGHT);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            // o Android matou a página para liberar memória: reabre (o progresso está salvo)
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                recreate();
                return true;
            }

            // links externos abrem no navegador
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                // só o microfone (chat de voz da partida online), e só da página do próprio app
                boolean onlyMic = true;
                for (String r : request.getResources()) if (!PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) onlyMic = false;
                if (!onlyMic || !HOST.equals(request.getOrigin().getHost())) { request.deny(); return; }
                runOnUiThread(() -> {
                    if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                    } else {
                        if (pendingMic != null) pendingMic.deny();
                        pendingMic = request;
                        requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, REQ_MIC);
                    }
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingMic == request) pendingMic = null;
            }

            // "Importar progresso": abre o seletor de arquivos do Android
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                    startActivityForResult(Intent.createChooser(i, "Escolha o arquivo de progresso"), REQ_OPEN);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "XadrezApp");

        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);

        // Android 15+ desenha atrás das barras do sistema: afasta o conteúdo delas
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets b = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(b.left, b.top, b.right, b.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        // se o estado salvo não puder ser restaurado, abre a tela inicial
        boolean fresh = freshStart;
        freshStart = false;
        // aberto pela notificação de mensagem: vai direto para a conversa
        String open = openHash(getIntent());
        if (fresh || savedInstanceState == null || web.restoreState(savedInstanceState) == null) web.loadUrl(START + open);
        else if (!open.isEmpty()) web.evaluateJavascript("location.hash=" + JSONObject.quote(open), null);

        // procura atualização do jogo pouco depois de abrir
        root.postDelayed(() -> checkWebUpdate(), 5000);
    }

    /** Só aceita abrir uma conversa ("#/mensagens/usuario"). */
    private static String openHash(Intent i) {
        String h = i == null ? null : i.getStringExtra("open");
        return h != null && h.matches("#/mensagens/[a-z0-9._]{1,20}") ? h : "";
    }

    /** Funções que o app web chama (window.XadrezApp). */
    private class Bridge {
        /** Mensagens: liga a conferência a cada ~15 min (e pede a permissão de notificação no Android 13+). */
        @JavascriptInterface
        public void dmNotify(final String key) {
            runOnUiThread(() -> {
                DmJob.schedule(MainActivity.this, key);
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 77);
            });
        }

        @JavascriptInterface
        public void dmNotifyOff() { DmJob.cancel(MainActivity.this); }

        @JavascriptInterface
        public String dmNotifyState() {
            boolean perm = Build.VERSION.SDK_INT < 33 || checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
            return "{\"on\":" + DmJob.isOn(MainActivity.this) + ",\"perm\":" + perm + "}";
        }

        /** Versões e o andamento das atualizações (JSON). */
        @JavascriptInterface
        public String updateInfo() {
            try {
                JSONObject o = new JSONObject();
                o.put("native", BuildConfig.NATIVE);
                o.put("web", webBuild);
                o.put("apk", BuildConfig.VERSION_NAME);
                o.put("state", webState);
                o.put("apkState", apkState);
                o.put("remote", remoteBuild);
                o.put("remoteNative", remoteNative);
                o.put("done", done);
                o.put("total", total);
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        /** Procura agora uma versão nova do jogo. */
        @JavascriptInterface
        public void checkUpdate() { runOnUiThread(() -> checkWebUpdate()); }

        /** Reabre o jogo já com a versão baixada. */
        @JavascriptInterface
        public void applyUpdate() {
            runOnUiThread(() -> { freshStart = true; recreate(); });
        }

        /** Baixa o APK mais novo e abre o instalador do Android. */
        @JavascriptInterface
        public void installApk() { runOnUiThread(() -> downloadApk()); }

        /** O tema mudou (claro/escuro): pinta as barras do sistema. */
        @JavascriptInterface
        public void setTheme(final boolean dark) {
            runOnUiThread(() -> applyTheme(dark));
        }

        /** Menu de compartilhar do Android (convite para partida online). */
        @JavascriptInterface
        public void share(final String title, final String text) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_SUBJECT, title);
                i.putExtra(Intent.EXTRA_TEXT, text);
                try { startActivity(Intent.createChooser(i, title)); }
                catch (Exception e) { copy(text); }
            });
        }

        @JavascriptInterface
        public void copy(final String text) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Xadrez com o Clawd", text));
                if (Build.VERSION.SDK_INT < 33) Toast.makeText(MainActivity.this, "Copiado", Toast.LENGTH_SHORT).show();
            });
        }

        /** "Exportar progresso": abre o "Salvar como" do Android. */
        @JavascriptInterface
        public void saveFile(final String name, final String mime, final String content) {
            runOnUiThread(() -> {
                pendingSave = content;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, REQ_SAVE); }
                catch (Exception e) {
                    pendingSave = null;
                    Toast.makeText(MainActivity.this, "Não foi possível salvar o arquivo", Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_SAVE) {
            String content = pendingSave;
            pendingSave = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null || content == null) return;
            try (OutputStream os = getContentResolver().openOutputStream(data.getData(), "wt")) {
                if (os == null) throw new Exception("sem arquivo");
                os.write(content.getBytes(StandardCharsets.UTF_8));
                Toast.makeText(this, "Progresso salvo", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Não foi possível salvar o arquivo", Toast.LENGTH_LONG).show();
            }
        } else if (requestCode == REQ_OPEN) {
            ValueCallback<Uri[]> cb = fileCallback;
            fileCallback = null;
            if (cb == null) return;
            Uri u = resultCode == RESULT_OK && data != null ? data.getData() : null;
            cb.onReceiveValue(u != null ? new Uri[]{u} : null);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != REQ_MIC || pendingMic == null) return;
        PermissionRequest r = pendingMic;
        pendingMic = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else r.deny();
    }

    @SuppressWarnings("deprecation")
    private void applyTheme(boolean dark) {
        int bg = dark ? DARK : LIGHT;
        root.setBackgroundColor(bg);
        web.setBackgroundColor(bg);
        getWindow().setStatusBarColor(bg);
        getWindow().setNavigationBarColor(bg);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(dark ? 0 : mask, mask);
            }
        } else {
            View d = getWindow().getDecorView();
            int f = d.getSystemUiVisibility();
            f = dark ? (f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR & ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR)
                     : (f | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
            d.setSystemUiVisibility(f);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        DmJob.foreground = false;
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        DmJob.foreground = true;
        web.onResume();
        // voltou das configurações ("instalar apps desta fonte"): avisa o jogo
        if ("permission".equals(apkState)) { apkState = "idle"; notifyWeb(); }
        if (lastCheck > 0 && System.currentTimeMillis() - lastCheck > 6 * 3600_000L) checkWebUpdate();
    }

    // ------------------------------------------------------------------ atualização do jogo

    private static String readAll(InputStream in) throws Exception {
        try (InputStream i = in) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = i.read(buf)) > 0) b.write(buf, 0, n);
            return b.toString("UTF-8");
        }
    }

    private File webRoot() { return new File(getFilesDir(), "web"); }

    /** Qual versão usar ao abrir: a baixada (se for mais nova que a do APK e estiver completa) ou a do APK. */
    private void loadActiveVersion() {
        try { bundled = new JSONObject(readAll(getAssets().open("version.json"))); } catch (Exception e) { bundled = null; }
        int base = bundled != null ? bundled.optInt("build") : 0;
        webBuild = base;
        try {
            File cur = new File(webRoot(), "current");
            if (!cur.isFile()) return;
            File d = new File(webRoot(), readAll(new FileInputStream(cur)).trim());
            JSONObject m = new JSONObject(readAll(new FileInputStream(new File(d, "version.json"))));
            if (m.optInt("build") > base && m.optInt("native") <= BuildConfig.NATIVE) {
                activeDir = d;
                activeManifest = m;
                webBuild = m.optInt("build");
            }
        } catch (Exception ignored) { }
    }

    private void notifyWeb() {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.dispatchEvent(new Event('xadrez-update'))", null); });
    }

    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        c.setInstanceFollowRedirects(true);
        if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
        return c;
    }

    private static String hex(byte[] h) {
        StringBuilder sb = new StringBuilder();
        for (byte x : h) sb.append(String.format(Locale.ROOT, "%02x", x));
        return sb.toString();
    }

    /** Baixa um arquivo e confere o hash (arquivo corrompido ou trocado não entra). */
    private static void download(String url, File out, String sha) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        HttpURLConnection c = open(url);
        try (InputStream in = c.getInputStream(); OutputStream os = new FileOutputStream(out)) {
            byte[] buf = new byte[32768];
            int n;
            while ((n = in.read(buf)) > 0) { md.update(buf, 0, n); os.write(buf, 0, n); }
        } finally { c.disconnect(); }
        if (!hex(md.digest()).equals(sha)) { out.delete(); throw new Exception("hash"); }
    }

    private static void copy(File from, File to) throws Exception {
        try (InputStream in = new FileInputStream(from); OutputStream os = new FileOutputStream(to)) {
            byte[] buf = new byte[32768];
            int n;
            while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
        }
    }

    private static void deleteAll(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteAll(k);
        f.delete();
    }

    private void checkWebUpdate() {
        if (busy) return;
        busy = true;
        lastCheck = System.currentTimeMillis();
        webState = "checking";
        notifyWeb();
        new Thread(() -> {
            try {
                HttpURLConnection c = open(SITE + "version.json?t=" + System.currentTimeMillis());
                JSONObject remote;
                try { remote = new JSONObject(readAll(c.getInputStream())); } finally { c.disconnect(); }
                remoteBuild = remote.optInt("build");
                remoteNative = remote.optInt("native");
                int pending = readyBuild();
                if (remoteBuild <= Math.max(webBuild, pending)) { webState = pending > webBuild ? "ready" : "latest"; return; }
                // o jogo novo precisa de uma parte Android mais nova: só com o APK novo
                if (remoteNative > BuildConfig.NATIVE) { webState = "needApk"; return; }

                JSONObject files = remote.getJSONObject("files");
                JSONObject inApk = bundled != null ? bundled.optJSONObject("files") : null;
                JSONObject inActive = activeManifest != null ? activeManifest.optJSONObject("files") : null;
                File dir = new File(webRoot(), "b" + remoteBuild);
                deleteAll(dir);
                String canon = dir.getCanonicalPath() + File.separator;
                java.util.ArrayList<String> need = new java.util.ArrayList<>();
                for (Iterator<String> it = files.keys(); it.hasNext(); ) {
                    String k = it.next();
                    if (inApk != null && files.getString(k).equals(inApk.optString(k))) continue; // igual ao que veio no APK
                    need.add(k);
                }
                total = need.size();
                done = 0;
                webState = "downloading";
                notifyWeb();
                for (String k : need) {
                    String sha = files.getString(k);
                    File out = new File(dir, k);
                    if (!out.getCanonicalPath().startsWith(canon)) throw new Exception("caminho");
                    File parent = out.getParentFile();
                    if (parent != null) parent.mkdirs();
                    File old = activeDir != null ? new File(activeDir, k) : null;
                    if (old != null && inActive != null && sha.equals(inActive.optString(k)) && old.isFile()) copy(old, out);
                    else download(SITE + Uri.encode(k, "/") + "?v=" + sha.substring(0, 12), out, sha);
                    done++;
                    if (done % 3 == 0) notifyWeb();
                }
                try (OutputStream os = new FileOutputStream(new File(dir, "version.json"))) { os.write(remote.toString().getBytes(StandardCharsets.UTF_8)); }
                // troca de versão de uma vez só: grava num temporário e renomeia
                File tmp = new File(webRoot(), "current.tmp");
                try (OutputStream os = new FileOutputStream(tmp)) { os.write(dir.getName().getBytes(StandardCharsets.UTF_8)); }
                if (!tmp.renameTo(new File(webRoot(), "current"))) throw new Exception("rename");
                // limpa versões antigas (menos a que está aberta agora)
                File[] all = webRoot().listFiles();
                if (all != null) for (File f : all) {
                    if (f.isDirectory() && !f.equals(dir) && (activeDir == null || !f.equals(activeDir))) deleteAll(f);
                }
                webState = "ready";
            } catch (Exception e) {
                webState = "error";
            } finally {
                busy = false;
                notifyWeb();
            }
        }).start();
    }

    /** Build já baixado e esperando o app reabrir (0 = nenhum). */
    private int readyBuild() {
        try {
            File d = new File(webRoot(), readAll(new FileInputStream(new File(webRoot(), "current"))).trim());
            return new JSONObject(readAll(new FileInputStream(new File(d, "version.json")))).optInt("build");
        } catch (Exception e) { return 0; }
    }

    private static String mime(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        return "application/octet-stream";
    }

    // ------------------------------------------------------------------ atualização do APK

    private void downloadApk() {
        if ("downloading".equals(apkState) || "installing".equals(apkState)) return;
        // primeira vez: o Android pede para liberar "instalar apps desta fonte"
        if (!getPackageManager().canRequestPackageInstalls()) {
            apkState = "permission";
            notifyWeb();
            try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); }
            catch (Exception e) { apkState = "error"; notifyWeb(); }
            return;
        }
        apkState = "downloading";
        done = 0;
        total = 0;
        notifyWeb();
        new Thread(() -> {
            try {
                HttpURLConnection c = open(APK_URL);
                long len = c.getContentLengthLong();
                total = (int) Math.max(0, len / 1024);
                PackageInstaller pi = getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                if (len > 0) params.setSize(len);
                int id = pi.createSession(params);
                try (PackageInstaller.Session session = pi.openSession(id)) {
                    try (InputStream in = c.getInputStream(); OutputStream os = session.openWrite("xadrez.apk", 0, len > 0 ? len : -1)) {
                        byte[] buf = new byte[65536];
                        int n;
                        long got = 0, lastNote = 0;
                        while ((n = in.read(buf)) > 0) {
                            os.write(buf, 0, n);
                            got += n;
                            done = (int) (got / 1024);
                            if (got - lastNote > 400_000) { lastNote = got; notifyWeb(); }
                        }
                        session.fsync(os);
                    } finally { c.disconnect(); }
                    Intent i = new Intent(this, MainActivity.class).setAction(ACTION_INSTALL).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    session.commit(PendingIntent.getActivity(this, 7, i, fl).getIntentSender());
                }
                apkState = "installing";
            } catch (Exception e) {
                apkState = "error";
            }
            notifyWeb();
        }).start();
    }

    /** Resposta do instalador: pede a confirmação da pessoa ("Atualizar este app?"). */
    @Override
    @SuppressWarnings("deprecation")
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String open = openHash(intent);
        if (!open.isEmpty()) { web.evaluateJavascript("location.hash=" + JSONObject.quote(open), null); return; }
        if (intent == null || !ACTION_INSTALL.equals(intent.getAction())) return;
        int st = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) {
                try { startActivity(confirm); return; } catch (Exception ignored) { }
            }
        }
        if (st != PackageInstaller.STATUS_SUCCESS) { apkState = "error"; notifyWeb(); }
    }

    // voltar navega dentro do app; na tela inicial, precisa apertar 2 vezes para sair
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) { web.goBack(); return; }
        long now = System.currentTimeMillis();
        if (now - lastBack < 2000) { super.onBackPressed(); return; }
        lastBack = now;
        Toast.makeText(this, "Aperte voltar de novo para sair", Toast.LENGTH_SHORT).show();
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
