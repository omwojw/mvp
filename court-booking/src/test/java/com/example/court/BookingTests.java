package com.example.court;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:test;DB_CLOSE_DELAY=-1")
class BookingTests {
    @Autowired BookingService service;
    @Autowired JdbcTemplate db;

    BookingService.Request req(int days, Integer... hours) {
        return new BookingService.Request(1L, LocalDate.now().plusDays(days), List.of(hours), "테스트", "010-0000-0000", "카드");
    }

    int active(int days) {
        return db.queryForObject("SELECT COUNT(*) FROM booking_slot WHERE court_id=1 AND play_date=? AND active", Integer.class,
                LocalDate.now().plusDays(days));
    }

    @Test
    void 같은_시간에_50명이_동시에_예약하면_1명만_성공한다() throws Exception {
        var pool = Executors.newFixedThreadPool(50);
        var start = new CountDownLatch(1);
        var results = new ArrayList<Future<Integer>>();
        for (int i = 0; i < 50; i++)
            results.add(pool.submit(() -> {
                start.await();
                try {
                    service.book(req(30, 10, 11), "BOOKING");
                    return 200;
                } catch (ResponseStatusException e) {
                    return e.getStatusCode().value();
                }
            }));
        start.countDown();
        int ok = 0, conflict = 0;
        for (var r : results) {
            int code = r.get(30, TimeUnit.SECONDS);
            if (code == 200) ok++;
            if (code == 409) conflict++;
        }
        pool.shutdown();
        System.out.println("동시 요청 50건 → 성공 " + ok + ", 거절(409) " + conflict);
        assertEquals(1, ok);
        assertEquals(49, conflict);
        assertEquals(2, active(30));
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM booking WHERE play_date=?", Integer.class, LocalDate.now().plusDays(30)));
    }

    @Test
    void 일부_시간이_겹치면_전체_예약이_되돌려진다() {
        service.book(req(31, 12), "BOOKING");
        var e = assertThrows(ResponseStatusException.class, () -> service.book(req(31, 11, 12), "BOOKING"));
        assertEquals(409, e.getStatusCode().value());
        assertEquals(1, active(31));
    }

    @Test
    void 부분_취소하면_환불되고_그_시간은_다시_예약된다() {
        long id = service.book(req(32, 10, 18), "BOOKING");
        assertEquals(60000, service.cancel(id, List.of(10), "010-0000-0000", false));
        assertThrows(ResponseStatusException.class, () -> service.cancel(id, List.of(10), "010-0000-0000", false));
        assertEquals(1, active(32));
        service.book(req(32, 10), "BOOKING");
        assertEquals(2, active(32));
    }

    @Test
    void 환불률은_남은_날짜로_정해지고_시설_사유는_전액이다() {
        assertEquals(100, BookingService.refundRate(LocalDate.now().plusDays(3)));
        assertEquals(50, BookingService.refundRate(LocalDate.now().plusDays(1)));
        assertEquals(0, BookingService.refundRate(LocalDate.now()));
        long id = db.queryForObject("SELECT MIN(id) FROM booking WHERE play_date=?", Long.class, LocalDate.now().plusDays(1));
        int hour = db.queryForObject("SELECT MIN(play_hour) FROM booking_slot WHERE booking_id=?", Integer.class, id);
        int price = db.queryForObject("SELECT price FROM booking_slot WHERE booking_id=? AND play_hour=?", Integer.class, id, hour);
        assertEquals(price, service.cancel(id, List.of(hour), null, true));
    }

    @Test
    void 남의_예약은_취소할_수_없다() {
        long id = service.book(req(33, 10), "BOOKING");
        assertThrows(ResponseStatusException.class, () -> service.cancel(id, List.of(10), "010-9999-9999", false));
    }
}
