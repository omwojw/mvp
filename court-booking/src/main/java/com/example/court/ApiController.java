package com.example.court;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class ApiController {
    private final JdbcTemplate db;
    private final BookingService service;

    ApiController(JdbcTemplate db, BookingService service) {
        this.db = db;
        this.service = service;
    }

    record Cancel(List<Integer> hours, String phone) {
    }

    @GetMapping("/courts")
    List<Map<String, Object>> courts() {
        return db.query("SELECT * FROM court ORDER BY id", (r, i) -> Map.of("id", r.getLong("id"), "name", r.getString("name"),
                "type", r.getString("type"), "place", r.getString("place"), "price", r.getInt("price"),
                "peakPrice", r.getInt("peak_price"), "open", r.getInt("open_hour"), "close", r.getInt("close_hour")));
    }

    /** 고객 화면용: 예약자 정보 없이 찬 시간만 내려준다. */
    @GetMapping("/schedule")
    List<Map<String, Object>> schedule(@RequestParam LocalDate date) {
        return db.query("SELECT court_id, play_hour FROM booking_slot WHERE play_date=? AND active",
                (r, i) -> Map.of("courtId", r.getLong(1), "hour", r.getInt(2)), date);
    }

    @PostMapping("/bookings")
    Map<String, Object> book(@RequestBody BookingService.Request r) {
        return Map.of("id", service.book(r, "BOOKING"));
    }

    @GetMapping("/bookings")
    List<Map<String, Object>> mine(@RequestParam String phone) {
        return service.bookings("b.phone=? AND b.kind='BOOKING'", phone);
    }

    @PostMapping("/bookings/{id}/cancel")
    Map<String, Object> cancel(@PathVariable long id, @RequestBody Cancel c) {
        return Map.of("refund", service.cancel(id, c.hours(), c.phone(), false));
    }

    // 관리자 API. MVP에는 로그인이 없으므로 실제 서비스 전 인증을 추가해야 한다.
    @GetMapping("/admin/day")
    List<Map<String, Object>> day(@RequestParam LocalDate date) {
        return service.bookings("b.play_date=?", date);
    }

    @PostMapping("/admin/block")
    Map<String, Object> block(@RequestBody BookingService.Request r) {
        return Map.of("id", service.book(r, "BLOCK"));
    }

    @PostMapping("/admin/bookings/{id}/cancel")
    Map<String, Object> adminCancel(@PathVariable long id, @RequestBody Cancel c) {
        return Map.of("refund", service.cancel(id, c.hours(), null, true));
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<Map<String, String>> error(ResponseStatusException e) {
        return ResponseEntity.status(e.getStatusCode()).body(Map.of("message", String.valueOf(e.getReason())));
    }
}
