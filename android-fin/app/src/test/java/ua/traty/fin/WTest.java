package ua.traty.fin;
import android.app.Application; import android.graphics.*; import android.view.*; import android.widget.*; import android.content.*;
import org.json.*; import org.junit.*; import org.junit.runner.RunWith; import org.robolectric.*; import org.robolectric.annotation.*;
import java.io.*; import java.util.*;
@RunWith(RobolectricTestRunner.class) @Config(sdk = 34, qualifiers = "w411dp-h914dp-xxhdpi") @GraphicsMode(GraphicsMode.Mode.NATIVE)
public class WTest {
  static JSONObject tx(String id,String type,long a,String who,String cat,String date,String note,long ts,String src,String app) throws Exception { return new JSONObject().put("id",id).put("type",type).put("amount",a).put("who",who).put("cat",cat).put("date",date).put("note",note).put("ts",ts).put("src",src).put("app",app); }
  WidgetData data() throws Exception {
    JSONObject base=new JSONObject("{from:'2026-11-01',base:-100000,start:5000000,budget:3000000,rate:4400,people:{a:'Артём',n:'Настя',s:'Общие'},cats:[{id:'c01',name:'Продукты',color:'#22A06B'},{id:'c02',name:'Кафе и доставка',color:'#EA580C'},{id:'c03',name:'Транспорт',color:'#2F67F0'}],plans:[{name:'Ноутбук в рассрочку',amount:210000,due:'2027-01-05',color:'#7C3AED'},{name:'Кредит',amount:150050,due:'2027-01-12',color:'#DC2626'}],usdt:123450,frozen:20000,other:6000000}");
    JSONArray a=new JSONArray(); a.put(tx("i1","income",4000000,"a","i02","2026-12-10","Зарплата",1,"",""));
    a.put(tx("e1","expense",1200000,"s","c01","2026-12-24","АТБ",2,"","")); a.put(tx("e2","expense",50000,"a","c03","2026-12-27","Uklon",3,"","")); a.put(tx("e3","expense",700000,"s","c01","2026-11-20","x",3,"",""));
    a.put(tx("ip-n-p-12050-9","expense",12050,"n","c02","2026-12-29","Lviv Croissants на проспекті Яворницького",1000000,"notif","Apple Pay")); a.put(tx("nabc","expense",12050,"a","c12","2026-12-29","LVIV CROISSANTS",1060000,"notif","monobank"));
    Calendar n=new GregorianCalendar(2026,11,29,21,0); WidgetData d=WidgetData.build(base,a,new JSONObject("{startBalance:6000000}"),n); d.at=n.getTimeInMillis(); return d; }
  @Test public void math() throws Exception { WidgetData d=data();
    Assert.assertEquals(6000000-100000+4000000-1200000-50000-700000-12050,d.balance); Assert.assertEquals(12050,d.today); Assert.assertEquals(1262050,d.month); Assert.assertEquals(700000,d.prevSame); Assert.assertEquals("ip-n-p-12050-9",d.recent.get(0).id); Assert.assertEquals(12050L,(long)d.who.get("n")); Assert.assertEquals(d.balance+6000000,d.capital); }
  void shot(String name,String theme,int alpha,int rows,int w,int h,String... on) throws Exception {
    Application c=RuntimeEnvironment.getApplication(); JSONArray b=new JSONArray(); for(String x:on) b.put(new JSONObject().put("id",x).put("on",true));
    JSONObject cfg=new JSONObject().put("blocks",b).put("theme",theme).put("alpha",alpha).put("rows",rows); FrameLayout f=new FrameLayout(c);
    View v=FinWidget.views(c,cfg,name.startsWith("empty")?null:data(),w,h,null).apply(c,f); f.addView(v); int W=w*3,H=h*3;
    f.measure(View.MeasureSpec.makeMeasureSpec(W,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(H,View.MeasureSpec.EXACTLY)); f.layout(0,0,W,H);
    Bitmap m=Bitmap.createBitmap(W,H,Bitmap.Config.ARGB_8888); Canvas k=new Canvas(m); k.drawColor(0xFF7A8FA8); f.draw(k); new File("shots").mkdirs(); try(FileOutputStream o=new FileOutputStream("shots/"+name+".png")){ m.compress(Bitmap.CompressFormat.PNG,100,o);} }
  @Test public void shots() throws Exception {
    shot("1def","light",100,3,340,300,"head","balance","days","recent","add"); shot("2dark","dark",100,3,340,300,"head","balance","days","recent","add"); shot("3small","dark",80,3,340,70,"head","balance","days"); shot("4tiny","light",100,3,160,110,"head","balance","days");
    shot("5all","dark",100,3,340,900,FinWidget.BLOCKS); shot("empty","light",100,3,340,150,"head"); shot("6narrow","light",100,3,160,260,"head","balance","recent"); }
  @Test public void cfgDefaults() throws Exception { JSONArray b=FinWidget.cfg(RuntimeEnvironment.getApplication(),5).getJSONArray("blocks"); Assert.assertEquals(FinWidget.BLOCKS.length,b.length()); Assert.assertTrue(b.getJSONObject(0).getBoolean("on")); Assert.assertFalse(b.getJSONObject(6).getBoolean("on")); }
  @Test public void activity() { Robolectric.buildActivity(WidgetActivity.class).setup().pause().destroy(); Robolectric.buildActivity(MainActivity.class, new Intent("ua.traty.fin.ADD")).setup().newIntent(new Intent("ua.traty.fin.ADD")).pause().destroy(); }
}
