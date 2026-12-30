const s = (id, name, grade, level, day, time, fee, paid) => ({ id, name, grade, level, day, time, fee, paid, parent: name + ' 학부모', attendance: null, lessons: [], consults: [] })
export default {
  ops: {
    students: [
      { ...s(1, '김서윤', '초3', '바이엘 3권', '월·수', '15:00', 150000, true), lessons: ['12/28 바이엘 64번, 왼손 박자 안정'], consults: ['12/10 콩쿠르 참가 문의'] },
      s(2, '이도현', '초5', '체르니 100', '화·목', '16:00', 170000, false),
      { ...s(3, '박하준', '초2', '바이엘 1권', '월·수', '14:00', 140000, false), attendance: '결석' },
      s(4, '최지우', '중1', '체르니 30', '금', '18:00', 190000, true),
      s(5, '정예린', '초4', '바이엘 4권', '월·수', '17:00', 150000, true),
    ],
    inquiries: [{ name: '한소율', memo: '7세, 피아노 입문. 화·목 오후 희망', status: '체험 예정' }, { name: '오민재', memo: '초6, 작곡 관심', status: '상담 대기' }],
  },
  bank: {},
  report: {
    reports: [
      { id: 1, name: '김서윤', grade: '초3', before: [55, 45, 60, 40, 50], after: [72, 58, 75, 62, 68], note: '왼손 반주가 고르게 되기 시작함', feedback: '' },
      { id: 2, name: '이도현', grade: '초5', before: [65, 70, 55, 60, 50], after: [70, 74, 72, 61, 66], note: '표현력이 눈에 띄게 늘어남', feedback: '' },
    ],
  },
}
