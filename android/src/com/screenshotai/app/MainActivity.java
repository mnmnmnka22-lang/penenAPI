package com.screenshotai.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.media.MediaMetadataRetriever;
import android.provider.MediaStore;
import android.app.AlertDialog;
import android.content.DialogInterface;
import org.json.JSONArray;
import android.graphics.Color;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Handler;
import android.provider.Settings;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private boolean loaded = false;
    private final Handler uiH = new Handler();
    private final Map<String, HttpURLConnection> conns = new ConcurrentHashMap<String, HttpURLConnection>();
    private final Set<String> cancelled = java.util.Collections.synchronizedSet(new java.util.HashSet<String>());
    private WebView printView;
    private String sId, sName, sMime, sB64, sPath, mId;
    private File mFile;
    private boolean mPhoto;
    private final List<String> queued = new ArrayList<String>();

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Store.initLang(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        getWindow().setStatusBarColor(Color.BLACK);
        getWindow().setNavigationBarColor(Color.BLACK);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String url) {
                loaded = true;
                for (String js : queued) web.evaluateJavascript(js, null);
                queued.clear();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(Intent.createChooser(i, Store.L("Выбери картинки")), 1);
                } catch (Exception e) {
                    chooser = null;
                    return false;
                }
                return true;
            }
        });
        web.loadUrl("file:///android_asset/index.html");
        handleIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent it) {
        super.onNewIntent(it);
        handleIntent(it);
    }

    private void requestProjection() {
        MediaProjectionManager mm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        startActivityForResult(mm.createScreenCaptureIntent(), 2);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == 5 || req == 6) {
            final int rq = req;
            final String id = mId;
            final File f = mFile;
            final boolean photo = mPhoto;
            final Uri pick = (req == 6 && res == RESULT_OK && data != null) ? data.getData() : null;
            final boolean ok = (req == 5 && res == RESULT_OK) || pick != null;
            if (!ok) {
                if (f != null) f.delete();
                js("window.__cb(" + JSONObject.quote(id) + ",{\"status\":0,\"text\":\"\"})");
                return;
            }
            new Thread(new Runnable() {
                public void run() {
                    String out = null;
                    try {
                        if (rq == 5 && photo) out = photoToDataUrl(f);
                        else out = framesJson(rq == 6 ? null : f, pick);
                    } catch (Throwable t) { out = null; }
                    if (f != null && rq != 6) f.delete();
                    if (out == null) js("window.__cb(" + JSONObject.quote(id) + ",{\"status\":500,\"text\":\"Не удалось обработать файл\"})");
                    else js("window.__cb(" + JSONObject.quote(id) + ",{\"status\":200,\"text\":" + JSONObject.quote(out) + "})");
                }
            }).start();
            return;
        }
        if (req == 4) {
            final String id = sId, b64 = sB64, path = sPath;
            if (res == RESULT_OK && data != null && data.getData() != null) {
                final Uri u = data.getData();
                new Thread(new Runnable() {
                    public void run() {
                        boolean ok = false;
                        try {
                            OutputStream o = getContentResolver().openOutputStream(u);
                            if (path != null && path.length() > 0) {
                                InputStream in = new java.io.FileInputStream(path);
                                byte[] buf = new byte[16384];
                                int n;
                                while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
                                in.close();
                            } else o.write(Base64.decode(b64, Base64.DEFAULT));
                            o.close();
                            ok = true;
                        } catch (Exception e) { }
                        js("window.__cb(" + JSONObject.quote(id) + ",{\"status\":" + (ok ? 200 : 500) + ",\"text\":\"\"})");
                    }
                }).start();
            } else js("window.__cb(" + JSONObject.quote(id) + ",{\"status\":0,\"text\":\"\"})");
            return;
        }
        if (req == 3) {
            if (Settings.canDrawOverlays(this)) requestProjection();
            else Toast.makeText(this, Store.L("Без разрешения «Поверх других окон» плавающая кнопка не работает"), Toast.LENGTH_LONG).show();
            return;
        }
        if (req == 2) {
            if (res == RESULT_OK && data != null) {
                Intent s = new Intent(this, FloatService.class);
                s.putExtra("rc", res);
                s.putExtra("data", data);
                startService(s);
            } else Toast.makeText(this, Store.L("Запись экрана не разрешена"), Toast.LENGTH_SHORT).show();
            uiH.postDelayed(new Runnable() { public void run() { js("window.__floatState&&window.__floatState()"); } }, 900);
            return;
        }
        if (req == 1 && chooser != null) {
            Uri[] results = null;
            if (res == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    ClipData cd = data.getClipData();
                    results = new Uri[cd.getItemCount()];
                    for (int k = 0; k < results.length; k++) results[k] = cd.getItemAt(k).getUri();
                } else if (data.getData() != null) {
                    results = new Uri[] { data.getData() };
                }
            }
            chooser.onReceiveValue(results);
            chooser = null;
        }
    }

    @Override
    protected void onPause() { super.onPause(); if (web != null) web.onPause(); }

    @Override
    protected void onResume() { super.onResume(); if (web != null) web.onResume(); }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.__back&&window.__back())?'1':'0'", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                if (v == null || !v.contains("1")) moveTaskToBack(true);
            }
        });
    }

    private void js(final String code) {
        runOnUiThread(new Runnable() {
            public void run() {
                if (loaded) web.evaluateJavascript(code, null); else queued.add(code);
            }
        });
    }

    private void handleIntent(Intent it) {
        if (it == null) return;
        String a = it.getAction(), t = it.getType();
        if (Intent.ACTION_SEND.equals(a) && t != null) {
            if (t.startsWith("image/")) {
                Uri u = (Uri) it.getParcelableExtra(Intent.EXTRA_STREAM);
                if (u != null) pushImage(u);
            } else if (t.startsWith("text/")) {
                String tx = it.getStringExtra(Intent.EXTRA_TEXT);
                if (tx != null) js("window.__sharedText&&window.__sharedText(" + JSONObject.quote(tx) + ")");
            }
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(a)) {
            ArrayList<Uri> l = it.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (l != null) for (Uri u : l) pushImage(u);
        }
    }

    private void pushImage(final Uri u) {
        new Thread(new Runnable() {
            public void run() {
                try {
                    InputStream in = getContentResolver().openInputStream(u);
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    byte[] buf = new byte[16384];
                    int n, total = 0;
                    while ((n = in.read(buf)) > 0) {
                        bo.write(buf, 0, n);
                        total += n;
                        if (total > 12 * 1024 * 1024) break;
                    }
                    in.close();
                    String mime = getContentResolver().getType(u);
                    if (mime == null) mime = "image/png";
                    String b64 = Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP);
                    js("window.__shared&&window.__shared('data:" + mime + ";base64," + b64 + "')");
                } catch (Exception e) {
                    js("window.__sharedText&&window.__sharedText(" + JSONObject.quote(Store.L("Не удалось открыть картинку")) + ")");
                }
            }
        }).start();
    }

    public class Bridge {
        @JavascriptInterface
        public void post(final String id, final String url, final String key, final String body) {
            request(id, url, key, body);
        }

        @JavascriptInterface
        public void get(final String id, final String url, final String key) {
            request(id, url, key, null);
        }

        @JavascriptInterface
        public void setConf(String json) { Store.setConf(MainActivity.this, json); }

        @JavascriptInterface
        public String fs(String op, String args) { return Store.fs(MainActivity.this, op, args); }

        @JavascriptInterface
        public boolean floatOn() { return FloatService.running; }

        @JavascriptInterface
        public void startFloat() {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (FloatService.running) return;
                    if (!Settings.canDrawOverlays(MainActivity.this)) {
                        Toast.makeText(MainActivity.this, Store.L("Включи «Поверх других окон» для penenAPI и вернись назад"), Toast.LENGTH_LONG).show();
                        startActivityForResult(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())), 3);
                    } else requestProjection();
                }
            });
        }

        @JavascriptInterface
        public void stopFloat() {
            runOnUiThread(new Runnable() {
                public void run() {
                    stopService(new Intent(MainActivity.this, FloatService.class));
                    uiH.postDelayed(new Runnable() { public void run() { js("window.__floatState&&window.__floatState()"); } }, 500);
                }
            });
        }

        @JavascriptInterface
        public void shotInApp() {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (!FloatService.running) {
                        Toast.makeText(MainActivity.this, Store.L("Сначала включи плавающую кнопку в настройках"), Toast.LENGTH_LONG).show();
                        return;
                    }
                    moveTaskToBack(true);
                    uiH.postDelayed(new Runnable() {
                        public void run() {
                            FloatService.captureFor(new FloatService.ShotCb() {
                                public void done(String url) {
                                    Intent i = new Intent(MainActivity.this, MainActivity.class);
                                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
                                    startActivity(i);
                                    if (url != null) js("window.__shared&&window.__shared(" + JSONObject.quote(url) + ")");
                                    else js("window.__sharedText&&window.__sharedText(" + JSONObject.quote(Store.L("Не удалось сделать скриншот")) + ")");
                                }
                            });
                        }
                    }, 700);
                }
            });
        }

        @JavascriptInterface
        public String setKey(String k) { return Store.setSecret(MainActivity.this, k); }

        @JavascriptInterface
        public boolean hasKey() { return Store.secret(MainActivity.this).length() > 0; }

        @JavascriptInterface
        public void clearKey() { Store.clearSecret(MainActivity.this); }

        @JavascriptInterface
        public void setProvider(final String url) {
            runOnUiThread(new Runnable() {
                public void run() {
                    final String h = Store.hostOf(url);
                    if (h.length() == 0 || Store.hostAllowed(MainActivity.this, url)) return;
                    boolean local = h.equals("localhost") || h.equals("127.0.0.1");
                    if (!url.startsWith("https://") && !(local && url.startsWith("http://"))) return;
                    new AlertDialog.Builder(MainActivity.this)
                        .setTitle(Store.L("Новый адрес провайдера"))
                        .setMessage(Store.L("Отправлять ваш API-ключ на «") + h + Store.L("»? Разрешай, только если доверяешь этому серверу."))
                        .setPositiveButton(Store.L("Разрешить"), new DialogInterface.OnClickListener() {
                            public void onClick(DialogInterface d, int w) { Store.approveHost(MainActivity.this, h); }
                        })
                        .setNegativeButton(Store.L("Отмена"), null).show();
                }
            });
        }

        @JavascriptInterface
        public void media(final String id, final String kind) {
            runOnUiThread(new Runnable() {
                public void run() {
                    mId = id;
                    try {
                        if (kind.equals("pickvideo")) {
                            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                            i.addCategory(Intent.CATEGORY_OPENABLE);
                            i.setType("video/*");
                            startActivityForResult(Intent.createChooser(i, Store.L("Выбери видео")), 6);
                            return;
                        }
                        boolean photo = kind.equals("photo");
                        File dir = new File(getCacheDir(), "cam");
                        dir.mkdirs();
                        mFile = new File(dir, "m" + System.currentTimeMillis() + (photo ? ".jpg" : ".mp4"));
                        mFile.createNewFile();
                        Uri u = Uri.parse("content://com.screenshotai.app.cam/" + mFile.getName());
                        Intent i = new Intent(photo ? MediaStore.ACTION_IMAGE_CAPTURE : MediaStore.ACTION_VIDEO_CAPTURE);
                        i.putExtra(MediaStore.EXTRA_OUTPUT, u);
                        i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        i.setClipData(ClipData.newRawUri("", u));
                        mPhoto = photo;
                        startActivityForResult(i, 5);
                    } catch (Exception e) {
                        js("window.__cb(" + JSONObject.quote(id) + ",{\"status\":0,\"text\":" + JSONObject.quote(String.valueOf(e)) + "})");
                    }
                }
            });
        }

        @JavascriptInterface
        public void stream(final String id, final String url, final String key, final String body) {
            new Thread(new Runnable() {
                public void run() {
                    int status = 0;
                    String err = "";
                    HttpURLConnection c = null;
                    try {
                        String k = Store.resolveKey(MainActivity.this, url, key);
                        c = (HttpURLConnection) new URL(url).openConnection();
                        c.setInstanceFollowRedirects(false);
                        conns.put(id, c);
                        c.setConnectTimeout(30000);
                        c.setReadTimeout(300000);
                        c.setRequestMethod("POST");
                        if (k.length() > 0) c.setRequestProperty("Authorization", "Bearer " + k);
                        c.setRequestProperty("Accept", "text/event-stream");
                        c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                        byte[] bytes = body.getBytes("UTF-8");
                        c.setDoOutput(true);
                        c.setFixedLengthStreamingMode(bytes.length);
                        OutputStream o = c.getOutputStream();
                        o.write(bytes);
                        o.close();
                        status = c.getResponseCode();
                        InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
                        if (in != null) {
                            InputStreamReader r = new InputStreamReader(in, "UTF-8");
                            char[] buf = new char[4096];
                            int n;
                            while ((n = r.read(buf)) > 0) {
                                js("window.__sev(" + JSONObject.quote(id) + ",'chunk'," + JSONObject.quote(new String(buf, 0, n)) + ")");
                            }
                            r.close();
                        }
                    } catch (Exception e) {
                        err = String.valueOf(e);
                    } finally {
                        conns.remove(id);
                        if (c != null) c.disconnect();
                    }
                    boolean was = cancelled.remove(id);
                    js("window.__sev(" + JSONObject.quote(id) + ",'done',{\"status\":" + (was ? -1 : status) + ",\"error\":" + JSONObject.quote(was ? "" : err) + "})");
                }
            }).start();
        }

        @JavascriptInterface
        public void cancel(String id) {
            cancelled.add(id);
            HttpURLConnection c = conns.get(id);
            if (c != null) c.disconnect();
        }

        @JavascriptInterface
        public void download(final String id, final String url, final String key, final String ext) {
            new Thread(new Runnable() {
                public void run() {
                    int status = 0;
                    String text;
                    HttpURLConnection c = null;
                    try {
                        String k = Store.resolveKey(MainActivity.this, url, key);
                        String cur = url;
                        for (int hop = 0; hop < 4; hop++) {
                            c = (HttpURLConnection) new URL(cur).openConnection();
                            c.setInstanceFollowRedirects(false);
                            c.setConnectTimeout(30000);
                            c.setReadTimeout(300000);
                            if (k.length() > 0 && Store.hostOf(cur).equals(Store.hostOf(url))) c.setRequestProperty("Authorization", "Bearer " + k);
                            status = c.getResponseCode();
                            if (status >= 300 && status < 400 && c.getHeaderField("Location") != null) {
                                cur = new URL(new URL(cur), c.getHeaderField("Location")).toString();
                                c.disconnect();
                                continue;
                            }
                            break;
                        }
                        if (status >= 200 && status < 300) {
                            File dir = new File(getFilesDir(), "media");
                            dir.mkdirs();
                            File f = new File(dir, System.currentTimeMillis() + "." + ext.replaceAll("[^A-Za-z0-9]", ""));
                            InputStream in = c.getInputStream();
                            FileOutputStream o = new FileOutputStream(f);
                            byte[] buf = new byte[32768];
                            int n;
                            while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
                            o.close();
                            in.close();
                            text = f.getAbsolutePath();
                        } else text = "HTTP " + status;
                    } catch (Exception e) {
                        status = 0;
                        text = String.valueOf(e);
                    } finally {
                        if (c != null) c.disconnect();
                    }
                    js("window.__cb(" + JSONObject.quote(id) + ",{\"status\":" + status + ",\"text\":" + JSONObject.quote(text) + "})");
                }
            }).start();
        }

        @JavascriptInterface
        public void saveAs(final String id, final String name, final String mime, final String b64, final String path) {
            runOnUiThread(new Runnable() {
                public void run() {
                    sId = id; sName = name; sMime = mime; sB64 = b64; sPath = path;
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType(mime);
                    i.putExtra(Intent.EXTRA_TITLE, name);
                    try { startActivityForResult(i, 4); }
                    catch (Exception e) { js("window.__cb(" + JSONObject.quote(id) + ",{\"status\":0,\"text\":\"\"})"); }
                }
            });
        }

        @JavascriptInterface
        public void printPdf(final String html, final String title) {
            runOnUiThread(new Runnable() {
                public void run() {
                    final WebView w = new WebView(MainActivity.this);
                    printView = w;
                    w.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(WebView v, String u) {
                            android.print.PrintManager pm = (android.print.PrintManager) getSystemService(Context.PRINT_SERVICE);
                            pm.print(title, v.createPrintDocumentAdapter(title), null);
                        }
                    });
                    w.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
                }
            });
        }

        @JavascriptInterface
        public void preview(final String html, final String title) {
            runOnUiThread(new Runnable() {
                public void run() {
                    PreviewActivity.HTML = html;
                    Intent i = new Intent(MainActivity.this, PreviewActivity.class);
                    i.putExtra("title", title);
                    startActivity(i);
                }
            });
        }

        @JavascriptInterface
        public void copy(final String text) {
            runOnUiThread(new Runnable() {
                public void run() {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    cm.setPrimaryClip(ClipData.newPlainText("penenAPI", text));
                    Toast.makeText(MainActivity.this, Store.L("Скопировано"), Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void bars(final String hex, final boolean light) {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        int c = Color.parseColor(hex);
                        getWindow().setStatusBarColor(c);
                        getWindow().setNavigationBarColor(c);
                        web.setBackgroundColor(c);
                        int f = light ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : 0;
                        getWindow().getDecorView().setSystemUiVisibility(f);
                    } catch (Exception e) { }
                }
            });
        }
    }

    private String photoToDataUrl(File f) {
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(f.getPath(), o);
            int s = 1, mx = Math.max(o.outWidth, o.outHeight);
            while (mx / s > 2400) s *= 2;
            o = new BitmapFactory.Options();
            o.inSampleSize = s;
            Bitmap b = BitmapFactory.decodeFile(f.getPath(), o);
            if (b == null) return null;
            int deg = 0;
            try {
                int ori = new ExifInterface(f.getPath()).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
                if (ori == 6) deg = 90; else if (ori == 3) deg = 180; else if (ori == 8) deg = 270;
            } catch (Exception e) { }
            Matrix m = new Matrix();
            if (deg != 0) m.postRotate(deg);
            float k = Math.min(1f, 1600f / Math.max(b.getWidth(), b.getHeight()));
            m.postScale(k, k);
            Bitmap r = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            r.compress(Bitmap.CompressFormat.JPEG, 88, bo);
            return "data:image/jpeg;base64," + Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP);
        } catch (Throwable t) { return null; }
    }

    /** Берёт 6 кадров по ходу видео и возвращает JSON-массив data-URL. */
    private String framesJson(File f, Uri pick) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            if (f != null) r.setDataSource(f.getPath()); else r.setDataSource(this, pick);
            long dur = Long.parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
            int n = 6;
            JSONArray a = new JSONArray();
            for (int i = 0; i < n; i++) {
                long us = (long) ((i + 0.5) / n * dur * 1000);
                Bitmap b = r.getFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
                if (b == null) continue;
                float k = Math.min(1f, 1024f / Math.max(b.getWidth(), b.getHeight()));
                Bitmap s = k < 1f ? Bitmap.createScaledBitmap(b, Math.round(b.getWidth() * k), Math.round(b.getHeight() * k), true) : b;
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                s.compress(Bitmap.CompressFormat.JPEG, 80, bo);
                a.put("data:image/jpeg;base64," + Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP));
            }
            return a.length() == 0 ? null : a.toString();
        } catch (Throwable t) { return null; }
        finally { try { r.release(); } catch (Exception e) { } }
    }

    private void request(final String id, final String url, final String key, final String body) {
        new Thread(new Runnable() {
            public void run() {
                String[] r = Store.http(MainActivity.this, url, key, body);
                js("window.__cb(\"" + id + "\",{\"status\":" + r[0] + ",\"text\":" + JSONObject.quote(r[1]) + "})");
            }
        }).start();
    }
}
