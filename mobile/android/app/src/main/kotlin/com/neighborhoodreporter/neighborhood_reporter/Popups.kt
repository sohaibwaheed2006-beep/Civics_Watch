package com.neighborhoodreporter.neighborhood_reporter

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Disaster alerts, SOS messages and announcements on the screen, also while the
 * app is closed (lib/state/phone_alerts.dart switches it on and off).
 *
 * The phone asks the server itself, with a key of its own, because a sign-in is
 * over after an hour. A job does that about every 15 minutes. Android holds jobs
 * back on a phone that lies still, so an alarm steps in when no job has run and
 * starts one that is not held back.
 */
internal object Popups {
    const val ACTION_CHECK = "com.neighborhoodreporter.popups.CHECK"
    const val EXTRA_URGENT = "popup_urgent"

    private const val EVERY = 15 * 60 * 1000L
    private const val JOB_ID = 1
    private const val WAKE_JOB_ID = 2
    private const val TIMEOUT = 8_000
    private const val PAUSE = 2_000L
    private const val URGENT = "emergency"
    private const val NEWS = "announcements"

    /** One question at a time, or the same news would show twice. */
    private val checking = Any()

    private class Popup(json: JSONObject) {
        val id = json.getInt("id")
        val title: String = json.getString("title")
        val body: String = json.getString("body")
        val isUrgent = json.getBoolean("is_urgent")
    }

    private fun prefs(context: Context): SharedPreferences =
        context.getSharedPreferences("popups", Context.MODE_PRIVATE)

    private fun notices(context: Context) = context.getSystemService(NotificationManager::class.java)

    private fun jobs(context: Context) = context.getSystemService(JobScheduler::class.java)

    /** For Dart. The key itself stays here. */
    fun status(context: Context): Map<String, Any?> = prefs(context).run {
        mapOf(
            "allowed" to notices(context).areNotificationsEnabled(),
            "asked" to getBoolean("asked", false),
            "wanted" to getBoolean("wanted", true),
            "user" to if (contains("key")) getInt("user", 0) else null,
            "url" to getString("url", null),
        )
    }

    fun wasAsked(context: Context) = prefs(context).getBoolean("asked", false)

    fun setAsked(context: Context) = prefs(context).edit().putBoolean("asked", true).apply()

    fun setWanted(context: Context, wanted: Boolean) = prefs(context).edit().putBoolean("wanted", wanted).apply()

    /** Ask [url] with [key] from now on. Notices up to [after] are old news. */
    fun start(context: Context, url: String, key: String, after: Int, user: Int) {
        forget(context)
        prefs(context).edit()
            .putString("url", url)
            .putString("key", key)
            .putInt("after", after)
            .putInt("user", user)
            .apply()
        addChannels(context)
        schedule(context)
    }

    /** No more pop-ups. With [forGood], also not for the next person here. */
    fun stop(context: Context, forGood: Boolean) {
        forget(context)
        if (forGood) setWanted(context, false)
        notices(context).cancelAll()
    }

    /** Also after a restart, which clears alarms. */
    fun schedule(context: Context) {
        if (!prefs(context).contains("key")) return
        val job = JobInfo.Builder(JOB_ID, ComponentName(context, PopupJob::class.java))
            .setPeriodic(EVERY)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPersisted(true)
            .build()
        jobs(context).schedule(job)
        setAlarm(context)
    }

    /**
     * Check in a job that also runs on a sleeping phone. Since Android 12 the
     * alarm wakes the app there but leaves it without a connection. False if
     * there is no such job: before Android 12, or when today's share is used up.
     */
    fun checkInJob(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return false
        val job = JobInfo.Builder(WAKE_JOB_ID, ComponentName(context, PopupJob::class.java))
            .setExpedited(true)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .build()
        return jobs(context).schedule(job) == JobScheduler.RESULT_SUCCESS
    }

    /** Ask for news and show it. Takes a while: never on the main thread. */
    fun check(context: Context) {
        synchronized(checking) {
            val prefs = prefs(context)
            val key = prefs.getString("key", null) ?: return
            setAlarm(context)
            val url = "${prefs.getString("url", "")}/devices/phone/news?after=${prefs.getInt("after", 0)}"
            val news = try {
                try {
                    ask(url, key)
                } catch (_: IOException) {
                    // A phone that just woke up may need a moment for its connection.
                    Thread.sleep(PAUSE)
                    ask(url, key)
                }
            } catch (_: IOException) {
                return // No connection. The next try is on its way.
            } catch (_: JSONException) {
                return
            }
            // Signed out or switched off while the server was answering.
            if (prefs.getString("key", null) != key) return
            if (news == null) return forget(context)
            if (news.isEmpty()) return
            addChannels(context)
            news.forEach { show(context, it) }
            prefs.edit().putInt("after", news.maxOf { it.id }).commit()
        }
    }

    /** Null when the server does not know this phone any more. */
    private fun ask(url: String, key: String): List<Popup>? {
        val connection = open(url, key)
        try {
            return when (connection.responseCode) {
                HttpURLConnection.HTTP_OK -> {
                    val list = JSONArray(connection.inputStream.bufferedReader().use { it.readText() })
                    List(list.length()) { Popup(list.getJSONObject(it)) }
                }
                HttpURLConnection.HTTP_UNAUTHORIZED -> null
                else -> emptyList()
            }
        } finally {
            connection.disconnect()
        }
    }

    private fun open(url: String, key: String) = (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = TIMEOUT
        readTimeout = TIMEOUT
        setRequestProperty("X-Device-Key", key)
    }

    /** Stops asking and drops the key, here and, if there is a connection, on the server. */
    private fun forget(context: Context) {
        jobs(context).cancel(JOB_ID)
        jobs(context).cancel(WAKE_JOB_ID)
        context.getSystemService(AlarmManager::class.java).cancel(alarm(context))
        val prefs = prefs(context)
        val key = prefs.getString("key", null) ?: return
        val url = prefs.getString("url", "")
        prefs.edit().remove("key").apply()
        thread {
            try {
                open("$url/devices/phone", key).apply { requestMethod = "DELETE" }.run {
                    responseCode
                    disconnect()
                }
            } catch (_: IOException) {
                // Nobody has the key any more, so it does no harm there.
            }
        }
    }

    private fun setAlarm(context: Context) =
        context.getSystemService(AlarmManager::class.java).setAndAllowWhileIdle(
            AlarmManager.ELAPSED_REALTIME_WAKEUP,
            SystemClock.elapsedRealtime() + EVERY,
            alarm(context),
        )

    private fun alarm(context: Context) = PendingIntent.getBroadcast(
        context,
        0,
        Intent(context, PopupReceiver::class.java).setAction(ACTION_CHECK),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    /** Android lists them in its settings, each with its own sound. */
    private fun addChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val high = NotificationManager.IMPORTANCE_HIGH
        notices(context).createNotificationChannels(
            listOf(
                NotificationChannel(URGENT, "Disaster alerts and SOS", high).apply {
                    description = "Floods, earthquakes and other disasters, and messages about an SOS."
                    enableVibration(true)
                },
                NotificationChannel(NEWS, "Announcements", high).apply {
                    description = "News from the administrators about your community."
                },
            ),
        )
    }

    private fun show(context: Context, popup: Popup) {
        val open = Intent(context, MainActivity::class.java)
            .setAction("com.neighborhoodreporter.popups.OPEN")
            .putExtra(EXTRA_URGENT, popup.isUrgent)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(context, if (popup.isUrgent) URGENT else NEWS)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(context)
                .setPriority(Notification.PRIORITY_HIGH)
                .setDefaults(Notification.DEFAULT_ALL)
        }
        val notice = builder
            .setSmallIcon(R.drawable.ic_popup)
            .setColor(if (popup.isUrgent) 0xFFC8193F.toInt() else 0xFF0B857A.toInt())
            .setContentTitle(popup.title)
            .setContentText(popup.body)
            .setStyle(Notification.BigTextStyle().bigText(popup.body))
            .setCategory(if (popup.isUrgent) Notification.CATEGORY_ALARM else Notification.CATEGORY_MESSAGE)
            .setContentIntent(PendingIntent.getActivity(context, popup.id, open, flags))
            .setAutoCancel(true)
            // Each on its own, or Android folds a disaster under an announcement.
            .setGroup(popup.id.toString())
            .build()
        notices(context).notify(popup.id, notice)
    }
}

/** A check. Android runs it when there is a connection. */
class PopupJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        thread {
            Popups.check(applicationContext)
            jobFinished(params, false)
        }
        return true
    }

    override fun onStopJob(params: JobParameters) = true
}

/** The alarm of a sleeping phone, and the start after a restart or an update. */
class PopupReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Popups.ACTION_CHECK) Popups.schedule(context)
        if (Popups.checkInJob(context)) return
        val pending = goAsync()
        thread {
            Popups.check(context.applicationContext)
            pending.finish()
        }
    }
}
