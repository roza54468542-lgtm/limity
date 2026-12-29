package ua.traty.fin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Разбор уведомления банка / Google Pay: это покупка? сумма, магазин, категория. */
final class Parse {
    static final class Buy { long kop; String merchant = ""; }

    private static final Pattern NOT_BUY = Pattern.compile("(?iU)переказ|перевод|transfer|поповнен|пополнен|зарахуван|зачислен|надходжен|надійшл|поступлен|отримано|получено|received|повернен|возврат|refund|кешбек|кэшбек|cashback|відхилен|отклонен|declined|недостатньо|недостаточно|код підтвердж|код подтвержд|одноразов|пароль|otp|кредитн(ий|ый) ліміт|депозит|відсотк|проценты|комісі[яї] за обслуг");
    private static final Pattern BUY = Pattern.compile("(?iU)покупк|оплат|списан|сплачен|payment|purchase|apple pay|google pay|gpay|кошелек|кошел|терминал|термінал");
    private static final Pattern BAL = Pattern.compile("(?iU)(баланс|бал\\.|залишок|остаток|доступно|доступні|кредитн\\S*)[^\\d−-]{0,20}[−-]?\\d[\\d\\s\\u00a0]*([.,]\\d{1,2})?\\s?(₴|грн|uah)?");
    private static final Pattern AMT = Pattern.compile("(?iU)([−-]?)\\s?(\\d[\\d\\s\\u00a0]{0,9}(?:[.,]\\d{1,2})?)\\s?(₴|грн\\.?|uah|hrn)|(₴|uah)\\s?([−-]?)\\s?(\\d[\\d\\s\\u00a0]{0,9}(?:[.,]\\d{1,2})?)");
    private static final Pattern MASK = Pattern.compile("(?iU)(\\*|•|·|x|х)+\\s?\\d{4}|\\b(visa|mastercard|master card|card|картка|карта|карточка)\\b");

    static final Pattern DECL = Pattern.compile("(?iU)відхил|отклон|declin|не вдал|не удал|не пройш|не прош|неуспіш|неуспеш|unsuccessful|failed|скасов|отмен|cancell?ed|недостатньо|недостаточно|insufficient");
    /** отклонённая оплата: сумма (коп) или 0 */
    static long declined(String title, String text) {
        String all = (title + "\n" + text);
        if (!DECL.matcher(all).find()) return 0;
        Matcher m = AMT.matcher(BAL.matcher(all).replaceAll(" "));
        if (!m.find()) return 0;
        return toKop(m.group(2) != null ? m.group(2) : m.group(6));
    }
    static Buy parse(String title, String text, boolean gpay) {
        String all = (title + "\n" + text).trim();
        if (NOT_BUY.matcher(all).find()) return null;
        String clean = BAL.matcher(all).replaceAll(" ");
        Matcher m = AMT.matcher(clean);
        if (!m.find()) return null;
        boolean minus = !(m.group(1) == null ? "" : m.group(1)).isEmpty() || !(m.group(5) == null ? "" : m.group(5)).isEmpty();
        String num = m.group(2) != null ? m.group(2) : m.group(6);
        long kop = toKop(num);
        if (kop <= 0 || kop > 50_000_000L) return null;   // до 500 000 ₴
        if (!(gpay || minus || BUY.matcher(all).find())) return null;
        Buy b = new Buy(); b.kop = kop; b.merchant = merchant(title, text, gpay);
        return b;
    }
    static long toKop(String s) {
        s = s.replaceAll("[\\s\\u00a0]", "");
        int i = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
        String whole = s, frac = "";
        if (i > -1 && s.length() - i - 1 <= 2) { whole = s.substring(0, i); frac = s.substring(i + 1); }
        whole = whole.replaceAll("[.,]", "");
        try { return Long.parseLong(whole) * 100 + (frac.isEmpty() ? 0 : Long.parseLong((frac + "0").substring(0, 2))); } catch (Exception e) { return 0; }
    }
    private static String strip(String s) {
        s = BAL.matcher(s).replaceAll(" ");
        s = AMT.matcher(s).replaceAll(" ");
        s = MASK.matcher(s).replaceAll(" ");
        s = s.replaceAll("(?iU)\\b(покупка|оплата|списання|списание|payment|purchase|успішна|успешна|сплачено|оплачено|в|у|на|google pay|apple pay)\\b", " ");
        return s.replaceAll("[·•|:,;]+", " ").replaceAll("\\s+", " ").trim();
    }
    static String merchant(String title, String text, boolean gpay) {
        String t = strip(title), x = strip(text);
        String m = gpay ? (t.isEmpty() ? x : t) : (x.length() >= 3 ? x : t);
        if (m.length() > 60) m = m.substring(0, 60);
        return m;
    }

    // категория по магазину: ищем по ключевым словам, потом берём категорию с таким названием из «Финансов»
    private static final String[][] RULES = {
        {"Продукты", "сільпо|сильпо|silpo|атб|atb|novus|новус|ашан|auchan|metro|метро кеш|фора|fora|varus|варус|еко|eko|маркет|market|супермаркет|продукт|гастроном|наш край|копійочка|рукавичка|велмарт|lidl|spar|спар|thrash|траш|сим23|близенько|продукти|м'ясо|ковбас|хліб|пекарн"},
        {"Кафе и доставка", "кафе|cafe|coffee|кава|кофе|ресторан|restaurant|mcdonald|макдон|kfc|пузата|glovo|bolt food|uber eats|піца|пицц|pizza|суші|суши|sushi|бургер|burger|доставк|starbucks|aroma|lviv croissants|шаурм|bar\\b|бар\\b|pub|паб"},
        {"Транспорт", "wog|okko|socar|upg|brsm|амік|amic|азс|бензин|паливо|uber|bolt|uklon|уклон|таксі|такси|taxi|метрополітен|метро\\b|укрзалізниц|uz\\.gov|parking|паркінг|парковк|автобус|проїзд|проезд"},
        {"Здоровье", "аптека|apteka|pharm|подорожник|доброго дня|д\\.с\\.|ds\\b|аптек|клінік|клиник|лаборатор|synevo|сінево|dila|діла|медичн|стоматолог"},
        {"Связь и интернет", "київстар|kyivstar|vodafone|водафон|lifecell|лайф|інтернет|интернет|triolan|воля|volia|ukrtelecom|укртелеком"},
        {"Подписки", "netflix|spotify|youtube|google one|apple\\.com|icloud|megogo|sweet tv|sweet\\.tv|steam|playstation|xbox|chatgpt|openai|anthropic|claude|telegram premium"},
        {"Одежда", "zara|h&m|reserved|lc waikiki|sinsay|cropp|house|bershka|pull&bear|stradivarius|answear|intertop|інтертоп|одяг|одежд|взутт|обув|nike|adidas|puma|new balance"},
        {"Красота и уход", "eva\\b|єва|ева|watsons|prostor|простор|барбер|barber|салон|beauty|косметик|makeup|перукар|парикмах|nail|манікюр|маникюр"},
        {"Развлечения", "кіно|кино|cinema|multiplex|планета кіно|концерт|karabas|карабас|театр|боулінг|bowling|квест|ігри|игры|games"},
        {"Жильё и коммуналка", "комунал|коммунал|газ\\b|нафтогаз|енерго|энерго|yasno|ясно|водоканал|осбб|квартплат|оренд|аренд"},
        {"Подарки", "подар|gift|квіти|цветы|flowers"}
    };
    static String category(String merchant, String cats) {
        String m = merchant == null ? "" : merchant.toLowerCase();
        String want = "Другое";
        for (String[] r : RULES) if (Pattern.compile("(?iU)" + r[1]).matcher(m).find()) { want = r[0]; break; }
        try {
            JSONArray a = new JSONArray(cats == null || cats.isEmpty() ? "[]" : cats);
            String other = null;
            for (int i = 0; i < a.length(); i++) {
                JSONObject c = a.getJSONObject(i); String n = c.optString("name").toLowerCase();
                if (n.equals(want.toLowerCase())) return c.optString("id");
                if (n.startsWith(want.toLowerCase().split(" ")[0])) return c.optString("id");
                if (n.equals("другое")) other = c.optString("id");
            }
            if (a.length() > 0) return other != null ? other : a.getJSONObject(a.length() - 1).optString("id");
        } catch (Exception ignored) {}
        String[] ids = {"Продукты", "c01", "Кафе и доставка", "c02", "Транспорт", "c03", "Жильё и коммуналка", "c04", "Связь и интернет", "c05", "Одежда", "c06", "Здоровье", "c07", "Развлечения", "c08", "Подарки", "c09", "Подписки", "c10", "Красота и уход", "c11"};
        for (int i = 0; i < ids.length; i += 2) if (ids[i].equals(want)) return ids[i + 1];
        return "c12";
    }
}
