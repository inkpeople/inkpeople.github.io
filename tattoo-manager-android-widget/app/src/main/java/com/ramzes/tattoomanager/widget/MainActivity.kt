package com.ramzes.tattoomanager.widget

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleIntent(intent)
        WidgetSyncWorker.schedule(this)
        if (!SecureStore.get(this, "session_token").isNullOrBlank()) WidgetSyncWorker.refreshNow(this)
        render()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
        render()
    }

    private fun handleIntent(intent: Intent?) {
        val uri: Uri? = intent?.data
        if (uri?.scheme == "ramzestattoomanager" && uri.host == "widget") {
            val token = uri.getQueryParameter("token")
            if (!token.isNullOrBlank() && token.length <= 4096) {
                SecureStore.put(this, "session_token", token)
                WidgetSyncWorker.refreshNow(this)
            }
        }
    }

    private fun render() {
        val connected = !SecureStore.get(this, "session_token").isNullOrBlank()
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 64, 48, 48)
            gravity = Gravity.CENTER_HORIZONTAL
            setBackgroundColor(android.graphics.Color.rgb(10, 10, 10))
        }
        val title = TextView(this).apply {
            text = "TATTOO MANAGER"
            textSize = 22f
            setTextColor(android.graphics.Color.WHITE)
            gravity = Gravity.CENTER
        }
        val status = TextView(this).apply {
            text = if (connected) "Виджет подключён. Данные обновляются автоматически." else
                "Для подключения откройте Tattoo Manager в Telegram и выберите «Подключить Android-виджет» в профиле мастера."
            textSize = 15f
            setTextColor(android.graphics.Color.LTGRAY)
            gravity = Gravity.CENTER
            setPadding(0, 28, 0, 28)
        }
        val open = Button(this).apply {
            text = "Открыть Tattoo Manager"
            setOnClickListener {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://t.me/TattooManagerAppBot")))
            }
        }
        val refresh = Button(this).apply {
            text = "Обновить сейчас"
            isEnabled = connected
            setOnClickListener { WidgetSyncWorker.refreshNow(this@MainActivity) }
        }
        root.addView(title)
        root.addView(status)
        root.addView(open)
        root.addView(refresh)
        setContentView(root)
    }
}
