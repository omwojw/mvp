package com.example.court;

import java.time.LocalDate;
import java.util.List;
import java.util.Random;
import java.util.TreeSet;

import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** 처음 실행할 때만 시연 데이터를 넣는다. */
@Component
class Seed implements CommandLineRunner {
    private final JdbcTemplate db;
    private final BookingService service;

    Seed(JdbcTemplate db, BookingService service) {
        this.db = db;
        this.service = service;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (db.queryForObject("SELECT COUNT(*) FROM court", Integer.class) > 0) return;
        Object[][] courts = {
                { 1, "풋살장 A", "futsal", "실외 · 인조잔디 · 5:5", 60000, 80000 },
                { 2, "풋살장 B", "futsal", "실내 · 인조잔디 · 6:6", 70000, 90000 },
                { 3, "테니스 1코트", "tennis", "실외 · 하드코트", 25000, 35000 },
                { 4, "테니스 2코트", "tennis", "실내 · 하드코트", 35000, 45000 },
                { 5, "배드민턴 1코트", "badminton", "실내 · 우드", 12000, 18000 },
                { 6, "농구장", "basketball", "실내 · 우드 · 풀코트", 50000, 70000 } };
        for (var c : courts)
            db.update("INSERT INTO court VALUES(?,?,?,?,?,?,8,22)", c);
        String[] names = { "이서준", "박지호", "최유진", "정하윤", "강도윤", "조은서", "윤재민", "한지우", "번개 모임", "송파 동호회" };
        var random = new Random(7);
        for (int d = 0; d < 14; d++) {
            var date = LocalDate.now().plusDays(d);
            for (var c : courts) {
                int h = 8 + random.nextInt(4);
                while (h < 21) {
                    int len = 1 + random.nextInt(2);
                    var hours = new TreeSet<Integer>();
                    for (int i = 0; i < len; i++) hours.add(h + i);
                    int n = random.nextInt(names.length);
                    add(((Integer) c[0]).longValue(), date, List.copyOf(hours), names[n], "010-2000-10" + (10 + n), "BOOKING");
                    h += len + 1 + random.nextInt(d < 4 ? 4 : 7);
                }
            }
        }
        for (int[] b : new int[][] { { 5, 3 }, { 1, 5 }, { 4, 1 } }) {
            var date = LocalDate.now().plusDays(b[1]);
            var busy = db.queryForList("SELECT play_hour FROM booking_slot WHERE court_id=? AND play_date=?", Integer.class, b[0], date);
            for (int h = 9; h < 20; h++)
                if (!busy.contains(h) && !busy.contains(h + 1)) {
                    add(b[0], date, List.of(h, h + 1), "김민수", "010-1234-5678", "BOOKING");
                    break;
                }
        }
    }

    private void add(long court, LocalDate date, List<Integer> hours, String name, String phone, String kind) {
        var c = db.queryForMap("SELECT * FROM court WHERE id=?", court);
        service.insert(new BookingService.Request(court, date, hours, name, phone, "카드"), kind, c, new TreeSet<>(hours));
    }
}
