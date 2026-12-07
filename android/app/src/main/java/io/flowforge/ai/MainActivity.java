package io.flowforge.ai;

import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FlowForgeNativePlugin.class);
        super.onCreate(savedInstanceState);
        captureDeepLink(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureDeepLink(intent);
    }

    private void captureDeepLink(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        if (!"flowforge".equalsIgnoreCase(data.getScheme())) return;
        if (!"run".equalsIgnoreCase(data.getHost())) return;

        String path = data.getPath();
        if (path == null || path.length() <= 1) return;
        String workflowId = path.startsWith("/") ? path.substring(1) : path;
        String source = data.getQueryParameter("source");
        String text = data.getQueryParameter("text");
        String payload = data.getQueryParameter("payload");

        SharedPreferences prefs = getSharedPreferences(
            WorkflowScheduleWorker.PREFS_NAME,
            MODE_PRIVATE
        );
        prefs.edit()
            .putString(WorkflowScheduleWorker.KEY_WORKFLOW_ID, workflowId)
            .putString(WorkflowScheduleWorker.KEY_SOURCE, source != null ? source : "deeplink")
            .putString(WorkflowScheduleWorker.KEY_PAYLOAD, payload != null ? payload : (text != null ? text : ""))
            .apply();
    }
}
