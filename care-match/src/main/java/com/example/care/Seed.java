package com.example.care;

import java.time.LocalDate;
import java.util.List;

import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** 시연용 가상 인물. */
@Component
class Seed implements CommandLineRunner {
    private final JdbcTemplate db;
    private final MatchService service;

    Seed(JdbcTemplate db, MatchService service) {
        this.db = db;
        this.service = service;
    }

    @Override
    public void run(String... args) {
        if (db.queryForObject("SELECT COUNT(*) FROM caregiver", Integer.class) > 0) return;
        Object[][] rows = {
                {"김정숙", "F", 58, 12, "강남구", true, 150000, 4.9, 87, "치매 어르신을 오래 돌봤습니다. 식사와 복약 기록을 매일 보내 드립니다.", "치매,거동 보조,식사 보조,욕창 관리"},
                {"박영희", "F", 54, 8, "서초구", true, 145000, 4.8, 52, "대학병원 병동에서 일했습니다. 석션과 체위 변경이 익숙합니다.", "석션,욕창 관리,거동 보조"},
                {"이순자", "F", 61, 15, "송파구", false, 140000, 4.7, 103, "낮 시간 돌봄을 전문으로 합니다. 차분하게 말벗이 되어 드립니다.", "치매,식사 보조,거동 보조"},
                {"최민호", "M", 45, 6, "강남구", true, 160000, 4.6, 31, "체격이 큰 환자분 이동과 재활 운동을 돕습니다.", "거동 보조,재활 운동,식사 보조"},
                {"정미경", "F", 49, 5, "마포구", true, 135000, 4.8, 28, "수술 후 회복기 환자를 주로 돌봤습니다.", "거동 보조,재활 운동,식사 보조"},
                {"한상철", "M", 52, 9, "영등포구", true, 155000, 4.5, 44, "재활병원에서 9년 일했습니다.", "재활 운동,거동 보조,욕창 관리"},
                {"오현주", "F", 47, 4, "강동구", true, 130000, 4.4, 19, "요양보호사 자격이 있고 야간 돌봄이 가능합니다.", "치매,식사 보조"},
                {"윤경자", "F", 63, 18, "동작구", false, 145000, 4.9, 121, "치매 전문 교육을 마쳤습니다.", "치매,거동 보조,식사 보조,욕창 관리"},
                {"장은실", "F", 56, 10, "강남구", true, 175000, 4.9, 66, "중환자 간병 경험이 많습니다.", "석션,욕창 관리,거동 보조,치매,식사 보조"},
                {"서동욱", "M", 39, 3, "서대문구", true, 130000, 4.3, 12, "힘쓰는 일에 자신 있습니다.", "거동 보조,식사 보조"},
                {"문혜란", "F", 51, 7, "서초구", true, 140000, 4.7, 39, "꼼꼼한 기록과 위생 관리를 약속합니다.", "치매,식사 보조,거동 보조"},
                {"배점순", "F", 59, 11, "송파구", true, 150000, 4.6, 58, "욕창 예방과 체위 변경을 잘합니다.", "욕창 관리,거동 보조,식사 보조"}};
        for (int i = 0; i < rows.length; i++) {
            var r = rows[i];
            db.update("INSERT INTO caregiver VALUES(?,?,?,?,?,?,?,?,?,?,?,TRUE)", i + 1, r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9]);
            for (var s : r[10].toString().split(",")) db.update("INSERT INTO caregiver_skill VALUES(?,?)", i + 1, s);
        }
        var now = LocalDate.now();
        long a = service.create(new MatchService.NewRequest("이보호", "81세 어머니", "마포구", "병원", now.plusDays(2), now.plusDays(8), true, "F", 140000, List.of("거동 보조", "재활 운동"), "고관절 수술 후 회복 중입니다."));
        service.offer(a, 5);
        service.accept(db.queryForObject("SELECT id FROM offer WHERE request_id=? AND caregiver_id=5", Long.class, a), 5);
        long b = service.create(new MatchService.NewRequest("박가족", "76세 아버지", "서초구", "자택", now.plusDays(5), now.plusDays(18), false, null, 150000, List.of("치매", "식사 보조"), "낮 시간에 혼자 계십니다."));
        service.offer(b, 1);
        service.offer(b, 11);
        long c = service.create(new MatchService.NewRequest("김하늘", "78세 어머니", "강남구", "병원", now.plusDays(3), now.plusDays(12), true, "F", 150000, List.of("치매", "거동 보조", "식사 보조"), "밤에 자주 깨십니다. 말벗이 되어 주실 분이면 좋겠습니다."));
        service.offer(c, 1);
    }
}
