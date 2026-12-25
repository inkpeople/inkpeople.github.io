package com.ramzes.tattoomanager.widget

import android.content.Context
import org.json.JSONObject

data class UpcomingAppointment(
    val date: String,
    val time: String,
    val client: String,
    val project: String
)

data class WidgetData(
    val todayAppointments: Int = 0,
    val pendingAppointments: Int = 0,
    val todayRevenue: Double = 0.0,
    val monthRevenue: Double = 0.0,
    val upcoming: List<UpcomingAppointment> = emptyList(),
    val updatedAt: String = "",
    val messagesAvailable: Boolean = false
) {
    companion object {
        fun fromJson(raw: String): WidgetData {
            val root = JSONObject(raw)
            val items = root.optJSONArray("upcoming")
            val upcoming = buildList {
                if (items != null) {
                    for (i in 0 until items.length()) {
                        val item = items.optJSONObject(i) ?: continue
                        add(
                            UpcomingAppointment(
                                date = item.optString("date"),
                                time = item.optString("time"),
                                client = item.optString("client", "Клиент"),
                                project = item.optString("project")
                            )
                        )
                    }
                }
            }
            return WidgetData(
                todayAppointments = root.optInt("today_appointments"),
                pendingAppointments = root.optInt("pending_appointments"),
                todayRevenue = root.optDouble("today_revenue"),
                monthRevenue = root.optDouble("month_revenue"),
                upcoming = upcoming,
                updatedAt = root.optString("generated_at"),
                messagesAvailable = root.optJSONObject("messages")?.optBoolean("available") == true
            )
        }

        fun read(context: Context): WidgetData? =
            SecureStore.get(context, "snapshot")?.let { runCatching { fromJson(it) }.getOrNull() }
    }
}

fun Double.rubles(): String = "%,.0f ₽".format(java.util.Locale("ru", "RU"), this)
