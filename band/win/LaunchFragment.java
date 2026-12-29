// Открывает скрытый экран «Third App Support» в обычной Mi Fitness (через adb, от имени shell).
// Способ: github.com/oryonatan/xiaomi-band-development, лицензия MIT, Copyright (c) 2025.
// Отличие: имена методов ищутся по типам — в новых версиях Mi Fitness они другие.
import android.content.Intent;
import android.os.Looper;
import android.os.Parcelable;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;

public class LaunchFragment {
    static final String P = "com.xiaomi.fitness.baseui.common.FragmentParams", DBG = "com.xiaomi.xms.wearable.ui.debug.ThirdAppDebugFragment";
    static Object params(ClassLoader cl) throws Exception {
        Class<?> fp = cl.loadClass(P), dbg = cl.loadClass(DBG);
        for (String n : new String[]{"b", "a", "c", "d", "Builder"}) {
            Class<?> bc; try { bc = cl.loadClass(P + "$" + n); } catch (ClassNotFoundException e) { continue; }
            for (Method set : bc.getDeclaredMethods()) {
                if (Modifier.isStatic(set.getModifiers()) || set.getParameterTypes().length != 1 || set.getParameterTypes()[0] != Class.class) continue;
                for (Method build : bc.getDeclaredMethods()) {
                    if (Modifier.isStatic(build.getModifiers()) || build.getParameterTypes().length != 0 || build.getReturnType() != fp) continue;
                    try {
                        java.lang.reflect.Constructor<?> k = bc.getDeclaredConstructor(); k.setAccessible(true); set.setAccessible(true); build.setAccessible(true);
                        Object b = k.newInstance(); set.invoke(b, dbg); return build.invoke(b);
                    } catch (Exception e) { System.out.println("skip " + n + "." + set.getName() + ": " + e); }
                }
            }
        }
        throw new Exception("FragmentParams builder not found");
    }
    public static void main(String[] args) {
        try {
            Looper.prepareMainLooper();
            ClassLoader cl = new dalvik.system.PathClassLoader(args[0], ClassLoader.getSystemClassLoader());
            Intent i = new Intent().setClassName("com.xiaomi.wearable", "com.xiaomi.fitness.baseui.common.CommonBaseActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            i.putExtra("fragment_param", (Parcelable) params(cl));
            Method gs = Class.forName("android.app.ActivityManager").getDeclaredMethod("getService"); gs.setAccessible(true);
            Object am = gs.invoke(null);
            for (Method m : am.getClass().getMethods()) {
                Class<?>[] t = m.getParameterTypes();
                if (!m.getName().equals("startActivity") || t.length != 10) continue;
                Object[] a = new Object[10];
                for (int k = 0; k < 10; k++) a[k] = t[k] == int.class ? (Object) 0 : t[k] == Intent.class ? i : t[k] == String.class && k == 1 ? "com.android.shell" : null;
                Object r = m.invoke(am, a);
                System.out.println(r instanceof Integer && (Integer) r < 0 ? "FAILED: startActivity " + r : "SUCCESS"); return;
            }
            System.out.println("FAILED: no startActivity");
        } catch (Throwable e) { Throwable c = e; while (c.getCause() != null) c = c.getCause(); System.out.println("FAILED: " + e + " / " + c); }
    }
}
