package com.example.care;

import java.time.LocalDate;
import java.util.*;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class MatchService {
    static final Set<String> SKILLS = Set.of("치매", "거동 보조", "석션", "욕창 관리", "식사 보조", "재활 운동");
    static final Set<String> REGIONS = Set.of("강남구", "서초구", "송파구", "강동구", "마포구", "서대문구", "영등포구", "동작구");
    static final int MAX_OFFERS = 5;

    public record NewRequest(String guardian, String patient, String region, String place, LocalDate start, LocalDate end, boolean night, String gender, int budget, List<String> skills, String memo) {}
    public record Match(Map<String, Object> caregiver, List<String> skills, int total, List<MatchScore.Part> parts, String offer) {}

    private final JdbcTemplate db;

    MatchService(JdbcTemplate db) {
        this.db = db;
    }

    static ResponseStatusException error(HttpStatus s, String m) {
        return new ResponseStatusException(s, m);
    }

    /** 화면에 줄 때 컬럼명은 소문자로, 날짜는 시간대 영향을 받지 않는 yyyy-MM-dd로 바꾼다. */
    static Map<String, Object> view(Map<String, Object> row) {
        var out = new LinkedHashMap<String, Object>();
        row.forEach((k, v) -> out.put(k.toLowerCase(Locale.ROOT), v instanceof java.sql.Date d ? d.toLocalDate().toString() : v));
        return out;
    }

    private static boolean blank(String s, int max) {
        return s == null || s.isBlank() || s.length() > max;
    }

    @Transactional
    public long create(NewRequest r) {
        if (blank(r.guardian(), 20) || blank(r.patient(), 20) || blank(r.place(), 20) || (r.memo() != null && r.memo().length() > 300)) throw error(HttpStatus.BAD_REQUEST, "이름과 돌봄 장소를 확인해 주세요.");
        if (r.region() == null || !REGIONS.contains(r.region())) throw error(HttpStatus.BAD_REQUEST, "지역을 선택해 주세요.");
        if (r.start() == null || r.end() == null || r.start().isBefore(LocalDate.now()) || r.end().isBefore(r.start()) || r.start().plusDays(60).isBefore(r.end())) throw error(HttpStatus.BAD_REQUEST, "기간은 오늘부터, 최대 60일까지 정할 수 있습니다.");
        if (r.budget() < 80000 || r.budget() > 500000) throw error(HttpStatus.BAD_REQUEST, "하루 예산은 8만원에서 50만원 사이로 입력해 주세요.");
        if (r.gender() != null && !Set.of("F", "M").contains(r.gender())) throw error(HttpStatus.BAD_REQUEST, "성별 조건을 확인해 주세요.");
        var skills = r.skills() == null ? List.<String>of() : r.skills().stream().distinct().toList();
        if (skills.stream().anyMatch(s -> s == null || !SKILLS.contains(s))) throw error(HttpStatus.BAD_REQUEST, "필요한 돌봄을 다시 선택해 주세요.");
        db.update("INSERT INTO care_request(guardian,patient,region,place,start_date,end_date,night,gender,budget,skills,memo) VALUES(?,?,?,?,?,?,?,?,?,?,?)", r.guardian().trim(), r.patient().trim(), r.region(), r.place().trim(), r.start(), r.end(), r.night(), r.gender(), r.budget(), String.join(",", skills), r.memo());
        return db.queryForObject("SELECT MAX(id) FROM care_request", Long.class);
    }

    Map<String, Object> request(long id) {
        return db.queryForList("SELECT * FROM care_request WHERE id=?", id).stream().findFirst().orElseThrow(() -> error(HttpStatus.NOT_FOUND, "요청을 찾을 수 없습니다."));
    }

    static List<String> split(Object s) {
        return s == null || s.toString().isEmpty() ? List.of() : List.of(s.toString().split(","));
    }

    /** 필수 조건에 맞고 기간 내내 비어 있는 간병인을 점수순으로 보여 준다. 이미 제안한 사람은 계속 보인다. */
    public List<Match> matches(long id) {
        var r = request(id);
        var need = new MatchScore.Need((String) r.get("region"), (Boolean) r.get("night"), r.get("gender") == null ? null : r.get("gender").toString(), (Integer) r.get("budget"), Set.copyOf(split(r.get("skills"))));
        var skills = new HashMap<Long, Set<String>>();
        db.query("SELECT * FROM caregiver_skill ORDER BY skill", rs -> { skills.computeIfAbsent(rs.getLong(1), k -> new LinkedHashSet<>()).add(rs.getString(2)); });
        var out = new ArrayList<Match>();
        for (var c : db.queryForList("""
                SELECT c.*, o.status offer FROM caregiver c LEFT JOIN offer o ON o.caregiver_id=c.id AND o.request_id=?
                WHERE c.verified AND (o.id IS NOT NULL OR NOT EXISTS(SELECT 1 FROM work_day w WHERE w.caregiver_id=c.id AND w.work_date BETWEEN ? AND ?))""", id, r.get("start_date"), r.get("end_date"))) {
            var has = skills.getOrDefault(((Number) c.get("id")).longValue(), Set.of());
            var carer = new MatchScore.Carer((String) c.get("region"), (Boolean) c.get("night"), c.get("gender").toString(), (Integer) c.get("wage"), (Integer) c.get("career"), ((Number) c.get("rating")).doubleValue(), has);
            if (!MatchScore.eligible(need, carer)) continue;
            var s = MatchScore.of(need, carer);
            out.add(new Match(view(c), List.copyOf(has), s.total(), s.parts(), (String) c.get("offer")));
        }
        out.sort(Comparator.comparingInt(Match::total).reversed());
        return out;
    }

    @Transactional
    public void offer(long id, long caregiver) {
        // 요청 행을 잠가 동시에 눌러도 제안 수 제한과 마감 여부가 어긋나지 않게 한다.
        var status = db.queryForList("SELECT status FROM care_request WHERE id=? FOR UPDATE", String.class, id);
        if (status.isEmpty()) throw error(HttpStatus.NOT_FOUND, "요청을 찾을 수 없습니다.");
        if (!"OPEN".equals(status.get(0))) throw error(HttpStatus.CONFLICT, "이미 매칭이 끝난 요청입니다.");
        if (matches(id).stream().noneMatch(m -> ((Number) m.caregiver().get("id")).longValue() == caregiver)) throw error(HttpStatus.CONFLICT, "조건에 맞지 않거나 이미 일정이 있는 간병인입니다.");
        if (db.queryForObject("SELECT COUNT(*) FROM offer WHERE request_id=? AND status='SENT'", Integer.class, id) >= MAX_OFFERS) throw error(HttpStatus.CONFLICT, "제안은 동시에 " + MAX_OFFERS + "명까지 보낼 수 있습니다.");
        try {
            db.update("INSERT INTO offer(request_id,caregiver_id) VALUES(?,?)", id, caregiver);
        } catch (DuplicateKeyException e) {
            throw error(HttpStatus.CONFLICT, "이미 제안한 간병인입니다.");
        }
    }

    /** 먼저 수락한 한 명만 확정한다. 요청 마감은 조건부 UPDATE로, 일정 겹침은 work_day 기본키로 막는다. */
    @Transactional
    public void accept(long offerId, long caregiver) {
        var o = db.queryForList("SELECT * FROM offer WHERE id=? AND caregiver_id=?", offerId, caregiver).stream().findFirst().orElseThrow(() -> error(HttpStatus.NOT_FOUND, "제안을 찾을 수 없습니다."));
        var id = ((Number) o.get("request_id")).longValue();
        if (db.update("UPDATE care_request SET status='MATCHED' WHERE id=? AND status='OPEN'", id) == 0) throw error(HttpStatus.CONFLICT, "다른 간병인과 먼저 매칭된 요청입니다.");
        if (db.update("UPDATE offer SET status='ACCEPTED' WHERE id=? AND status='SENT'", offerId) == 0) throw error(HttpStatus.CONFLICT, "이미 응답한 제안입니다.");
        var r = request(id);
        var end = ((java.sql.Date) r.get("end_date")).toLocalDate();
        try {
            for (var d = ((java.sql.Date) r.get("start_date")).toLocalDate(); !d.isAfter(end); d = d.plusDays(1)) db.update("INSERT INTO work_day VALUES(?,?,?)", caregiver, d, id);
        } catch (DuplicateKeyException e) {
            throw error(HttpStatus.CONFLICT, "같은 기간에 이미 확정된 일정이 있습니다.");
        }
        db.update("UPDATE offer SET status='CLOSED' WHERE request_id=? AND status='SENT'", id);
    }

    @Transactional
    public void decline(long offerId, long caregiver) {
        if (db.update("UPDATE offer SET status='DECLINED' WHERE id=? AND caregiver_id=? AND status='SENT'", offerId, caregiver) == 0) throw error(HttpStatus.CONFLICT, "이미 응답한 제안입니다.");
    }
}
