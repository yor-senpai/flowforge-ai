package io.flowforge.ai;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

public class WorkflowScheduleWorker extends Worker {
    public static final String CHANNEL_ID = "flowforge_workflows";
    public static final String PREFS_NAME = "flowforge_triggers";
    public static final String KEY_WORKFLOW_ID = "workflowId";
    public static final String KEY_WORKFLOW_NAME = "workflowName";
    public static final String KEY_SOURCE = "source";
    public static final String KEY_PAYLOAD = "payload";

    public WorkflowScheduleWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        String workflowId = getInputData().getString(KEY_WORKFLOW_ID);
        String workflowName = getInputData().getString(KEY_WORKFLOW_NAME);
        if (workflowId == null || workflowId.isEmpty()) {
            return Result.success();
        }

        Context context = getApplicationContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putString(KEY_WORKFLOW_ID, workflowId)
            .putString(KEY_SOURCE, "schedule")
            .putString(KEY_PAYLOAD, "{\"event\":\"scheduled_tick\"}")
            .apply();

        ensureChannel(context);
        Intent launchIntent = new Intent(Intent.ACTION_VIEW,
            Uri.parse("flowforge://run/" + workflowId + "?source=schedule"));
        launchIntent.setPackage(context.getPackageName());
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);

        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            workflowId.hashCode(),
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String title = workflowName != null && !workflowName.isEmpty()
            ? "Scheduled: " + workflowName
            : "Scheduled Workflow Ready";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_popup_sync)
            .setContentTitle(title)
            .setContentText("Tap to run scheduled FlowForge automation.")
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent);

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(workflowId.hashCode(), builder.build());
        }
        return Result.success();
    }

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "FlowForge Workflows",
                    NotificationManager.IMPORTANCE_DEFAULT
                );
                channel.setDescription("Workflow execution alerts and scheduled triggers");
                nm.createNotificationChannel(channel);
            }
        }
    }
}
