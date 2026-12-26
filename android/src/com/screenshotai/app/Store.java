package com.screenshotai.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyStore;
import java.util.HashSet;
import java.util.Set;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONArray;
import org.json.JSONObject;

final class Store {
    // ---------- язык нативных сообщений ----------
    static volatile boolean en = true;
    private static final java.util.HashMap<String, String> M = new java.util.HashMap<String, String>();
    static {
        M.put("Некорректный ключ", "Invalid key");
        M.put("Ключ нельзя отправлять на «", "The key cannot be sent to “");
        M.put("» — адрес не подтверждён в настройках", "” — the address is not approved in settings");
        M.put("Путь вне папки помощника", "Path is outside the assistant folder");
        M.put("Файл слишком большой", "File is too large");
        M.put("Этот файл недоступен", "This file is not available");
        M.put("Это не папка", "Not a folder");
        M.put("Это не файл", "Not a file");
        M.put("Бинарный файл", "Binary file");
        M.put("Это не картинка", "Not an image");
        M.put("Файлы такого типа создавать нельзя", "This file type cannot be created");
        M.put("Файл больше 5 МБ", "File is larger than 5 MB");
        M.put("По этому пути папка", "This path is a folder");
        M.put("Корневую папку удалять нельзя", "The root folder cannot be deleted");
        M.put("Неизвестная операция", "Unknown operation");
        M.put("Выбери картинки", "Choose pictures");
        M.put("Без разрешения «Поверх других окон» плавающая кнопка не работает", "The floating button does not work without the “Display over other apps” permission");
        M.put("Запись экрана не разрешена", "Screen recording was not allowed");
        M.put("Не удалось открыть картинку", "Could not open the image");
        M.put("Включи «Поверх других окон» для penenAPI и вернись назад", "Enable “Display over other apps” for penenAPI and come back");
        M.put("Сначала включи плавающую кнопку в настройках", "First enable the floating button in settings");
        M.put("Не удалось сделать скриншот", "Could not take a screenshot");
        M.put("Новый адрес провайдера", "New provider address");
        M.put("Отправлять ваш API-ключ на «", "Send your API key to “");
        M.put("»? Разрешай, только если доверяешь этому серверу.", "”? Allow only if you trust this server.");
        M.put("Разрешить", "Allow");
        M.put("Отмена", "Cancel");
        M.put("Выбери видео", "Choose a video");
        M.put("Скопировано", "Copied");
        M.put("Не удалось запустить: ", "Could not start: ");
        M.put("Плавающая кнопка включена", "Floating button is on");
        M.put("Плавающая кнопка", "Floating button");
        M.put("Плавающая кнопка выключена из-за бездействия", "Floating button turned off due to inactivity");
        M.put("Нет разрешения «Поверх других окон»", "No “Display over other apps” permission");
        M.put("Спросить ещё…", "Ask more…");
        M.put("Не удалось показать окно: ", "Could not show the window: ");
        M.put("Что на скриншоте? Если там задача или вопрос — реши/ответь.", "What is in the screenshot? If it contains a task or a question, solve/answer it.");
        M.put("[скриншот]", "[screenshot]");
        M.put("Думаю…", "Thinking…");
        M.put("Нет API-ключа. Открой приложение и вставь его в настройках.", "No API key. Open the app and paste it in Settings.");
        M.put("Ошибка: ", "Error: ");
        M.put("Ошибка ", "Error ");
        M.put("Приложение", "App");
        M.put("Файл больше 2 МБ", "File is larger than 2 MB");
        M.put("Бинарный файл, читать как текст нельзя", "Binary file, cannot be read as text");
        M.put("Картинка больше 5 МБ", "Image is larger than 5 MB");
        M.put("Нет содержимого", "No content");
        M.put("Путь вне папок, разрешённых помощнику", "Path is outside the folders allowed for the assistant");
        M.put("Это защищённый файл — доступ закрыт", "This is a protected file — access denied");
        M.put("Помощник просит разрешение", "The assistant asks for permission");
        M.put("Доступ помощника к файлам выключен", "Assistant file access is turned off");
        M.put("Файлы такого типа (exe, dll, bat, ps1 и т. п.) создавать нельзя", "Files of this type (exe, dll, bat, ps1, etc.) cannot be created");
        M.put("Помощник хочет ПЕРЕЗАПИСАТЬ файл:\n", "The assistant wants to OVERWRITE a file:\n");
        M.put("Пользователь отказал", "The user declined");
        M.put("Помощник хочет УДАЛИТЬ:\n", "The assistant wants to DELETE:\n");
        M.put("Папка, с которой может работать помощник", "Folder the assistant may work with");
        M.put("Нельзя дать доступ к корню диска", "Cannot grant access to a drive root");
        M.put("Папка слишком широкая или содержит файлы приложения. Выбери конкретную папку, например «Документы» или «Рабочий стол».", "The folder is too broad or contains app files. Pick a specific folder, e.g. “Documents” or “Desktop”.");
        M.put("Шифрование недоступно в этой системе", "Encryption is not available on this system");
        M.put("Ключ будет передаваться только на этот сервер. Разрешай, только если доверяешь ему.", "The key will be sent only to this server. Allow only if you trust it.");
    }
    static String L(String ru) { if (!en) return ru; String v = M.get(ru); return v == null ? ru : v; }
    static void initLang(Context c) { try { en = !"ru".equals(conf(c).optString("lang", "en")); } catch (Exception e) { } }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("conf", 0); }

    static JSONObject conf(Context c) {
        try { return new JSONObject(prefs(c).getString("json", "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    static void setConf(Context c, String json) {
        SharedPreferences.Editor ed = prefs(c).edit().putString("json", json);
        try {
            JSONObject o = new JSONObject(json);
            en = !"ru".equals(o.optString("lang", "en"));
            if (o.has("fop")) ed.putFloat("fop", (float) (o.optDouble("fop", 95) / 100.0));
        } catch (Exception e) { }
        ed.apply();
    }

    // ---------- защищённый ключ (Android Keystore, AES-GCM) ----------
    private static final String ALIAS = "penenapi_key";
    private static final String[] BUILTIN = { "routerai.ru", "api.deepseek.com" };

    static String setSecret(Context c, String key) {
        try {
            key = key == null ? "" : key.trim();
            if (key.length() == 0 || key.length() > 600) return Store.L("Некорректный ключ");
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (!ks.containsAlias(ALIAS)) {
                KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
                kg.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                        .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
                kg.generateKey();
            }
            SecretKey sk = (SecretKey) ks.getKey(ALIAS, null);
            Cipher ci = Cipher.getInstance("AES/GCM/NoPadding");
            ci.init(Cipher.ENCRYPT_MODE, sk);
            byte[] ct = ci.doFinal(key.getBytes("UTF-8"));
            String v = Base64.encodeToString(ci.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(ct, Base64.NO_WRAP);
            c.getSharedPreferences("secret", 0).edit().putString("k", v).apply();
            return "ok";
        } catch (Exception e) { return String.valueOf(e); }
    }

    static String secret(Context c) {
        try {
            String v = c.getSharedPreferences("secret", 0).getString("k", "");
            if (v.length() == 0) return "";
            String[] p = v.split(":");
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            SecretKey sk = (SecretKey) ks.getKey(ALIAS, null);
            Cipher ci = Cipher.getInstance("AES/GCM/NoPadding");
            ci.init(Cipher.DECRYPT_MODE, sk, new GCMParameterSpec(128, Base64.decode(p[0], Base64.NO_WRAP)));
            return new String(ci.doFinal(Base64.decode(p[1], Base64.NO_WRAP)), "UTF-8");
        } catch (Exception e) { return ""; }
    }

    static void clearSecret(Context c) {
        c.getSharedPreferences("secret", 0).edit().clear().apply();
        try { KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null); ks.deleteEntry(ALIAS); } catch (Exception e) { }
    }

    static String hostOf(String url) {
        try { return new URL(url).getHost().toLowerCase(); } catch (Exception e) { return ""; }
    }

    static boolean hostAllowed(Context c, String url) {
        String h = hostOf(url);
        if (h.length() == 0) return false;
        for (String b : BUILTIN) if (b.equals(h)) return true;
        return c.getSharedPreferences("hosts", 0).getStringSet("approved", new HashSet<String>()).contains(h);
    }

    static void approveHost(Context c, String h) {
        Set<String> s = new HashSet<String>(c.getSharedPreferences("hosts", 0).getStringSet("approved", new HashSet<String>()));
        s.add(h);
        c.getSharedPreferences("hosts", 0).edit().putStringSet("approved", s).apply();
    }

    /** Страница передаёт только метку "@secure"; настоящий ключ подставляется здесь и только для разрешённых адресов. */
    static String resolveKey(Context c, String url, String key) throws Exception {
        if ("@secure".equals(key)) {
            if (!hostAllowed(c, url)) throw new Exception(Store.L("Ключ нельзя отправлять на «") + hostOf(url) + Store.L("» — адрес не подтверждён в настройках"));
            return secret(c);
        }
        return "";
    }

    // ---------- сеть ----------
    static String[] http(Context ctx, String url, String keyRef, String body) {
        int status = 0;
        String text;
        HttpURLConnection c = null;
        try {
            String key = resolveKey(ctx, url, keyRef);
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(30000);
            c.setReadTimeout(180000);
            if (key.length() > 0) c.setRequestProperty("Authorization", "Bearer " + key);
            c.setRequestProperty("Accept", "application/json");
            if (body != null) {
                byte[] bytes = body.getBytes("UTF-8");
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                c.setFixedLengthStreamingMode(bytes.length);
                OutputStream o = c.getOutputStream();
                o.write(bytes);
                o.close();
            }
            status = c.getResponseCode();
            InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            if (in != null) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                in.close();
            }
            text = bo.toString("UTF-8");
        } catch (Exception e) {
            text = String.valueOf(e);
        } finally {
            if (c != null) c.disconnect();
        }
        return new String[] { String.valueOf(status), text };
    }

    // ---------- файлы помощника (только своя папка внутри приложения) ----------
    static File ws(Context c) {
        File d = new File(c.getFilesDir(), "workspace");
        d.mkdirs();
        return d;
    }

    private static boolean badExt(String n) {
        return n.toLowerCase().matches(".*\\.(apk|dex|so|jar|sh|bat|cmd|exe|dll|ps1|vbs|msi|lnk|scr|sys|com|reg)$");
    }

    private static File safe(Context c, String p) throws Exception {
        File root = ws(c).getCanonicalFile();
        File f = (p == null || p.length() == 0 || p.equals(".")) ? root : new File(root, p.startsWith("/") ? p.substring(1) : p);
        f = f.getCanonicalFile();
        String rp = root.getPath();
        if (!(f.getPath().equals(rp) || f.getPath().startsWith(rp + File.separator))) throw new Exception(Store.L("Путь вне папки помощника"));
        return f;
    }

    private static byte[] readAll(File f, int max) throws Exception {
        if (f.length() > max) throw new Exception(Store.L("Файл слишком большой"));
        FileInputStream in = new FileInputStream(f);
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        in.close();
        return bo.toByteArray();
    }

    private static void rm(File f) {
        if (f.isDirectory()) { File[] a = f.listFiles(); if (a != null) for (File x : a) rm(x); }
        f.delete();
    }

    static String fs(Context c, String op, String argsJson) {
        try {
            JSONObject a = new JSONObject(argsJson == null ? "{}" : argsJson);
            String p = a.optString("p", ".");
            if (op.equals("read") && p.startsWith("app:")) {
                String n = p.substring(4);
                if (!n.equals("index.html")) throw new Exception(Store.L("Этот файл недоступен"));
                InputStream in = c.getAssets().open("index.html");
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int k;
                while ((k = in.read(buf)) > 0) bo.write(buf, 0, k);
                in.close();
                String t = bo.toString("UTF-8");
                JSONObject d = new JSONObject();
                d.put("text", t.length() > 60000 ? t.substring(0, 60000) : t);
                return ok(d);
            }
            File f = safe(c, p);
            JSONObject d = new JSONObject();
            if (op.equals("list")) {
                if (!f.isDirectory()) throw new Exception(Store.L("Это не папка"));
                JSONArray items = new JSONArray();
                File[] ls = f.listFiles();
                if (ls != null) for (int i = 0; i < ls.length && i < 500; i++) {
                    JSONObject it = new JSONObject();
                    it.put("name", ls[i].getName());
                    it.put("type", ls[i].isDirectory() ? "dir" : "file");
                    it.put("size", ls[i].isFile() ? ls[i].length() : 0);
                    items.put(it);
                }
                d.put("items", items);
            } else if (op.equals("read")) {
                if (!f.isFile()) throw new Exception(Store.L("Это не файл"));
                byte[] b = readAll(f, 2 * 1024 * 1024);
                for (int i = 0; i < b.length && i < 4000; i++) if (b[i] == 0) throw new Exception(Store.L("Бинарный файл"));
                String t = new String(b, "UTF-8");
                d.put("text", t.length() > 200000 ? t.substring(0, 200000) : t);
            } else if (op.equals("dataurl")) {
                String n = f.getName().toLowerCase();
                String mime = n.endsWith(".png") ? "image/png" : (n.endsWith(".jpg") || n.endsWith(".jpeg")) ? "image/jpeg" : n.endsWith(".gif") ? "image/gif" : n.endsWith(".webp") ? "image/webp" : n.endsWith(".svg") ? "image/svg+xml" : null;
                if (mime == null) throw new Exception(Store.L("Это не картинка"));
                byte[] b = readAll(f, 5 * 1024 * 1024);
                JSONObject r = new JSONObject();
                r.put("ok", true);
                r.put("data", "data:" + mime + ";base64," + Base64.encodeToString(b, Base64.NO_WRAP));
                return r.toString();
            } else if (op.equals("write")) {
                if (badExt(f.getName())) throw new Exception(Store.L("Файлы такого типа создавать нельзя"));
                String content = a.optString("content", "");
                byte[] b = a.optBoolean("base64", false) ? Base64.decode(content, Base64.DEFAULT) : content.getBytes("UTF-8");
                if (b.length > 5 * 1024 * 1024) throw new Exception(Store.L("Файл больше 5 МБ"));
                if (f.isDirectory()) throw new Exception(Store.L("По этому пути папка"));
                f.getParentFile().mkdirs();
                FileOutputStream o = new FileOutputStream(f);
                o.write(b);
                o.close();
                d.put("size", b.length);
            } else if (op.equals("mkdir")) {
                f.mkdirs();
            } else if (op.equals("remove")) {
                if (f.equals(ws(c).getCanonicalFile())) throw new Exception(Store.L("Корневую папку удалять нельзя"));
                rm(f);
            } else throw new Exception(Store.L("Неизвестная операция"));
            d.put("path", f.getPath());
            return ok(d);
        } catch (Exception e) {
            try {
                JSONObject r = new JSONObject();
                r.put("ok", false);
                r.put("error", String.valueOf(e.getMessage()));
                return r.toString();
            } catch (Exception x) { return "{\"ok\":false,\"error\":\"error\"}"; }
        }
    }

    private static String ok(JSONObject data) throws Exception {
        JSONObject r = new JSONObject();
        r.put("ok", true);
        r.put("data", data);
        return r.toString();
    }
}
