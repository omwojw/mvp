package com.example.erp;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;

import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** 처음 실행할 때만 6개월치 시연 거래를 실제 업무 로직으로 만든다. */
@Component
class Seed implements CommandLineRunner {
    private final JdbcTemplate jdbc;
    private final ErpMapper db;
    private final ErpService service;

    Seed(JdbcTemplate jdbc, ErpMapper db, ErpService service) {
        this.jdbc = jdbc;
        this.db = db;
        this.service = service;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (jdbc.queryForObject("SELECT COUNT(*) FROM users", Integer.class) > 0) return;
        String hash = new BCryptPasswordEncoder().encode("demo1234");
        Object[][] users = { { 1, "admin", hash, "한지원", "ADMIN" }, { 2, "sales", hash, "이서준", "SALES" }, { 3, "stock", hash, "박도현", "STOCK" } };
        for (var u : users) jdbc.update("INSERT INTO users VALUES(?,?,?,?,?)", u);
        Object[][] partners = {
                { 1, "대성정밀", "SUPPLIER", "오태식", "031-555-0101", 30 }, { 2, "한빛금속", "SUPPLIER", "윤미라", "032-555-0102", 30 },
                { 3, "우진전자부품", "SUPPLIER", "강석호", "02-555-0103", 45 },
                { 11, "세림산업", "CUSTOMER", "정하윤", "02-555-0111", 30 }, { 12, "코리아오토메이션", "CUSTOMER", "최유진", "031-555-0112", 45 },
                { 13, "동우기계", "CUSTOMER", "조은서", "055-555-0113", 30 }, { 14, "미래엔지니어링", "CUSTOMER", "윤재민", "042-555-0114", 30 },
                { 15, "성진테크", "CUSTOMER", "한지우", "053-555-0115", 30 } };
        for (var p : partners) jdbc.update("INSERT INTO partner VALUES(?,?,?,?,?,?)", p);
        Object[][] items = {
                { 1, "BR-6204", "깊은홈 볼베어링", "6204ZZ · 20×47×14", "EA", 1, 2800, 4500, 200 }, { 2, "BR-6306", "깊은홈 볼베어링", "6306ZZ · 30×72×19", "EA", 1, 5200, 8300, 120 },
                { 3, "LG-20", "LM 가이드 블록", "20형 · 플랜지", "EA", 1, 31000, 46000, 40 }, { 4, "BT-M8", "육각 볼트 세트", "M8×30 · 100개", "BOX", 2, 7500, 12000, 80 },
                { 5, "AL-4040", "알루미늄 프로파일", "40×40 · 2m", "EA", 2, 14500, 22000, 60 }, { 6, "SN-M12", "근접 센서", "M12 · NPN · 4mm", "EA", 3, 9800, 16500, 100 },
                { 7, "PS-24V", "SMPS 전원공급장치", "24V · 10A", "EA", 3, 27000, 41000, 30 }, { 8, "RL-24", "릴레이 모듈", "24V · 8채널", "EA", 3, 16000, 25000, 40 } };
        for (var i : items) jdbc.update("INSERT INTO item(id,code,name,spec,unit,supplier_id,cost,price,safety) VALUES(?,?,?,?,?,?,?,?,?)", i);

        var rnd = new Random(3);
        var today = LocalDate.now();
        var start = today.withDayOfMonth(1).minusMonths(5);
        for (var i : items) service.adjust(((Integer) i[0]).longValue(), (Integer) i[8] * 2, "기초 재고", "박도현", start);
        for (var day = start.plusDays(1); day.isBefore(today); day = day.plusDays(1)) {
            // 매월 두 번, 줄어든 만큼 발주하고 바로 입고
            if (day.getDayOfMonth() == 4 || day.getDayOfMonth() == 17)
                for (long s = 1; s <= 3; s++) {
                    var lines = new ArrayList<ErpService.Line>();
                    for (var i : db.items()) {
                        long need = ErpService.num(i, "safety") * 3 - ErpService.num(i, "onHand");
                        if (ErpService.num(i, "supplierId") == s && need > 0) lines.add(new ErpService.Line(ErpService.num(i, "id"), (int) (need / 10 + 1) * 10, null));
                    }
                    if (lines.isEmpty()) continue;
                    long id = service.create("PURCHASE", s, day, lines, "박도현", day);
                    service.decide(id, true, "한지원");
                    all(id, day);
                }
            if (day.getDayOfWeek().getValue() < 6 && rnd.nextInt(5) < 2) {
                var lines = new ArrayList<ErpService.Line>();
                for (var i : db.items()) {
                    int most = (int) Math.min(ErpService.num(i, "onHand"), ErpService.num(i, "safety"));
                    if (rnd.nextInt(3) == 0 && most > 10) lines.add(new ErpService.Line(ErpService.num(i, "id"), 5 + rnd.nextInt(most - 5), null));
                }
                if (!lines.isEmpty()) all(service.create("SALE", 11L + rnd.nextInt(5), day.plusDays(3), lines, "이서준", day), day);
            }
            // 거래처별 수금: 성진테크만 두 달 넘게 밀려 있다
            if (day.getDayOfMonth() == 25)
                for (long c = 11; c <= 15; c++) {
                    var limit = day.minusDays(c == 15 ? 75 : c == 13 ? 38 : 20).toString();
                    long sum = db.unpaid(c).stream().filter(v -> ((String) v.get("issuedOn")).compareTo(limit) <= 0)
                            .mapToLong(v -> ErpService.num(v, "total") - ErpService.num(v, "settled")).sum();
                    if (sum > 0) service.pay(c, sum, "이서준", day);
                }
        }
        // 진행 중인 업무
        long a = service.create("SALE", 12L, today.plusDays(2), List.of(line(3, 12), line(6, 40), line(7, 8)), "이서준", today.minusDays(1));
        first(a, 6, today);
        service.create("SALE", 14L, today.plusDays(4), List.of(line(1, 60), line(5, 15)), "이서준", today);
        service.create("SALE", 11L, today.minusDays(1), List.of(line(4, 20), line(8, 10)), "이서준", today.minusDays(5));
        var low = db.items();
        for (int i : new int[] { 1, 6 }) {
            var item = low.get(i);
            int cut = (int) (ErpService.num(item, "onHand") - ErpService.num(item, "safety") / 3);
            if (cut > 0) service.adjust(ErpService.num(item, "id"), -cut, "불량 폐기", "박도현", today);
        }
        service.create("PURCHASE", 3L, today.plusDays(7), List.of(line(7, 60), line(8, 30)), "박도현", today);
        service.create("PURCHASE", 2L, today.plusDays(9), List.of(line(5, 40)), "박도현", today);
        long p = service.create("PURCHASE", 1L, today.plusDays(3), List.of(line(3, 40)), "박도현", today.minusDays(2));
        service.decide(p, true, "한지원");
    }

    private static ErpService.Line line(long item, int qty) {
        return new ErpService.Line(item, qty, null);
    }

    private void all(long id, LocalDate on) {
        service.process(id, db.lines(id).stream().map(l -> new ErpService.Done(ErpService.num(l, "id"), (int) ErpService.num(l, "qty"))).toList(), "박도현", on);
    }

    private void first(long id, int qty, LocalDate on) {
        Map<String, Object> l = db.lines(id).get(0);
        service.process(id, List.of(new ErpService.Done(ErpService.num(l, "id"), qty)), "박도현", on);
    }
}
