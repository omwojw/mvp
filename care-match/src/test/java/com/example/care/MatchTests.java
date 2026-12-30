package com.example.care;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:care;DB_CLOSE_DELAY=-1")
class MatchTests {
    @Autowired MatchService service;
    @Autowired JdbcTemplate db;

    long request(int from, int to, String gender, boolean night) {
        return service.create(new MatchService.NewRequest("보호자", "환자", "강남구", "병원", LocalDate.now().plusDays(from), LocalDate.now().plusDays(to), night, gender, 150000, List.of("치매"), ""));
    }

    long offer(long request, long caregiver) {
        service.offer(request, caregiver);
        return db.queryForObject("SELECT id FROM offer WHERE request_id=? AND caregiver_id=?", Long.class, request, caregiver);
    }

    int code(Runnable r) {
        try {
            r.run();
            return 200;
        } catch (ResponseStatusException e) {
            return e.getStatusCode().value();
        }
    }

    List<Integer> together(List<Runnable> jobs) throws Exception {
        var pool = Executors.newFixedThreadPool(jobs.size());
        var start = new CountDownLatch(1);
        var results = new ArrayList<Future<Integer>>();
        for (var j : jobs) results.add(pool.submit(() -> { start.await(); return code(j); }));
        start.countDown();
        var out = new ArrayList<Integer>();
        for (var r : results) out.add(r.get(30, TimeUnit.SECONDS));
        pool.shutdown();
        return out;
    }

    @Test
    void 다섯_명이_동시에_수락하면_한_명만_매칭된다() throws Exception {
        long id = request(100, 104, null, true);
        var jobs = new ArrayList<Runnable>();
        for (long c : List.of(1L, 2L, 4L, 5L, 6L)) {
            long o = offer(id, c);
            for (int i = 0; i < 4; i++) jobs.add(() -> service.accept(o, c));
        }
        var codes = together(jobs);
        assertEquals(1, Collections.frequency(codes, 200));
        assertEquals(19, Collections.frequency(codes, 409));
        assertEquals(5, db.queryForObject("SELECT COUNT(*) FROM work_day WHERE request_id=?", Integer.class, id));
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM offer WHERE request_id=? AND status='ACCEPTED'", Integer.class, id));
        assertEquals(4, db.queryForObject("SELECT COUNT(*) FROM offer WHERE request_id=? AND status='CLOSED'", Integer.class, id));
    }

    @Test
    void 한_간병인이_겹치는_두_요청을_동시에_수락할_수_없다() throws Exception {
        long a = request(120, 125, null, false), b = request(125, 130, null, false), oa = offer(a, 3), ob = offer(b, 3);
        var codes = together(List.of(() -> service.accept(oa, 3), () -> service.accept(ob, 3)));
        assertEquals(1, Collections.frequency(codes, 200));
        assertEquals(1, Collections.frequency(codes, 409));
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM care_request WHERE id IN (?,?) AND status='OPEN'", Integer.class, a, b));
        assertEquals(6, db.queryForObject("SELECT COUNT(*) FROM work_day WHERE request_id IN (?,?)", Integer.class, a, b));
    }

    @Test
    void 필수_조건과_일정이_맞는_사람만_점수순으로_나온다() {
        long busy = request(140, 142, null, false);
        service.accept(offer(busy, 1), 1);
        var list = service.matches(request(141, 145, "F", true));
        assertFalse(list.isEmpty());
        assertTrue(list.stream().allMatch(m -> m.caregiver().get("gender").toString().equals("F") && (Boolean) m.caregiver().get("night")));
        assertTrue(list.stream().noneMatch(m -> ((Number) m.caregiver().get("id")).longValue() == 1));
        for (int i = 1; i < list.size(); i++) assertTrue(list.get(i - 1).total() >= list.get(i).total());
    }

    @Test
    void 점수는_항목별_배점의_합이다() {
        var need = new MatchScore.Need("강남구", true, null, 100000, Set.of("치매", "석션"));
        var perfect = MatchScore.of(need, new MatchScore.Carer("강남구", true, "F", 90000, 12, 5.0, Set.of("치매", "석션")));
        assertEquals(100, perfect.total());
        var half = MatchScore.of(need, new MatchScore.Carer("서초구", true, "F", 115000, 3, 4.0, Set.of("치매")));
        assertEquals(20 + 12 + 10 + 3 + 5, half.total());
    }

    @Test
    void 제안은_다섯_명까지_남의_제안에는_응답할_수_없다() {
        long id = request(160, 161, null, false);
        long first = offer(id, 1);
        for (long c : List.of(2L, 3L, 4L, 5L)) offer(id, c);
        assertEquals(409, code(() -> service.offer(id, 6)));
        assertEquals(409, code(() -> service.offer(id, 1)));
        assertEquals(404, code(() -> service.accept(first, 2)));
        service.decline(first, 1);
        assertEquals(409, code(() -> service.accept(first, 1)));
        assertEquals("OPEN", db.queryForObject("SELECT status FROM care_request WHERE id=?", String.class, id));
        assertEquals(400, code(() -> request(5, 3, null, false)));
    }

    @Autowired ApiController api;

    @Test
    void 응답은_소문자_이름과_시간대에_밀리지_않는_날짜를_쓴다() {
        long id = request(180, 181, null, false);
        var r = api.requests().stream().filter(x -> ((Number) x.get("id")).longValue() == id).findFirst().orElseThrow();
        assertEquals(LocalDate.now().plusDays(180).toString(), r.get("start_date"));
    }
}
