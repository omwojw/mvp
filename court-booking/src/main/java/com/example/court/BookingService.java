package com.example.court;

import java.sql.Date;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class BookingService {
    static final int PEAK_FROM = 18;

    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final PaymentGateway pg;

    BookingService(JdbcTemplate db, TransactionTemplate tx, PaymentGateway pg) {
        this.db = db;
        this.tx = tx;
        this.pg = pg;
    }

    record Request(Long courtId, LocalDate date, List<Integer> hours, String customer, String phone, String method) {
    }

    /** 예약과 결제를 한 트랜잭션으로 처리한다. 한 시간이라도 겹치면 전체가 취소된다. */
    long book(Request r, String kind) {
        if (r.courtId() == null || r.date() == null || r.hours() == null || r.hours().isEmpty()
                || r.hours().stream().anyMatch(java.util.Objects::isNull) || blank(r.customer()) || blank(r.phone())
                || r.customer().length() > 30 || r.phone().length() > 20)
            throw error(HttpStatus.BAD_REQUEST, "예약 정보를 모두 입력해 주세요.");
        var courts = db.queryForList("SELECT * FROM court WHERE id=?", r.courtId());
        if (courts.isEmpty()) throw error(HttpStatus.NOT_FOUND, "시설을 찾을 수 없습니다.");
        var court = courts.get(0);
        var hours = new TreeSet<>(r.hours());
        for (int h : hours) {
            if (h < num(court, "open_hour") || h >= num(court, "close_hour"))
                throw error(HttpStatus.BAD_REQUEST, "운영 시간이 아닙니다.");
            if (!r.date().atTime(h, 0).isAfter(LocalDateTime.now()))
                throw error(HttpStatus.BAD_REQUEST, "이미 지난 시간입니다.");
        }
        try {
            return tx.execute(s -> insert(r, kind, court, hours));
        } catch (DuplicateKeyException | ConcurrencyFailureException e) {
            throw error(HttpStatus.CONFLICT, "방금 다른 분이 먼저 예약한 시간입니다. 다른 시간을 선택해 주세요.");
        }
    }

    long insert(Request r, String kind, Map<String, Object> court, Iterable<Integer> hours) {
        boolean paid = kind.equals("BOOKING");
        var key = new GeneratedKeyHolder();
        db.update(c -> {
            var ps = c.prepareStatement("INSERT INTO booking(court_id,play_date,customer,phone,kind,pay_method,created_at) VALUES(?,?,?,?,?,?,?)",
                    new String[] { "id" });
            ps.setLong(1, r.courtId());
            ps.setDate(2, Date.valueOf(r.date()));
            ps.setString(3, r.customer());
            ps.setString(4, r.phone());
            ps.setString(5, kind);
            ps.setString(6, r.method());
            ps.setObject(7, LocalDateTime.now());
            return ps;
        }, key);
        long id = key.getKey().longValue();
        int total = 0;
        for (int h : hours) {
            int price = !paid ? 0 : num(court, h >= PEAK_FROM ? "peak_price" : "price");
            total += price;
            db.update("INSERT INTO booking_slot(booking_id,court_id,play_date,play_hour,price,active) VALUES(?,?,?,?,?,TRUE)",
                    id, r.courtId(), r.date(), h, price);
        }
        // 시간이 모두 확보된 뒤에만 결제를 요청한다.
        if (paid) db.update("UPDATE booking SET pay_key=? WHERE id=?", pg.pay(r.method(), total), id);
        return id;
    }

    /** 이용 3일 전까지 100%, 1~2일 전 50%, 당일은 환불 불가. */
    static int refundRate(LocalDate date) {
        long days = ChronoUnit.DAYS.between(LocalDate.now(), date);
        return days >= 3 ? 100 : days >= 1 ? 50 : 0;
    }

    /** 선택한 시간만 취소한다. 시설 사유(byAdmin)는 전액 환불. */
    @Transactional
    int cancel(long id, List<Integer> hours, String phone, boolean byAdmin) {
        var found = db.queryForList("SELECT * FROM booking WHERE id=? FOR UPDATE", id);
        if (found.isEmpty() || (!byAdmin && !found.get(0).get("phone").equals(phone)))
            throw error(HttpStatus.NOT_FOUND, "예약을 찾을 수 없습니다.");
        if (hours == null || hours.isEmpty() || hours.stream().anyMatch(java.util.Objects::isNull))
            throw error(HttpStatus.BAD_REQUEST, "취소할 시간을 선택해 주세요.");
        var date = ((Date) found.get(0).get("play_date")).toLocalDate();
        int rate = byAdmin ? 100 : refundRate(date);
        int refund = 0;
        for (int h : new TreeSet<>(hours)) {
            var slot = db.queryForList("SELECT * FROM booking_slot WHERE booking_id=? AND play_hour=? AND active", id, h);
            if (slot.isEmpty()) throw error(HttpStatus.CONFLICT, "이미 취소된 시간이 포함되어 있습니다.");
            if (!byAdmin && !date.atTime(h, 0).isAfter(LocalDateTime.now()))
                throw error(HttpStatus.BAD_REQUEST, "이용 시간이 지나 취소할 수 없습니다.");
            int amount = num(slot.get(0), "price") * rate / 100;
            refund += amount;
            db.update("UPDATE booking_slot SET active=NULL, refunded=? WHERE id=?", amount, slot.get(0).get("id"));
        }
        if (refund > 0) pg.refund((String) found.get(0).get("pay_key"), refund);
        return refund;
    }

    List<Map<String, Object>> bookings(String where, Object... args) {
        var list = db.queryForList("SELECT b.*, c.name court, c.type FROM booking b JOIN court c ON c.id=b.court_id WHERE "
                + where + " ORDER BY b.play_date, b.id DESC", args);
        var out = new ArrayList<Map<String, Object>>();
        for (var b : list) {
            var row = new java.util.HashMap<String, Object>();
            b.forEach((k, v) -> row.put(k.toLowerCase(), v instanceof Date d ? d.toString() : v));
            row.remove("pay_key");
            row.put("slots", db.query("SELECT play_hour, price, refunded, active FROM booking_slot WHERE booking_id=? ORDER BY play_hour",
                    (rs, i) -> Map.of("hour", rs.getInt(1), "price", rs.getInt(2), "refunded", rs.getInt(3), "active", rs.getBoolean(4)),
                    b.get("id")));
            row.put("refundRate", refundRate(((Date) b.get("play_date")).toLocalDate()));
            out.add(row);
        }
        return out;
    }

    static int num(Map<String, Object> m, String k) {
        return ((Number) m.get(k)).intValue();
    }

    static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    static ResponseStatusException error(HttpStatus s, String m) {
        return new ResponseStatusException(s, m);
    }
}
