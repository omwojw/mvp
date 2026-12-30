CREATE TABLE store (id INT AUTO_INCREMENT PRIMARY KEY, category VARCHAR(10), lat DOUBLE, lng DOUBLE, opened INT, closed BOOLEAN);
CREATE INDEX store_pos ON store(lat, lng);
-- 100m 격자별 하루 유동인구. h0~h5 는 4시간 단위, a0~a4 는 20대 이하~60대 이상.
CREATE TABLE cell (lat DOUBLE, lng DOUBLE, people INT, h0 INT, h1 INT, h2 INT, h3 INT, h4 INT, h5 INT, a0 INT, a1 INT, a2 INT, a3 INT, a4 INT, rent INT);
