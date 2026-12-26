package com.screenshotai.app;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import org.json.JSONArray;
import org.json.JSONObject;

public class FloatService extends Service {
    interface ShotCb { void done(String dataUrl); }

    static volatile boolean running = false;
    static FloatService inst;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Object lock = new Object();
    private WindowManager wm;
    private MediaProjection mp;
    private VirtualDisplay vd;
    private ImageReader ir;
    private Image latest;
    private int sw, sh, dpi;
    private float density = 2f;

    private TextView bubble;
    private WindowManager.LayoutParams blp;
    private LinearLayout card;
    private WindowManager.LayoutParams clp;
    private TextView answer;
    private EditText input;
    private boolean cardAttached = false, bubbleAttached = false, busy = false;
    private String lastAnswer = "";
    private final JSONArray hist = new JSONArray();

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent it, int flags, int startId) {
        if (it != null && "stop".equals(it.getAction())) { stopSelf(); return START_NOT_STICKY; }
        Store.initLang(this);
        if (running || it == null) return START_NOT_STICKY;
        try {
            wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
            startFg();
            int rc = it.getIntExtra("rc", 0);
            Intent data = (Intent) it.getParcelableExtra("data");
            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            mp = mpm.getMediaProjection(rc, data);
            mp.registerCallback(new MediaProjection.Callback() {
                @Override
                public void onStop() { ui.post(new Runnable() { public void run() { stopSelf(); } }); }
            }, ui);
            initMetrics();
            showBubble();
            touch();
            running = true;
            inst = this;
        } catch (Throwable e) {
            Toast.makeText(this, Store.L("Не удалось запустить: ") + e, Toast.LENGTH_LONG).show();
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private void startFg() {
        Notification.Builder b = new Notification.Builder(this);
        b.setContentTitle("penenAPI");
        b.setContentText(Store.L("Плавающая кнопка включена"));
        b.setSmallIcon(getApplicationInfo().icon);
        b.setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), 0));
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                Object nm = getSystemService("notification");
                Class<?> chC = Class.forName("android.app.NotificationChannel");
                Object ch = chC.getConstructor(String.class, CharSequence.class, int.class).newInstance("float", Store.L("Плавающая кнопка"), 2);
                nm.getClass().getMethod("createNotificationChannel", chC).invoke(nm, ch);
                b.getClass().getMethod("setChannelId", String.class).invoke(b, "float");
            } catch (Throwable t) { }
        }
        Notification n = b.build();
        if (Build.VERSION.SDK_INT >= 29) {
            try {
                getClass().getMethod("startForeground", int.class, Notification.class, int.class).invoke(this, 1, n, 32);
                return;
            } catch (Throwable t) { }
        }
        startForeground(1, n);
    }

    private void initMetrics() {
        DisplayMetrics m = new DisplayMetrics();
        wm.getDefaultDisplay().getRealMetrics(m);
        sw = m.widthPixels; sh = m.heightPixels; dpi = m.densityDpi; density = m.density;
    }

    /** Виртуальный дисплей живёт только в момент съёмки — в простое приложение не тратит заряд. */
    private void startDisplay() {
        initMetrics();
        ir = ImageReader.newInstance(sw, sh, PixelFormat.RGBA_8888, 3);
        ir.setOnImageAvailableListener(new ImageReader.OnImageAvailableListener() {
            @Override
            public void onImageAvailable(ImageReader r) {
                Image im = null;
                try { im = r.acquireLatestImage(); } catch (Exception e) { }
                if (im == null) return;
                synchronized (lock) {
                    if (latest != null) latest.close();
                    latest = im;
                }
            }
        }, ui);
        vd = mp.createVirtualDisplay("penenAPI", sw, sh, dpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, ir.getSurface(), null, null);
    }

    private void teardownDisplay() {
        synchronized (lock) { if (latest != null) { latest.close(); latest = null; } }
        try { if (vd != null) vd.release(); } catch (Exception e) { }
        try { if (ir != null) ir.close(); } catch (Exception e) { }
        vd = null; ir = null;
    }

    // автоотключение кнопки после 20 минут без использования
    private final Runnable idleStop = new Runnable() {
        public void run() { Toast.makeText(FloatService.this, Store.L("Плавающая кнопка выключена из-за бездействия"), Toast.LENGTH_LONG).show(); stopSelf(); }
    };
    private void touch() { ui.removeCallbacks(idleStop); ui.postDelayed(idleStop, 20 * 60 * 1000L); }

    private int dp(int v) { return (int) (v * density + 0.5f); }

    private int col(String k, String def) {
        try {
            JSONObject c = Store.conf(this).optJSONObject("colors");
            return Color.parseColor(c != null ? c.optString(k, def) : def);
        } catch (Exception e) {
            try { return Color.parseColor(def); } catch (Exception x) { return Color.BLACK; }
        }
    }

    private int overlayType() { return Build.VERSION.SDK_INT >= 26 ? 2038 : WindowManager.LayoutParams.TYPE_PHONE; }

    // ---------- пузырёк ----------
    private void showBubble() {
        bubble = new TextView(this);
        bubble.setText("📷");
        bubble.setTextSize(22);
        bubble.setGravity(Gravity.CENTER);
        bubble.setTextColor(col("onacc", "#ffffff"));
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);
        g.setColor(col("a", "#7c5cff"));
        g.setStroke(dp(2), col("text", "#ffffff"));
        bubble.setBackground(g);
        blp = new WindowManager.LayoutParams(dp(56), dp(56), overlayType(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL, PixelFormat.TRANSLUCENT);
        blp.gravity = Gravity.TOP | Gravity.START;
        blp.x = sw - dp(72);
        blp.y = sh / 3;
        bubble.setOnTouchListener(new View.OnTouchListener() {
            float dx, dy; int sx, sy; boolean moved; long down;
            @Override
            public boolean onTouch(View v, MotionEvent e) {
                int a = e.getAction();
                if (a == MotionEvent.ACTION_DOWN) {
                    sx = blp.x; sy = blp.y; dx = e.getRawX(); dy = e.getRawY(); moved = false; down = SystemClock.uptimeMillis();
                    return true;
                } else if (a == MotionEvent.ACTION_MOVE) {
                    float mx = e.getRawX() - dx, my = e.getRawY() - dy;
                    if (Math.abs(mx) > dp(6) || Math.abs(my) > dp(6)) moved = true;
                    if (moved) { blp.x = (int) (sx + mx); blp.y = (int) (sy + my); try { wm.updateViewLayout(bubble, blp); } catch (Exception x) { } }
                    return true;
                } else if (a == MotionEvent.ACTION_UP) {
                    if (!moved) {
                        if (SystemClock.uptimeMillis() - down > 600) openApp(); else shotAndAsk();
                    }
                    return true;
                }
                return false;
            }
        });
        try { wm.addView(bubble, blp); bubbleAttached = true; }
        catch (Throwable t) { Toast.makeText(this, Store.L("Нет разрешения «Поверх других окон»"), Toast.LENGTH_LONG).show(); stopSelf(); }
    }

    private void openApp() {
        Intent i = new Intent(this, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        startActivity(i);
    }

    // ---------- карточка с ответом ----------
    private TextView btn(String t, int color) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextColor(color);
        v.setTextSize(17);
        v.setGravity(Gravity.CENTER);
        v.setPadding(dp(10), dp(4), dp(10), dp(4));
        return v;
    }

    private void buildCard() {
        int bg = col("bg", "#000000"), tx = col("text", "#f2f2f2"), ac = col("a", "#7c5cff"), line = col("line", "#242424"), mut = col("mut", "#8a8a8a"), pn = col("panel", "#0b0b0b"), on = col("onacc", "#000000");
        card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable g = new GradientDrawable();
        g.setColor(bg); g.setCornerRadius(dp(22)); g.setStroke(dp(1), line);
        card.setBackground(g);
        card.setPadding(dp(12), dp(8), dp(12), dp(10));

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = new TextView(this);
        title.setText("penenAPI");
        title.setTextColor(tx); title.setTextSize(14);
        head.addView(title, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        TextView less = btn("−", mut), more = btn("+", mut), cp = btn("⧉", mut), off = btn("⏻", mut), x = btn("✕", mut);
        head.addView(less); head.addView(more); head.addView(cp); head.addView(off); head.addView(x);
        card.addView(head, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        less.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { setOpacity(-0.1f); } });
        more.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { setOpacity(0.1f); } });
        cp.setOnClickListener(new View.OnClickListener() { public void onClick(View v) {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            cm.setPrimaryClip(ClipData.newPlainText("penenAPI", lastAnswer));
            Toast.makeText(FloatService.this, Store.L("Скопировано"), Toast.LENGTH_SHORT).show();
        } });
        off.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { stopSelf(); } });
        x.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { hideCard(); } });
        head.setOnTouchListener(new View.OnTouchListener() {
            float dx, dy; int sx, sy;
            @Override
            public boolean onTouch(View v, MotionEvent e) {
                int a = e.getAction();
                if (a == MotionEvent.ACTION_DOWN) { sx = clp.x; sy = clp.y; dx = e.getRawX(); dy = e.getRawY(); return true; }
                if (a == MotionEvent.ACTION_MOVE) { clp.x = (int) (sx + e.getRawX() - dx); clp.y = (int) (sy + e.getRawY() - dy); try { wm.updateViewLayout(card, clp); } catch (Exception z) { } return true; }
                return true;
            }
        });

        ScrollView sc = new ScrollView(this);
        answer = new TextView(this);
        answer.setTextColor(tx); answer.setTextSize(15); answer.setLineSpacing(0, 1.15f);
        answer.setPadding(dp(2), dp(6), dp(2), dp(6));
        sc.addView(answer);
        card.addView(sc, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        answer.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { setFocusable(false); } });

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        input = new EditText(this);
        input.setHint(Store.L("Спросить ещё…"));
        input.setHintTextColor(mut); input.setTextColor(tx); input.setTextSize(14);
        input.setMaxLines(3);
        GradientDrawable ig = new GradientDrawable();
        ig.setColor(pn); ig.setCornerRadius(dp(14)); ig.setStroke(dp(1), line);
        input.setBackground(ig);
        input.setPadding(dp(10), dp(6), dp(10), dp(6));
        input.setOnTouchListener(new View.OnTouchListener() {
            public boolean onTouch(View v, MotionEvent e) { if (e.getAction() == MotionEvent.ACTION_DOWN) setFocusable(true); return false; }
        });
        row.addView(input, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        TextView cam = btn("📷", tx), send = btn("➤", on);
        GradientDrawable sg = new GradientDrawable();
        sg.setColor(ac); sg.setCornerRadius(dp(14));
        send.setBackground(sg);
        row.addView(cam);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        slp.leftMargin = dp(4);
        row.addView(send, slp);
        LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        rlp.topMargin = dp(6);
        card.addView(row, rlp);
        cam.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { setFocusable(false); shotAndAsk(); } });
        send.setOnClickListener(new View.OnClickListener() { public void onClick(View v) {
            String t = input.getText().toString().trim();
            if (t.length() == 0) return;
            input.setText("");
            setFocusable(false);
            ask(t, null);
        } });

        int w = Math.min(sw - dp(20), dp(440));
        clp = new WindowManager.LayoutParams(w, (int) (sh * 0.5f), overlayType(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL, PixelFormat.TRANSLUCENT);
        clp.gravity = Gravity.TOP | Gravity.START;
        clp.x = (sw - w) / 2;
        clp.y = sh / 5;
        card.setAlpha(Store.prefs(this).getFloat("fop", 0.95f));
    }

    private void showCard() {
        if (card == null) buildCard();
        if (!cardAttached) {
            try { wm.addView(card, clp); cardAttached = true; } catch (Throwable t) { Toast.makeText(this, Store.L("Не удалось показать окно: ") + t, Toast.LENGTH_LONG).show(); }
        }
        card.setVisibility(View.VISIBLE);
    }

    private void hideCard() {
        setFocusable(false);
        if (card != null && cardAttached) { try { wm.removeView(card); } catch (Exception e) { } cardAttached = false; }
    }

    private void setOpacity(float d) {
        float a = Math.max(0.3f, Math.min(1f, Store.prefs(this).getFloat("fop", 0.95f) + d));
        Store.prefs(this).edit().putFloat("fop", a).apply();
        if (card != null) card.setAlpha(a);
    }

    private void setFocusable(boolean f) {
        if (card == null || !cardAttached) return;
        if (f) { clp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE; clp.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_PAN; }
        else { clp.flags |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE; clp.softInputMode = 0; }
        try { wm.updateViewLayout(card, clp); } catch (Exception e) { }
        InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (f) {
            input.requestFocus();
            ui.postDelayed(new Runnable() { public void run() { InputMethodManager m = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE); m.showSoftInput(input, 0); } }, 120);
        } else {
            imm.hideSoftInputFromWindow(input.getWindowToken(), 0);
        }
    }

    // ---------- скриншот ----------
    private Bitmap grab() {
        synchronized (lock) {
            if (latest == null) return null;
            try {
                Image.Plane p = latest.getPlanes()[0];
                ByteBuffer b = p.getBuffer();
                int ps = p.getPixelStride(), rs = p.getRowStride(), w = latest.getWidth(), h = latest.getHeight();
                Bitmap bm = Bitmap.createBitmap(rs / ps, h, Bitmap.Config.ARGB_8888);
                b.rewind();
                bm.copyPixelsFromBuffer(b);
                Bitmap out = Bitmap.createBitmap(bm, 0, 0, w, h);
                bm.recycle();
                return out;
            } catch (Throwable t) { return null; }
        }
    }

    private String toDataUrl(Bitmap bm) {
        int w = bm.getWidth(), h = bm.getHeight();
        float k = Math.min(1f, 1600f / Math.max(w, h));
        Bitmap s = k < 1f ? Bitmap.createScaledBitmap(bm, Math.round(w * k), Math.round(h * k), true) : bm;
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        s.compress(Bitmap.CompressFormat.JPEG, 85, bo);
        return "data:image/jpeg;base64," + Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP);
    }

    void capture(final ShotCb cb) {
        touch();
        ui.post(new Runnable() {
            public void run() {
                if (bubble != null) bubble.setVisibility(View.INVISIBLE);
                if (card != null) card.setVisibility(View.INVISIBLE);
                ui.postDelayed(new Runnable() {
                    public void run() {
                        try { startDisplay(); } catch (Throwable t) { restore(); cb.done(null); return; }
                        final long t0 = SystemClock.uptimeMillis();
                        ui.post(new Runnable() {
                            public void run() {
                                boolean have;
                                synchronized (lock) { have = latest != null; }
                                if (have || SystemClock.uptimeMillis() - t0 > 2200) {
                                    new Thread(new Runnable() {
                                        public void run() {
                                            Bitmap bm = grab();
                                            final String url = bm == null ? null : toDataUrl(bm);
                                            ui.post(new Runnable() {
                                                public void run() { teardownDisplay(); restore(); cb.done(url); }
                                            });
                                        }
                                    }).start();
                                } else ui.postDelayed(this, 60);
                            }
                        });
                    }
                }, 200);
            }
        });
    }

    private void restore() {
        if (bubble != null) bubble.setVisibility(View.VISIBLE);
        if (card != null) card.setVisibility(View.VISIBLE);
    }

    static void captureFor(ShotCb cb) {
        if (inst == null) cb.done(null); else inst.capture(cb);
    }

    private void shotAndAsk() {
        if (busy) return;
        capture(new ShotCb() {
            public void done(String url) {
                if (url == null) { Toast.makeText(FloatService.this, Store.L("Не удалось сделать скриншот"), Toast.LENGTH_SHORT).show(); return; }
                String p = Store.conf(FloatService.this).optString("shotp", "");
                if (p.length() == 0) p = Store.L("Что на скриншоте? Если там задача или вопрос — реши/ответь.");
                ask(p, url);
            }
        });
    }

    // ---------- запрос к нейросети ----------
    private JSONArray messages() throws Exception {
        JSONObject c = Store.conf(this);
        JSONArray out = new JSONArray();
        String sys = c.optString("sys", "");
        if (sys.length() > 0) out.put(new JSONObject().put("role", "system").put("content", sys));
        int keep = 2;
        for (int i = hist.length() - 1; i >= 0; i--) {
            JSONObject m = hist.getJSONObject(i);
            Object ct = m.get("content");
            JSONObject o = new JSONObject();
            o.put("role", m.getString("role"));
            if (ct instanceof JSONArray) {
                if (keep-- > 0) o.put("content", ct);
                else {
                    JSONArray a = (JSONArray) ct;
                    String t = Store.L("[скриншот]");
                    for (int k = 0; k < a.length(); k++) if ("text".equals(a.getJSONObject(k).optString("type"))) t = a.getJSONObject(k).optString("text");
                    o.put("content", t);
                }
            } else o.put("content", ct);
            out.put(o);
        }
        // порядок: system, затем история от старых к новым
        JSONArray res = new JSONArray();
        int start = 0;
        if (sys.length() > 0) { res.put(out.get(0)); start = 1; }
        for (int i = out.length() - 1; i >= start; i--) res.put(out.get(i));
        return res;
    }

    private void ask(String text, String imageUrl) {
        if (busy) return;
        touch();
        busy = true;
        showCard();
        answer.setText(Store.L("Думаю…"));
        try {
            JSONObject u = new JSONObject();
            u.put("role", "user");
            if (imageUrl != null) {
                JSONArray parts = new JSONArray();
                parts.put(new JSONObject().put("type", "text").put("text", text));
                parts.put(new JSONObject().put("type", "image_url").put("image_url", new JSONObject().put("url", imageUrl)));
                u.put("content", parts);
            } else u.put("content", text);
            hist.put(u);
            final JSONObject c = Store.conf(this);
            if (Store.secret(this).length() == 0) { answer.setText(Store.L("Нет API-ключа. Открой приложение и вставь его в настройках.")); busy = false; hist.remove(hist.length() - 1); return; }
            String base = c.optString("baseEff", "https://routerai.ru/api/v1");
            final String url = base.replaceAll("/+$", "") + "/chat/completions";
            JSONObject body = new JSONObject();
            body.put("model", c.optString("model", "deepseek/deepseek-v4-pro"));
            body.put("messages", messages());
            final String bodyStr = body.toString();
            new Thread(new Runnable() {
                public void run() {
                    final String[] r = Store.http(FloatService.this, url, "@secure", bodyStr);
                    ui.post(new Runnable() {
                        public void run() { finish(r); }
                    });
                }
            }).start();
        } catch (Exception e) {
            busy = false;
            answer.setText(Store.L("Ошибка: ") + e);
        }
    }

    private void finish(String[] r) {
        busy = false;
        int st = 0;
        try { st = Integer.parseInt(r[0]); } catch (Exception e) { }
        if (st >= 200 && st < 300) {
            try {
                String a = new JSONObject(r[1]).getJSONArray("choices").getJSONObject(0).getJSONObject("message").optString("content", "");
                lastAnswer = a;
                hist.put(new JSONObject().put("role", "assistant").put("content", a));
                answer.setText(a.replace("**", ""));
                return;
            } catch (Exception e) { }
        }
        try { hist.remove(hist.length() - 1); } catch (Exception e) { }
        String t = r[1] == null ? "" : r[1];
        answer.setText(Store.L("Ошибка ") + st + ": " + (t.length() > 400 ? t.substring(0, 400) : t));
    }

    @Override
    public void onDestroy() {
        running = false;
        inst = null;
        ui.removeCallbacks(idleStop);
        try { if (bubbleAttached) wm.removeView(bubble); } catch (Exception e) { }
        try { if (cardAttached) wm.removeView(card); } catch (Exception e) { }
        synchronized (lock) { if (latest != null) { latest.close(); latest = null; } }
        try { if (vd != null) vd.release(); } catch (Exception e) { }
        try { if (ir != null) ir.close(); } catch (Exception e) { }
        try { if (mp != null) mp.stop(); } catch (Exception e) { }
        super.onDestroy();
    }
}
