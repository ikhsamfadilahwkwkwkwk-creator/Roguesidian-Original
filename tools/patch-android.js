/* Run AFTER `npx cap add android` / `npx cap sync android`. Idempotent. Applies the Roguesidian native shell:
   - launcher + adaptive icons (resources/launcher/mipmap-*)
   - full edge-to-edge window, display-cutout "shortEdges" (no grey bar beside the front camera in landscape), obsidian window background
   - MainActivity: immersive mode + pushes real cutout/system insets into the page (window.__setInsets) so the HUD stays inside safe areas */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), res = path.join(root, 'android', 'app', 'src', 'main', 'res'), main = path.join(root, 'android', 'app', 'src', 'main');
if (!fs.existsSync(path.join(root, 'android'))) { console.error('android/ not found: run "npx cap add android" first'); process.exit(1); }
const APP_ID = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8')).appId;
const w = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };

/* 1. icons */
if (!fs.existsSync(path.join(root, 'resources', 'launcher', 'mipmap-mdpi', 'ic_launcher.png'))) { console.error('resources/launcher/ missing (is it git-ignored?). Run: python3 tools/gen_assets.py'); process.exit(1); }
for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
  const src = path.join(root, 'resources', 'launcher', 'mipmap-' + d), dst = path.join(res, 'mipmap-' + d);
  fs.mkdirSync(dst, { recursive: true });
  for (const f of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) fs.copyFileSync(path.join(src, f), path.join(dst, f));
}
w(path.join(res, 'values', 'ic_launcher_background.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0A0610</color>\n</resources>\n');
const adaptive = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n';
w(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher.xml'), adaptive); w(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), adaptive);
for (const f of fs.readdirSync(res)) if (/^mipmap-.*dpi$/.test(f)) for (const x of ['ic_launcher_foreground.xml']) fs.rmSync(path.join(res, f, x), { force: true });
fs.rmSync(path.join(res, 'drawable-v24', 'ic_launcher_foreground.xml'), { force: true }); fs.rmSync(path.join(res, 'drawable', 'ic_launcher_background.xml'), { force: true });

/* 2. theme: edge-to-edge + cutout + obsidian background */
const stylesPath = path.join(res, 'values', 'styles.xml');
if (fs.existsSync(stylesPath)) {
  let s = fs.readFileSync(stylesPath, 'utf8');
  const items = '\n        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>\n        <item name="android:windowBackground">@color/ic_launcher_background</item>\n        <item name="android:statusBarColor">@android:color/transparent</item>\n        <item name="android:navigationBarColor">@android:color/transparent</item>\n        <item name="android:windowDrawsSystemBarBackgrounds">true</item>\n        <item name="android:windowFullscreen">true</item>';
  s = s.replace(/(<style name="AppTheme\.NoActionBar[^"]*"[^>]*>)([\s\S]*?)(<\/style>)/g, (m, a, b, c) => b.includes('windowLayoutInDisplayCutoutMode') ? m : a + b.replace(/\s*$/, '') + items + '\n    ' + c);
  w(stylesPath, s);
}
/* API 28+ needs the cutout mode in a versioned theme too, so older generated themes cannot override it */
w(path.join(res, 'values-v28', 'cutout.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">\n        <item name="windowActionBar">false</item>\n        <item name="windowNoTitle">true</item>\n        <item name="android:background">@null</item>\n        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>\n        <item name="android:windowBackground">@color/ic_launcher_background</item>\n        <item name="android:statusBarColor">@android:color/transparent</item>\n        <item name="android:navigationBarColor">@android:color/transparent</item>\n        <item name="android:windowDrawsSystemBarBackgrounds">true</item>\n        <item name="android:windowFullscreen">true</item>\n    </style>\n</resources>\n');

/* 3. MainActivity: immersive + safe-area bridge */
const javaDir = path.join(main, 'java', ...APP_ID.split('.')), act = path.join(javaDir, 'MainActivity.java');
w(act, `package ${APP_ID};

import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        hideBars();
        final float density = getResources().getDisplayMetrics().density;
        ViewCompat.setOnApplyWindowInsetsListener(getWindow().getDecorView(), (v, insets) -> {
            Insets c = insets.getInsets(WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.systemBars());
            final String js = "window.__setInsets&&window.__setInsets(" + Math.round(c.top / density) + "," + Math.round(c.right / density) + "," + Math.round(c.bottom / density) + "," + Math.round(c.left / density) + ")";
            if (getBridge() != null && getBridge().getWebView() != null) {
                final WebView wv = getBridge().getWebView();
                wv.post(() -> wv.evaluateJavascript(js, null));
            }
            return insets;
        });
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    private void hideBars() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }
}
`);
/* 4. keep the manifest label in sync */
const mf = path.join(main, 'AndroidManifest.xml');
if (fs.existsSync(mf)) { let m = fs.readFileSync(mf, 'utf8'); if (!/android:icon=/.test(m)) m = m.replace('<application', '<application android:icon="@mipmap/ic_launcher" android:roundIcon="@mipmap/ic_launcher_round"'); w(mf, m); }
console.log('android shell patched for', APP_ID);
