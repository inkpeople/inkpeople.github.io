package com.ramzes.tattoomanager.widget

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.glance.appwidget.updateAll
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit
import java.time.ZoneId
import org.json.JSONObject

class WidgetSyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val token = SecureStore.get(applicationContext, "session_token") ?: return@withContext Result.failure()
        try {
            val request = Request.Builder()
                .url(DATA_ENDPOINT)
                .header("Authorization", "Bearer $token")
                .post(JSONObject().put("timezone", ZoneId.systemDefault().id).toString().toRequestBody("application/json".toMediaType()))
                .build()
            val response = OkHttpClient().newCall(request).execute()
            response.use {
                val body = it.body?.string().orEmpty()
                if (it.code == 401 || it.code == 403) {
                    SecureStore.clear(applicationContext, "session_token")
                    SecureStore.clear(applicationContext, "snapshot")
                    TattooManagerWidget().updateAll(applicationContext)
                    return@withContext Result.failure()
                }
                if (!it.isSuccessful) return@withContext if (it.code >= 500) Result.retry() else Result.failure()
                WidgetData.fromJson(body)
                SecureStore.put(applicationContext, "snapshot", body)
                TattooManagerWidget().updateAll(applicationContext)
                Result.success()
            }
        } catch (_: Exception) {
            Result.retry()
        }
    }

    companion object {
        const val DATA_ENDPOINT =
            "https://ndetzxmpkfqcbzftaxtv.supabase.co/functions/v1/tattoo-manager-widget-data"
        private const val PERIODIC_NAME = "tattoo-manager-widget-periodic"

        fun schedule(context: Context) {
            val request = PeriodicWorkRequestBuilder<WidgetSyncWorker>(15, TimeUnit.MINUTES).build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                PERIODIC_NAME, ExistingPeriodicWorkPolicy.KEEP, request
            )
        }

        fun refreshNow(context: Context) {
            val request = OneTimeWorkRequestBuilder<WidgetSyncWorker>().build()
            WorkManager.getInstance(context).enqueueUniqueWork(
                "tattoo-manager-widget-refresh", ExistingWorkPolicy.REPLACE, request
            )
        }
    }
}
