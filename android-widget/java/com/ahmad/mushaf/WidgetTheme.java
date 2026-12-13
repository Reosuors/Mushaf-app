package com.ahmad.mushaf;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;

/** Widget accent colour: the user picks it in the app; the widgets tint their glass panel and accents with it. */
final class WidgetTheme {
    static final int DEFAULT_ACCENT = Color.parseColor("#D4AF37");

    static int accent(Context context) {
        SharedPreferences p = context.getSharedPreferences(PrayerWidgetProvider.PREFS, Context.MODE_PRIVATE);
        try {
            return Color.parseColor(p.getString("accent", "#D4AF37"));
        } catch (Exception e) {
            return DEFAULT_ACCENT;
        }
    }

    static int withAlpha(int color, int alpha) {
        return Color.argb(alpha, Color.red(color), Color.green(color), Color.blue(color));
    }

    static int lighter(int color, float f) {
        return Color.argb(Color.alpha(color),
                (int) (Color.red(color) + (255 - Color.red(color)) * f),
                (int) (Color.green(color) + (255 - Color.green(color)) * f),
                (int) (Color.blue(color) + (255 - Color.blue(color)) * f));
    }

    /**
     * The frosted-glass panel, drawn with the chosen accent: translucent obsidian fill
     * (wallpaper reads through), accent hairline, and a faint accent glow at the top.
     */
    static Bitmap glassBitmap(Context context, int widthPx, int heightPx) {
        int w = Math.max(widthPx, 32), h = Math.max(heightPx, 32);
        int accent = accent(context);
        GradientDrawable d = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                new int[] { 0xD9242C28, 0xC4121613, 0xA80B0E0D });
        d.setCornerRadius(28f * context.getResources().getDisplayMetrics().density);
        d.setStroke((int) (1f * context.getResources().getDisplayMetrics().density + 0.5f), withAlpha(accent, 0x73));
        d.setGradientType(GradientDrawable.LINEAR_GRADIENT);
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        d.setBounds(0, 0, w, h);
        d.draw(c);
        // soft accent glow at the top edge (the glass "light catch")
        GradientDrawable glow = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[] { withAlpha(accent, 0x26), 0x00000000 });
        glow.setBounds(0, 0, w, h / 3);
        glow.draw(c);
        return bmp;
    }
}
