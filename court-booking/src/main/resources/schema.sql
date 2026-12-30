CREATE TABLE IF NOT EXISTS court (
  id BIGINT PRIMARY KEY, name VARCHAR(50), type VARCHAR(20), place VARCHAR(80),
  price INT, peak_price INT, open_hour INT, close_hour INT
);
CREATE TABLE IF NOT EXISTS booking (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, court_id BIGINT NOT NULL REFERENCES court(id),
  play_date DATE NOT NULL, customer VARCHAR(30) NOT NULL, phone VARCHAR(20) NOT NULL,
  kind VARCHAR(10) NOT NULL, pay_method VARCHAR(20), pay_key VARCHAR(50), created_at TIMESTAMP NOT NULL
);
-- active 는 유효한 예약이면 TRUE, 취소되면 NULL.
-- NULL 은 유일 제약에서 제외되므로 같은 시간은 유효 예약 1건만 존재할 수 있다.
CREATE TABLE IF NOT EXISTS booking_slot (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, booking_id BIGINT NOT NULL REFERENCES booking(id),
  court_id BIGINT NOT NULL, play_date DATE NOT NULL, play_hour INT NOT NULL,
  price INT NOT NULL, refunded INT DEFAULT 0 NOT NULL, active BOOLEAN,
  CONSTRAINT uq_active_slot UNIQUE (court_id, play_date, play_hour, active)
);
