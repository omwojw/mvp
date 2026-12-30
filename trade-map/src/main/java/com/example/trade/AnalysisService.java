package com.example.trade;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class AnalysisService {
    record Store(String category, double lat, double lng, int opened, boolean closed) {
    }

    record Part(String name, int score, int weight, String basis) {
    }

    record Report(double lat, double lng, int radius, String category, int stores, int rivals, int closedRate, int people, int perRival, int rent,
            Map<String, Integer> byCategory, int[] hours, int[] ages, List<double[]> rivalSpots, int score, List<Part> parts) {
    }

    private final JdbcTemplate db;

    AnalysisService(JdbcTemplate db) {
        this.db = db;
    }

    /** 두 좌표 사이 거리(m). */
    static double meters(double lat1, double lng1, double lat2, double lng2) {
        double a = Math.toRadians(lat2 - lat1), b = Math.toRadians(lng2 - lng1);
        double h = Math.pow(Math.sin(a / 2), 2) + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.pow(Math.sin(b / 2), 2);
        return 12_742_000 * Math.asin(Math.sqrt(h));
    }

    /** 사각형으로 먼저 좁히고(인덱스 사용) 실제 거리로 원 안만 남긴다. */
    Report analyze(double lat, double lng, int radius, String category) {
        double dy = radius / 111_000d, dx = dy / Math.cos(Math.toRadians(lat));
        Object[] box = { lat - dy, lat + dy, lng - dx, lng + dx };
        var stores = db.query("SELECT category,lat,lng,opened,closed FROM store WHERE lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?",
                (r, i) -> new Store(r.getString(1), r.getDouble(2), r.getDouble(3), r.getInt(4), r.getBoolean(5)), box)
                .stream().filter(s -> meters(lat, lng, s.lat, s.lng) <= radius).toList();
        int[] hours = new int[6], ages = new int[5], sums = new int[3];
        db.query("SELECT * FROM cell WHERE lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?", r -> {
            if (meters(lat, lng, r.getDouble("lat"), r.getDouble("lng")) > radius) return;
            sums[0] += r.getInt("people");
            sums[1] += r.getInt("rent");
            sums[2]++;
            for (int i = 0; i < 6; i++) hours[i] += r.getInt("h" + i);
            for (int i = 0; i < 5; i++) ages[i] += r.getInt("a" + i);
        }, box);
        var open = stores.stream().filter(s -> !s.closed).toList();
        var byCategory = new LinkedHashMap<String, Integer>();
        for (var c : Seed.CATEGORIES) byCategory.put(c, (int) open.stream().filter(s -> s.category.equals(c)).count());
        var same = stores.stream().filter(s -> s.category.equals(category)).toList();
        var rivals = same.stream().filter(s -> !s.closed).toList();
        int closedRate = same.isEmpty() ? 0 : (int) Math.round(100d * (same.size() - rivals.size()) / same.size());
        int perRival = sums[0] / Math.max(1, rivals.size()), rent = sums[2] == 0 ? 0 : sums[1] / sums[2];
        int perCell = sums[2] == 0 ? 0 : sums[0] / sums[2];
        var parts = new ArrayList<Part>();
        parts.add(new Part("유동인구", clamp(perCell / 90d), 35, "격자당 하루 " + String.format("%,d", perCell) + "명"));
        parts.add(new Part("경쟁 여유", clamp(perRival / 60d), 30, "점포당 " + String.format("%,d", perRival) + "명"));
        parts.add(new Part("업종 안정성", clamp(100 - closedRate * 3d), 20, "최근 1년 폐업률 " + closedRate + "%"));
        parts.add(new Part("임대료 부담", clamp(120 - rent * 4.5), 15, "3.3㎡당 월 " + rent + "만원"));
        int score = sums[2] == 0 ? 0 : (int) Math.round(parts.stream().mapToDouble(p -> p.score * p.weight / 100d).sum());
        return new Report(lat, lng, radius, category, open.size(), rivals.size(), closedRate, sums[0], perRival, rent, byCategory, hours, ages,
                rivals.stream().map(s -> new double[] { s.lat, s.lng }).toList(), score, parts);
    }

    List<double[]> cells() {
        return db.query("SELECT lat,lng,people FROM cell", (r, i) -> new double[] { r.getDouble(1), r.getDouble(2), r.getInt(3) });
    }

    private static int clamp(double v) {
        return (int) Math.max(0, Math.min(100, Math.round(v)));
    }
}
