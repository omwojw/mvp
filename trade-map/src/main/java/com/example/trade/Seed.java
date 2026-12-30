package com.example.trade;

import java.util.Random;

import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** 성수동 일대의 가상 데이터. 실서비스에서는 상가업소 정보와 생활인구 공공데이터로 바꾼다. */
@Component
class Seed implements CommandLineRunner {
    static final double[][] HOT = { { 37.5446, 127.0559, 1 }, { 37.5404, 127.0692, .95 }, { 37.5470, 127.0445, .7 }, { 37.5385, 127.0565, .4 } };
    static final String[] CATEGORIES = { "카페", "음식점", "편의점", "미용실", "주점", "의류" };
    static final double[] SHARE = { .22, .56, .64, .74, .87, 1 };
    private final JdbcTemplate db;

    Seed(JdbcTemplate db) {
        this.db = db;
    }

    static double heat(double lat, double lng) {
        double sum = 0;
        for (var h : HOT) {
            double d = AnalysisService.meters(lat, lng, h[0], h[1]);
            sum += h[2] * Math.exp(-d * d / (2 * 330 * 330));
        }
        return sum;
    }

    @Override
    public void run(String... args) {
        var r = new Random(4);
        double[] hours = { .05, .06, .2, .25, .29, .15 };
        for (double lat = 37.5355; lat < 37.5525; lat += .0009)
            for (double lng = 127.0395; lng < 127.0755; lng += .00113) {
                double heat = heat(lat, lng);
                int people = (int) ((500 + heat * 9500) * (.8 + r.nextDouble() * .4));
                var v = new Object[15];
                v[0] = lat; v[1] = lng; v[2] = people;
                for (int i = 0; i < 6; i++) v[3 + i] = (int) (people * hours[i] * (i >= 4 ? .6 + heat * .6 : 1.1));
                double young = .2 + Math.min(.25, heat * .22);
                double[] ages = { young, .3, .22, .16, Math.max(.05, .32 - young) };
                for (int i = 0; i < 5; i++) v[9 + i] = (int) (people * ages[i]);
                v[14] = (int) (6 + heat * 13 + r.nextDouble() * 3);
                db.update("INSERT INTO cell VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", v);
            }
        int made = 0;
        while (made < 1500) {
            double lat = 37.5355 + r.nextDouble() * .0165, lng = 127.0395 + r.nextDouble() * .0355;
            if (r.nextDouble() > .08 + heat(lat, lng) * .8) continue;
            double pick = r.nextDouble();
            int k = 0;
            while (pick > SHARE[k]) k++;
            db.update("INSERT INTO store(category,lat,lng,opened,closed) VALUES(?,?,?,?,?)", CATEGORIES[k], lat, lng, 2010 + r.nextInt(16), r.nextDouble() < .06 + (k == 0 || k == 4 ? .07 : .02));
            made++;
        }
    }
}
