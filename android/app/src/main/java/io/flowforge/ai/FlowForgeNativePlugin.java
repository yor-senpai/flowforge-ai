package io.flowforge.ai;

import android.Manifest;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Data;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

@CapacitorPlugin(
    name = "FlowForgeNative",
    permissions = {
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications")
    }
)
public class FlowForgeNativePlugin extends Plugin {
    private final ExecutorService executor = Executors.newCachedThreadPool();

    @PluginMethod
    public void httpRequest(PluginCall call) {
        String urlStr = call.getString("url", "");
        String method = call.getString("method", "GET").toUpperCase();
        JSObject headersObj = call.getObject("headers", new JSObject());
        String body = call.getString("body", null);
        int timeoutMs = call.getInt("timeoutMs", 25000);

        if (urlStr == null || urlStr.isEmpty()) {
            call.reject("Missing URL");
            return;
        }

        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod(method);
                conn.setConnectTimeout(timeoutMs);
                conn.setReadTimeout(timeoutMs);
                conn.setInstanceFollowRedirects(true);

                if (headersObj != null) {
                    Iterator<String> keys = headersObj.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        String v = headersObj.getString(k);
                        if (v != null) {
                            conn.setRequestProperty(k, v);
                        }
                    }
                }

                if (body != null && !body.isEmpty() && !method.equals("GET") && !method.equals("HEAD")) {
                    conn.setDoOutput(true);
                    byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(bytes);
                    }
                }

                int status = conn.getResponseCode();
                InputStream stream = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                StringBuilder sb = new StringBuilder();
                if (stream != null) {
                    try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = reader.readLine()) != null) {
                            if (sb.length() > 0) sb.append('\n');
                            sb.append(line);
                        }
                    }
                }

                JSObject respHeaders = new JSObject();
                for (Map.Entry<String, List<String>> entry : conn.getHeaderFields().entrySet()) {
                    if (entry.getKey() != null && entry.getValue() != null && !entry.getValue().isEmpty()) {
                        respHeaders.put(entry.getKey(), entry.getValue().get(0));
                    }
                }

                JSObject res = new JSObject();
                res.put("status", status);
                res.put("ok", status >= 200 && status < 300);
                res.put("body", sb.toString());
                res.put("headers", respHeaders);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("HTTP request failed: " + e.getMessage(), e);
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void executeIntent(PluginCall call) {
        String action = call.getString("action", "share");
        String text = call.getString("text", "");
        String url = call.getString("url", "");
        String phone = call.getString("phone", "");
        String title = call.getString("title", "FlowForge AI");

        Context ctx = getContext();
        try {
            if ("copy_clipboard".equals(action)) {
                ClipboardManager cm = (ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("FlowForge AI", text.isEmpty() ? url : text));
                }
                JSObject res = new JSObject();
                res.put("launched", true);
                res.put("detail", "Copied to Android clipboard");
                call.resolve(res);
                return;
            }

            Intent intent;
            if ("share".equals(action)) {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_SUBJECT, title);
                send.putExtra(Intent.EXTRA_TEXT, text.isEmpty() ? url : text);
                intent = Intent.createChooser(send, title);
            } else if ("whatsapp".equals(action)) {
                String cleanPhone = phone != null ? phone.replaceAll("[^0-9]", "") : "";
                String encoded = URLEncoder.encode(text, "UTF-8");
                String waUrl = cleanPhone.isEmpty()
                    ? "https://wa.me/?text=" + encoded
                    : "https://wa.me/" + cleanPhone + "?text=" + encoded;
                intent = new Intent(Intent.ACTION_VIEW, Uri.parse(waUrl));
            } else if ("telegram".equals(action)) {
                String encodedText = URLEncoder.encode(text, "UTF-8");
                String encodedUrl = URLEncoder.encode(url, "UTF-8");
                intent = new Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://t.me/share/url?url=" + encodedUrl + "&text=" + encodedText));
            } else {
                String target = url != null && !url.isEmpty() ? url : text;
                intent = new Intent(Intent.ACTION_VIEW, Uri.parse(target));
            }

            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);

            JSObject res = new JSObject();
            res.put("launched", true);
            res.put("detail", "Launched Android intent: " + action);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Intent failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void showNotification(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED &&
            getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
            return;
        }
        postNotificationNow(call);
    }

    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        postNotificationNow(call);
    }

    private void postNotificationNow(PluginCall call) {
        Context ctx = getContext();
        WorkflowScheduleWorker.ensureChannel(ctx);
        String title = call.getString("title", "FlowForge AI");
        String body = call.getString("body", "Workflow completed.");
        int id = call.getInt("id", (int) (System.currentTimeMillis() & 0xFFFFFF));

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, WorkflowScheduleWorker.CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true);

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(id, builder.build());
        }

        JSObject res = new JSObject();
        res.put("shown", true);
        call.resolve(res);
    }

    @PluginMethod
    public void scheduleWorkflow(PluginCall call) {
        String workflowId = call.getString("workflowId", "");
        String workflowName = call.getString("workflowName", "FlowForge Workflow");
        int intervalMinutes = Math.max(15, call.getInt("intervalMinutes", 15));
        boolean enabled = call.getBoolean("enabled", true);

        if (workflowId == null || workflowId.isEmpty()) {
            call.reject("workflowId required");
            return;
        }

        String workName = "flowforge_wf_" + workflowId;
        WorkManager wm = WorkManager.getInstance(getContext());

        if (!enabled) {
            wm.cancelUniqueWork(workName);
            JSObject res = new JSObject();
            res.put("scheduled", false);
            res.put("intervalMinutes", intervalMinutes);
            call.resolve(res);
            return;
        }

        Data data = new Data.Builder()
            .putString(WorkflowScheduleWorker.KEY_WORKFLOW_ID, workflowId)
            .putString(WorkflowScheduleWorker.KEY_WORKFLOW_NAME, workflowName)
            .build();

        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(
            WorkflowScheduleWorker.class,
            intervalMinutes,
            TimeUnit.MINUTES
        )
            .setInputData(data)
            .build();

        wm.enqueueUniquePeriodicWork(workName, ExistingPeriodicWorkPolicy.UPDATE, request);

        JSObject res = new JSObject();
        res.put("scheduled", true);
        res.put("intervalMinutes", intervalMinutes);
        call.resolve(res);
    }

    @PluginMethod
    public void consumePendingTrigger(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(
            WorkflowScheduleWorker.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        String workflowId = prefs.getString(WorkflowScheduleWorker.KEY_WORKFLOW_ID, null);
        String source = prefs.getString(WorkflowScheduleWorker.KEY_SOURCE, "deeplink");
        String payload = prefs.getString(WorkflowScheduleWorker.KEY_PAYLOAD, "");

        JSObject res = new JSObject();
        if (workflowId != null && !workflowId.isEmpty()) {
            prefs.edit().clear().apply();
            res.put("hasPending", true);
            res.put("workflowId", workflowId);
            res.put("source", source);
            res.put("payload", payload);
        } else {
            res.put("hasPending", false);
        }
        call.resolve(res);
    }
}
