package com.ramzes.tattoomanager.widget

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.action.actionStartActivity
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.action.ActionParameters
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.action.clickable
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width
import androidx.glance.layout.defaultWeight
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class TattooManagerWidget : GlanceAppWidget() {
    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val data = withContext(Dispatchers.IO) { WidgetData.read(context) }
        provideContent { WidgetContent(data) }
    }
}

@Composable
private fun WidgetContent(data: WidgetData?) {
    val bg = ColorProvider(Color(0xFF101010))
    val muted = ColorProvider(Color(0xFF9A9A9A))
    val white = ColorProvider(Color(0xFFF5F5F5))
    val red = ColorProvider(Color(0xFFE0202B))
    Column(
        modifier = GlanceModifier.fillMaxSize().background(bg).padding(14.dp)
            .clickable(actionStartActivity<MainActivity>()),
        verticalAlignment = Alignment.Top,
        horizontalAlignment = Alignment.Start
    ) {
        Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = GlanceModifier.defaultWeight()) {
                Text("TATTOO MANAGER", style = TextStyle(color = white, fontSize = 12.sp, fontWeight = FontWeight.Bold))
                Text("ПАНЕЛЬ МАСТЕРА", style = TextStyle(color = muted, fontSize = 9.sp))
            }
            Text("●", style = TextStyle(color = red, fontSize = 12.sp))
            Spacer(GlanceModifier.width(6.dp))
            Text("RAMZES", style = TextStyle(color = white, fontSize = 10.sp, fontWeight = FontWeight.Bold))
        }
        Spacer(GlanceModifier.height(12.dp))
        if (data == null) {
            Text("Подключите виджет через Tattoo Manager в Telegram.", style = TextStyle(color = white, fontSize = 13.sp))
            Spacer(GlanceModifier.height(8.dp))
            Text("Нажмите, чтобы открыть приложение.", style = TextStyle(color = muted, fontSize = 11.sp))
        } else {
            Row(modifier = GlanceModifier.fillMaxWidth()) {
                Metric("СЕГОДНЯ", data.todayAppointments.toString(), "записей", white, muted, red, GlanceModifier.defaultWeight())
                Metric("ОЖИДАЮТ", data.pendingAppointments.toString(), "подтверждения", white, muted, red, GlanceModifier.defaultWeight())
            }
            Spacer(GlanceModifier.height(9.dp))
            Row(modifier = GlanceModifier.fillMaxWidth()) {
                Metric("ДОХОД СЕГОДНЯ", data.todayRevenue.rubles(), "", white, muted, red, GlanceModifier.defaultWeight())
                Metric("ЗА МЕСЯЦ", data.monthRevenue.rubles(), "", white, muted, red, GlanceModifier.defaultWeight())
            }
            Spacer(GlanceModifier.height(10.dp))
            Text("БЛИЖАЙШИЕ ЗАПИСИ", style = TextStyle(color = red, fontSize = 9.sp, fontWeight = FontWeight.Bold))
            Spacer(GlanceModifier.height(4.dp))
            if (data.upcoming.isEmpty()) {
                Text("На ближайшую неделю записей нет", style = TextStyle(color = muted, fontSize = 11.sp))
            } else {
                data.upcoming.take(3).forEach { item ->
                    Row(modifier = GlanceModifier.fillMaxWidth().padding(vertical = 3.dp)) {
                        Text(item.time.ifBlank { "—" }, style = TextStyle(color = red, fontSize = 11.sp, fontWeight = FontWeight.Bold))
                        Spacer(GlanceModifier.width(8.dp))
                        Column(modifier = GlanceModifier.defaultWeight()) {
                            Text(item.client, style = TextStyle(color = white, fontSize = 11.sp, fontWeight = FontWeight.Medium), maxLines = 1)
                            Text(listOf(item.date, item.project).filter { it.isNotBlank() }.joinToString(" · "), style = TextStyle(color = muted, fontSize = 9.sp), maxLines = 1)
                        }
                    }
                }
            }
            Spacer(GlanceModifier.height(8.dp))
            Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = GlanceModifier.defaultWeight()) {
                    Text("ЧАТЫ  ·  RAMZES AI TEAM", style = TextStyle(color = white, fontSize = 10.sp, fontWeight = FontWeight.Bold))
                    Text("Открыть диалоги и статус агента в кабинете", style = TextStyle(color = muted, fontSize = 9.sp), maxLines = 1)
                }
                Text("↻", modifier = GlanceModifier.clickable(actionRunCallback<RefreshWidgetAction>()), style = TextStyle(color = red, fontSize = 20.sp))
            }
        }
    }
}

@Composable
private fun Metric(label: String, value: String, caption: String, white: ColorProvider, muted: ColorProvider, red: ColorProvider, modifier: GlanceModifier) {
    Column(modifier = modifier.padding(end = 8.dp)) {
        Text(label, style = TextStyle(color = muted, fontSize = 8.sp, fontWeight = FontWeight.Bold), maxLines = 1)
        Text(value, style = TextStyle(color = white, fontSize = 17.sp, fontWeight = FontWeight.Bold), maxLines = 1)
        if (caption.isNotBlank()) Text(caption, style = TextStyle(color = red, fontSize = 8.sp), maxLines = 1)
    }
}

class RefreshWidgetAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        WidgetSyncWorker.refreshNow(context)
    }
}

class TattooManagerWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = TattooManagerWidget()
}
