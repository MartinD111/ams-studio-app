// SPDX-License-Identifier: AGPL-3.0-or-later
// SPDX-FileCopyrightText: 2026 AMS d.o.o. and Concat contributors

package app.concat.editor.ui.studio3d

import android.annotation.SuppressLint
import android.os.Environment
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewAssetLoader
import app.concat.editor.ui.theme.ConcatColors
import app.concat.editor.ui.theme.ConcatType
import java.io.File

private const val LOCAL_STUDIO_URL = "https://appassets.androidplatform.net/assets/3d-studio/index.html"

/**
 * Embedded WebGL2 3D Device Studio (all 20 AMS Studio devices, 17 motions,
 * lighting presets, transparent export) powered by the same shared Three.js
 * engine as desktop. Also supports switching to a LAN PC/Mac AMS 3D Studio
 * server for remote Blender Cycles/EEVEE rendering.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun Studio3DScreen(
    onClose: () -> Unit,
    onExportedMedia: (filePath: String) -> Unit = {},
) {
    val context = LocalContext.current
    var lanMode by remember { mutableStateOf(false) }
    var lanUrl by remember { mutableStateOf("http://192.168.1.10:4276/") }
    val targetUrl = if (lanMode && lanUrl.isNotBlank()) lanUrl.trim() else LOCAL_STUDIO_URL

    val assetLoader = remember(context) {
        WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
            .build()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(ConcatColors.page)
            .safeDrawingPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = if (lanMode) "AMS 3D Studio · LAN" else "AMS 3D Studio · Lokalni WebGL2",
                style = ConcatType.caption,
                color = ConcatColors.fgMuted,
            )
            TextButton(onClick = { lanMode = !lanMode }) {
                Text(if (lanMode) "Lokalno" else "Poveži PC/Mac")
            }
        }
        if (lanMode) {
            OutlinedTextField(
                value = lanUrl,
                onValueChange = { lanUrl = it },
                singleLine = true,
                label = { Text("NASLOV STREŽNIKA (npr. http://192.168.1.10:4276/)") },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 4.dp),
            )
        }
        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
            AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { ctx ->
                    WebView(ctx).apply {
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.allowFileAccess = false
                        settings.mediaPlaybackRequiresUserGesture = false
                        settings.cacheMode = WebSettings.LOAD_DEFAULT
                        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                        webViewClient = object : WebViewClient() {
                            override fun shouldInterceptRequest(
                                view: WebView,
                                request: WebResourceRequest,
                            ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)
                        }
                        addJavascriptInterface(
                            object {
                                @JavascriptInterface
                                fun close() {
                                    post { onClose() }
                                }

                                @JavascriptInterface
                                fun importFrame(base64Png: String, fileName: String) {
                                    try {
                                        val cleanName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
                                        val dir = File(
                                            ctx.getExternalFilesDir(Environment.DIRECTORY_MOVIES) ?: ctx.cacheDir,
                                            "AMS-3D",
                                        ).apply { mkdirs() }
                                        val outFile = File(dir, cleanName)
                                        val bytes = Base64.decode(base64Png, Base64.DEFAULT)
                                        outFile.writeBytes(bytes)
                                        post { onExportedMedia(outFile.absolutePath) }
                                    } catch (_: Throwable) {
                                        // Surface failure gracefully in WebView toast if needed.
                                    }
                                }
                            },
                            "AmsAndroidBridge",
                        )
                        loadUrl(targetUrl)
                    }
                },
                update = { view ->
                    if (view.url != targetUrl) {
                        view.loadUrl(targetUrl)
                    }
                },
            )
        }
    }
}
